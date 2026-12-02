# ChapterCoach — ROUND-4 judge review

Reviewed **2 December 2026**, local HEAD **`9ec0fcc`**. Followed `../../AGENTS.md` and `../../CLAUDE.md`. Read `BRIEF.md`, `SPEC.md`, `REVIEW.md`, `REVIEW2.md`, `CODEX_CHANGES.md`, the submission package, README, implementation, tests and later improvement notes. **`REVIEW3.md` was not found in this project, including docs or a code subfolder.** Reviews belonging to other hackathons were not substituted.

Only this report was added. No implementation changes, commits, pushes, deployments, dataset downloads or retraining were performed.

## Verdict: 71/100 — stronger engineering, still not first place

**I would not rank this first on the available evidence.** The account-free, local practice loop is credible; the explicit abstention, source inspection and evaluation honesty are better than a generic quiz generator. But I can still obtain confident approval of ordinary scientific mistakes, and Social Impact remains a proposed benefit without observed student use. A polished competitor with a smaller working product and real evidence of usefulness can beat this.

The winning identity should be **“practice from your own textbook, with inspectable answer checks and a clear next revision”**. Show one student correcting one misconception and getting a useful next action. Another model, dashboard or benchmark table is not the bottleneck. Actual competing entries were not reviewed; this is a criterion-based judgment, not a prediction of the final field.

## Current per-criterion scores

