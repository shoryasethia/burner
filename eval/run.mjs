import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { defaultConfig } from '../src/config.js';
import { buildDigest, resolveCategory } from '../src/classifier.js';
import { buildCategoryModel, buildFeedback, correctionTerms } from '../src/category-model.js';
import { single, abstain, sessions, peerRows } from './cases.mjs';

const peers = JSON.parse(readFileSync(new URL('peers.json', import.meta.url)));
const hash = value => createHash('sha256').update(value).digest('hex');
assert.equal(peers.casesHash, hash(JSON.stringify(peerRows)));
const canonical = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const oldCases = (await import('../benchmark/cases.js')).rows;
const training = readFileSync(new URL('../scripts/intent-examples.txt', import.meta.url), 'utf8').split(/\r?\n/);
const earlier = new Set([...oldCases.map(row => row.prompt), ...training.map(line => line.split('|')[0])].map(canonical));
for (const row of peerRows) assert.ok(!earlier.has(canonical(row.prompt)), 'Exact earlier match: ' + row.id);

const cfg = defaultConfig();
const definitions = buildCategoryModel(cfg.categories);
const mapping = new Map(Object.entries({
  coding: 'coding', refactoring: 'coding', feature: 'coding', 'Feature Development': 'coding',
  'Code Refactoring': 'coding', debugging: 'debugging', Debugging: 'debugging',
  exploration: 'research', Exploration: 'research', brainstorming: 'planning', planning: 'planning',
}));
const names = {
  burner: 'Burner', codeburn: 'CodeBurn', ledger: 'Ledger', dashboard: 'Claude Code Dashboard',
  burnerPrompt: 'Burner', codeburnPrompt: 'CodeBurn', ledgerPrompt: 'Ledger',
};
function burner(turns, promptOnly = false) {
  const digest = buildDigest({
    prompts: turns.map(turn => ({ text: turn.prompt })),
    tools: promptOnly ? [] : turns.flatMap(turn => turn.tools),
  });
  return resolveCategory({ cfg, digest, definitions }).category;
}
function vote(labels) {
  const counts = new Map();
  for (const label of labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  return first[1] === second?.[1] ? 'untagged' : first[0];
}
const oneTurn = [...single, ...abstain].map(row => ({
  ...row, burner: burner([row]), burnerPrompt: burner([row], true),
  ...Object.fromEntries(Object.entries(peers.predictions[row.id]).map(([name, label]) => [name, mapping.get(label) ?? 'outside'])),
}));
const conversations = sessions.map(session => {
  const outputs = session.turns.map(turn => peers.predictions[turn.id]);
  const result = { ...session, burner: burner(session.turns) };
  for (const name of ['codeburn', 'ledger', 'dashboard']) {
    const labels = outputs.map(row => mapping.get(row[name]) ?? 'outside');
    result[name] = vote(labels);
    result[name + 'First'] = labels[0];
  }
  return result;
});

function metrics(rows, field) {
  const n = rows.length;
  const correct = rows.filter(r => r.expected === r[field]).length;
  const untagged = rows.filter(r => r[field] === 'untagged').length;
  const accuracy = correct / n;
  const z = 1.96;
  const center = (accuracy + z*z/(2*n)) / (1+z*z/n);
  const margin = z*Math.sqrt(accuracy*(1-accuracy)/n + z*z/(4*n*n))/(1+z*z/n);
  const labels = [...new Set(rows.map(r => r.expected))];
  const macroF1 = labels.reduce((sum, label) => {
    const tp = rows.filter(r => r.expected === label && r[field] === label).length;
    const denominator = rows.filter(r => r.expected === label).length + rows.filter(r => r[field] === label).length;
    return sum + 2 * tp / denominator;
  }, 0) / labels.length;
  return { n, correct, untagged, accuracy, interval: [Math.max(0,center-margin), Math.min(1,center+margin)], macroF1 };
}

const common = row => ['coding', 'debugging', 'research'].includes(row.expected);
const planning = row => common(row) || row.expected === 'planning';
function comparison(title, rows, fields) {
  return { title, models: fields.map(field => ({ name: names[field] ?? field, ...metrics(rows, field) })) };
}
const tables = [
  comparison('Shared intents · native inputs', oneTurn.filter(common), ['burner', 'codeburn', 'ledger', 'dashboard']),
  comparison('Shared intents · prompt only', oneTurn.filter(common), ['burnerPrompt', 'codeburnPrompt', 'ledgerPrompt', 'dashboard']),
  comparison('Shared intents + planning', oneTurn.filter(planning), ['burner', 'codeburn', 'ledger']),
  comparison('Multi-turn · shared intents · majority vote adapter', conversations.filter(common), ['burner', 'codeburn', 'ledger', 'dashboard']),
  comparison('Multi-turn · shared intents · first turn adapter', conversations.filter(common),
    ['burner', 'codeburnFirst', 'ledgerFirst', 'dashboardFirst']),
  comparison('Starter taxonomy · eight categories', oneTurn.filter(row => row.expected !== 'untagged'), ['burner']),
  comparison('Ambiguous requests · abstention stress test', oneTurn.filter(row => row.expected === 'untagged'), ['burner', 'codeburn', 'ledger', 'dashboard']),
];

const customCfg = { ...cfg, categories: [
  { id: 'pay', label: 'Payroll', description: 'salary, deductions, payslips' },
  { id: 'ops', label: 'Facilities', description: 'building access, keys, maintenance' },
  { id: 'risk', label: 'Compliance', description: 'audits, policies, statutory checks' },
] };
const trainingPrompt = 'Check salary statement access for the new auditor';
const expectedCorrection = 'ops';
const digest = prompt => buildDigest({ prompts: [{ text: prompt }] });
const select = (prompt, feedback, config = customCfg) => resolveCategory({ cfg: config, digest: digest(prompt), feedback }).category;
const predicted = select(trainingPrompt);
const correction = {
  category: expectedCorrection, correction: {
    predicted, chosen: expectedCorrection, terms: correctionTerms(digest(trainingPrompt)),
    description: customCfg.categories[1].description,
  },
};
const tags = { example: correction };
const related = 'Check salary statement access for the new auditor again';
const revised = { ...customCfg, categories: customCfg.categories.map(c =>
  c.id === 'ops' ? { ...c, description: 'office leases, utility procurement' } : c) };
const custom = {
  newLabels: [
    ['Reconcile deductions on the payslip', 'pay'],
    ['Replace the keys for building access', 'ops'],
    ['Schedule the annual statutory checks', 'risk'],
  ].map(([prompt, expected]) => ({ prompt, expected, actual: select(prompt) })),
  correction: { trainingPrompt, predicted, chosen: expectedCorrection, related,
    before: select(related), after: select(related, buildFeedback(tags, customCfg.categories)),
    afterRedefinition: select(related, buildFeedback(tags, revised.categories), revised) },
};
const modelHash = hash(readFileSync(new URL('../src/model/intent.json', import.meta.url)));
const results = { versions: peers.versions, casesHash: peers.casesHash, modelHash, tables, custom, oneTurn, conversations };
writeFileSync(new URL('results.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
for (const table of tables) {
  console.log(table.title);
  console.table(table.models.map(({ name, correct, n, untagged, macroF1 }) =>
    ({ name, correct, total: n, untagged, macroF1: macroF1.toFixed(3) })));
}
console.log(custom);
