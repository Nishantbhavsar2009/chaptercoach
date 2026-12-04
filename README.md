# ChapterCoach

**Turn English factual textbook sections into source-linked practice, then let spaced repetition decide what to revise.** Runs in your browser: no account, no API key, no inference backend.

- **Live demo:** https://chaptercoach.vercel.app (no login)
- **Hackathon:** Teens in AI Global Challenge 2027, track *AI for Education & Access to Learning*
- **Release status (3 December 2026):** the live site serves commit `ae3823b`, Vercel deployment `dpl_CMESZzT4rKpR2EmPhgGLzheSLeYr`. That build includes the Round-4 checker changes plus an accessibility pass. Automated smoke test: 21/21 on the live URL (headless Chromium on a laptop; not a phone). See [release evidence](docs/RELEASE_STATUS.md).

![ChapterCoach demo: an answer that swaps force for torque gets "Needs checking", the cited source sentence is highlighted, and the revised answer is accepted](media/hero.gif)

*Recorded from the live site in headless Chromium, sped up 2×. The models were already cached. More stills: [media/gallery](media/gallery/CAPTIONS.md).*

> Built with Claude Code and Codex. Automated checks and limitations are documented; owner review of the final release is pending.

## Try the correction loop
Run the local build below, then choose **Try a Motion explanation (instant practice)**. A normal card asks what an object's acceleration depends on. Answer it, inspect the cited sentence, choose **Revise explanation**, then rate recall to schedule the next review. For a reproducible safety example, replacing “net force” with “net torque” requires self-check; the app does not claim to have proved that answer false. Revision after seeing the source counts as a hint and caps the recall rating.

**No typing needed:** the card offers three one-tap example answers written by the developer (not by students): *Subtly wrong: torque instead of force*, *Wrong: says mass does not matter* and *Correct, in my own words*. Tapping only fills the box; choose **Check answer** to run the on-device checker. With the models loaded they produce **Needs checking**, **Not quite** and **Correct ✓** respectively (checked with the cached models in Node on 4 December 2026, and filled-without-download in headless Chromium; not timed on a phone).

The Photosynthesis quick start also creates practice without downloading models. The AI checker downloads separately (~110 MB), only after **Load the AI answer checker now** or **Check answer** on an explanation. **Self-check without download** is always available. Cold and cached timing on modest devices is still unmeasured; the first minute is a demonstration target after loading, not a cold-start promise.

## Evidence at a glance — Round 5 (3 December 2026)

| Check | Observed result | Limit |
|---|---|---|
| Round-5 dependence/quantity set (new, 45 cases, `benchmark/round5-regressions.json`) | Unsafe approved: 6/31 before → **0/31** after (11 now rejected, 20 self-check). Valid controls accepted: 12/14 → 13/14 | Written by the same developer as the fix (before it, but not blind); not independent validation. `node scripts/round5-eval.mjs` |
| Round-4 scientific-change diagnostic | 0/24 unsafe answers approved (22 self-check, 2 now rejected outright) | Developer-authored regressions, including the reported errors; not independent validation |
| Valid diagnostic answers | 4/5 full paraphrases/corrections and 1/1 targeted concise answer accepted; 1 valid CO2/H2O paraphrase falsely rejected | False rejections remain; no general science-accuracy claim |
| Unchanged 72-case source-consistency set | 0/24 contradictions, 0/24 wrong/off-topic approved; 17/24 paraphrases accepted; 11/72 self-check | Round 4: 17/24, 12/72 (one contradiction is now rejected instead of self-checked). Earlier code accepted 18/24 and abstained 10/72 |
| Unchanged 56-case challenge | 0/40 non-complete approved; 14/16 complete accepted; 26/56 self-check | Round 4: 15/16. Round 5 abstains on a complete answer that adds a count ("two poles") the source does not state. Small self-authored set |
| Round-6 probe set (new, 72 author-written cases, `benchmark/round6-regressions.json`, 4 December 2026) | Unsafe approved: 2/54 before → **1/54** after (the remaining one, the converse “All warm-blooded animals are mammals”, is a documented known limitation). Valid answers falsely rejected: 1/18 → **0/18** (now self-check) | Written by the same developer while probing for failures, before the fixes, and the fixes target failures seen in it; not independent. `node scripts/round6-eval.mjs`. Frozen and earlier diagnostic sets: no verdict changes |
| Student/device evidence | No structured pilot or physical-device measurements | No measured preparation-time or learning benefit |

