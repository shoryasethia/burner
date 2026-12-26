import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as idle } from 'node:timers/promises';
import { cases, rows, controls, corrections, custom, paraphrases } from './cases.js';

const peers = JSON.parse(readFileSync(new URL('peers.json', import.meta.url), 'utf8'));
assert.equal(peers.casesHash, createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
  'The requests changed. Collect fresh peer predictions.');
assert.equal(new Set(rows.map(r => r.prompt)).size, rows.length);
const normalize = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const trainingFile = readFileSync(new URL('../scripts/intent-examples.txt', import.meta.url), 'utf8');
const trainingPrompts = new Set(trainingFile.split(/\r?\n/)
  .filter(line => line && !line.startsWith('#') && !line.startsWith('['))
  .map(line => normalize(line.split('|')[0])));
const prompts = [...rows.map(r => r.prompt), ...corrections.flatMap(row => row.slice(1)),
  ...controls.map(row => row[1]), ...paraphrases.map(row => row[1])];
for (const prompt of prompts) assert.ok(!trainingPrompts.has(normalize(prompt)), 'Training overlap: ' + prompt);
const work = mkdtempSync(join(tmpdir(), 'burner-bench-'));
process.env.BURNER_HOME = work;
try {
  const { defaultConfig, saveConfig } = await import('../src/config.js');
  const { resolveCategory, buildDigest, loadLearned } = await import('../src/classifier.js');
  const { saveExplicitTag } = await import('../src/tagging.js');
  const { buildFeedback } = await import('../src/category-model.js');
  const { loadTags } = await import('../src/tags.js');
  const cfg = defaultConfig();
  const digestFor = (text, tools = []) => buildDigest({ prompts: [{ text }], tools });
  const project = { categories: [] };
  const mapping = {
    coding: 'coding', refactoring: 'coding', feature: 'coding', 'Feature Development': 'coding',
    'Code Refactoring': 'coding', debugging: 'debugging', Debugging: 'debugging',
    exploration: 'research', Exploration: 'research', brainstorming: 'planning', planning: 'planning',
  };

  const results = rows.map(({ id, prompt, tools, expected }) => {
    const digest = digestFor(prompt, tools);
    const burner = resolveCategory({ cfg, digest, project }).category;
    const raw = peers.predictions[id];
    const mapped = {};
    for (const key of ['codeburn', 'ledger', 'dashboard', 'codeburnPrompt', 'ledgerPrompt']) {
      assert.equal(typeof raw[key], 'string');
      mapped[key] = mapping[raw[key]] ?? 'outside';
    }
    return { id, expected, burner, ...mapped };
  });
  if (process.argv.includes('--details')) console.table(results);

  function score(sample, field, population = sample) {
    const correct = sample.filter(r => r[field] === r.expected).length;
    const abstained = sample.filter(r => r[field] === 'untagged').length;
    const attempted = sample.length - abstained;
    const pct = n => (100 * n).toFixed(1) + '%';
    const labels = new Set(sample.map(r => r.expected));
    let sum = 0;
    for (const label of labels) {
      const positives = sample.filter(r => r.expected === label);
      const predicted = population.filter(r => r[field] === label);
      const truePositives = predicted.filter(r => r.expected === label).length;
      sum += 2 * truePositives / (positives.length + predicted.length);
    }
    return {
      correct, total: sample.length, abstained, accuracy: pct(correct / sample.length),
      precisionOnAttempts: attempted ? pct(correct / attempted) : 'n/a',
      macroF1: (sum / labels.size).toFixed(3),
    };
  }
  const shared = results.filter(row => ['coding', 'debugging', 'research'].includes(row.expected));
  const withPlanning = results.filter(row => shared.includes(row) || row.expected === 'planning');
  for (const [sample, keys] of [
    [shared, ['burner', 'codeburn', 'ledger', 'dashboard', 'codeburnPrompt', 'ledgerPrompt']],
    [withPlanning, ['burner', 'codeburn', 'ledger']],
  ]) {
    console.log('Shared tasks (' + sample.length + ')');
    console.table(Object.fromEntries(keys.map(key => [key, score(sample, key)])));
  }
  console.log('Burner starter categories');
  console.table({ all: score(results, 'burner'), ...Object.fromEntries(Object.keys(cases).map(label =>
    [label, score(results.filter(row => row.expected === label), 'burner', results)])) });

  cfg.categories = custom;
  saveConfig(cfg);
  const training = new Set(corrections.map(([, prompt]) => prompt));
  const queries = corrections.map(([expected, , prompt]) => [expected, prompt]);
  const groups = {
    related: queries, paraphrases,
    unrelated: controls.filter(([label]) => label !== 'untagged'),
    shouldAbstain: controls.filter(([label]) => label === 'untagged'),
  };
  const heldOut = Object.values(groups).flat();
  assert.ok(heldOut.every(([, prompt]) => !training.has(prompt)));
  assert.equal(new Set(heldOut.map(([, prompt]) => prompt)).size, heldOut.length);
  function evaluate(group, { feedback, learned } = {}) {
    return group.map(([expected, prompt]) => {
      const result = resolveCategory({ cfg, project, digest: digestFor(prompt), feedback, learned });
      return { prompt, expected, predicted: result.category, source: result.source };
    });
  }
  for (const [i, [category, prompt]] of corrections.entries()) {
    saveExplicitTag('train-' + i, digestFor(prompt), project, cfg, { category, source: 'skill' });
    await idle();
  }
  const tags = loadTags();
  const feedback = buildFeedback(tags, cfg.categories);
  const learned = loadLearned(cfg.categories);
  const modes = { before: {}, pairsOnly: { feedback }, personalOnly: { learned }, combined: { feedback, learned } };
  if (process.argv.includes('--details')) console.table(evaluate(heldOut, modes.combined));
  console.log('Saved correction pairs:', Object.values(tags).filter(t => t.correction).length);
  console.log('Training sessions:', learned.sources.local);
  const count = group => group.filter(r => r.expected === r.predicted).length;
  const comparison = {};
  for (const [label, group] of Object.entries(groups)) {
    comparison[label] = { total: group.length };
    for (const [mode, inputs] of Object.entries(modes)) {
      comparison[label][mode] = count(evaluate(group, inputs));
    }
  }
  console.table(comparison);
  if (process.argv.includes('--check')) {
    for (const [sample, peers] of [[shared, ['codeburn', 'ledger', 'dashboard']], [withPlanning, ['codeburn', 'ledger']]]) {
      const bestPeer = Math.max(...peers.map(peer => score(sample, peer).correct));
      assert.ok(score(sample, 'burner').correct > bestPeer, 'Lost lead on ' + sample.length + ' shared tasks');
    }
    assert.ok(score(results, 'burner').correct >= 72, 'Expected at least 90% on starter intents');
    for (const group of ['related', 'unrelated', 'shouldAbstain']) {
      assert.equal(comparison[group].combined, comparison[group].total, group);
    }
    assert.ok(comparison.paraphrases.combined >= 6, 'Paraphrase regression');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
