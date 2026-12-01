# ChapterCoach — Teens in AI review

Reviewed **1 December 2026**, local commit `04084bb`. Scope: code, tests, evaluation, submission materials, official rules, public repository and attempted live-demo checks. Only this review was added; no fixes, commits or pushes were made.

## Verdict

**Useful prototype; not prize-ready. The default rules + MiniLM path contains genuine AI, but I would not give it an unqualified pass on “AI as a core component.”** Its strongest qualities are account-free access, local processing, inspectable source sentences and a complete practice/scheduling loop. Its weakest points are the small demonstrated contribution of the neural model, incorrect grading of contradictions, an overstated grounding guarantee and broken import state. I would not currently predict a placing. The highest-value improvement is a reliable, source-backed neural assessment/remediation interaction in the default experience, supported by an ablation showing what learners gain over lexical rules. Adding an unreliable optional LLM does not establish that case.

## What was verified

- Read `../../AGENTS.md`, `../../CLAUDE.md`, `BRIEF.md`, `SPEC.md`, `README.md`, `SUBMISSION_PACKAGE.md`, relevant source and scripts. Inspected the existing practice screenshot; it is prior evidence, not a fresh live capture.
- **13/13 unit tests passed** with `npm test`.
- Production build passed through Vite's build API with output redirected to `/private/tmp/chaptercoach-review-build`. It warned about the roughly 6.14 MB optional WebLLM JS chunk. Existing dependencies were present; no installation or lockfile update was needed.
- Re-ran both neural and lexical evaluations using an in-memory copy of `scripts/eval.mjs` with its final file-write removed. The cached real MiniLM model loaded and ran in Node. **Neural: 39/40 candidates accepted; lexical: 40/40. Both rejected all 138 existing corruptions and accepted all 30 clean questions.** Checked-in evaluation JSON was preserved.
- Ran actual-model instrumentation and adversarial grading, grounding and import reproductions described below. These are direct function checks, not browser E2E results.
- The [public GitHub repository](https://github.com/Nishantbhavsar2009/chaptercoach) was accessible without authentication. A limited source scan found no obvious common credential/private-key patterns; this is not a historical secret audit.
- **Live interaction remains unverified in this review.** Web fetch could not open [the demo](https://chaptercoach.vercel.app); shell DNS resolution was unavailable; the browser connector required unavailable approval and computer-use browser access was unavailable. The existing Playwright suite was attempted with screenshots redirected to `/private/tmp`, but Chromium failed at launch with a macOS sandbox permission error. Vite's local server also failed to bind with `EPERM`. These are review-environment limitations, not evidence that the app is down. `NOTES.md` reports an earlier 13/13 live run; I did not independently reproduce it. OCR, mobile layout, cold downloads and WebGPU inference need a fresh browser check.

## Official rules and judging

**`BRIEF.md` is stale: judging criteria are now published.** The [official overview](https://teens-in-ai.devpost.com/) supplies the weights below. Scores are my assessment, not organiser scores; UX is provisional because live interaction was blocked.

| Official criterion | Weight | Score /10 | Reason |
|---|---:|---:|---|
| Best AI Use & Ethics | 25% | 4 | Real inference, local processing and honest experimental labels; neural benefit is weakly evidenced and incorrect answers receive confident approval. |
| Social Impact | 25% | 6 | Relevant student need and low account friction; no observed student use or learning evidence yet. |
| Coding & Implementation | 20% | 6 | Build and tests pass, with sensible modules; grading, persistence and validation have important gaps. |
| User Experience & Accessibility | 15% | 7 | Existing screenshot and source show clear practice/source feedback and useful sample entry; cold-start and accessibility behavior remain unverified. |
| Creativity | 15% | 5 | Source inspection plus local execution is useful; chapter quizzes and SM-2 alone offer limited differentiation. |

**Weighted assessment: 55/100.**

The [official rules](https://teens-in-ai.devpost.com/rules) require core AI, participants aged 13+ and under 18 at entry, a public repo, working demo, description and presentation video. The overview specifies a 2–5 minute video, team name, teams of 1–5 and a separate prize registration form. The published deadline is **15 February 2027, 23:45 PKT = 16 February 2027, 00:15 IST**. No mandatory sponsor integration was found in these pages. Do not claim an Adaption-use prize without using that technology.

Submission status: public repo verified; description, technology list, AI-use disclosure and test instructions exist; demo operation still needs verification; final team name, uploaded video and registrations remain owner checklist items. The personal birthday note in the submission package needs owner confirmation; do not infer eligibility merely from the February deadline. No registration, submission or terms acceptance was performed.

## Does rules + MiniLM satisfy the core-AI requirement?

**My judging decision: borderline / insufficiently demonstrated, rather than a clear compliance pass. This is a compliance risk, not a claim that organisers have disqualified it.** The rule does not require an LLM, generative AI, paid API or training a model from scratch. MiniLM is a genuine pretrained neural encoder: its [model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) describes sentence vectors for semantic comparison. The question is whether that inference materially powers the submitted functionality.

What the default implementation actually does:

| Function | Current implementation | Neural importance |
|---|---|---|
| Select sentences, extract answers, write stems, assign difficulty | Handwritten scores, lexicon and templates (`generator.js:10–55,97–149,157–191`) | None |
| Choose MCQ distractors | MiniLM term similarities plus lexical shape and paragraph scores (`generator.js:66–94,163–170`) | Real, but no measured quality improvement |
| Verify source relevance | Lexical overlap first; neural similarity only when overlap fails (`grounding.js:57–65`) | Bypassed for all 30 shown bundled questions in this run |
| Mark answers | MCQ index; fill spelling/token checks; optional semantic similarity for explanation/short answers (`marking.js:6–36`) | Can influence the explanation minority; does not detect truth or contradiction |
| Schedule and forecast | SM-2 and a fitted mathematical forgetting curve | Do not present these as evidence of neural understanding |

Instrumentation with the real cached model:

| Sample | Embedding calls during generation | Shown questions using neural grounding | Same question IDs as lexical path |
|---|---:|---:|---:|
| Photosynthesis | 1 term batch | 0/10 | 9/10 |
| Force and Newton's laws | 1 term batch | 0/10 | 10/10 |
| Acids, bases and salts | 1 term batch | 0/10 | 10/10 |

Option arrays changed in 16 matched MCQs, so inference is not decorative or a fake call. But those changes have no independent distractor-quality ratings. A lower verifier acceptance rate does not establish improved educational quality either. More decisively, removing MiniLM preserves ten questions per chapter, the source badge, grading, scheduling and the published negative-control success. The test suite therefore demonstrates a working rules-based quiz system much more strongly than an AI-dependent learning benefit.

Keeping a fallback is good engineering and is not itself disqualifying. The problem is the lack of a clearly demonstrated capability that degrades meaningfully without the neural model. OCR is also a learned-model use on the photo path, but it is optional preprocessing and is bypassed by the advertised sample/paste flow. Coding-assistant disclosure does not establish product AI centrality. The experimental WebLLM path cannot carry this claim when the project's own report says Qwen retained 0/5 questions and rules filled the set.

## MUST FIX

### 1. Resolve the core-AI evidence gap before treating the entry as compliant — high

Implement and demonstrate a useful neural contribution in the default learning interaction, or obtain organiser clarification about this exact architecture. Do not label the existing project “AI core: satisfied” solely because MiniLM loads. The next section recommends the smallest credible direction; a future implementation still needs its own PRD/sign-off.

### 2. Stop confidently approving contradictions and overstating grounding — high

`grounding.js:48–67` checks answer-token presence and topical overlap, not whether the source supports the question's meaning. Direct reproduction, **with real MiniLM supplied**:

> Source: “Chloroplasts contain a green pigment called chlorophyll, which absorbs light energy from the Sun.”
>
> Question: “Which green pigment does not absorb light energy from the Sun?” Correct option claimed: chlorophyll.

Result: `grounded: true`, answer coverage `1`, overlap `1`, `cos: null`. The neural model is never consulted because lexical overlap passes. The verifier can approve a contradictory model-generated MCQ. This is stronger than the documented warning that a textbook itself might be false.

`marking.js:14–36` also marks these as correct:

- Fill answer `carbon dioxide`; response **“not carbon dioxide”**. It even reports a small spelling slip.
- Expected inertia definition; response **“Inertia is not the tendency of an object to resist any change in its state of motion.”** Coverage is `1`; actual neural similarity was approximately `0.896`.
- **“tendency object resist change state”** also passes the explanation rubric.

These marks flow into SM-2 as successful recall (`main.js:139–147`), contaminating revision intervals and the forecast. Add high-overlap wrong-answer/negation, relation-reversal and low-overlap correct-paraphrase cases. Use cautious feedback or self-assessment when meaning is uncertain. Neither a cosine threshold nor a blanket rejection of the word “not” solves this generally. Until semantic support is tested, replace “consistent with the cited sentence” / “source verified” guarantees with a precise description of span and overlap checks.

### 3. Repair import state and reject malformed question objects — medium

Two independently reproduced failures:

- `main.js:41` retains `const data = store.load()`. `store.importJSON()` replaces the store's `mem` (`store.js:97–101`), while `main.js:384` only copies properties onto the old object. After import, `data !== store.load()`. Calling `addChapter()` yields UI chapter IDs `[]` but store IDs `['new']`; a generated chapter cannot be found by `startSession()` until reload. Keep one authoritative state reference and test import → generate → practise → delete → reload.
- `store.js:60–72` accepts an MCQ with no options or valid answer index. A question containing only `id`, `type:'mcq'`, `prompt`, `answer` and integer evidence offsets survives sanitisation; practice then calls `q.options.map()` (`main.js:275`) and throws. Validate type-specific fields and evidence against the chapter before replacing existing state. Imported `grounding.ok` must not itself be trusted as verification.

### 4. Restore neural assessment after reload, or disclose the actual marking mode — medium

`S.embedder` starts `null` on every page load (`main.js:36`). Existing chapters can be practised immediately, but `submitAnswer()` only passes the already-loaded embedder (`main.js:131–135`). It never loads one for saved chapters. Thus a chapter still labelled `rules+embeddings` silently receives lexical-only free-text marking after reload until generation loads the model again. Persisted question provenance and current marking capability need separate labels. Verify the same paraphrase before and after reload.

### 5. Make experimental-path results and counts accurate — medium

- `llm.js:73–75` permits `short` answers, but `marking.js:22–36` treats them like explanations and rejects responses under three tokens. An exact one-word answer such as `inertia` is marked wrong. Route short factual answers through an appropriate exact/normalised-answer check before explanation scoring.
- `main.js:91–96` adds rules questions to an LLM result but updates only `stats.shown`. Candidate, accepted and dropped totals still describe the LLM batch. A set topped up entirely by rules can show ten questions beside zero accepted candidates. Report per-engine candidates/accepted/shown and the combined total; preserve per-question provenance. Do not present that as ten model-written questions.

## SHOULD FIX — ordered by likely impact per hour

1. **Add focused regression tests for the findings above.** The current 13 tests cover text utilities, basic marking and scheduling/forecast behavior; they do not establish generator, verifier, import or neural-marking reliability. Test outcomes, not simply whether a model was called. Add browser integration coverage once the environment permits it.
2. **Upgrade the evaluation before adding more surface area.** Keep the existing 138 controls as smoke tests, but add independently labelled unseen passages and answer pairs: valid paraphrases, contradictions, swapped causal roles, numbers/units and ambiguous MCQs. Separate generation yield, question correctness, distractor quality, marking precision/recall and abstentions. Run the same cases with rules only, MiniLM and any new classifier. Today's controls are all solved by lexical rules and do not measure neural benefit.
3. **Gather a small real usability record.** Ask a few students to try an unfamiliar passage; record completion time, disputed questions and grading corrections with consent. This would strengthen the impact case more than another dashboard. Do not convert a tiny usability trial into a retention-gain claim.
4. **Handle model startup explicitly.** Add a bounded loading/retry/cancel path; `ensureEmbedder()` has no explicit timeout and a failed state cannot retry during the session. Measure cold and cached startup on a laptop and modest phone. Do not promise “a few seconds” from cached Node inference. Preserve lexical fallback, labelled as reduced semantic assistance.
5. **Make demo claims reproducible.** The inspected practice screenshot says Photosynthesis `14/14` with MiniLM; the current reproducible evaluation gives `13/14`. Refresh evidence against the final code and show actual counts. Correct the Trust explanation's fixed 40% overlap statement: the LLM call uses 30% (`llm.js:124`). The video should upload a real page image, not `07-ocr.png`, which is an app screenshot. Narrow “any chapter/any syllabus” to the current English factual-text limits.

## Most credible strengthening without API keys

**Recommended: make source-backed semantic answer assessment and targeted correction the main default AI interaction.** Extend the existing practice, highlighting and scheduling flow. Keep deterministic question templates if they are dependable; AI does not have to write every stem to be central.

1. Make meaningful explanation practice prominent. Use the existing MiniLM encoder to compare an answer with small source-derived concept units and retrieve the most relevant corrective source sentence. Show which concept may be missing, rather than inventing an explanation.
2. Test a compact, quantised **natural-language-inference classifier** on answer/reference pairs to distinguish support, contradiction and uncertainty. For example, [Xenova/nli-deberta-v3-xsmall](https://huggingface.co/Xenova/nli-deberta-v3-xsmall) provides ONNX assets and Transformers.js integration. This is a candidate, not a validated drop-in grader: verify pair formatting, label mapping, license, model download size, WASM compatibility, memory and latency before choosing it. Do not mistake zero-shot topic classification for factual assessment.
3. Combine concept coverage and contradiction evidence conservatively. Return “needs checking” on uncertainty; let the learner compare the highlighted source and confirm their recall rating. Any schedule adjustment should follow that assessment, without silently treating uncertain neural output as truth.
4. Demonstrate the difference: a correct low-overlap paraphrase the lexical baseline rejects; a high-overlap contradiction the current system accepts; then a source-backed correction and the resulting review decision. This gives judges a visible, useful capability that rules-only mode cannot supply reliably.
5. Publish a fixed held-out benchmark before tuning thresholds. A reasonable release gate is at least 60 balanced cases spanning several unseen passages, with separately reported false acceptance of contradictions, paraphrase acceptance, abstention rate and cold/cached browser latency. Require clear improvement over the same lexical baseline, not merely a high aggregate percentage. Report actual results; no projected numbers in the write-up.

An NLI model is still fallible and domain shift matters. If it cannot meet the accuracy/device budget, do not ship confident neural grading. An alternative is a small task-specific question-generation model running locally, conditioned on the answer and source span, but that requires more model-quality and browser work. [Transformers.js supports question answering and classification](https://huggingface.co/docs/transformers.js/pipelines), so keyless inference need not depend on a large WebGPU LLM. Merely making a model download mandatory, increasing cosine weights or relabelling the rules engine would be cosmetic. Keep the current WebLLM experiment secondary until retained question quality and startup cost justify promotion.

## Write-up and video script edits

**Use now:**

> ChapterCoach turns English textbook sections into source-linked practice and schedules the next review. Questions come from deterministic templates; an on-device MiniLM model helps choose MCQ distractors and assess some free-text answers. Its source checks verify spans and textual overlap; they do not guarantee factual consistency. An optional local language-model experiment is clearly labelled.

**Opening:**

> “Making revision cards from my own textbook takes time. ChapterCoach creates source-linked practice, lets me inspect the textbook sentence behind each question, and schedules what comes next—without an account or API key.”

Cut the absolute “re-reading doesn't work” and claims that all other AI tools require accounts or exclude minors. Keep the specific access problem. Describe “39/40” as **verifier acceptance on three bundled texts**, and “138/138” as **synthetic-control rejection**, not verified question accuracy or evidence that MiniLM prevents hallucinations.

For a three-minute video: show sample → answer → source inspection within 30 seconds; reserve the next minute for the actual neural contribution and a candid limitation; then a genuine page photo; briefly show scheduling and clearly labelled simulated history; end with the repo and exact evaluation scope. Do not record future semantic-assessment wording until that capability works on the deployed app. Keep the existing coding-assistant disclosure and the forecast disclaimer that it is an estimate, not measured learning.

## Next review gate

Resolve the five MUST FIX items, publish the neural-vs-lexical comparison, and rerun the three-minute judge journey in a fresh browser on the live deployment. Confirm the final video, team name, prize form and age eligibility before owner submission. This review authorises no implementation, deployment or external submission.
