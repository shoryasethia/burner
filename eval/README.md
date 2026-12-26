# Burner intent evaluation

[![Latest published npm version](https://img.shields.io/npm/v/burner-cc.svg)](https://www.npmjs.com/package/burner-cc)
[![Total npm downloads](https://img.shields.io/npm/dt/burner-cc.svg)](https://www.npmjs.com/package/burner-cc)

Install with `npm install -g burner-cc`. [View burner-cc on npm](https://www.npmjs.com/package/burner-cc).

This evaluation adds 64 newly authored labeled one-turn requests, 12 ambiguous requests, and 48 derived conversations. Each conversation reuses a labeled first turn and adds a competing side request and an acknowledgment. The conversation results measure retention of the original goal under distractions. Do not pool them with the one-turn scores. The runner checks normalized prompts against the earlier benchmark and supervised training file for exact overlap. The fixtures and peer predictions were frozen before classifier development. Results have been used during development and serve as regression measurements.

## Reproduce

From the repository root, run:

```powershell
node eval/run.mjs
node eval/render.mjs
```

`results.json` includes scores, individual mapped outputs, a model hash and the peer commits. `peers.json` holds raw classifier outputs and the fixture hash. The renderer writes the standalone HTML to the OS temporary directory by default. Pass an explicit output path to override it.

## Publish the evaluation

Run `npm run build:eval` to update the tables and regenerate `docs/index.html`. Commit the generated page with the evaluation sources. In the GitHub repository's **Settings → Pages**, select **Deploy from a branch**, then **main** and **/docs**. After pushing, GitHub Pages serves the page at `https://shoryasethia.github.io/burner/`.

The page links to the latest published `burner-cc` version and sums npm download counts from the first publication date in disjoint ranges. The displayed date is the last UTC day reported by npm. The page streams the committed demo MP4 from GitHub.

To recollect peer predictions, follow the pinned checkout and dependency setup in [the previous benchmark](../benchmark/README.md). Append the path to this `eval` directory as the fifth argument to the collector.

## Comparison rules

- The four-way comparison covers coding, debugging and research, with eight authored requests per class. Feature development and refactoring map to coding. Exploration maps to research. Unmapped labels count as misses on labeled requests. The separate planning comparison excludes Claude Code Dashboard because its tested intent classifier lacks a planning label.
- Native inputs include invented tool traces where supported. Claude Code Dashboard takes prompt text. For the prompt-only table, all tools receive just the prompt. The tested interfaces are the pinned classifier functions, so results describe classifier output.
- For derived conversations, Burner classifies the entire session. Peers classify each turn. The adapter scores either the first turn or the plurality of mapped outputs across turns, with ties marked untagged. Unmapped labels share the `outside` bucket. First-turn results are a particularly relevant baseline because this fixture always defines the goal in the first turn.
- Accuracy divides exact matches by all cases, including abstentions. Macro F1 weights each expected class equally and penalizes false positives and false negatives. The JSON includes descriptive Wilson intervals for accuracy, which do not account for shared templates or justify population inference.
- The ambiguous slice deliberately expects abstention. Peer interfaces always return a category, so these counts document an output policy difference. The custom-category check exercises Burner only and uses one saved-format correction with a near-repeat and a definition change. It does not measure held-out semantic generalization.

## Results

| Slice | Burner | CodeBurn | Ledger | Claude Code Dashboard |
| --- | ---: | ---: | ---: | ---: |
| Shared intents, native inputs | 18/24 | 17/24 | 17/24 | 9/24 |
| Shared intents, prompts only | 13/24 | 5/24 | 5/24 | 9/24 |
| Shared intents plus planning | 25/32 | 22/32 | 22/32 | — |
| Shared multi-turn, peer plurality | 12/18 | 6/18 | 6/18 | 5/18 |
| Shared multi-turn, peer first turn | 12/18 | 13/18 | 13/18 | 6/18 |
| Correct abstentions | 12/12 | 0/12 | 0/12 | 0/12 |

Burner achieved macro F1 of 0.804 on native shared intents, compared with 0.621 for both CodeBurn and Ledger. Across all eight starter categories Burner scored 55/64. The new evaluation is synthetic, small per category and authored with knowledge of the task. Use its results as diagnostics. A real-session study with independently labeled sessions would be needed for a general accuracy claim.

The revised classifier uses 324 examples and scored 249/324 in four-fold validation. On 13 locally tagged historical sessions, it matched 2 labels with starter inference and 2 with leave-one-out personalization. The earlier model matched 5 with personalization. That local sample is small and the regression still needs investigation.