[Current results, reproduction and guard limits](docs/ROUND4_RESULTS.md). Historical datasets and recorded results below remain unchanged. This is a **fallible source-support assistant**, not a validated science or completeness grader.

## What it does
1. **Input:** pick a bundled sample chapter, paste text, or photograph a page (OCR with tesseract.js).
2. **Generate:** MCQ, fill-in-the-blank and explanation questions, graded Easy/Medium/Hard. The UI always says which engine wrote them.
3. **Span/overlap check:** each question's cited source span must exist, contain the answer, share wording with the question, and (MCQ) no wrong option may also be stated in the source; a negated stem is rejected unless the source is negated. This confirms the question *points at* a real sentence. It does **not** prove the meaning agrees with the sentence.
4. **Practise, with neural answer checking (the core AI interaction):** an on-device **NLI model** checks source → answer support/contradiction. For focused practice questions it also checks answer → required source meaning, so repeating a focus word is insufficient and a paraphrase need not copy it. MiniLM measures similarity and retrieves a corrective sentence. Uncertainty returns **"needs checking"** for explicit self-rating. The reciprocal check is conservative and can withhold credit for a valid concise answer. Changed quantities/units and detected scientific entities, operators, formulas, relationships or near-copy term substitutions require self-check. Short/fill marking also preserves numbers, SI-symbol case and formulas; unknown near-spellings require inspection rather than automatic credit. A small explicit list retains harmless variants. These guards are bounded, not a science validator or unit-conversion calculator.
5. **Schedule:** SM-2 spaced repetition decides what is due; self-rated "needs checking" answers feed it only after you rate them.
6. **Forecast:** a 30-day retention forecast with a one-parameter forgetting-curve fit to the student's own answers.
7. **Answer-check lab (tab):** type or pick an answer and see the old word-overlap marker next to the new neural check.
8. **Loading controls:** download sizes appear before use (~23 MB embeddings + ~87 MB NLI). Cancel a practice/lab check, retry, or continue generation with reduced assistance. Cancelling stops waiting and ignores late results; model transfers/WASM calls can continue in the background. This does not guarantee a cold start within 30 seconds.

## AI used (all on-device, keyless)
| Component | Model / tool | Role |
|---|---|---|
| Answer checking | `Xenova/nli-deberta-v3-xsmall` (ONNX port of cross-encoder/nli-deberta-v3-xsmall, Apache-2.0 base, ~87 MB 8-bit, labels 0=contradiction 1=entailment 2=neutral) via transformers.js, WASM | does the source support or contradict the student's explanation |
| Embeddings | `Xenova/all-MiniLM-L6-v2` (8-bit ONNX), WASM | similarity to source/concept units, closest corrective sentence, MCQ distractor choice |
| Question writer (default) | deterministic engine: sentence scoring, key terms, cloze/MCQ construction | lexical fallback, no WebGPU needed |
| Question writer (experimental) | WebLLM + Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct (4-bit), WebGPU | optional ~0.7-1 GB download; weak, see below |
| OCR | tesseract.js | photo to text |

No hosted LLM API is used and no API key is needed. The question *templates* are rules; the neural models do the semantic work of judging answers, which rules cannot do reliably (see benchmark).

## Historical measurements (preserved)
### Earlier answer assessment: held-out benchmark
`node scripts/assess-eval.mjs heldout` checks the frozen file and evaluates current code without replacing the historical report. The table below records the earlier checker, not Round 4. `benchmark/heldout.json` (72 labelled student answers: 24 correct paraphrases, 24 contradictions, 24 wrong/off-topic, 12 source sentences on 4 passages that are not the sample chapters) was **frozen in git (commit b80d906, sha256 checked by the script) before any threshold was tuned**; thresholds were chosen on a separate 36-case dev set (`benchmark/dev.json`). One run, reported as is:

