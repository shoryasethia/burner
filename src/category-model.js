import { DEFAULT_CATEGORIES } from './config.js';
import { readFileSync } from 'node:fs';
import { dot, embed, intentFeatures } from './embeddings.js';

const intent = JSON.parse(readFileSync(new URL('./model/intent.json', import.meta.url)));

// Short example phrases supply vocabulary for the original starter categories.
// Replacing a definition also replaces its examples.
const starters = {
  coding: 'implement, build, refactor, integrate, automate, automation, add, feature, unit tests, write code',
  debugging: 'debug, fix, troubleshoot, crash, crashes, error, failing, failure, exception, regression, stack trace, bug, broken',
  planning: 'plan, prioritize, strategy, roadmap, specs, proposal, milestone, specification, estimate, design architecture, break down',
  research: 'investigate, explore, research, compare, alternatives, options, look up, search web, find sources',
  writing: 'draft, rewrite, proofread, summarize, document, readme, documentation, email, slides, report, blog post, release notes',
  analysis: 'analyze, analyse, calculate, visualize, dataset, trends, statistics, spreadsheet, metrics, chart, pivot table, conversion rate',
  review: 'review, audit, critique, feedback, pull request, check diff, code review',
  learning: 'explain, teach, tutorial, walk through',
};

const ignored = new Set(('a an and or to of in on for is it this that with as are was at by from can you i me my we our please just so do does if then there here what how why when which would could should will let lets ' +
  'the be not no something anything someone some about above all more new get want need use using like work working task session help make change changing real product out files').split(' '));

// Stable ids survive display-name changes. Description changes redefine intent.
export function definitionKey(categories) {
  return JSON.stringify(categories.map(c => [c.id, c.description ?? '']).sort(([a], [b]) => a.localeCompare(b)));
}

function tokens(value) {
  const text = String(value ?? '').normalize('NFKC').toLowerCase();
  return (text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}+#]*/gu) ?? [])
    .filter(word => word.length > 1 && !ignored.has(word) && !/^\d+$/.test(word))
    .map(word => word.replace(/^([a-z]{3,})ies$/, '$1y').replace(/^([a-z]{2,}[^siu])s$/, '$1'));
}

function terms(text) {
  const words = tokens(text);
  const result = new Set(words);
  for (let i = 1; i < words.length; i++) result.add(words[i - 1] + ' ' + words[i]);
  return result;
}

// Each category is a weighted document. Shared words count less, phrases
// count more, and repeated terms in long prompts contribute only once.
export function buildCategoryModel(categories) {
  const index = new Map();
  const defaults = new Set();
  const custom = new Map();
  for (const category of categories) {
    const original = DEFAULT_CATEGORIES.find(c => c.id === category.id && c.description === category.description);
    if (original?.id === 'other') continue;
    function add(text, weight, phraseOnly = false) {
      for (const term of terms(text)) {
        if (phraseOnly && !term.includes(' ')) continue;
        if (!index.has(term)) index.set(term, new Map());
        const entries = index.get(term);
        const score = term.includes(' ') ? weight * 1.5 : weight;
        entries.set(category.id, Math.max(entries.get(category.id) ?? 0, score));
      }
    }
    add(category.label || category.id, 3);
    if (original) {
      defaults.add(category.id);
      // Generic words in the built-in prose (e.g. "build" in Planning)
      // describe several intents. Use the curated vocabulary for these.
      for (const phrase of starters[original.id].split(', ')) add(phrase, 2, phrase.includes(' '));
    } else {
      custom.set(category.id, embed([category.label, category.description].join(' ')));
      for (const phrase of String(category.description ?? '').split(/[,;.!?\n]/)) add(phrase, 2);
    }
  }
  return { index, defaults, custom };
}

function intentDistribution(prompt, tools) {
  const features = intentFeatures(prompt, tools);
  const logits = intent.weights.map(row => dot(row, features));
  const max = Math.max(...logits);
  const exp = logits.map(value => Math.exp(value - max));
  const total = exp.reduce((sum, value) => sum + value, 0);
  return exp.map(value => value / total);
}

function predictIntent(digest, defaults, allowed, personal) {
  if (!defaults.size) return null;
  // The classifier is trained on individual requests. Pool probabilities,
  // discarding acknowledgements and duplicate follow-ups before voting.
  const messages = new Set([...(digest.prompts ?? []).map(p => p?.text ?? p), digest.title]);
  const scores = intent.labels.map(category => ({ category, probability: 0 }));
  const rejection = intent.labels.indexOf('untagged');
  let count = 0;
  for (const message of messages) {
    if (!message) continue;
    const probabilities = intentDistribution(message, count === 0 ? digest.tools : []);
    if (probabilities[rejection] === Math.max(...probabilities)) continue;
    // Opening intent is the strongest evidence for a session-level label.
    // Later requests can contribute without each inheriting all session tools.
    const weight = 1 / (1 + count) ** 2;
    count++;
    scores.forEach((row, i) => { row.probability += weight * probabilities[i]; });
  }
  if (!count) return null;
  // The training set is balanced. Adapt to the user's mix with a smoothed
  // prior, limiting its influence when few sessions have been tagged.
  if (personal?.version >= 2 && personal.examples > 0 && personal.sources?.local === personal.examples) {
    const observations = Object.values(personal.classes).reduce((sum, c) => sum + c.docs, 0);
    const meanWeight = observations / personal.examples;
    for (const row of scores) {
      const examples = (personal.classes[row.category]?.docs ?? 0) / meanWeight;
      row.probability *= Math.min(2.5, Math.sqrt(1 + examples / 2));
    }
  }
  scores.sort((a, b) => b.probability - a.probability);
  const [top, second] = scores;
  // Reject a disallowed winner instead of forcing the next available label.
  if (!defaults.has(top.category) || !allowed.includes(top.category)) return null;
  const probability = top.probability / scores.reduce((sum, row) => sum + row.probability, 0);
  if (probability < 0.32 || top.probability < second.probability * 1.28) return null;
  return { category: top.category, source: 'intent', confidence: probability };
}

