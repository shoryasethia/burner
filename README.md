<img src="assets/logo-mark.png" alt="Burner" width="90" />

# burner

[![npm version](https://img.shields.io/npm/v/burner-cc.svg)](https://www.npmjs.com/package/burner-cc)
[![npm downloads](https://img.shields.io/npm/dt/burner-cc.svg)](https://www.npmjs.com/package/burner-cc)

Itemized usage receipts, projects, and intent tagging for Claude Code and Codex in one local analytics app.

Zero runtime dependencies. Burner automatically reads `~/.claude/projects/` and Codex rollouts in `~/.codex/sessions/` and `~/.codex/archived_sessions/`. Use `--offline` to skip public price refreshes in CLI lists, reports, and receipts.

https://github.com/user-attachments/assets/34e7075d-b427-4190-9346-c70387dc8f7e

## Install

```bash
npm install -g burner-cc
# commands: burner  (alias entry: burner-cc)
```

Or without installing:

```bash
npx burner-cc
```

**Node 18+** required.

## Quick start

```bash
burner                 # opens http://127.0.0.1:4777 (report + Settings)
burner serve           # same; --port N, --no-open
burner install         # global /burner-tag skill + tagging level from ~/.burner/config.yaml
```

Settings covers **projects**, **categories**, **pricing** (pin/refresh per model), **billing** (enter what you were actually charged), and **tagging** (slider, train your intent model).

Use the **Agent** selector above the report to view Claude Code, Codex, or both. It applies to the summary, charts, session list, and text export.

## Commands

```bash
burner list [--agent claude|codex] [--json] [--project NAME] [--from YYYY-MM-DD] [--to YYYY-MM-DD]
burner receipt [session-id|title]     # one receipt HTML under ~/.burner/
burner report [--no-open]               # static report.html + receipt-*.html

burner tag <category> [--session ID] [--reason TEXT] [--task]
burner tag --clear [--session ID]
burner install | uninstall | status

burner pricing refresh
burner model train [--data FILE.jsonl] [--swe-chat] [--prior]
```

`burner tag` is what `/burner-tag` runs. After `npm i -g burner-cc`, hooks and the skill use the `burner` command on your PATH.

For Codex, tag in the report or run `burner tag <category> --session <id>`. Project defaults and the local intent classifier also work with Codex. `burner install` configures the Claude Code skill and hook.

## Categories

Burner classifies Claude Code and Codex sessions locally from the first run. Open **Settings → Categories** to customize the labels and descriptions. Include distinctive words or short phrases your team uses. For example, describe **Billing** with `refunds, failed payments, invoice disputes` and **Sales** with `customer demos, outbound prospects`.

Saving categories recomputes suggestions for historical sessions the next time the report loads. The category tooltip identifies automatic suggestions. Choosing a different category saves your correction. Use **Settings → Tagging → Use the local intent model and category descriptions** to turn automatic matching on or off.

Default ids: `coding` · `debugging` · `planning` · `research` · `writing` · `analysis` · `review` · `learning` · `other` (editable in Settings).

Resolution order:

1. Tag (`/burner-tag`, receipt picker, session-end model, or CLI)
2. Project default category
3. **Similar corrections** can override a repeated mistake as soon as you correct one example.
4. **The bundled intent model** uses word embeddings and tool activity for the starter categories. It combines predictions across the title and up to 12 prompts sampled throughout the session. Custom categories use names, description phrases and embedding similarity. The personal model adapts the starter class frequencies and fills gaps.
5. Sessions with insufficient evidence stay **untagged**. English prompts and descriptions work best.

The npm package includes a quantized copy of [Potion Base 8M](https://huggingface.co/minishlab/potion-base-8M) and a trained classifier. Inference runs offline in Node. See the [training and benchmark report](benchmark/README.md) for the data, evaluation and reproduction steps.

When a whole-session tag from the report, receipt, CLI, or Claude Code skill differs from a suggestion, Burner saves the predicted and chosen category IDs with a short list of words from the prompt and title in `~/.burner/tags.json`. It updates the personal model locally in the background. Automatic suggestions never train themselves. Changing a tag replaces that session’s example.

Keep the category ID when renaming a label. Changing a description retires corrections and model counts learned for the old meaning. Explicit tags keep their category while its ID exists. Adding categories makes them eligible immediately. The personal model checkbox controls both correction matching and learned predictions.

## Tagging levels (Settings)

| Level | Behavior |
|--------|----------|
| Off | Pauses automatic matching and removes Claude Code skill and hooks |
| Manual | Reports suggest categories automatically. Use `/burner-tag` in Claude Code to save a tag. |
| Session end | The Claude Code SessionEnd hook saves local classifications as tags. |

In Claude Code, typing `/burner-tag` lists one entry per category (`/burner-tag-coding`, `/burner-tag-debugging`, …) — pick one and the session is tagged by a shell command, with no model judgment. `/burner-tag <category>` works too, and plain `/burner-tag` lets Claude choose. The entries follow your categories; re-sync happens when you edit them in Settings.

Moving the tagging slider updates `~/.claude` automatically. Use **Train from my tags** in Settings for a local naive-Bayes model (`~/.burner/model/intent-nb.json`). Training is pure Node — no GPU or Python. Every tag you set is also learned immediately, and Settings shows a leave-one-out accuracy figure measured on your own tags (older features vs. the current ones). CLI `burner model train` does the same; `--prior` / `--swe-chat` are optional extras.

## What you were actually charged

Burner estimates dollars from tokens and public prices, which can differ from your invoice. In **Settings → Billing** enter the amount you were charged for a period (e.g. a month). Every dollar figure in that period — report, receipts, charts — is multiplied by one factor (billed ÷ calculated) so the total matches your invoice to the cent while every percentage and comparison between sessions stays the same. Token counts are never changed. Periods can't overlap; a session belongs to the period its last activity falls in.

## Tokens & pricing

- Claude Code uses the final chunk per `requestId` and rolls subagent usage into the parent. Codex uses per-response usage records or usage snapshots in older rollouts. Codex subagent rollouts appear as separate sessions.
- Totals include fresh input, cache writes, cache reads, and output. Codex cached input is included only once.
- Claude and OpenAI models used through Codex's OpenAI provider use available public prices. Custom providers can be priced in Settings.
- Codex costs estimate standard API token charges. Subscription billing is separate. In Settings ? Billing, enter actual amounts separately for Claude Code and Codex. Existing billing periods apply to Claude Code.

## Files

| Path | Purpose |
|------|---------|
| `~/.burner/config.yaml` | projects, categories, tagging, UI theme/range |
| `~/.burner/pricing.yaml` | your USD/1M overrides |
| `~/.burner/tags.json` | session tags |
| `~/.burner/assignments.json` | per-session project overrides |
| `~/.burner/model/intent-nb.json` | your trained intent model |
| `~/.claude/skills/burner-tag/` | global skill (`burner install`) |

`BURNER_HOME`, `CLAUDE_CONFIG_DIR`, and `CODEX_HOME` override `~/.burner`, `~/.claude`, and `~/.codex` respectively. Legacy `~/.ti-burner` data is migrated on first run.

*Not official Anthropic billing.*

## Support Burner

If Burner helps you, you can [buy me a coffee](https://buymeacoffee.com/shoryasethia).
