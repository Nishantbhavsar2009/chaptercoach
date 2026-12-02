# Codex changes — Round 4, 2 December 2026

Local pass based on `9ec0fcc`. Read parent CLAUDE.md/AGENTS.md, REVIEW.md, REVIEW2.md, REVIEW4.md, NOTES.md, SPEC/BRIEF and existing implementation/evidence. REVIEW3.md is absent. The current task explicitly pre-approved implementation; the short plan is [docs/ROUND4_PLAN.md](docs/ROUND4_PLAN.md).

No commit, push, deployment, paid action, registration, submission, external message or credential change occurred. Existing untracked REVIEW4.md was preserved. No frozen benchmark, benchmark hash, historical result JSON or screenshot was edited.

## Changes and remaining MUST FIX status

1. **Scientific substitutions (REVIEW4 #1): implemented a conservative safety boundary.** `src/lib/science-safety.js` detects selected entity/operator families, formula and SI-symbol changes, proportional relationships, simple symbolic expressions and a single substantive replacement within copied context. Unsafe changes self-check even under confidently supporting NLI. No literal-focus requirement or model-threshold change. The default generated Motion explanation's force→torque case is covered through the real generation/marking path. Momentum product→sum, chemical substitutions and related formula/relationship cases have separate regressions.
2. **Fill/short spelling (REVIEW4 #2): implemented strict matching with explicit harmless variants.** Removed arbitrary edit-distance credit. Numbers, units, chemical/element case, symbols and factorial punctuation survive normalization. Unknown close spellings self-check. Pa/pA, He/he, CO/Co, CO2/Co2, daPa/dapa, unknown nF/pF, changed quantities and different chemicals cannot earn automatic credit in regressions. Explicit variants such as colour/color and the previously supported carbon-dioxde slip remain accepted.
3. **Download disclosure (REVIEW4 #3): implemented explicit choice.** Removed connection-based background preloading from quick start. Wi-Fi, Ethernet, fast desktop and Save-Data tests all verify zero model loads until a choice. Buttons/text disclose a separate ~110 MB checker transfer. Explanation practice has **Self-check without download**, alongside existing load/check, cancel and retry controls.
4. **Release documentation (REVIEW4 #3): reconciled history, left unknown facts unknown.** README, submission draft and historical improvement notes now distinguish the local Round-4 workspace from earlier reported publication. [docs/RELEASE_STATUS.md](docs/RELEASE_STATUS.md) identifies historical source commits/dates and marks old screenshots/timings as historical. The exact published commit/deployment ID remains unknown: a read-only public fetch failed, and no reliable deployment metadata was available. This is an outstanding owner verification gate, not proof the demo is down and not a claimed completed live check.
5. **Submission gates (REVIEW4 #4): documented, not performed.** Eligibility, registrations/prize form, final team identity, public-build parity and video remain owner work. No claim of verified eligibility, adoption or live parity was added.

Earlier MUST FIX behavior remains protected: overflow abstention, incomplete-fragment checks, contractions/alternatives/hedges, inference failure/cancellation, import validation/trust labels, explicit keyboard ratings and engine counts. The exact ten Round-2 real-model regressions pass.

## Improvements to win — implemented code/docs portions

- **1, product trust:** above safety work, confidently supporting mock regressions and a separate cached-real-model diagnostic. Independent unfamiliar science labels are still missing. Scientific guards are bounded and do not validate science or math in general.
- **2, impact evidence preparation:** extended `docs/STUDENT_TRIAL.md` with a usual-method comparison, five-usable-question endpoint, counterbalanced sections/order, cold/cached measures, unfinished-attempt reporting, independent answer labels and assisted-correction evidence. Added a header-only `docs/STUDENT_TRIAL_RECORD.csv`. No sessions/results were invented.
- **3, demonstration loop:** **Try a Motion explanation (instant practice)** opens a normal generated explanation. **Revise explanation** lets a learner inspect the citation, correct the answer and explicitly rate recall before scheduling. Source-assisted ratings are capped. The next-review interval is displayed immediately while practice continues; completing all ten cards is unnecessary to see the outcome. A no-download route works when models are unavailable.
- **4, question usefulness:** source-derived dependence, conversion and definition prompts replace vague asked-about-term wording. Required answer text is an intact source clause. Relative clauses/conditions are preserved. Narrow semicolon tasks explicitly ask only for the first claim, not a complete definition. Precise requested meaning appears alongside the full citation after answering. Generated answer offsets and export/import contracts have tests. No broad generator rewrite or new dependency.
- **5, write-up/proof:** README and Trust start with a concise current evidence panel, separately report false approvals, false rejections and abstentions, and preserve historical tables with labels. Submission package leads with a real reproducible task and a 2:55 recording script, not a fabricated learner story. AI-assistance disclosure no longer claims unverified final human review.

## Verification results

| Check | Result |
|---|---|
| `npm test` | **114/114 passed**, final full suite |
| `npm run test:coverage` | **114/114 passed**; **89.39% lines, 88.18% branches, 90.83% functions**, instrumented source modules; not complete native UI/model coverage |
| `npm run build` | **Passed**; existing optional WebLLM chunk warning (~6.14 MB minified) remains |
| `node --check scripts/workflow-e2e.mjs` | Passed |
| `git diff --check` | Passed |
| Frozen-file and historical-output preservation | Git comparison clean for all `benchmark/` files and historical assessment/challenge/completeness/numeric/span result JSONs; both evaluator SHA-256 checks passed |
| Cached real-model `scripts/regress-review2.mjs` | **10/10 passed**, remote model access disabled |
| Cached real-model `scripts/science-safety-eval.mjs --write` | **30 cases**: **0/24 unsafe approved**, all 24 self-check; **4/5 valid full answers/corrections accepted**, one falsely rejected; **1/1 targeted concise answer accepted**. Writes only the new Round-4 report |
| Current code, unchanged 72-case frozen source-consistency set | **0/24 contradictions**, **0/24 wrong/off-topic approved**; **17/24 paraphrases accepted**, **12/72 self-checks** |
| Current code, unchanged 56-case frozen challenge | **0/40 non-complete approved**, **15/16 complete accepted**, **26/56 self-checks** |
| Native browser workflow attempt | **Blocked before assertions:** Chromium macOS `bootstrap_check_in … Permission denied (1100)`; local Vite server also failed to bind with `EPERM`. No native browser/phone success claim |

New tests were run failing before the corresponding implementation. The final 34 Node UI integration cases execute the app entrypoint with mocked providers; they cover explicit transfer choice, correction→rating→schedule, no-download self-check, immediate next review, precise task meaning, historical/current evidence and existing lifecycle/import/keyboard paths. Mocked high entailment specifically verifies that safety rules cannot be overridden by model confidence. Real-model results above establish only their stated small diagnostic scope.

See [docs/ROUND4_RESULTS.md](docs/ROUND4_RESULTS.md) and the separate `src/data/round4-results.json` / `round4-evaluations.json` for reproduction and recorded evidence. Frozen evaluators were run without output-write flags and with remote models disabled.

### Measured tradeoffs and risks

- Source-consistency paraphrase acceptance decreased from the earlier **18/24 to 17/24**; abstentions increased **10/72→12/72**. Challenge acceptance remains **15/16**, abstentions **25/56→26/56**. These costs are shown rather than tuned away using the frozen sets.
- One valid CO2/H2O paraphrase in the new diagnostic is **falsely rejected by NLI**. The app remains a fallible source-support assistant. Reciprocal NLI is not independent verification, and matching symbols/quantities does not establish correct assignment of roles.
- Unknown unit suffixes or unfamiliar paraphrases can cause unnecessary self-check. The vocabulary/expression parser is intentionally limited; it is not general chemical, algebraic or dimensional reasoning.
- Existing saved/imported cards retain their old question contracts until explicitly regenerated. No migration or stored-progress rewrite was performed.
- Cancellation stops waiting/ignores late results; underlying model transfers or WASM work may continue. Browser cache reuse and offline reopening are not guaranteed.

## Skipped / still required, with reasons

- **Teacher/peer labels of unfamiliar science answers:** independent humans are needed; self-authored diagnostics are not a substitute.
- **5–8 student pilot, usable-question timing comparison, observed misconception corrections:** requires actual participants/consent and independent labels. Protocol/worksheet prepared; no outcomes claimed.
- **Real modest phone/laptop cold and cached timing, real-device layout/accessibility, actual textbook-page OCR:** requires devices and fresh observation. Native browser runs are additionally blocked here; updated browser workflow is ready to rerun in an allowed environment.
- **Video/rehearsal and genuine student story:** owner recording/observed evidence required. Only a bounded 2:55 script and reproducible task were drafted.
- **Final published commit/deployment identity and live verification:** unavailable here and publishing was prohibited. Historical source IDs are recorded; exact deployed identity remains unverified.
- **Eligibility, team name, registrations/prize form and final submission:** owner-only actions; never performed or inferred from usernames.
- **Parent STATUS.md:** outside the writable project root; this project's NOTES.md checkpoint and this report provide the handoff.

Next recommended step: the owner should review these local changes, gather independent labels/student/device evidence, then separately authorize publication and verify one identifiable final build before recording/submitting.
