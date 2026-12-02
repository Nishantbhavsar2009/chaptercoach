# Codex changes — 2 December 2026

Implemented the remaining code/docs work from REVIEW.md and REVIEW2.md after inspecting the existing Round 2 fixes. The orchestrator pre-approved implementation; the plan is in [docs/CODEX_PLAN.md](docs/CODEX_PLAN.md). No commit, push, deployment, registration, submission or external message was performed.

## Changes, ordered by expected score gain per hour

1. **Keyboard ratings and scheduling correctness (UX / Coding).** Native Enter/Space on a focused rating button no longer also invokes global Good. Uncertain answers require an explicit self-rating. Duplicate/invalid commits are guarded. Session summaries distinguish learner recall from the model's verdict and label self-rated outcomes.
2. **First-run and runtime recovery (AI Ethics / UX / Coding).** Show ~23 MB embedding and ~87 MB NLI downloads before starting. Load the assessors concurrently and share pending loads. Add practice/lab cancellation, neural-check retry, and generation's reduced-assistance control. Bound model loading, embedding inference, assessment and source retrieval. Timeout/abort utilities release timers/listeners; late results cannot replace cancelled feedback. Cancelling stops waiting; underlying model transfers/WASM work may continue. Scheduling still waits for the learner's rating. The optional WebLLM writer remains experimental.
3. **Question-conditioned semantic coverage (AI Ethics / Coding).** Replace the literal-focus grading gate with reciprocal NLI: source → answer support and answer → required source meaning for focused explanations. A valid paraphrase may omit the focus spelling; merely mentioning it is insufficient. Malformed/nonfinite model probabilities abstain. This is deliberately conservative and can abstain on a valid concise answer.
4. **Quantity safety (AI Ethics).** The separate numeric/unit diagnostic exposed confident rejection of mathematically equivalent unit conversions. Changed, omitted or newly introduced digit-number/common-unit mentions now require self-check before NLI can accept or reject. Decimal notation is normalized; chemical subscripts such as CO2/H2O are excluded. This is a limited safety policy, not arithmetic or dimensional verification. Matching quantities still do not establish correct entity/value relationships.
5. **Import safety and accurate previews (Coding / Trust).** Reject reserved prototype/empty IDs; deduplicate final stored question IDs globally and chapter IDs, including truncation collisions. Count all raw input records in previews, including omissions due to caps and invalid/duplicate chapters. Invalid imports preserve existing progress. Existing confirmation, answer/index validation and imported-source warnings remain.
6. **Trust and evidence (UX / Ethics).** Put tables in labelled, focusable horizontal-scroll regions. Separate the current diagnostic from the preserved historical challenge table. Narrow README, submission, spec and UI claims to supported English factual sections; identify historical timings, local-only changes, incomplete browser/phone verification and lack of reliable offline reopening. Remove unverified owner-birthday/eligibility assumptions. Update the demo script to show normal practice → self-check → explicit rating → next review, alongside the lab example.

## Verification results

| Check | Result |
|---|---|
| Baseline `npm test` before this work | **28/28 passed** |
| Final `npm test` | **76/76 passed**, 0 failed/skipped |
| Actual-entrypoint Node UI lifecycle integration subset | **24/24 passed**; real main/store/generator/marking/scheduler, small DOM harness and mocked model providers |
| `npm run test:coverage` | **76/76 passed**; instrumented source modules: **88.46% lines, 84.99% branches, 87.38% functions** |
| `npm run build` | **Passed**; existing optional WebLLM chunk warning remains (~6.14 MB JS) |
| Cached real-model `scripts/regress-review2.mjs` | **10/10 passed**; valid concise/paraphrase abstentions are explicit expectations, thresholds unchanged |
| Frozen held-out source-consistency evaluation, no `--write` | **0/24 contradictions accepted, 0/24 wrong accepted, 18/24 paraphrases accepted, 10/72 abstentions**; unchanged |
| Frozen 56-case challenge, current code, no `--write` | **0/40 non-complete accepted, 15/16 complete accepted, 25/56 abstentions** |
| Separate new completeness diagnostic (16 cases) | **0/8 incomplete accepted, 4/7 full paraphrases accepted, 0/1 valid concise accepted**; all other cases self-check |
| Separate new quantity diagnostic (13 cases) | **3/3 exact complete answers accepted; all 10 changed-quantity cases self-check**, including 2 valid unit conversions |
| Frozen heldout/challenge SHA-256 checks | **Both passed** |
| Git diff of original dev/heldout/challenge sets, hashes and historical eval outputs | **No changes** |
| `git diff --check`; browser-script syntax check | **Passed** |
| `npm run test:browser` | **Blocked before any browser assertions**: Chromium fails macOS `bootstrap_check_in … Permission denied (1100)`; exit 1. Not a passing browser run. |