Weights rechecked on the [official overview](https://teens-in-ai.devpost.com/). Scores apply to the inspected local version; deployed UX and version parity remain unverified here.

| Official criterion | Weight | Round 2 /10 | Round 4 /10 | Judge's reasoning |
|---|---:|---:|---:|---|
| Best AI Use & Ethics | 25% | 7 | **7** | Core NLI interaction and reproducible baseline benefit are real; reciprocal checking still confidently accepts scientific substitutions. Honest limits help, but do not make wrong approval safe. |
| Social Impact | 25% | 6 | **6** | Relevant school problem, no account/key and local processing; no student trial, measured preparation-time benefit or evidence on modest devices. |
| Coding & Implementation | 20% | 7 | **8** | 77 passing tests, bounded inference, recovery, safer imports and reproducible evaluations; remaining scientific marking errors prevent a higher score. |
| User Experience & Accessibility | 15% | 7 | **8 provisional** | Instant sample, visible model loading, explicit ratings, keyboard controls and mobile styling are substantial improvements; native/physical-device behavior was not independently verified. |
| Creativity | 15% | 6 | **7** | Local source-backed assessment with safe fallback is a coherent distinction; broad cloze questions and simulated forecasts are less memorable than a demonstrated misconception repair. |
| **Weighted total** | **100%** | **66/100** | **71/100** | Engineering improved faster than evidence of learner value. |

`IMPROVEMENTS_2DEC.md` contains an internal mock score of 74. That is a developer-reported estimate, not an independent Round 3 or an organiser score.

## Verification and live-access limitations

- **Live URL could not be reached from this review environment.** Web fetch failed; shell DNS could not resolve the hostname; the browser connector required unavailable approval; computer-use browser access was unavailable. Playwright failed before assertions with macOS `bootstrap_check_in … Permission denied (1100)`. Local server binding failed with `EPERM`. **These failures do not prove the public site is down.** This review therefore relies on code, local tests and cached real-model execution.
- Dependencies already existed; installation was unnecessary. **`npm test`: 77/77 passed.** Instrumented coverage reproduced **88.46% lines, 84.99% branches, 87.38% functions**. This excludes native browser/layout verification and does not establish full UI or model-quality coverage.
- **Production build passed** using the existing Vite configuration, with build/cache output redirected to `/private/tmp`. The optional WebLLM chunk remains about 6.14 MB of minified JS; it is secondary to the main judge path.
- With remote model access disabled and no output-write flags, cached real-model reruns reproduced: **72-case source consistency: 0/24 contradictions accepted, 0/24 wrong answers accepted, 18/24 paraphrases accepted, 10/72 abstentions**; **56-case current challenge: 0/40 non-complete accepted, 15/16 complete accepted, 25/56 abstentions**. Both frozen-file SHA-256 checks passed. The ten exact Round-2 regressions passed.
- Separate diagnostics reproduced **0/8 incomplete, 4/7 full paraphrases and 0/1 valid concise answers accepted**; quantity diagnostic: **3/3 exact answers accepted, all ten changed-quantity cases self-check**. These are developer-authored diagnostics, not independent learner evidence.
- Additional in-memory real-model checks found the new failures below. No thresholds or benchmark files were changed. Node inference does not establish browser performance.
- The [public GitHub URL](https://github.com/Nishantbhavsar2009/chaptercoach) opened, but its rendered content was stale; it cannot establish current deployment parity. Inspected the existing mobile quick-start screenshot as historical visual evidence. The reported 21/21 live and 11/11 local browser runs in `IMPROVEMENTS_2DEC.md` were **not independently reproduced**.

## Earlier MUST FIX status

The earlier incomplete-fragment, contraction/alternative-fill, silent truncation, inference recovery, keyboard rating, destructive import preview, imported verification badge and combined-engine-statistics issues have meaningful fixes and regression coverage. The original Photosynthesis fragments now self-check; overflowing NLI pairs abstain rather than truncate; scheduling waits for a rating. The source-consistency/completeness distinction and offline limitations are much clearer. Do not reintroduce those bugs to make the demo look more decisive.

## MUST FIX — remaining or new

### 1. NEW, high: the neural checker confidently approves changed scientific meaning

**Directly reproduced with the cached real MiniLM and NLI models through `markAnswer()`.** Generate the default ten-question **Motion** sample with `chapterId: 'motion'`; question **`q1fkdosc`** is an explanation about force.

| Input | Text |
|---|---|
| Source | “The second law of motion says that the acceleration of an object depends on the net force acting on it and on its mass.” |
| Student answer | “The second law of motion says that the acceleration of an object depends on the net torque acting on it and on its mass.” |
| Actual result | **`correct`, score 1**; forward entailment **0.846**, reverse entailment **0.972**. |

Two additional direct explanation checks using bundled-source sentences also returned `correct`: **momentum = sum of mass and velocity** instead of their product (forward **0.979**, reverse **0.986**), and **sodium chlorite is common salt** instead of sodium chloride (forward **0.829**, reverse **0.983**). These latter checks used explanation question objects; they are not claims that the current ten-card sample generated those exact explanation cards.

`src/lib/assess.js:124` accepts sufficiently high reciprocal NLI support; `src/lib/marking.js:34` turns that into “Correct” and the normal successful-recall scheduling path. Reverse inference from the same model is not an independent correctness check. The quantity guard does not protect changed operators or scientific entities.

**Required outcome:** prevent these errors from earning unqualified correctness. Add separate regressions for changed entities, relationships and operators; use self-check for unsupported scientific/mathematical cases. Preserve valid paraphrases and the frozen evaluations; do not patch this by demanding literal focus words or tuning thresholds on these examples. Keep the claim bounded to a fallible source-support assistant. A judge can reproduce this through the normal Motion explanation path without adversarial wording.

### 2. NEW, high: spelling tolerance accepts different quantities and different chemicals

Direct calls to `markAnswer({ type: 'fill', answer }, response)` return **`correct`, score 1, “Accepted (small spelling slip)”** for all of these:

| Expected | Incorrect response accepted |
|---|---|
| `100 kg` | `200 kg` |
| `10 newtons` | `20 newtons` |
| `sodium chloride` | `sodium chlorate` |
| `acetic acid` | `lactic acid` |

`src/lib/marking.js:24` normalizes/stems both strings and allows one or two character edits based on total answer length. That is not sufficient to distinguish misspellings from different facts. The explanation quantity guard is never called for fill/short answers. **These are direct marker regressions for supported fill/short inputs, not all present in the bundled default cards.**

**Required outcome:** preserve number, unit and formula distinctions; do not auto-credit a different recognized scientific term as a typo. Use strict matching or self-check when spelling tolerance could change meaning. Apply the fix to both fill and short paths, while retaining genuinely harmless spelling variants. Extend the quantity-safety claim to these paths only after verification.

### 3. NEW, medium: “no download” is conditional, and release-status statements conflict

- The quick-start button says **“instant, no download”**, but `src/main.js:205` immediately preloads about **110 MB** when `connectionLooksUnmetered()` returns true. Its desktop `effectiveType === '4g'` heuristic does not establish that a connection is unmetered. Practice generation needs no model download; the overall click can still trigger one. Say **“Start instantly; AI checker downloads separately (~110 MB)”**, and make the download choice clear before automatic transfer. The existing transfer controls and Save-Data handling are useful; retain them.
- `README.md:7` and `SUBMISSION_PACKAGE.md:3` say the follow-up has not been pushed/deployed. `IMPROVEMENTS_2DEC.md:27` says it was deployed and live-tested; later submission prose repeats that run. Both cannot describe the same release status without dates/build identifiers. This is **conflicting documentation, not proof either deployment claim is false**. Reconcile the status against one identifiable published commit/build; date historical measurements and screenshots. Do not submit a write-up describing unverified live behavior.

### 4. Remaining submission gates — unresolved, not demonstrated violations

The [official rules](https://teens-in-ai.devpost.com/rules) require entrants aged **13+ and under 18 at entry**, core AI, a public repository, working demo and presentation materials. The [overview](https://teens-in-ai.devpost.com/) additionally specifies a **2–5 minute video**, team name, teams of **1–5**, and the separate prize-registration form. Published deadline: **15 February 2027, 23:45 PKT = 16 February 2027, 00:15 IST**.

The code makes a credible core-AI case through neural explanation checking; no mandatory sponsor integration was found. AI-assisted development is disclosed. **Owner eligibility, completed registrations/prize form, final team name, final video and final live build are still unverified here.** Complete and verify them before submission. Do not infer eligibility from the GitHub username, claim student adoption, or use simulated review history as impact evidence. No forms were submitted during this review.

## Five highest-impact improvements to WIN

Ordered by expected judging value; estimates are focused work for one developer, excluding waiting for participants. These are recommendations, not implemented changes.

| Priority | Improvement and concrete finish line | Why it moves the score | Effort |
|---|---|---|---|
| **1 — Product trust** | **Close the confident scientific-error paths above.** Reproduce the torque/force, product/sum, chemical-name and numerical-fill failures; make unsafe cases self-check. Get a teacher/peer to label a separate small set of unfamiliar science answers, including valid paraphrases; report false approvals, false rejections and abstentions separately. | Protects the core promise across AI/Ethics **25%** and Coding **20%**. Passing a synthetic negation demo while accepting an ordinary science mistake is not winning reliability. | **4–6 h** for a bounded safety pass and verification; independent labeling depends on availability. |
| **2 — Impact evidence** | **Run the existing 5–8 student pilot** in `docs/STUDENT_TRIAL.md`, using unfamiliar real textbook sections and a phone/laptop mix. Compare time to five usable practice questions with their usual method, record completion, disputed questions and actual misconception corrections. Report failures and sample size; collect consent and anonymize. | Social Impact is **25%** and has no observed evidence. Even a small honest usability result is more persuasive than another feature. This does not establish retention gains. | **3–5 h** preparation, sessions and reporting, plus participant scheduling. |
| **3 — Demo moment** | **Show a complete neural learning loop within the first minute.** Instant practice → explanation → a wrong scientific claim flagged or safely self-checked → cited correction → explicit recall rating → next review. Measure fresh/cached behavior on a real modest phone and laptop. State cold download time separately; show fallback if models are unavailable. | A three-minute judge must see useful AI in normal practice, not just a curated lab comparison or an instant rules-only MCQ. Gives UX, AI and Creativity one memorable story. | **2–4 h** device checks, rehearsal and recording; implementation time if failures surface is additional. |
| **4 — Question usefulness** | **Improve the question–answer contract for focused explanations.** Replace vague prompts such as “what does the chapter say about molecules?” with a clear task tied to the source: e.g. identify reactants/products. Ask only for the meaning actually required; a correct concise answer should not need every incidental source detail. Test on the same unfamiliar sections used in the pilot. | Current diagnostic confirms only **4/7** full paraphrases and **0/1** concise answers. Safe uncertainty is preferable to wrong approval, but frequent unnecessary self-check weakens the practical benefit. Generic noun blanks also waste the learner's time. | **3–5 h** for a narrow supported question type and paired verification; avoid a broad generator rewrite. |
| **5 — Write-up and proof** | **Tell one student story and publish one concise evidence panel.** Lead with the learner task, then actual pilot counts, local-processing boundary, observed startup costs and checker tradeoffs. Link the frozen benchmark and current diagnostic separately. Reconcile deployment status and record a tight 2:45–3:00 video; show real page OCR only if freshly verified. | Makes the stronger implementation legible. Today the package spends too much attention on development history, multiple benchmark generations and simulated forecasts before establishing student value. | **1–2 h** editing plus **1–2 h** recording; use only evidence actually collected. |

## Three-minute judge narrative

Suggested opening: **“ChapterCoach turns my English textbook section into practice. It checks my explanation against the source on my device, shows me what to compare, and schedules what I need to revisit.”**

| Time | Show and establish |
|---|---|
| **0:00–0:20** | A real school revision problem, instant sample and one source-linked question. Distinguish immediate rules-based practice from model loading. |
| **0:20–1:10** | A normal explanation, a meaningful mistake, source-backed feedback, a corrected explanation and an explicit recall rating. Show when that card returns. Fix the new failures before choosing this example. |
| **1:10–1:45** | One unfamiliar textbook section and actual observed student results, if available. If no trial ran, say so; show the working task without invented benefit numbers. |
| **1:45–2:15** | One simple comparison: on the 72 self-authored source-consistency cases, contradiction approvals fell from **14/24 to 0/24**, while **18/24** correct paraphrases were accepted. State that this does not validate all science answers or completeness. |
| **2:15–2:40** | Real device/download measurements, local processing and cancellation/self-check. No offline-reopening or universal phone-speed promise. |
| **2:40–3:00** | Revision outcome, live URL/repo and AI-use disclosure. Forecast only briefly, clearly labelled as a model; simulated history should not be the climax. |

**What would earn my first-place vote:** a dependable and inspectable correction in normal practice, evidence that real students can reach and use it on their own devices, and an honest account of where the checker fails. The instant sample now gets attention; the next work must justify trust and usefulness.
