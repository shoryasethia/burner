# Burner intent benchmark

Run `node benchmark/run.mjs` from the repository root. Add `--details` for individual predictions. The runner uses an isolated temporary Burner directory and the checked-in peer predictions. The SHA-256 check stops replay if a shared prompt, label, tool list or ordering changes.

## Intent classifier

Run `npm run benchmark -- --check` to check both peer comparisons and regression thresholds. The runner checks normalized prompt overlap against the supervised training set. The model uses a frozen 256-dimensional English embedding table and an L2-regularized multinomial logistic regression trained on 216 original synthetic examples. Each of eight intents and one abstention class has 24 examples. The inputs are the message vector, opening phrase vector, normalized tool indicators, question marker and bias. The WordPiece encoder uses lowercase, accent-stripped words and normalized mean pooling. The training script fits four interleaved validation folds, then refits on all examples for distribution.

The classifier alone got 156/216 (72.2%) in four-fold validation. The deployed system also uses category descriptions, starter phrases and confidence gates. The synthetic benchmark was visible during development, so treat it as a regression suite. It measures single requests and cannot establish general accuracy on long sessions. The scores used to gate predictions are uncalibrated.

Run `npm run train-intent` to rebuild `src/model/intent.json` from the bundled vectors and `scripts/intent-examples.txt`. The model includes the validation confusion matrix in label order. To reproduce the embedding conversion, place `model.safetensors` and `tokenizer.json` from the pinned revision and the MIT license in `.data/` with filenames prefixed by `potion-`. Run `node scripts/pack-embeddings.mjs` to verify their hashes and generate signed 8-bit vectors with a per-token float scale. [Model files](https://huggingface.co/minishlab/potion-base-8M/tree/bf8b056651a2c21b8d2565580b8569da283cab23) · [License](https://github.com/MinishLab/model2vec/blob/main/LICENSE)

Run `node benchmark/local.mjs` for an optional offline check against existing skill and manual tags using the starter taxonomy. It compares the starter model with leave-one-out personal training, excluding the current example and all correction pairs. It prints aggregate counts only.

## Shared benchmarks

These are synthetic one-turn requests, labeled by the requested outcome. Each request has one prompt, a list of observed tool names and no title. This makes a session comparable to a single classified turn. The set was authored with knowledge of the implementations and is a diagnostic benchmark. It provides no estimate of real-world accuracy across teams.

The common set contains ten coding, ten debugging and ten research requests. We group feature development and refactoring under coding, and exploration under research. Other outputs count as misses. CodeBurn and Ledger also support planning, including brainstorming, so the second comparison adds ten planning requests. Dashboard accepts only text and defaults to exploration. We also ran CodeBurn and Ledger with empty tool lists to isolate that advantage.

| Classifier | Correct on 30 | Abstentions | Macro F1 | Correct with planning |
| --- | ---: | ---: | ---: | ---: |
| Burner, previous baseline | 15 | 13 | 0.636 | 21/40 |
| Burner, bundled model | 26 | 2 | 0.910 | 36/40 |
| CodeBurn | 23 | 0 | 0.753 | 28/40 |
| Ledger | 24 | 0 | 0.798 | 29/40 |
| Claude Code Dashboard | 19 | 0 | 0.655 | — |
| CodeBurn, prompt only | 13 | 0 | 0.577 | — |
| Ledger, prompt only | 14 | 0 | 0.621 | — |

Accuracy counts abstentions as misses. Precision on attempts divides correct answers by all attempts. Macro F1 averages per-label F1 over the expected labels. The common set is a subset of the 80 requests. Across all eight starter intents, Burner improved from 45/80 to 74/80, with four wrong and two untagged.

## Corrections

The separate custom taxonomy assigns business ownership to Payments, Recruiting and Support. Twelve deliberately misleading examples train Burner through the same whole-session save function used by the skill. We wait for each deferred update before the next example. All four evaluations use the same definitions. The columns isolate the feedback index and trained model using the saved state from that run.

| Held-out group | Definitions | With correction pairs | With personal model | With both |
| --- | ---: | ---: | ---: | ---: |
| Minor wording changes | 0/12 | 12/12 | 0/12 | 12/12 |
| Substantial paraphrases | 0/12 | 3/12 | 3/12 | 6/12 |
| Unrelated requests | 6/6 | 6/6 | 6/6 | 6/6 |
| Expected abstentions | 6/6 | 6/6 | 6/6 | 6/6 |

Previously, the personal model displaced four correct assignments on unrelated requests. Clear definitions now take precedence over the personal fallback. A closely matching correction can override a repeated mistake, and semantic similarity can match paraphrases with little vocabulary overlap. The paraphrase group was added after the initial close-variant run to probe generalization. The peer comparison covers shared built-in intents only.

## Recollect peer predictions

Use Node 22.16, Python 3.13 and Git. The collector runs the upstream classifier functions and reads only the synthetic requests. Dashboard's intent function and rule list are loaded through Python's AST to avoid dashboard startup. Ledger loads its classifier module directly. CodeBurn runs from TypeScript with a resolution hook for local imports. The checked-out source revisions must match the pins in `collect.mjs`.

Use a fresh temporary directory for the following commands. Replace the final script path with the absolute path to this checkout's collector.

```sh
git clone https://github.com/getagentseal/codeburn.git codeburn
git -C codeburn checkout 2dac5e8a1f37cf90dcdb1bdacf9441045bc7b03b
git clone https://github.com/msurendra/claude-code-dashboard.git dashboard
git -C dashboard checkout a5e9e65ff1e81cd26afbae0f8670cb8d2529dd7c
git clone https://github.com/AnshRajput/claude-chats-and-analytics-viewer.git ledger
git -C ledger checkout 1a75e8ba0f219f9755648f343629e4cb757c182b
npm install --prefix deps --ignore-scripts strip-ansi@7.2.0
node --experimental-strip-types /path/to/burner/benchmark/collect.mjs codeburn dashboard ledger deps
```
