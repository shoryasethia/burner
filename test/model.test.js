import test from 'node:test';
import assert from 'node:assert/strict';
import { trainLearned, predictLearned, learnFromTag, evaluateLeaveOneOut, features, resolveCategory, usableModel, alignModel, forgetExample } from '../src/classifier.js';
import { buildFeedback, correctionTerms } from '../src/category-model.js';
import { defaultConfig } from '../src/config.js';

const d = (project, branch, title, prompts, tools) => ({ project, branch, title, prompts, tools, toolCount: tools.reduce((a, [, n]) => a + n, 0) });

// Two recurring patterns: a code repo worked on feature/fix branches, and a docs repo.
const code = (i) => d('api', i % 2 ? 'fix/crash' : 'feat/endpoint', `change ${i}`, [`please fix the handler number ${i} and add a unit test`, 'run the tests again'], [['Edit(.ts)', 6], ['Read(.ts)', 3], ['Bash(npm test)', 2]]);
const docs = (i) => d('notes', 'main', `write ${i}`, [`draft the weekly update number ${i} for the team`, 'shorter please'], [['Write(.md)', 2], ['Read(.md)', 1]]);
const examples = [];
for (let i = 0; i < 12; i++) examples.push({ digest: code(i), category: 'coding', weight: 1 }, { digest: docs(i), category: 'writing', weight: 1 });

test('version 2 features count each word once and add project, branch, mix and size', () => {
  const f = features(d('api', 'fix/x', 'T', ['deploy deploy deploy now'], [['Edit(.ts)', 9]]));
  assert.equal(f.filter((x) => x === 'deploy').length, 1);
  for (const want of ['f:deploy', 'p:api', 'br:fix', 'mix:edit', 'size:medium', 'tc:edit:5+', 't:edit(.ts)']) assert.ok(f.includes(want), want);
  // a version 1 model keeps its own feature space
  assert.ok(features(d(null, null, null, ['deploy deploy'], []), 1).filter((x) => x === 'deploy').length === 2);
});

test('a trained model separates the two patterns, including a session with no prompt words', () => {
  const model = trainLearned(examples);
  assert.equal(model.version, 2);
  assert.equal(predictLearned(model, code(99)).category, 'coding');
  assert.equal(predictLearned(model, docs(99)).category, 'writing');
  // only project + tools known: still recognised
  const bare = predictLearned(model, d('notes', null, null, [], [['Write(.md)', 1]]));
  assert.equal(bare.category, 'writing');
});

test('confidence is tempered so a long session is not always ~100% sure', () => {
  const model = trainLearned(examples);
  const ambiguous = d('api', 'main', 'x', ['draft the update and fix the handler'], [['Edit(.md)', 1]]);
  assert.ok(predictLearned(model, ambiguous).confidence < 0.99);
});

test('one new tag is learned in place; re-tagging moves it between classes', () => {
  let m = trainLearned(examples);
  const before = m.classes.coding.docs;
  const dg = code(50);
  m = learnFromTag(m, { sessionId: 's1', digest: dg, category: 'coding' });
  assert.equal(m.classes.coding.docs, before + 5);
  m = learnFromTag(m, { sessionId: 's1', digest: dg, category: 'coding' }); // same tag again: no double count
  assert.equal(m.classes.coding.docs, before + 5);
  m = learnFromTag(m, { sessionId: 's1', digest: dg, category: 'writing' }); // changed its mind
  assert.equal(m.classes.coding.docs, before);
  assert.ok(Object.values(m.classes.coding.counts).every((n) => n >= 0));
  // starting with no model at all works too
  const fresh = learnFromTag(null, { sessionId: 'a', digest: code(1), category: 'coding' });
  assert.equal(fresh.classes.coding.docs, 5);
});

test('leave-one-out reports accuracy, baseline and coverage; too little data returns null', () => {
  assert.equal(evaluateLeaveOneOut(examples.slice(0, 4)), null);
  const r = evaluateLeaveOneOut(examples);
  assert.equal(r.n, 24);
  assert.equal(r.baseline, 0.5);
  assert.ok(r.accuracy >= 0.95);
  assert.ok(r.coverage > 0 && r.precision >= 0.95);
  const old = evaluateLeaveOneOut(examples, { version: 1 });
  assert.ok(r.accuracy >= old.accuracy);
});

test('a model with only a couple of your tags keeps learning but is not used to guess', () => {
  const cfg = defaultConfig();
  cfg.tagging.definitions = false;
  let m = learnFromTag(null, { sessionId: 'a', digest: code(1), category: 'coding' });
  m = learnFromTag(m, { sessionId: 'b', digest: docs(1), category: 'writing' });
  assert.equal(usableModel(m), null);
  const r = resolveCategory({ tag: null, project: { name: 'x', implicit: true, categories: [] }, cfg, digest: code(2), learned: m });
  assert.equal(r.category, 'untagged');
  for (let i = 2; i < 8; i++) m = learnFromTag(m, { sessionId: 'c' + i, digest: i % 2 ? docs(i) : code(i), category: i % 2 ? 'writing' : 'coding' });
  assert.ok(usableModel(m));
  assert.equal(resolveCategory({ tag: null, project: { name: 'x', implicit: true, categories: [] }, cfg, digest: code(2), learned: m }).category, 'coding');
});

