// Run with Node 22.15+ and --experimental-strip-types.
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { rows } from './cases.js';
import { createHash } from 'node:crypto';

const versions = {
  codeburn: '2dac5e8a1f37cf90dcdb1bdacf9441045bc7b03b',
  dashboard: 'a5e9e65ff1e81cd26afbae0f8670cb8d2529dd7c',
  ledger: '1a75e8ba0f219f9755648f343629e4cb757c182b',
};
const [codeburn, dashboard, ledger, deps, evalDir] = process.argv.slice(2);
if (!deps) throw new Error('Expected CodeBurn, Dashboard, Ledger, and dependency directories.');
const cases = evalDir ? (await import(pathToFileURL(resolve(evalDir, 'cases.mjs')).href)).peerRows : rows;
for (const [name, dir] of Object.entries({ codeburn, dashboard, ledger })) {
  const revision = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (revision !== versions[name]) throw new Error('Unexpected revision for ' + name);
}
const python = fileURLToPath(new URL('peers.py', import.meta.url));
const predictions = JSON.parse(execFileSync('python', ['-I', python, dashboard, ledger], {
  input: JSON.stringify(cases), encoding: 'utf8',
}));

// Resolve CodeBurn's compiled import paths to their TypeScript sources.
const src = pathToFileURL(resolve(codeburn, 'src')).href + '/';
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith(src)) {
      if (specifier === 'strip-ansi') {
        return { url: pathToFileURL(resolve(deps, 'node_modules/strip-ansi/index.js')).href, shortCircuit: true };
      }
      if (specifier.startsWith('./')) specifier = specifier.replace(/\.js$/, '.ts');
    }
    return next(specifier, context);
  },
});
const { classifyTurn } = await import(src + 'classifier.ts');
hook.deregister();
for (const { id, prompt, tools } of cases) {
  const classify = names => classifyTurn({ userMessage: prompt, assistantCalls: [{ tools: names }] }).category;
  predictions[id].codeburn = classify(tools);
  predictions[id].codeburnPrompt = classify([]);
}
const casesHash = createHash('sha256').update(JSON.stringify(cases)).digest('hex');
writeFileSync(evalDir ? resolve(evalDir, 'peers.json') : new URL('peers.json', import.meta.url),
  JSON.stringify({ versions, casesHash, predictions }, null, 2) + '\n');
