// Rebuild the bundled int8 word vectors from the pinned MIT model.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

function checked(name, expected) {
  const bytes = readFileSync(new URL('../.data/potion-' + name, import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
  return bytes;
}
const model = checked('model.safetensors', 'f65d0f325faadc1e121c319e2faa41170d3fa07d8c89abd48ca5358d9a223de2');
const tokenizer = checked('tokenizer.json', 'e67e803f624fb4d67dea1c730d06e1067e1b14d830e2c2202569e3ef0f70bb50');
const vocab = [];
for (const [word, id] of Object.entries(JSON.parse(tokenizer).model.vocab)) vocab[id] = word;
const offset = 8 + Number(model.readBigUInt64LE());
const { embeddings } = JSON.parse(model.subarray(8, offset));
assert.equal(embeddings.dtype, 'F32');
assert.deepEqual(embeddings.shape, [vocab.length, 256]);
const values = new Float32Array(model.buffer, model.byteOffset + offset);
const packed = Buffer.alloc(vocab.length * 260);
for (let i = 0; i < vocab.length; i++) {
  const row = values.subarray(i * 256, (i + 1) * 256);
  const scale = Math.max(Math.max(...row), -Math.min(...row)) / 127;
  packed.writeFloatLE(scale, i * 260);
  if (!scale) continue;
  row.forEach((v, j) => packed.writeInt8(Math.round(v / scale), i * 260 + 4 + j));
}
writeFileSync(new URL('../src/model/potion.bin', import.meta.url), packed);
writeFileSync(new URL('../src/model/vocab.json', import.meta.url), JSON.stringify(vocab) + '\n');
writeFileSync(new URL('../src/model/LICENSE.potion', import.meta.url),
  'Quantized derivative of https://huggingface.co/minishlab/potion-base-8M at bf8b056651a2c21b8d2565580b8569da283cab23\n\n' +
  checked('LICENSE', 'b0214f148eceae739f916209e78cfe15712c4b810c8bc9d44b6c2d1d1616aab6'));