test('starter categories classify first sessions without prior tags', () => {
  const cfg = defaultConfig();
  const cases = [
    ['Build a login screen', 'coding'],
    ['Fix the crash on save', 'debugging'],
    ['Plan the next sprint', 'planning'],
    ['Compare database options', 'research'],
    ['Draft a launch email', 'writing'],
    ['Create a chart of monthly revenue', 'analysis'],
    ['Review this pull request', 'review'],
    ['Explain how this works', 'learning'],
    ['go ahead', 'untagged'],
  ];
  for (const [prompt, expected] of cases) {
    assert.equal(resolveCategory({ cfg, digest: { prompts: [prompt] } }).category, expected, prompt);
  }
});

test('custom definitions handle overlap, edits, project limits, overrides and opt-out', () => {
  const cfg = defaultConfig();
  cfg.categories = [
    { id: 'sales', label: 'Sales', description: 'customer demos, outbound prospects' },
    { id: 'billing', label: 'Billing', description: 'customer refunds, invoice disputes' },
    { id: 'docs', label: 'Documentation', description: 'product guides' },
  ];
  const classify = (text, options) => resolveCategory({ cfg, digest: { prompts: [text] }, ...options });
  assert.deepEqual(classify('Handle a customer refund'), { category: 'billing', source: 'definition' });
  assert.equal(classify('customer customer customer').category, 'untagged');
  assert.equal(classify('sales and billing').category, 'untagged');
  assert.equal(classify('refund', { project: { categories: ['sales', 'docs'] } }).category, 'untagged');
  assert.equal(classify('refund', { tag: { category: 'docs', source: 'manual' } }).category, 'docs');
  assert.equal(classify('', { digest: { title: 'Outbound prospect' } }).category, 'sales');
  cfg.categories.reverse();
  assert.equal(classify('invoice dispute').category, 'billing');
  cfg.categories[1].description = 'reconciliation';
  assert.equal(classify('invoice dispute').category, 'untagged');
  assert.equal(classify('reconciliation').category, 'billing');
  cfg.tagging.definitions = false;
  assert.equal(classify('reconciliation').category, 'untagged');
  cfg.tagging.definitions = true;
  cfg.tagging.level = 'off';
  assert.equal(classify('reconciliation').category, 'untagged');
});

test('bundled model uses equivalent agent tools, ignores acknowledgments and respects project scope', () => {
  const cfg = defaultConfig();
  const prompts = ['Move the banner below the toolbar', 'yes go ahead'];
  const classify = (tool, project) => resolveCategory({
    cfg, project, digest: { prompts, tools: [[tool, 1]] },
  });
  const result = classify('Edit(.tsx)');
  assert.equal(result.source, 'intent');
  assert.equal(result.category, 'coding');
  assert.deepEqual(classify('apply_patch'), result);
  assert.equal(classify('apply_patch', { categories: ['analysis', 'research'] }).category, 'untagged');
  cfg.categories.find(c => c.id === 'coding').description = 'Film production schedules';
  assert.equal(classify('Edit(.tsx)').category, 'untagged');
});

test('corrections respect new categories, project limits and competing examples', () => {
  const cfg = defaultConfig();
  const digest = { prompts: ['Review the checkout invoice implementation'] };
  const example = id => ({
    category: id,
    correction: {
      predicted: 'review', chosen: id, terms: correctionTerms(digest),
      description: cfg.categories.find(c => c.id === id).description,
    },
  });
  const tags = { first: example('coding') };
  const predict = project => resolveCategory({ cfg, digest, project, feedback: buildFeedback(tags, cfg.categories) });
  assert.equal(predict().category, 'coding');
  assert.equal(predict({ categories: ['review', 'writing'] }).category, 'review');
  tags.second = example('writing');
  assert.equal(predict().category, 'review');
  delete tags.second;
  cfg.categories.push({ id: 'billing', label: 'Billing', description: 'checkout invoice implementation' });
  assert.equal(predict().category, 'billing');
});

test('re-tagging removes original features even after a session grows, and edited categories retire stale examples', () => {
  const cfg = defaultConfig();
  const m = learnFromTag(null, { sessionId: 'a', category: 'coding', digest: code(1) });
  learnFromTag(m, { sessionId: 'b', category: 'coding', digest: code(2) });
  learnFromTag(m, { sessionId: 'a', category: 'writing', digest: docs(3) });
  assert.equal(m.examples, 2);
  assert.equal(m.classes.coding.counts['p:api'], 5);
  alignModel(m, cfg.categories);
  cfg.categories.find(c => c.id === 'coding').description = 'embedded firmware';
  alignModel(m, cfg.categories);
  assert.equal(m.classes.coding, undefined);
  assert.equal(m.sources.local, 1);
  assert.ok(forgetExample(m, 'a'));
  assert.equal(m.sources.local, 0);
  assert.equal(forgetExample(m, 'a'), false);
});
