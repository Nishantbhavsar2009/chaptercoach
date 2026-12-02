# ChapterCoach

**Turn any textbook chapter into practice questions where every question shows its source sentence, then let spaced repetition decide what to revise.** Runs entirely in your browser: no account, no API key, no server.

- **Live demo:** https://chaptercoach.vercel.app
- **Hackathon:** Teens in AI Global Challenge 2027, track *AI for Education & Access to Learning*
- ![question with highlighted source](docs/screenshots/03-answered-source-highlighted.png)
![answer-check lab](docs/screenshots/10-answer-check-lab.png)

> Built with Claude Code and Codex; the team reviewed, directed and tested all code.

## What it does
1. **Input:** pick a bundled sample chapter, paste text, or photograph a page (OCR with tesseract.js).
2. **Generate:** MCQ, fill-in-the-blank and "explain" questions (about 4 in 10 are explanations), graded Easy/Medium/Hard. The UI always says which engine wrote them.
3. **Span/overlap check:** each question's cited source span must exist, contain the answer, share wording with the question, and (MCQ) no wrong option may also be stated in the source; a negated stem is rejected unless the source is negated. This confirms the question *points at* a real sentence. It does **not** prove the meaning agrees with the sentence.
4. **Practise, with neural answer checking (the core AI interaction):** for an explanation you write, an on-device **NLI model** asks whether the source sentence *supports* or *contradicts* what you wrote, MiniLM measures similarity and finds the closest corrective sentence in the chapter, and the result is combined conservatively: confirmed only when confident, otherwise **"needs checking"** and you compare with the highlighted source and rate yourself.
5. **Schedule:** SM-2 spaced repetition decides what is due; self-rated "needs checking" answers feed it only after you rate them.
6. **Forecast:** a 30-day retention forecast with a one-parameter forgetting-curve fit to the student's own answers.
7. **Answer-check lab (tab):** type or pick an answer and see the old word-overlap marker next to the new neural check.

## AI used (all on-device, keyless)
| Component | Model / tool | Role |
|---|---|---|
| Answer checking | `Xenova/nli-deberta-v3-xsmall` (ONNX port of cross-encoder/nli-deberta-v3-xsmall, Apache-2.0 base, ~87 MB 8-bit, labels 0=contradiction 1=entailment 2=neutral) via transformers.js, WASM | does the source support or contradict the student's explanation |
| Embeddings | `Xenova/all-MiniLM-L6-v2` (8-bit ONNX), WASM | similarity to source/concept units, closest corrective sentence, MCQ distractor choice |
| Question writer (default) | deterministic engine: sentence scoring, key terms, cloze/MCQ construction | always works, no WebGPU needed |
| Question writer (experimental) | WebLLM + Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct (4-bit), WebGPU | optional ~0.7-1 GB download; weak, see below |
| OCR | tesseract.js | photo to text |

No hosted LLM API is used (no keys; many hosted terms exclude under-18s). The question *templates* are rules; the neural models do the semantic work of judging answers, which rules cannot do reliably (see benchmark).

## Measured results (honest)
### Answer assessment: held-out benchmark (the evidence for the neural component)
`npm run assess:heldout` reproduces it. `benchmark/heldout.json` (72 labelled student answers: 24 correct paraphrases, 24 contradictions, 24 wrong/off-topic, 12 source sentences on 4 passages that are not the sample chapters) was **frozen in git (commit b80d906, sha256 checked by the script) before any threshold was tuned**; thresholds were chosen on a separate 36-case dev set (`benchmark/dev.json`). One run, reported as is:

| Checker | Contradictions wrongly accepted | Wrong/off-topic accepted | Correct paraphrases accepted | Abstained ("needs checking") |
|---|---|---|---|---|
| Lexical baseline (original marker, no model) | 58% (14/24, 95% CI 39-76%) | 0% (0/24, 95% CI 0-14%) | 13% (3/24, 95% CI 4-31%) | 0% (never abstains) |
| Original marker + MiniLM similarity | 92% (22/24, 95% CI 74-98%) | 25% (6/24, 95% CI 12-45%) | 88% (21/24, 95% CI 69-96%) | 0% (never abstains) |
| NEW: MiniLM + NLI, conservative | 0% (0/24, 95% CI 0-14%) | 0% (0/24, 95% CI 0-14%) | 75% (18/24, 95% CI 55-88%) | 14% (10/72, 95% CI 8-24%) |