Coverage applies to the instrumented source modules listed by Node. The VM-executed UI, OCR and real WebGPU/model downloads are not established as covered by those percentages. The UI harness exercises actual application control flow but cannot establish native browser behavior, CSS layout, accessibility or device speed. The opt-in Playwright script supplies 11 real-browser workflow checks for those applicable paths and blocks remote models; it does not measure successful neural inference.

Tests were added before fixes. Failing cases demonstrated the literal-focus/completeness gap, timeout/overflow handling, native-key conflict, import omissions/reserved IDs/collisions and unit-conversion messaging before the corresponding implementations passed. No thresholds were tuned on the new diagnostics or frozen sets.

## Evaluation integrity and limits

- Never edited `benchmark/dev.json`, `benchmark/heldout.json`, `benchmark/challenge.json`, their existing hashes, or the historical source/challenge result files.
- New cases are separate: `benchmark/completeness-regressions.json` and `benchmark/numeric-unit-regressions.json`. They were authored during this fix and are diagnostic regressions, **not independently labelled or newly frozen held-out evidence**. Their results live in separate new JSON files.
- The historical challenge result remains 16/16 complete with 24/56 self-checks. Current code is stricter: 15/16 and 25/56. UI, README and submission label this distinction.
- Full per-class counts, abstentions, tradeoffs and reproduction commands: [completeness report](docs/COMPLETENESS_RESULTS.md), [quantity report](docs/NUMERIC_UNIT_RESULTS.md).
- Official [overview](https://teens-in-ai.devpost.com/) and [rules](https://teens-in-ai.devpost.com/rules) were rechecked read-only. Eligibility still needs the owner's direct age confirmation. No terms were accepted.

## Files and reproduction

Core changes: `src/lib/{async,assess,embed,nli,marking,store}.js`, `src/main.js`, `src/style.css`. Tests: new async/completeness/UI suites and harness, extended marking/store tests. Added separate diagnostic cases/results/runners and `scripts/workflow-e2e.mjs`. Updated package scripts, README, submission package, brief/spec and project notes.

```sh
npm test
npm run test:coverage
npm run build
node scripts/completeness-eval.mjs
node scripts/numeric-unit-eval.mjs
shasum -a 256 -c benchmark/heldout.sha256 benchmark/challenge.sha256
```

The two new diagnostic runners require already-cached models, disable remote access and fail rather than download missing assets. They do not write results unless explicitly passed `--write`, which writes only their separate new results files.

For the final browser check, start `npm run preview -- --port 4173` in one terminal after building; run `BASE_URL=http://localhost:4173 npm run test:browser` in another. The existing `scripts/e2e.mjs` remains the successful-real-model/OCR smoke journey and downloads models; direct its screenshot output to a separate temporary directory to preserve historical screenshots.

## Skipped / owner actions and why

| Item | Why / next action |
|---|---|
| Consent-based 5–8 student trial and independent labels | Requires real participants and consent. Existing [protocol](docs/STUDENT_TRIAL.md) and local dispute logging are ready. No students, completion times, testimonials or learning gains were invented. |
| Physical laptop/modest-phone cold/cached timing, real-page OCR, WebGPU and accessibility check | Needs actual devices and fresh/cached browser profiles. Record device/browser, connection, download sizes, sample → explanation → verdict → rating → next review elapsed time, cancellations/fallback, and Trust scrolling. Leave measurements blank until observed. |
| Browser workflow execution here | Environment blocks Chromium launch; Node integration and real-model checks do not substitute for native/visual verification. Run the provided script outside this sandbox. |
| Three-minute final live journey and fresh screenshots | Follow-up was deliberately not deployed; current public demo was not treated as proof of these local changes. Owner/orchestrator must separately authorize publication and verify the deployed build. |
| Demo video, real textbook-page photo, upload | Requires the owner; updated script/shot list is in SUBMISSION_PACKAGE.md. Existing synthetic OCR screenshot is not a real-page test. |
| Age/eligibility, team name, registration, prize form, Devpost entry and final Submit | Personal details and external submission actions belong to the owner. No guessed birthday/team identity or forms submitted. |
| Commit, push or deploy | Explicitly prohibited by this task; none performed. |
| Parent sprint STATUS.md | Outside the permitted writable project root; project-local NOTES.md links to this handoff instead. |

## Next recommended step

Run the focused browser script and normal three-minute journey on a physical laptop and modest phone, then the consent-based student pilot. These provide the remaining UX/Impact evidence; another model or dashboard does not fill that gap.
