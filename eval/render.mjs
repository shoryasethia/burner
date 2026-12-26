import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { themeCss } from '../src/themes.js';

const results = JSON.parse(readFileSync(new URL('results.json', import.meta.url)));
const logo = readFileSync(new URL('../assets/logo-mark.png', import.meta.url)).toString('base64');
const [native, promptOnly, planning, multi, first, starter, abstention] = results.tables;
const repo = 'https://github.com/shoryasethia/burner';
const npm = 'https://www.npmjs.com/package/burner-cc';
const asset = 'https://raw.githubusercontent.com/shoryasethia/burner/main/demo/burner.mp4';
const pct = n => (100 * n).toFixed(1) + '%';
const label = name => ({ codeburnFirst: 'CodeBurn', ledgerFirst: 'Ledger', dashboardFirst: 'Claude Code Dashboard' })[name] ?? name;
const peerRepos = {
  codeburn: 'https://github.com/getagentseal/codeburn',
  ledger: 'https://github.com/AnshRajput/claude-chats-and-analytics-viewer',
  dashboard: 'https://github.com/msurendra/claude-code-dashboard',
};
const escape = value => String(value).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
function accuracyPlot() {
  return '<article class="card"><h3>Shared intent accuracy</h3>' +
    '<p class="legend"><span class="native">Native inputs</span><span class="prompt">Prompt only</span></p>' +
    native.models.map(row => {
      const prompt = promptOnly.models.find(peer => peer.name === row.name);
      return '<div class="plot-row"><div><span>' + escape(label(row.name)) +
        '</span><small aria-label="Native inputs and prompt only">' +
        row.correct + '/' + row.n + ' · ' + prompt.correct + '/' + prompt.n +
        '</small></div><div class="axis" aria-hidden="true"><i class="native" style="left:' +
        pct(row.accuracy) + '"></i><i class="prompt" style="left:' + pct(prompt.accuracy) + '"></i></div></div>';
    }).join('') + '<div class="axis-labels" aria-hidden="true"><small>0%</small><small>50%</small><small>100%</small></div></article>';
}
function f1Rings() {
  return '<article class="card"><h3>Shared intents · macro F1 (native inputs)</h3><div class="rings">' +
    native.models.map(row => '<div><div class="ring" style="--score:' + pct(row.macroF1) +
      '"><strong>' + row.macroF1.toFixed(3) + '</strong></div><small>' + escape(label(row.name)) + '</small></div>'
    ).join('') + '</div></article>';
}
function table(group) {
  return '<article class="card"><h3>' + escape(group.title) +
    '</h3><table><thead><tr><th>Classifier</th><th>Correct</th><th>Macro F1</th><th>Untagged</th></tr></thead><tbody>' +
    group.models.map(row => '<tr><th scope="row">' + escape(label(row.name)) + '</th><td>' +
      row.correct + '/' + row.n + '</td><td>' + row.macroF1.toFixed(3) + '</td><td>' + row.untagged + '</td></tr>').join('') +
    '</tbody></table></article>';
}
const intents = [...new Set(results.oneTurn.map(row => row.expected))].filter(label => label !== 'untagged');
const outcomes = intents.map(intent => {
  const rows = results.oneTurn.filter(row => row.expected === intent);
  const correct = rows.filter(row => row.burner === intent).length;
  const untagged = rows.filter(row => row.burner === 'untagged').length;
  const wrong = rows.length - correct - untagged;
  return '<div class="outcome"><span>' + escape(intent) + '</span><div class="tiles" aria-hidden="true">' +
    [[correct, 'green'], [wrong, 'red'], [untagged, 'gray']].map(([n, cl]) =>
      ('<i class="' + cl + '"></i>').repeat(n)).join('') +
    '</div><small>' + correct + ' right · ' + wrong + ' wrong · ' + untagged + ' untagged</small></div>';
}).join('');
const stats = readFileSync(new URL('npm-stats.js', import.meta.url), 'utf8');
const html = `<!doctype html>
<html lang="en" data-theme="paper"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Burner — Intent evaluation</title>
<meta name="description" content="Reproducible session intent evaluation for Burner, CodeBurn, Ledger and Claude Code Dashboard.">
<style>
${themeCss()}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:radial-gradient(ellipse at top left,#f8dfae,transparent 42rem),radial-gradient(ellipse at top right,#d4e7db,transparent 38rem),var(--page-bg);color:var(--ink);font:15px/1.65 system-ui,sans-serif}
main{max-width:1120px;margin:auto;padding:0 28px 36px}
a{color:inherit;text-underline-offset:3px} a:focus-visible{outline:2px solid #28573f;outline-offset:3px}
nav,footer{display:flex;gap:16px;align-items:center;flex-wrap:wrap;padding:18px 0;border-bottom:1px dashed var(--rule)}
nav strong{margin-right:auto;display:flex;align-items:center;gap:10px} nav img{width:28px;height:28px;object-fit:contain}
header{padding:clamp(30px,7vw,85px) 0 32px}
h1,h2,h3,.mono,nav,small,th{font-family:ui-monospace,Consolas,monospace}
h1{font-size:clamp(32px,7vw,76px);letter-spacing:-.075em;line-height:1.02;margin:0;max-width:850px}
h2{font-size:clamp(23px,4vw,35px);letter-spacing:-.055em;margin:0 0 10px;line-height:1.2}
h3{font-size:15px;margin:0 0 14px;line-height:1.35}
p{margin:8px 0 16px;max-width:76ch}
.muted,small{color:#62594b}.lead{font-size:18px;max-width:66ch}
.stats,.grid,.capabilities{display:grid;gap:14px;grid-template-columns:repeat(2,minmax(0,1fr))}
.stats{grid-template-columns:repeat(3,minmax(0,1fr));margin-top:22px}
.card,.stat{padding:18px;background:var(--bg);border:1px solid var(--rule);border-radius:8px;min-width:0}
.stat:nth-child(1){background:#dce9dc;border-top:3px solid #28573f}
.stat:nth-child(2){background:#f8e5c6;border-top:3px solid var(--chart-bar)}
.stat:nth-child(3){background:#dfe8f7;border-top:3px solid var(--chart-bar-alt)}
.stat strong{display:block;font-size:24px;color:#28573f;overflow-wrap:anywhere}
.badge{font:13px ui-monospace,monospace}.support{padding:6px 12px;background:#e8d7a6;border:1px solid #9f8657;border-radius:5px}
section{margin:24px 0 36px;scroll-margin-top:16px}
.legend,.tiles{display:flex;gap:5px;flex-wrap:wrap}
.legend{gap:8px 16px;font-size:13px}
.legend span::before{content:"";display:inline-block;width:9px;height:9px;margin-right:6px;border-radius:50%;background:var(--series)}
.native{--series:var(--chart-bar)}.prompt{--series:var(--chart-bar-alt)}
.plot-row{margin-bottom:10px}
.plot-row>div:first-child,.axis-labels{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.plot-row small{white-space:nowrap}
.axis{position:relative;height:25px;margin:0 6px;background:repeating-linear-gradient(to right,var(--rule) 0 1px,transparent 1px 50%);border-right:1px solid var(--rule)}
.axis i{position:absolute;top:3px;width:10px;height:10px;transform:translateX(-50%);border-radius:50%;background:var(--series)}
.axis i.prompt{top:14px}
.rings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;text-align:center}
.ring{--ring-color:var(--chart-bar);display:grid;place-items:center;width:76px;aspect-ratio:1;margin:0 auto 5px;border-radius:50%;background:conic-gradient(var(--ring-color) var(--score),#ded6c9 0)}
.rings>div:first-child .ring{--ring-color:#28573f}
.rings>div:nth-child(3) .ring{--ring-color:var(--chart-bar-alt)}
.rings>div:nth-child(4) .ring{--ring-color:var(--cat-analysis)}
.ring strong{display:grid;place-items:center;width:58px;aspect-ratio:1;border-radius:50%;background:var(--bg)}
.tiles i{width:13px;height:13px;border-radius:3px}
i.green{background:#28573f}i.red{background:var(--cat-review)}i.gray{background:#a99c89}
.outcome{display:grid;grid-template-columns:7em 1fr;gap:2px 12px;align-items:center;margin:5px 0}
.outcome span{text-transform:capitalize}.outcome small{grid-column:2}
table{width:100%;border-collapse:collapse;text-align:right;font-size:13px}
th,td{padding:6px 4px;border-bottom:1px solid #d9d0c0;vertical-align:top}th:first-child{text-align:left}
video{display:block;width:100%;max-height:650px;background:#181610;border:1px solid var(--rule);border-radius:3px}
footer{border-top:1px dashed var(--rule);border-bottom:0;font-size:13px}
@media(max-width:720px){main{padding:0 15px 24px}.grid,.capabilities{grid-template-columns:1fr}.stat{padding:10px}.stat strong{font-size:18px}}
@media(max-width:440px){.stats{grid-template-columns:1fr}.outcome{grid-template-columns:5.5em 1fr}}
@media print{body,main{background:white}main{padding:12px}.card,section{break-inside:avoid}*{print-color-adjust:exact}}
</style></head><body>` + `<main>
<nav><strong><img src="data:image/png;base64,${logo}" alt="">Burner</strong><a href="#results">Results</a><a href="#method">Method</a><a href="#demo">Demo</a><a href="${repo}">GitHub</a></nav>
<header><h1>Session intent, evaluated.</h1><p class="lead">A reproducible comparison of how Burner, CodeBurn, Ledger, and Claude Code Dashboard categorize work in AI coding sessions.</p>
<div class="stats">
<div class="stat"><small>Shared intents with tools</small><strong>${native.models[0].correct}/${native.models[0].n}</strong><small>Burner correct on the shared slice</small></div>
<div class="stat"><small>Latest published npm version</small><strong><a id="npm-version" href="${npm}">View on npm</a></strong><small>burner-cc</small></div>
<div class="stat"><small>Burner CC npm downloads</small><strong id="npm-downloads">Loading…</strong><small id="npm-period">Since the first release</small></div>
</div>
<p><code>npm install -g burner-cc</code> · <a href="${npm}">View burner-cc on npm</a></p>
<p>Use the <code>/burner-tag</code> skill to correct session categories. Burner learns from your corrections on your machine, so future suggestions better match your preferences.</p></header>
<section id="results"><h2>Benchmark results</h2>
<div class="grid">${accuracyPlot()}${f1Rings()}</div>
<article class="card"><h3>Burner outcomes by intent</h3><p class="muted">Each square represents one request.</p>${outcomes}</article>
<details class="card"><summary>Additional results and exact counts</summary><div class="grid">${[native, promptOnly, planning, multi, first, starter, abstention].map(table).join('')}</div></details>
</section>
<section id="method"><h2>What we measure</h2>
<p>${starter.models[0].n} labeled requests across eight starter intents, ${results.conversations.length} derived conversations with distracting follow-ups, and ${abstention.models[0].n} ambiguous requests. These are synthetic examples with simulated tool traces.</p>
<div class="capabilities"><article class="card"><h3>Accuracy and macro F1</h3><p>Accuracy counts exact matches among all cases. On labeled prompts, untagged and unmapped predictions count as misses. Macro F1 measures precision and recall with equal weight for each expected class.</p></article>
<article class="card"><h3>Comparable inputs</h3><p>The four-way slice shares coding, debugging, and research. The native-input run supplies tools where the classifier accepts them. Prompt-only strips tool history. Multi-turn results aggregate peer turn labels by first turn or plurality, with ties left untagged.</p></article></div>
<p>The fixtures were visible during model development. These scores measure the published cases. See the evaluation report for limitations, local-label results, and the adapters used. <a href="${repo}/tree/main/eval">Evaluation code and data</a></p>
</section>
<section><h2>How the classifiers differ</h2>
<div class="capabilities"><article class="card"><h3>Burner</h3><p>Classifies whole Claude Code and Codex sessions offline using a trained intent model, tool activity, and category definitions.</p></article>
<article class="card"><h3>CodeBurn and Ledger</h3><p>The pinned classifiers label individual turns using prompt text and tool patterns. Our multi-turn comparison adapts those outputs to a session label.</p><a href="${peerRepos.codeburn}/tree/${results.versions.codeburn}">CodeBurn source</a> · <a href="${peerRepos.ledger}/tree/${results.versions.ledger}">Ledger source</a></article>
<article class="card"><h3>Claude Code Dashboard</h3><p>The tested intent classifier applies rules to individual prompt text. Its taxonomy maps onto the three shared intents used in the comparison.</p><a href="${peerRepos.dashboard}/tree/${results.versions.dashboard}">Dashboard source</a></article>
<article class="card"><h3>Custom categories in Burner</h3><p>${results.custom.newLabels.filter(r => r.actual === r.expected).length}/${results.custom.newLabels.length} requests matched newly defined categories. A correction changed a near-repeat from ${escape(results.custom.correction.before)} to ${escape(results.custom.correction.after)}. Redefining the target category returned the near-repeat to ${escape(results.custom.correction.afterRedefinition)}.</p></article></div>
</section>
<section id="demo"><h2>Watch Burner in action</h2><video controls playsinline preload="none" aria-label="Burner dashboard demo"><source src="${asset}" type="video/mp4"></video><p><a href="${repo}/blob/main/demo/burner.mp4">Open the demo video on GitHub</a></p></section>
<footer><strong>Burner</strong><a href="${repo}">Source</a><a href="${npm}">npm package</a><a class="support" href="https://buymeacoffee.com/shoryasethia">Buy me a coffee</a></footer></main>` + '<script>' + stats + '</script></body></html>';
const output = resolve(process.argv[2] ?? resolve(tmpdir(), 'burner-intent-evaluation.html'));
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, html, 'utf8');
console.log(output);

