import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { dot, intentFeatures } from '../src/embeddings.js';

const source = readFileSync(new URL('intent-examples.txt', import.meta.url), 'utf8');
const labels = [];
const examples = [];
const seen = new Set();
for (const line of source.split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  if (line.startsWith('[')) {
    labels.push(line.slice(1, -1));
    continue;
  }
  const [prompt, trace] = line.split('|');
  assert.ok(!seen.has(prompt.toLowerCase()), 'Duplicate training request: ' + prompt);
  seen.add(prompt.toLowerCase());
  const tools = trace ? trace.split(' ').map(name => [name, 1]) : [];
  const features = intentFeatures(prompt, tools);
  examples.push({ label: labels.length - 1, features, withoutTools: trace ? intentFeatures(prompt) : null });
}

function train(data) {
  const zeros = () => labels.map(() => new Float64Array(data[0].features.length));
  const weights = zeros();
  const momentum = zeros();
  for (let epoch = 0; epoch < 120; epoch++) {
    const gradient = zeros();
    for (const { label, features: observed, withoutTools } of data) {
      // Tool telemetry can be incomplete across agents. Train with and
      // without it while keeping both views in the same validation fold.
      const features = withoutTools && epoch % 5 === 0 ? withoutTools : observed;
      const scores = weights.map(row => dot(row, features));
      const max = Math.max(...scores);
      const exp = scores.map(s => Math.exp(s - max));
      const sum = exp.reduce((a, b) => a + b);
      gradient.forEach((row, k) => {
        const residual = exp[k] / sum - Number(k === label);
        for (let j = 0; j < row.length; j++) row[j] += residual * features[j];
      });
    }
    weights.forEach((row, k) => {
      for (let j = 0; j < row.length; j++) {
        const g = gradient[k][j] / data.length + 0.0004 * row[j];
        momentum[k][j] = 0.85 * momentum[k][j] + g;
        row[j] -= 8 * momentum[k][j];
      }
    });
  }
  return weights;
}

// Interleave splits across categories. Every validation prediction comes
// from a distinct fit excluding the entire fold.
const confusion = labels.map(() => labels.map(() => 0));
for (let fold = 0; fold < 4; fold++) {
  const weights = train(examples.filter((_, i) => i % 4 !== fold));
  for (const { label, features } of examples.filter((_, i) => i % 4 === fold)) {
    const scores = weights.map(w => dot(w, features));
    confusion[label][scores.indexOf(Math.max(...scores))]++;
  }
}
const correct = confusion.reduce((sum, row, i) => sum + row[i], 0);
console.log('4-fold top-1:', correct, '/', examples.length);
console.table(Object.fromEntries(labels.map((key, i) => [key, confusion[i]])));
const weights = train(examples).map(row => Array.from(row, v => Number(v.toFixed(5))));
const model = { labels, weights, examples: examples.length, validation: { folds: 4, correct, confusion } };
writeFileSync(new URL('../src/model/intent.json', import.meta.url), JSON.stringify(model) + '\n');
