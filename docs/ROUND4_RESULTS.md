# Round-4 local results — 2 December 2026

These changes are local, based on `9ec0fcc`. No deployment, commit, push, registration or submission occurred. The models are still fallible. No student trial, independent labeling, learning benefit or physical-device measurement is claimed.

## What changed and why

- Explanation marking has an **abstention-only safety boundary** independent of NLI confidence: quantities, SI-symbol case, detected formulas, selected scientific entity/operator families, simple symbolic expressions, direct/inverse proportional relationships and a single substantive substitution within copied context. NLI thresholds remain unchanged. This does not demand literal focus words and does not award credit by word overlap.
- Fill and short answers use strict matching and explicit harmless variants (such as colour/color and a small known spelling correction). Arbitrary close spellings require inspection rather than automatic credit. Digits, units, element/formula case, factorials and mathematical punctuation are retained before matching.
- Unknown unit suffixes are retained conservatively. A following prose word can cause an unnecessary self-check; the parser does not establish dimensions or arithmetic equivalence.
- Quick start never infers consent to a model transfer from Wi-Fi, Ethernet or a fast desktop connection. The status panel and explanation controls disclose ~110 MB before use. Self-check without download is explicit; cancellation/retry remain available.
- A normal Motion explanation is reachable immediately. A changed force→torque answer requires source inspection; **Revise explanation** lets a learner correct it before rating. The source-assisted rating is capped, and the next-review interval is displayed immediately. No rating means no scheduled review.
- Dependence and energy-conversion prompts ask for the actual relationship. Definition prompts keep relative clauses and necessary conditions. A substantial clause before a semicolon can be a narrower task only when the prompt explicitly asks for **only the first source claim**; it no longer claims to assess a complete definition. The full citation remains visible, along with the precise requested meaning after answering. Existing saved/imported cards retain their original contracts.

## Real-model evidence

Cached q8 MiniLM and DeBERTa NLI in Node CPU, remote models disabled. Frozen SHA-256 checks passed. No frozen dataset, hash, model threshold or historical result file was edited. Reports are separate:

- [`round4-results.json`](../src/data/round4-results.json): developer diagnostic with per-case source/response/verdict.
- [`round4-evaluations.json`](../src/data/round4-evaluations.json): fresh current-code outputs on unchanged frozen sets.

| Set | False approvals | Valid answers accepted | Self-check / other errors |
|---|---:|---:|---|
| 30-case developer diagnostic | **0/24 unsafe** | **4/5 full paraphrases/corrections; 1/1 targeted concise clause** | All 24 unsafe cases self-check; one valid CO2/H2O paraphrase falsely rejected, zero valid abstentions |
| Frozen 72-case source consistency | **0/24 contradictions; 0/24 wrong/off-topic** | **17/24 paraphrases** | **12/72 abstentions**, including 7 valid paraphrases |
| Frozen 56-case challenge | **0/40 non-complete** | **15/16 complete** | **26/56 abstentions**, including one complete answer |

The 30 cases include a generated Motion card, changed operators, chemicals, numbers, units and formulas. They are **developer-authored regressions**, not independent labels or evidence of unseen scientific accuracy. Mock-based unit tests separately protect standalone unit/element case, unknown prefixes, factorial punctuation and variable order; those are control-flow evidence, not real-model scientific accuracy measurements.

**Tradeoff:** the earlier checker accepted 18/24 source-consistency paraphrases and abstained on 10/72. Safety now accepts 17/24 and abstains on 12/72. The challenge previously abstained on 25/56, now 26/56, with the same 15/16 complete acceptance. These changes were reported rather than tuned away on the frozen sets. The extra diagnostic also exposes a false rejection of a valid formula paraphrase. When a verdict looks wrong, inspect the source, revise, or save a local dispute.

The concise result is a single deliberately scoped source-clause question. It does **not** establish that all concise science answers or all definitions are handled well. Generic full-sentence restatement remains the fallback. Independent unfamiliar textbook labels and student usability still matter more than adding another synthetic set.

## Reproduce without changing historical reports

```sh
npm test
npm run test:coverage
npm run build
node scripts/science-safety-eval.mjs           # cached models only, no output writes
node scripts/assess-eval.mjs heldout          # checks frozen hash; omit --write
node scripts/challenge-eval.mjs               # checks frozen hash; omit --write
node scripts/regress-review2.mjs
```

For strict cached-only frozen evaluations, set `env.allowRemoteModels = false; env.allowLocalModels = true` from `@huggingface/transformers` before dynamically importing the evaluator; these scripts otherwise allow initial model loading. Only the new science diagnostic's optional `--write` produces its separate Round-4 report. Do not use the npm assessment shortcuts to reproduce historical reports: they include output-write flags.

`npm test` covers the actual app entrypoint through a Node DOM harness with mocked model providers. This verifies lifecycle/scheduling, not native layout or phone performance. A native Playwright run was attempted but Chromium failed before assertions with macOS `bootstrap_check_in … Permission denied (1100)`; the local server also failed to bind (`EPERM`). These environment failures do not establish a site outage. Rerun the browser workflows in an environment that permits Chromium and local server binding.

## Limits and remaining owner work

The vocabulary and expression parser are bounded. Unfamiliar entities, assignments of values to roles, complex chemistry/math and wider rewordings can escape the guard or unnecessarily abstain. Unknown close spellings may need manual confirmation. NLI models can still confidently reject or approve incorrect interpretations; reciprocal inference is not independent verification. There is no general science, arithmetic or completeness guarantee.

See [release status](RELEASE_STATUS.md), [student protocol](STUDENT_TRIAL.md) and the owner checklist in [SUBMISSION_PACKAGE.md](../SUBMISSION_PACKAGE.md) for final published build identity, physical-device timings, independent labels, student sessions, actual impact counts, video, eligibility and registration/submission gates. These remain unverified; no human work was fabricated.