- Latency per answer check: median **14 ms**, p95 17 ms in Node/WASM; about 80-120 ms warm in headless Chromium; **first use downloads about 110 MB (12 s on a fast desktop connection; slower on mobile)**.
- Abstention on correct paraphrases was 25% (6/24, 95% CI 12-45%): the checker prefers "needs checking" to a confident mistake.
- **Scope:** this is a *source-consistency* benchmark (is the answer supported or contradicted by the source sentence?); it does not measure answer completeness (see Round 2) or learning. **Caveats:** n=24 per class so confidence intervals are wide; we wrote the benchmark ourselves; the contradictions (negation, antonym, swapped roles, wrong facts) are cleaner than real student errors; each reference is a single sentence; English only. The old marker + MiniLM similarity approved 22 of 24 contradictions, which is why the previous version was not safe to trust.
- The held-out numbers are for the NLI+MiniLM combination with a conservative rule. A learner still gets the final say when it abstains.

### Round 2: completeness, mixed answers and over-long answers (separate challenge set)
An independent review found that (a) a vague but true fragment such as "A plant needs sunlight." earned full credit for a question about carbon dioxide, (b) an over-long answer with a false ending was confirmed because the NLI window silently truncated it, (c) "isn't carbon dioxide" and "carbon dioxide or oxygen" were accepted as fill-in answers. Fixes: the question's asked-about concept must be addressed before "supported" is awarded (otherwise "needs checking"), pairs over 256 tokens are never scored (and answers are limited to 600 characters), contractions/alternatives/hedges are rejected or self-checked, inference errors and timeouts fall back to self-check. `benchmark/challenge.json` (56 cases: 16 complete, 16 incomplete, 8 mixed, 8 contradictions, 8 truncation) was written and frozen in git (sha256 checked) **before** the fixes, was never used for tuning, and is reported separately; the held-out table above is unchanged. `npm run assess:challenge` reproduces it.

| Checker | Non-complete answers wrongly accepted | Complete answers accepted | Abstained |
|---|---|---|---|
| Lexical baseline (original marker, no model) | 50% (20/40, 95% CI 35-65%) | 56% (9/16, 95% CI 33-77%) | 0% |
| Original marker + MiniLM similarity | 58% (23/40, 95% CI 42-71%) | 100% (16/16, 95% CI 81-100%) | 0% |
| Round-1 system (NLI+MiniLM, no completeness gate, truncating) | 10% (4/40, 95% CI 4-23%) | 100% (16/16, 95% CI 81-100%) | 36% (20/56, 95% CI 24-49%) |
| Round-2 system (+ focus gate, overflow abstention) | 0% (0/40, 95% CI 0-9%) | 100% (16/16, 95% CI 81-100%) | 43% (24/56, 95% CI 31-56%) |

Caveats: self-written; the incomplete fragments are easy cases; the "round-1" row emulates the earlier behaviour with a truncating wrapper. The exact review failures are also pinned by `scripts/regress-review2.mjs` (real models) and the unit tests.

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
npm run eval       # span/overlap evaluation (downloads the 23 MB embedding model in Node)
npm run assess:heldout   # answer-assessment benchmark (also downloads the 87 MB NLI model)
npm run assess:challenge # round-2 challenge set
npx playwright install chromium && BASE_URL=http://localhost:4173 node scripts/e2e.mjs   # after `npm run build && npm run preview`
```

## Architecture
Vite + vanilla JS, static deploy (Vercel). `src/lib/`: `text.js` (sentences, key terms), `generator.js` (rules engine), `grounding.js` (span/overlap verifier), `assess.js` + `nli.js` (neural answer assessment), `llm.js` (WebLLM), `embed.js`, `ocr.js`, `marking.js`, `sm2.js`, `forecast.js`, `store.js` (validated localStorage), `demo.js`. UI never uses `innerHTML`; imported JSON is sanitised.

## Privacy
Chapter text, photos and answers never leave the device. Only model/OCR files are downloaded (Hugging Face, jsDelivr/tesseract CDN). Imported progress files are validated and imported verification flags are discarded. Progress is in localStorage; export/import/reset are in the Progress tab.

## Limits
English only; cloze-style questions from definitional sentences; distractors can occasionally also be defensible; chapters up to 30,000 characters.

## Licences
Code: MIT. Sample chapters: original text written for this project, CC0. Models keep their own licences (MiniLM Apache-2.0, Llama 3.2 community licence, Qwen2.5 Apache-2.0).

## What was built during the hackathon
Everything in this repository was written in December 2026 in a new repo.

## Evidence of use (honest status)
No structured trial with students has been run yet. `docs/STUDENT_TRIAL.md` is a consent-based protocol for a 5-8 student pilot, and the app has a local "This check looks wrong" button that saves disputed verdicts on the student's own device (included only if they export their progress). Until a trial is run, impact claims are limited to: no account, no API key, answers processed on-device, first use downloads about 110 MB.
