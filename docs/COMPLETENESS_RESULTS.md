# Earlier question-completeness follow-up

**Historical pre-Round-4 report.** These results and saved JSON are preserved. The current scientific guard and task contracts are reported separately in [ROUND4_RESULTS.md](ROUND4_RESULTS.md). References to “current” below describe the earlier implementation measured here.

Measured locally on 2 December 2026 using cached q8 MiniLM and NLI models in Node WASM/CPU, with remote model access disabled. No model files were downloaded. These are inference checks, not browser startup, phone performance or student outcomes. No thresholds were changed.

The explanation checker now requires both source → answer support and, when a question has a focus, answer → required source meaning support. The latter uses a complete focus-containing source sentence/semicolon clause, or the whole reference when a narrower unit cannot be selected. Learner answers do **not** need to repeat the literal focus. Uncertain completeness returns self-check. Invalid/nonfinite model probabilities, inference errors, overflow, timeout and cancellation cannot award correctness.

This is deliberately conservative. Requiring the complete reference meaning can withhold credit for a valid concise answer about one part of a list. The learner can inspect the source and explicitly rate their recall. This is not a validated completeness grader.

## Separate new diagnostic set

[`benchmark/completeness-regressions.json`](../benchmark/completeness-regressions.json) contains 16 developer-authored cases added during this fix. It is a diagnostic regression set, **not independent held-out evidence**. It includes true fragments that contain the focus, full paraphrases without literal focus wording, and one concise targeted answer. Existing frozen sets and their recorded outputs were not edited.

Run `node scripts/completeness-eval.mjs --rows` using already-cached models. `--write` writes only the new [`src/data/completeness-results.json`](../src/data/completeness-results.json).

| Cases | Source-consistency only | Previous literal-focus gate | Current reciprocal completeness |
|---|---:|---:|---:|
| Incomplete fragments accepted (8) | 6/8 | 3/8 | **0/8** |
| Complete full paraphrases accepted (7) | 5/7 | 3/7 | **4/7** |
| Valid concise targeted answer accepted (1) | 1/1 | 1/1 | **0/1** |

All eight incomplete fragments and all four complete/concise answers that were not accepted by the current checker returned self-check, rather than an incorrect-answer verdict. A complete paraphrase without “condensation” was accepted: “Cooling turns water in its gaseous state back into small liquid drops.” Other valid paraphrases still abstained; the reciprocal check reduces false acceptance at the cost of additional abstention.

## Frozen source-consistency benchmark

The existing 72-case held-out source-consistency evaluation was rerun without `--write`; its SHA-256 check passed. Results remain **0/24 contradictions accepted, 0/24 wrong answers accepted, 18/24 correct paraphrases accepted, 10/72 abstentions**. This evaluation has no question focus and therefore still measures source consistency only.

## Existing frozen challenge set, current code

The existing 56-case challenge was also rerun without `--write`; its SHA-256 check passed. Current code accepted **0/40 non-complete answers and 15/16 complete answers**, with **25/56 self-check abstentions**. The existing checked-in historical challenge result reports the previous literal-focus gate (16/16 complete, 24/56 abstentions); it was preserved and should not be presented as a result of the reciprocal checker. The evaluation script now labels the current implementation explicitly. Counts stayed unchanged after the quantity safety policy.

## Deterministic regression tests

`node --test tests/assessment-completeness.test.js`: **14/14 passed**, including the later quantity safety cases. Before completeness implementation, the first seven tests produced **2 passes and 5 failures**. They verify directional completeness, literal-focus-free paraphrases, source-clause selection, unchanged one-way source-consistency behavior, contradiction precedence, malformed/nonfinite probabilities, reciprocal errors/overflow, bounded pending calls, cancellation and lexical source-retrieval fallback. Mock outcomes establish control flow, while the separate real-model run above establishes only the stated diagnostic outcomes.