| Checker | Contradictions wrongly accepted | Wrong/off-topic accepted | Correct paraphrases accepted | Abstained ("needs checking") |
|---|---|---|---|---|
| Lexical baseline (original marker, no model) | 58% (14/24, 95% CI 39-76%) | 0% (0/24, 95% CI 0-14%) | 13% (3/24, 95% CI 4-31%) | 0% (never abstains) |
| Original marker + MiniLM similarity | 92% (22/24, 95% CI 74-98%) | 25% (6/24, 95% CI 12-45%) | 88% (21/24, 95% CI 69-96%) | 0% (never abstains) |
| NEW: MiniLM + NLI, conservative | 0% (0/24, 95% CI 0-14%) | 0% (0/24, 95% CI 0-14%) | 75% (18/24, 95% CI 55-88%) | 14% (10/72, 95% CI 8-24%) |

- Historical source-consistency latency: median **14 ms**, p95 17 ms in Node/WASM. Earlier developer logs reported about 80–120 ms warm in headless Chromium and about 12 s first use on a fast desktop connection. Those timings do not measure this follow-up's reciprocal check or phone performance. **First use downloads about 110 MB**; device/connectivity timing remains an owner check.
- Abstention on correct paraphrases was 25% (6/24, 95% CI 12-45%): the checker prefers "needs checking" to a confident mistake.
- **Scope:** this is a *source-consistency* benchmark (is the answer supported or contradicted by the source sentence?); it does not measure answer completeness (see Round 2) or learning. **Caveats:** n=24 per class so confidence intervals are wide; we wrote the benchmark ourselves; the contradictions (negation, antonym, swapped roles, wrong facts) are cleaner than real student errors; each reference is a single sentence; English only. The old marker + MiniLM similarity approved 22 of 24 contradictions, which is why the previous version was not safe to trust.
- The held-out numbers are for the NLI+MiniLM combination with a conservative rule. A learner still gets the final say when it abstains.

### Historical Round 2: completeness, mixed answers and over-long answers
The review found true-but-vague fragments receiving credit, silent NLI truncation, and negated/alternative fill answers passing. The earlier Round 2 added a literal-focus gate, full-pair 256-token overflow detection and stricter fill marking. Its frozen `benchmark/challenge.json` has 56 cases and stays unchanged. The table below preserves the **historical** result; it does not describe the current reciprocal checker. Run `node scripts/challenge-eval.mjs` without `--write` to evaluate current code without replacing the historical output.

| Checker | Non-complete answers wrongly accepted | Complete answers accepted | Abstained |
|---|---|---|---|
| Lexical baseline (original marker, no model) | 50% (20/40, 95% CI 35-65%) | 56% (9/16, 95% CI 33-77%) | 0% |
| Original marker + MiniLM similarity | 58% (23/40, 95% CI 42-71%) | 100% (16/16, 95% CI 81-100%) | 0% |
| Round-1 system (NLI+MiniLM, no completeness gate, truncating) | 10% (4/40, 95% CI 4-23%) | 100% (16/16, 95% CI 81-100%) | 36% (20/56, 95% CI 24-49%) |
| Historical Round-2 (+ literal-focus gate, overflow abstention) | 0% (0/40, 95% CI 0-9%) | 100% (16/16, 95% CI 81-100%) | 43% (24/56, 95% CI 31-56%) |

Caveats: self-written; the incomplete fragments are easy cases; the "round-1" row emulates the earlier behaviour with a truncating wrapper. The exact review failures are also pinned by `scripts/regress-review2.mjs` (real models) and the unit tests.

### Earlier reciprocal-completeness and quantity diagnostics
Before Round 4, cached real-model reruns on 2 December reproduced the 72-case source-consistency counts. On the unchanged 56-case challenge, the earlier reciprocal checker accepted **0/40 non-complete and 15/16 complete answers**, with **25/56 self-checks**. This is stricter than the historical gate.

The separate **16-case developer-authored diagnostic**, added during the earlier fix, accepted **0/8 incomplete fragments**, **4/7 full paraphrases** and **0/1 valid concise answers**; every other response required self-check. It includes full paraphrases without literal focus words and incomplete responses that do contain them. These are diagnostic cases, not independent held-out or student evidence. See [method, tradeoffs and results](docs/COMPLETENESS_RESULTS.md).

A separate **13-case numeric/unit diagnostic** covers number/unit errors, equivalent units, mixed endings and late contradictions. It exposed confident false rejections of valid unit conversions; a conservative quantity guard now sends changed quantities/units to self-check. See [per-class results and limits](docs/NUMERIC_UNIT_RESULTS.md). Thresholds were unchanged; no frozen benchmark files or historical result files were edited. Independent student labels remain outstanding.

