# ChapterCoach — Teens in AI re-review

Reviewed **1 December 2026**, local HEAD `c50d264`, against the previous review of `04084bb` in `REVIEW.md` (**55/100**). Only `REVIEW2.md` was added. No implementation changes, commits, pushes, dataset downloads or training were performed.

## Verdict and updated scores

**66/100, up 11 points. A materially stronger entry, but still not a likely podium finish.** The new NLI assessment is a genuine default learning interaction with reproducible improvement over the old marker. I would now regard the inspected implementation as making a credible case for the core-AI requirement, rather than the previous borderline case. However, it still awards successful recall to incomplete answers, misses common negated fill answers, and can approve an answer whose false ending was truncated. The benchmark is useful evidence of source consistency, not yet evidence of reliable question answering. Social impact remains a proposed benefit without observed student evidence. Live deployment behavior is unverified in this review.

Weights were rechecked against the [official overview](https://teens-in-ai.devpost.com/). Scores are reviewer judgments; UX remains provisional.

| Official criterion | Weight | Previous /10 | Now /10 | Change | Reason |
|---|---:|---:|---:|---:|---|
| Best AI Use & Ethics | 25% | 4 | **7** | +3 | Real NLI in explanation practice, reproducible baseline comparison, abstention and candid limitations; incomplete-answer acceptance and truncation still undermine trustworthy grading. |
| Social Impact | 25% | 6 | **6** | — | Relevant student need, no account/API key and local processing; no student trial, measured workload reduction or learning outcome evidence. |
| Coding & Implementation | 20% | 6 | **7** | +1 | Build and 19 tests pass; import reference and short-answer fixes are real. Assessment failure handling, import safety and integration coverage remain incomplete. |
| User Experience & Accessibility | 15% | 7 | **7** | — | Clear source feedback, separate assessment-mode label and useful comparison lab; large first-use download, keyboard rating bug and unverified live/mobile behavior cap confidence. |
| Creativity | 15% | 5 | **6** | +1 | Source-linked practice with local contradiction checking is more distinctive than the earlier quiz generator; the learning experience still needs to demonstrate an advantage with actual students. |
| **Weighted total** | **100%** | **55/100** | **66/100** | **+11** | Core AI and engineering improved; impact evidence has not. |

## Verification and limits

- Read `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, `SPEC.md`, the previous review, README, submission package, relevant source, tests, benchmark and scripts.
- **19/19 unit tests passed** with `npm test` (previously 13). Existing dependencies were present; installation was unnecessary.
- **Production build passed using the project's Vite configuration**, with output redirected to `/private/tmp/chaptercoach-review2-configured-build`. The optional WebLLM chunk still triggers a size warning (~6.14 MB JS).
- Re-ran **both dev and held-out assessment evaluations using already-cached real MiniLM and NLI models**, with network fetch disabled and no `--write`. All published held-out accuracy counts reproduced: new checker accepted **0/24 contradictions, 0/24 wrong answers and 18/24 correct paraphrases**, abstaining on **10/72**. Median check time was 14 ms in this Node run; p95 was 33 ms. These are warm inference timings, not browser startup measurements.
- Confirmed the current held-out file equals the version in commit `b80d906` and matches its checked-in SHA-256. Git ordering supports that the benchmark was committed before the assessment implementation. It cannot independently prove nobody inspected the cases while developing; there is no evidence here of misconduct.
- Re-ran question generation/evaluation from an in-memory copy with its file-write removed. Reproduced **39/40 neural candidates accepted, 30/30 clean questions accepted and 126/126 corruptions rejected**. The corruption total changed from the previous 138 because there are now 12 explanation questions among the 30 shown; answer-replacement controls cover the other 18. Do not compare these totals as an accuracy improvement.
- Direct function checks with real cached models reproduced the new grading failures below and confirmed the earlier explicit inertia contradiction is now rejected. Deterministic checks confirmed import behavior, short answers, fill failures and the negated-stem guard. Inference failure was tested by injecting a throwing classifier, not by claiming an observed production crash.
- Inspected the refreshed checked-in lab screenshot. It shows the intended contradiction comparison, but is **existing evidence**, not a fresh live capture.
- The [public repository](https://github.com/Nishantbhavsar2009/chaptercoach) is accessible. Its raw [NLI source](https://raw.githubusercontent.com/Nishantbhavsar2009/chaptercoach/master/src/lib/nli.js) and [README](https://raw.githubusercontent.com/Nishantbhavsar2009/chaptercoach/master/README.md) expose the new work. The GitHub overview fetch returned older content, so that cached rendering was not treated as evidence that fixes were missing.
- **Live interaction remains blocked by the review environment.** Web fetch could not open [the demo](https://chaptercoach.vercel.app); shell DNS failed; the browser connector required unavailable approval; computer use was denied. Playwright failed at Chromium launch with macOS `bootstrap_check_in … Permission denied`. Local Vite binding failed with `EPERM`. None of this proves the demo is down. `NOTES.md` reports 16/16 live checks and ~10.7 s cold NLI startup; those are developer-reported results, not independently reproduced here. Real photo OCR, phone performance, WebGPU and the three-minute live journey remain unverified.

## Which previous MUST FIX items are truly fixed?

| Previous item | Status | Evidence and qualification |
|---|---|---|
| 1. Core-AI evidence gap | **Substantially fixed in inspected code** | `submitAnswer()` loads assessors for default explanation questions (`src/main.js:156`); real paired NLI inference is implemented (`src/lib/nli.js:26`). The frozen comparison reproduces a meaningful improvement over lexical and similarity baselines. The core-AI case no longer depends on optional WebLLM. Deployment confirmation remains outstanding. |
| 2. Contradiction grading / overstated grounding | **Partially fixed** | The old explicit “not” fill example and inertia contradiction are rejected; model-free explanation marking no longer auto-confirms. The old negated MCQ stem is rejected. Most visible wording now correctly says span/overlap. However, ASCII contractions still pass in fill answers, explanation completeness is not assessed, and a stale consistency guarantee remains in Trust data. |
| 3. Import state / malformed questions | **Original failures fixed; safety incomplete** | `importJSON()` keeps the shared object (`store.js:109`), and the regression test covers import → add → delete. Missing MCQ options and out-of-bounds/forged evidence are filtered. Imported grounding flags are discarded. Wrong answer indices relative to answer text, unconditional source badges and silent destructive imports remain; see below. Full browser import → generate → practise → reload was not independently exercised. |
| 4. Neural marking after reload | **Fixed in code** | Saved explanation submissions call `ensureAssessors()`; `markingMode()` distinguishes current assessment from question provenance (`main.js:76–89,156`). The browser suite's lab checks after reload do not directly test an explanation in a saved chapter, so add that specific integration case. |
| 5. Experimental short answers / counts | **Partially fixed** | Exact one-word `short` answers now use the fill/exact path; direct `inertia` check and unit test pass. Per-question provenance and the generation flash distinguish LLM output from rules top-up. Combined Trust statistics are still wrong because only `shown` is updated, and the added `llm` details never reach `S.lastStats`. |

`BRIEF.md` now has the official weights. The new evaluation, original benchmark limitations, simulated-history labels and admission of no student outcomes are improvements worth keeping.

## MUST FIX — remaining and new

### 1. NEW: do not equate source support with a complete answer — high

**Actual default Photosynthesis question `q1p5taho`:**

> In your own words: what does the chapter say about “carbon dioxide”?

Reference: “A plant needs three raw materials for photosynthesis: carbon dioxide, water and sunlight.”

| Student response | Actual result with real models | Why it is wrong to award full recall |
|---|---|---|
| “A plant needs sunlight.” | **Correct**, entailment 0.970, cosine 0.573 | It never answers about carbon dioxide. |
| “Plants need raw materials for photosynthesis.” | **Correct**, entailment 0.985, cosine 0.860 | It omits the asked-about material and its role. |

Both return `missing: []`. `assessAnswer()` receives only answer/reference, not the question or focus (`assess.js:39`). Source → response entailment establishes that a response follows from the source; a vague fragment can satisfy that without demonstrating the requested knowledge. `missing` does not gate support (`assess.js:61–66`), and `marking.js:32` maps support directly to full correctness, then SM-2 records successful recall.

**Required outcome:** award correctness only when the response addresses the question's required meaning; use partial/self-check when coverage is uncertain. Do not solve this by requiring a literal focus token, which would reject legitimate paraphrases. Add question-conditioned incomplete-but-true answers and valid paraphrases to a separate evaluation. Preserve the existing frozen benchmark and describe it as a **source-consistency benchmark**, not a validated completeness grader.

### 2. REMAINING: negated and hedged fill answers still earn full credit — high

Direct calls to the current `markAnswer()` return **correct, score 1**, with “Accepted (small spelling slip)” for:

| Expected | Response incorrectly accepted |
|---|---|
| carbon dioxide | `isn't carbon dioxide` |
| carbon dioxide | `carbon dioxide or oxygen` |
| sodium chloride | `sodium chloride or glucose` |

The ASCII contraction is missed by `text.js:275`: the boundary before `n't` does not match inside `isn't`. The permissive answer-token-plus-extra-words branch (`marking.js:26`) accepts contradictions/alternatives as spelling slips. The earlier literal `not carbon dioxide` case is fixed, but the underlying grading issue is not fully resolved.

**Required outcome:** handle common straight/curly apostrophe contractions and reject or self-check alternative/contradictory extra text. Limit typo tolerance to actual spelling variants. Add these exact regressions for both fill and short answers.

### 3. NEW: never confirm an answer whose ending the model did not read — high

`nli.js:26` silently truncates premise/hypothesis pairs to **256 tokens**. The practice textarea has no bound (`main.js:311`). For the same actual question in item 1:

```js
response = (q.answer + ' ').repeat(15)
  + ' Carbon dioxide prevents photosynthesis and sunlight kills every green plant.';
```

This **1,427-character** response is marked **correct**, entailment 0.980 and cosine 0.867. With one reference repetition, the same false ending instead produces `needs-check`. The long version drops the material the checker must assess; the absence of the word “not” also bypasses the simple negation guard.

**Required outcome:** detect token-budget overflow and abstain or request a shorter response, or assess all relevant chunks before confirmation. A character limit alone must account for premise length and tokenization. Add a late-contradiction regression; do not silently score only a prefix.

### 4. NEW: recover from inference errors, not just download errors — medium

Injecting `nli.classify = async () => { throw new Error('Inference failed'); }` propagates an uncaught rejection through `assessAnswer()` and `markAnswer()`. `submitAnswer()` has no recovery around assessment; `runLab()` sets `L.busy = true` and clears it only on success (`main.js:152–166,431–438`). A runtime failure can leave the lab permanently on “Checking…” until reload. This is a failure-injection result and code-path finding, not an observed live-device failure.

**Required outcome:** bounded inference, catch/finally state cleanup, an explicit retry/self-check route, and no schedule update until the learner responds. Ensure a stalled embedding load cannot indefinitely prevent fallback; its loader currently has no timeout. Test a rejected model call and a pending model call through the UI lifecycle.

### 5. REMAINING: complete import validation and make its trust label truthful — medium

The shared-reference and missing-options crash fixes are real. Three gaps remain:

- An MCQ with `answer: 'Photosynthesis'`, options `['Photosynthesis', 'Respiration']` and `answerIndex: 1` passes sanitisation. Selecting the stated answer is then marked wrong. `validQuestion()` checks index bounds but not consistency with answer text (`store.js:68–72`).
- Grounding flags are dropped, but **every practice question still displays the green `source located ✓` chip**, including imports (`main.js:291`). Its tooltip says the span/overlap check found the answer, even though import validation only checked the quoted span's location. Gate this label on an actual check or say “imported source span; question unchecked.”
- Starting with a saved chapter, `store.importJSON('{}')` succeeds and leaves `chapters: []`. Invalid questions are silently filtered before the existing state is replaced (`store.js:111–115`). A wrong JSON file can erase progress without a schema error or preview. Validate the version/envelope, report rejected records, and confirm a destructive replacement before applying it. Rejected input should preserve existing data.

### 6. REMAINING: remove residual false guarantees and repair experimental totals — medium

- **Trust still promises semantic consistency:** `src/data/eval-results.json:187` says grounding means the question is answerable from and consistent with the cited sentence. `main.js:487` renders this note; `scripts/eval.mjs` regenerates it. The revised prose elsewhere does not remove it. A direct verifier check still accepts “Which green pigment releases light energy to the Sun?” against a source saying chlorophyll **absorbs** it (overlap 0.833). Keep the honest span/overlap description throughout. This example demonstrates a verifier limitation, not a claim the default generator produced that stem.
- **LLM totals remain partly misleading:** `main.js:113–114` updates `shown`/top-up count but leaves candidate/accepted/dropped totals describing only the LLM batch. `S.lastStats` is assigned at line 125, then line 129 replaces `result.stats` with a new object containing `llm`; `S.lastStats` still points at the old object. Thus the Trust tab can show “0 of 0 … 10 shown” without its intended LLM breakdown. Preserve per-engine totals and a correctly labelled combined total in one authoritative statistics object. Test with a mocked zero-yield LLM; no model download is needed.
- **Narrow the offline claim:** `SUBMISSION_PACKAGE.md:36` says “works offline after first load.” There is no app-shell service worker/offline cache, and first app load does not fetch the lazy answer-check/OCR models. Say that already-loaded features run locally and cached models may work in an open tab; do not promise reliable offline reopening without testing it. “Any chapter” should likewise be scoped to supported English factual sections.

## SHOULD FIX — impact per hour

1. **Fix the new self-rating keyboard interaction.** Global Enter calls `commit('good')` (`main.js:504`), but `qualityFrom('check', 'good')` returns **1**, a failure. It can override a focused “I had it” button or silently advance without an explicit self-rating. Route keyboard actions through the intended control and test Enter/Space for all three self-rating buttons. Session summaries also count only `result === 'correct'`, so self-confirmed answers remain listed as `check`; distinguish model verdict from learner recall.
2. **Extend verification to the actual workflows.** Current units cover mocked NLI decisions, not completeness/truncation. The browser script covers progress persistence and the lab, but not saved-chapter neural assessment, malformed import recovery or inference failure. Its phone overflow check covers practice, not the new wide Trust table. Add focused integration coverage and manually check a modest phone before making accessibility/performance claims.
3. **Reduce first-run uncertainty.** Show download size before starting, allow cancel/retry, and time both cold and cached default practice on laptop and phone. Keep fallback labelled as reduced assistance. A roughly 110 MB model download is a meaningful constraint for the intended access story; Node's 14 ms result does not establish that experience.
4. **Keep evaluation claims narrow.** Preserve the frozen benchmark; expand with question-specific completeness, numerical/unit errors, mixed true/false answers, long inputs and independently labelled student responses. Report uncertainty and abstention by class. The current self-authored 24 cases per class do not establish a zero real-world error rate, as the README already acknowledges.

## Top 3 changes most likely to move this into the winners

| Priority | Change | Why it changes the judging outcome | Concrete evidence to produce |
|---|---|---|---|
| **1** | **Make grading validity the product's strongest feature.** Resolve completeness, negated fill answers and truncation; preserve self-check on uncertainty. | Improves AI Use & Ethics (25%) and Coding (20%) together. A judge entering an ordinary partial answer must not immediately break the central claim. | A separate, question-conditioned challenge set with incomplete/contradictory/mixed answers, independent labels, baseline comparison and a live demonstration of safe abstention. |
| **2** | **Run a small real student usability trial on unfamiliar textbook sections.** | Social Impact is another 25%; it currently has no evidence beyond plausibility. This has higher expected value than another dashboard or another model. | With appropriate consent, record 5–8 students' task completion, time to usable practice, disputed questions and grading corrections; include device/connectivity context. Report the small sample honestly, without claiming retention gains. |
| **3** | **Deliver one dependable neural moment within 30 seconds, then show the learning consequence.** | Makes the AI benefit and usability visible during a short judging session, with a clearer creative identity than generic quiz generation. | Fresh-browser laptop/phone recordings: sample → explanation → paraphrase/contradiction distinction → cited correction → explicit recall rating → next review. Report cold/cached startup and show safe fallback. Keep WebLLM secondary. |

## Write-up and video edits

Use a narrower opening: **“ChapterCoach turns English textbook sections into source-linked practice. An on-device model checks whether an explanation is supported by its source; uncertain answers are compared with the source before the learner rates recall.”** Until item 1 is fixed, do not present source support as proof of a complete correct answer.

The current 72-case numbers may stay: they reproduced. Call them a **self-authored source-consistency test**, explicitly excluding answer completeness and measured learning. The script should show a normal practice explanation and its scheduling consequence, not only a curated lab comparison. Keep the real-page OCR shot, model-download disclosure, coding-assistant disclosure and simulated-history label. Avoid spending the opening minute explaining engines. Correct the red-chip lab explanation too: currently any accepted legacy answer is coloured red, including a valid paraphrase (`main.js:455,458`).

## Rules and owner submission gates

The [official rules](https://teens-in-ai.devpost.com/rules) still require participants aged 13+ and under 18 at entry, core AI, a public repository, working demo and presentation video. The [overview](https://teens-in-ai.devpost.com/) specifies a 2–5 minute video, team name, teams of 1–5 and a separate prize-registration form. Deadline: **15 February 2027, 23:45 PKT = 16 February 2027, 00:15 IST**. No mandatory sponsor integration was identified; ChapterCoach should not claim Best Use of Adaption without using it.

Public code, description, technology/model list, disclosure and test instructions are present. A final uploaded video, chosen team name, registration/prize form and working final demo remain owner gates. Confirm age directly: the January birthday statement in project documents is not independently verified, so do not treat the documents' unconditional eligibility conclusion as established. No registration, submission, form completion or terms acceptance was performed.

**Next gate:** resolve the grading/trust blockers, then independently run the three-minute journey on the final live deployment. The project now has a defensible AI story; reliable assessment and real student evidence are the remaining route to a competitive entry.