export function matchCategory({ index, defaults, custom }, digest, allowed, personal) {
  const evidence = new Map();
  function collect(text, weight) {
    for (const term of terms(text)) {
      if (index.has(term)) evidence.set(term, Math.max(evidence.get(term) ?? 0, weight));
    }
  }
  const multiple = (digest.prompts?.length ?? 0) > 1;
  collect(digest.title, multiple ? 0.35 : 1);
  for (const [i, prompt] of (digest.prompts ?? []).entries()) {
    collect(prompt?.text ?? prompt, i === 0 ? 1.2 : 0.25 / i);
  }
  const scores = new Map();
  for (const [term, strength] of evidence) {
    const matches = index.get(term);
    for (const [id, weight] of matches) {
      if (!allowed.includes(id)) continue;
      scores.set(id, (scores.get(id) ?? 0) + strength * weight / matches.size);
    }
  }
  const [best, next] = [...scores].sort((a, b) => b[1] - a[1]);
  // Require a distinctive term and a clear lead. Scores are retrieval
  // weights, so don't expose them as calibrated probabilities.
  const clear = best && best[1] >= 2 && (!next || best[1] >= next[1] * 1.5);
  const lexical = clear ? { category: best[0], source: 'definition' } : null;
  if (lexical && custom.has(lexical.category)) return lexical;
  const words = correctionTerms(digest);
  if (words.length < 2) return lexical;
  if (custom.size && !best) {
    const query = embed(words.join(' '));
    const matches = [...custom].filter(([id]) => allowed.includes(id))
      .map(([id, vector]) => [id, dot(vector, query)]).sort((a, b) => b[1] - a[1]);
    const [winner, runnerUp] = matches;
    if (winner && winner[1] >= 0.45 && winner[1] - (runnerUp?.[1] ?? 0) >= 0.1) {
      return { category: winner[0], source: 'semantic' };
    }
  }
  const prediction = predictIntent(digest, defaults, allowed, personal);
  if (lexical && !prediction) return lexical;
  if (lexical && (prediction.confidence < 0.6 || best[1] >= 4)) return lexical;
  return prediction;
}

// Keep feedback local. A short word vector lets a correction influence similar
// requests even before there are enough examples to fit the personal model.
export function correctionTerms(digest) {
  const prompts = (digest.prompts ?? []).slice(0, 3).map(p => p?.text ?? p);
  return [...new Set([digest.title, ...prompts].flatMap(tokens))].slice(0, 80);
}

export function buildFeedback(tags, categories) {
  const examples = [];
  const current = new Map(categories.map(c => [c.id, c]));
  for (const [id, tag] of Object.entries(tags)) {
    const pair = tag.correction;
    const target = current.get(tag.category);
    if (!target || !pair?.terms?.length || pair.chosen !== target.id) continue;
    if (pair.description !== (target.description ?? '')) continue;
    examples.push({ id, pair, terms: new Set(pair.terms), vector: embed(pair.terms.join(' ')) });
  }
  return examples;
}

export function matchFeedback(examples, digest, allowed, suggestion, sessionId) {
  if (!examples?.length) return null;
  const words = correctionTerms(digest);
  if (words.length < 2) return null;
  const query = embed(words.join(' '));
  const votes = new Map();
  for (const { id, pair, terms, vector } of examples) {
    if (id === sessionId || !allowed.includes(pair.chosen)) continue;
    const shared = words.filter(word => terms.has(word)).length;
    const overlap = shared / Math.sqrt(words.length * terms.size);
    const similarity = dot(query, vector);
    // A correction can displace an explicit definition only for a close
    // recurrence of the same mistake. Otherwise use semantic nearest neighbors.
    if (suggestion && suggestion.source !== 'semantic') {
      if (suggestion.category !== pair.predicted || shared < 2 || overlap < 0.6) continue;
    }
    const score = Math.max(similarity, overlap);
    votes.set(pair.chosen, Math.max(score, votes.get(pair.chosen) ?? 0));
  }
  const [best, next] = [...votes].sort((a, b) => b[1] - a[1]);
  if (!best || best[1] < 0.42 || best[1] - (next?.[1] ?? 0) < 0.1) return null;
  return { category: best[0], source: 'feedback' };
}
