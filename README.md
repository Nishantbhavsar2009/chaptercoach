# ChapterCoach

**Turn any textbook chapter into practice questions where every question shows its source sentence, then let spaced repetition decide what to revise.** Runs entirely in your browser: no account, no API key, no server.

- **Live demo:** https://chaptercoach.vercel.app
- **Hackathon:** Teens in AI Global Challenge 2027, track *AI for Education & Access to Learning*
- ![question with highlighted source](docs/screenshots/03-answered-source-highlighted.png)

> Built with Claude Code and Codex; the team reviewed, directed and tested all code.

## What it does
1. **Input:** pick a bundled sample chapter, paste text, or photograph a page (OCR with tesseract.js).
2. **Generate:** MCQ, fill-in-the-blank and "explain" questions, graded Easy/Medium/Hard. The UI always says which engine wrote them.
3. **Verify:** a grounding verifier checks that each question's cited source span exists, contains the answer, matches the question, and (for MCQ) that no wrong option is also stated in the source. Failing questions are dropped and counted.
4. **Practise:** answer, get marked, see the source sentence highlighted in the chapter. "Peek at source" is allowed but counts as a hint.
5. **Schedule:** SM-2 spaced repetition decides what is due.
6. **Forecast:** a 30-day retention forecast, with a one-parameter forgetting-curve fit to the student's own answers.

## AI used (all on-device, keyless)
| Component | Model / tool | Role |
|---|---|---|
| Embeddings | `Xenova/all-MiniLM-L6-v2` (8-bit ONNX) via transformers.js, WASM | distractor choice, grounding relevance, marking free-text answers |
| Question writer (default) | deterministic engine: sentence scoring, key-term extraction, cloze/MCQ construction | always works, no WebGPU needed |
| Question writer (experimental) | WebLLM + Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct (4-bit), WebGPU | optional ~0.7-1 GB download |
| OCR | tesseract.js | photo to text |
| Verifier | string + embedding checks, shared by both engines | groundedness |

No hosted LLM API is used (no keys; many hosted terms exclude under-18s).

## Measured results (honest)
Run `npm run eval` to reproduce (`src/data/eval-results.json`, also shown in the app's *Trust* tab).
- Bundled chapters (3, original text): **39 of 40 candidate questions passed the grounding check (97.5%)**; 1 was dropped for an ambiguous distractor. These are high by construction because the rules engine builds each question from a source sentence.
- Negative controls (the number that matters): the verifier rejected **100%** of corrupted questions (wrong span 30/30, fabricated answer 24/24, plausible same-chapter wrong answer 24/24, off-topic stem 30/30, forged span 30/30) and accepted 30/30 clean ones. These are synthetic corruptions, a sanity test of the checker, not a hallucination rate.
- **WebLLM is experimental.** On a WebGPU laptop (headed Chromium) both models ran and returned JSON, but quality was poor (repeated or unsupported options). The verifier dropped most of it (Qwen: 0 of 5 passed on the photosynthesis sample) and the rules engine topped up. We report this rather than hide it.
- Grounded does not mean true: it means answerable from, and consistent with, the cited sentence.
- Headless Chromium has no WebGPU, so automated tests cover the rules+embeddings path, the offline lexical fallback and OCR. The LLM path was checked manually (`scripts/webgpu-check.mjs`).
- The forecast is a model-based estimate; it does not measure real learning. The "simulated history" button generates fake history (clearly labelled) so the forecast can be seen without waiting days.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests (SM-2, forecast, marking, text)
npm run eval       # groundedness evaluation (downloads the 23 MB embedding model in Node)
npx playwright install chromium && BASE_URL=http://localhost:4173 node scripts/e2e.mjs   # after `npm run build && npm run preview`
```

## Architecture
Vite + vanilla JS, static deploy (Vercel). `src/lib/`: `text.js` (sentences, key terms), `generator.js` (rules engine), `grounding.js` (verifier), `llm.js` (WebLLM), `embed.js`, `ocr.js`, `marking.js`, `sm2.js`, `forecast.js`, `store.js` (validated localStorage), `demo.js`. UI never uses `innerHTML`; imported JSON is sanitised.

## Privacy
Chapter text, photos and answers never leave the device. Only model/OCR files are downloaded (Hugging Face, jsDelivr/tesseract CDN). Progress is in localStorage; export/import/reset are in the Progress tab.

## Limits
English only; cloze-style questions from definitional sentences; distractors can occasionally also be defensible; chapters up to 30,000 characters.

## Licences
Code: MIT. Sample chapters: original text written for this project, CC0. Models keep their own licences (MiniLM Apache-2.0, Llama 3.2 community licence, Qwen2.5 Apache-2.0).

## What was built during the hackathon
Everything in this repository was written in December 2026 in a new repo.
