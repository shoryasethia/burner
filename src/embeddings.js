import { readFileSync } from 'node:fs';

let vocabulary;
let vectors;

function pieces(word) {
  if (word.length > 64) return [];
  const ids = [];
  let start = 0;
  while (start < word.length) {
    let end = word.length;
    while (end > start) {
      const id = vocabulary.get((start ? '##' : '') + word.slice(start, end));
      if (id !== undefined) {
        ids.push(id);
        break;
      }
      end--;
    }
    if (end === start) return [];
    start = end;
  }
  return ids;
}

export function embed(text) {
  if (!vectors) {
    const vocab = JSON.parse(readFileSync(new URL('./model/vocab.json', import.meta.url)));
    vocabulary = new Map(vocab.map((token, i) => [token, i]));
    vectors = readFileSync(new URL('./model/potion.bin', import.meta.url));
  }
  const words = String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const result = new Float32Array(256);
  for (const word of words.slice(0, 256)) {
    for (const id of pieces(word)) {
      const offset = id * 260;
      const scale = vectors.readFloatLE(offset);
      for (let j = 0; j < result.length; j++) result[j] += scale * vectors.readInt8(offset + 4 + j);
    }
  }
  const norm = Math.hypot(...result) || 1;
  return result.map(value => value / norm);
}

export function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

export function intentFeatures(prompt, trace = []) {
  const text = embed(prompt);
  const opening = prompt.replace(/^(?:please |could you |can you |i want you to )+/i, '').split(/\s+/).slice(0, 2);
  const action = embed(opening.join(' '));
  const tools = trace.map(([name]) => name.toLowerCase().split('(')[0]);
  const groups = [
    /^(edit|multiedit|write|notebookedit|apply_patch)$/,
    /^(read|grep|glob|ls|read_file|list_dir|grep_files)$/,
    /^(bash|powershell|exec_command|shell|shell_command)$/,
    /^(websearch|webfetch|web_search|web)$/,
    /^(todowrite|taskcreate|update_plan|enterplanmode)$/,
  ];
  const flags = groups.map(pattern => tools.some(name => pattern.test(name)) ? 0.26 : 0);
  return [...text, ...action.map(x => x * 0.85), ...flags, prompt.includes('?') ? 0.12 : 0, 0.1];
}