### Question span/overlap check (not a truth check)
`npm run eval` (`src/data/eval-results.json`, also in the *Trust* tab). On the 3 bundled chapters **39 of 40 candidate questions passed** (high by construction: the rules engine builds each question from a sentence). The verifier rejected 126/126 synthetic corruptions and accepted 30/30 clean questions, but the lexical-only verifier passes these too, so they say nothing about neural benefit.

### Experimental WebLLM path
Both models run on WebGPU (checked manually with `scripts/webgpu-check.mjs`) but mostly return malformed or unsupported questions (our last run: 0 usable candidates, the rules engine wrote all 10). The UI reports exactly how many questions came from the LLM versus rules. Headless CI has no WebGPU.

### Other
The forecast is a model-based estimate and does not measure real learning. "Load simulated history" generates fake data (clearly labelled) so the forecast can be seen without waiting days. Grounded does not mean true.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (SM-2, forecast, marking, text)
npm run test:coverage # instrumented source-module coverage; not full browser/UI coverage
npm run eval       # span/overlap evaluation (downloads the 23 MB embedding model in Node)
node scripts/assess-eval.mjs heldout # frozen-set check; no report overwrite (models load if uncached)
node scripts/challenge-eval.mjs # frozen challenge; no report overwrite
node scripts/completeness-eval.mjs # new diagnostic, cached models only, no output writes
node scripts/numeric-unit-eval.mjs # separate quantity diagnostic, cached models only
node scripts/science-safety-eval.mjs # Round-4 diagnostic, cached models only; no report writes
npm run build && npm run preview -- --port 4173 # keep preview running in another terminal
BASE_URL=http://localhost:4173 npm run test:browser # focused workflows, blocked external model requests
npx playwright install chromium && BASE_URL=http://localhost:4173 node scripts/e2e.mjs   # after `npm run build && npm run preview`
```

## Architecture
Vite + vanilla JS, static deploy (Vercel). `src/lib/`: `text.js` (sentences, key terms), `generator.js` (rules engine), `grounding.js` (span/overlap verifier), `assess.js` + `nli.js` (neural answer assessment), `llm.js` (WebLLM), `embed.js`, `ocr.js`, `marking.js`, `sm2.js`, `forecast.js`, `store.js` (validated localStorage), `demo.js`. UI never uses `innerHTML`; imported JSON is sanitised.

## Privacy
Chapter text, photos and answers never leave the device. Only model/OCR files are downloaded (Hugging Face, jsDelivr/tesseract CDN). Imported progress files are validated and imported verification flags are discarded. Progress is in localStorage; export/import/reset are in the Progress tab.

## Limits
English only; cloze-style questions from definitional sentences; distractors can occasionally also be defensible; chapters up to 30,000 characters.

No app-shell service worker is installed. Already-loaded features run locally and cached models may work in an open tab, but reliable offline reopening is not promised. Mobile Trust tables have keyboard-focusable scrolling containers. Automated accessibility checks on the live build, 3 December 2026: Lighthouse accessibility 100 (94 before this pass); axe-core found 0 violations across 9 desktop/phone states in light and dark mode (`node scripts/media/axe.mjs <url> out.json`). Automated checks do not replace screen-reader or physical-phone testing; those, and cold/cached phone performance, still need verification. The Node UI integration harness tests actual app control flow with mocked model providers; it does not establish browser layout or model quality.

## Licences
Code: MIT. Sample chapters: original text written for this project, CC0. Models keep their own licences (MiniLM Apache-2.0, Llama 3.2 community licence, Qwen2.5 Apache-2.0).

## What was built during the hackathon
Everything in this repository was written in December 2026 in a new repo.

## Evidence of use (honest status)
No structured trial with students has been run yet. `docs/STUDENT_TRIAL.md` is a consent-based protocol for a 5-8 student pilot, and the app has a local "This check looks wrong" button that saves disputed verdicts on the student's own device (included only if they export their progress). Until a trial is run, impact claims are limited to: no account, no API key, answers processed on-device, AI checking first use downloads about 110 MB; quick practice and self-check need no model download.
