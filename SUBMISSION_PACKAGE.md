# SUBMISSION PACKAGE — ChapterCoach (Teens in AI Global Challenge 2027)

- **Repo (public):** https://github.com/Nishantbhavsar2009/chaptercoach
- **Live demo:** https://chaptercoach.vercel.app (no login, no sign-up)
- **Devpost:** https://teens-in-ai.devpost.com/
- **Track to select:** AI for Education & Access to Learning
- **Team name:** (owner to choose; suggestion: "ChapterCoach")
- **Deadline:** 15 Feb 2027, 11:45 PM PKT = **Tue 16 Feb 2027, 00:15 IST**. **But participants must be under 18 at entry, and the owner turns 18 in January 2027: register and submit in December 2026 / before the 18th birthday.**

## Devpost fields

**Title:** ChapterCoach: practice questions with sources, scheduled for you

**Tagline (short description):** Paste a textbook chapter or photograph a page; get practice questions that each show their source sentence, then spaced repetition decides what to revise. All AI runs in your browser.

**Inspiration.** Making revision cards from my own textbook takes time, and quizzes written by AI can be wrong with no way to check them. I wanted something a school student can open with no account or API key, where every question points at the textbook sentence it came from, and where a student's own explanation is judged against that sentence by a model running on their device.

**What it does.** Pick a sample chapter, paste text, or photograph a page (OCR). ChapterCoach writes about ten multiple-choice, fill-in and "explain" questions graded Easy/Medium/Hard, and shows the source sentence for each, highlighted in the chapter. When you write an explanation, a small on-device NLI model checks whether the source sentence supports or contradicts what you wrote, MiniLM finds the closest corrective sentence, and the result is combined conservatively: confirmed only when confident; otherwise it says "needs checking" and you compare with the source and rate yourself. SM-2 spaced repetition schedules each question and a Progress tab shows a 30-day retention forecast fitted to your own answers. Progress stays in your browser's localStorage; there are no accounts.

**How we built it.** Vite + vanilla JS on Vercel. Question templates are deterministic (sentence scoring, key-term extraction, cloze/MCQ construction). The neural models do the semantic work: Xenova/nli-deberta-v3-xsmall (support / contradiction / neutral) and all-MiniLM-L6-v2 embeddings, both through transformers.js on WASM; tesseract.js does OCR. A span/overlap verifier checks that every question points at a real source sentence containing its answer. An optional, experimental WebLLM engine (Llama-3.2-1B or Qwen2.5-1.5B on WebGPU) can write questions; its output goes through the same verifier, and the UI reports how many questions came from it versus the rules engine. 19 unit tests, a Playwright smoke test against the live site, and a frozen held-out benchmark.

**Challenges.** A second independent review found that a true-but-vague fragment earned full credit, that an over-long answer was silently truncated before the NLI model read its false ending, and that "isn't X" slipped through as a fill-in answer; all are fixed and pinned by regression tests and a separate frozen challenge set. Our first marker counted shared words, and an independent review showed it approved "Inertia is *not* the tendency..." as correct. The fix was to bring in an NLI model; the transformers.js text-classification pipeline silently ignores sentence pairs, so we had to call the tokenizer and model directly. Small on-device LLMs repeat themselves and break JSON; a WebLLM grammar option crashed, so the LLM path stays experimental. Headless browsers have no WebGPU, so the LLM path was only checked by hand.

**Accomplishments.** On a held-out benchmark of 72 labelled answers on unseen passages (frozen before tuning), the new checker wrongly accepted 0/24 contradictions and 0/24 wrong answers, accepted 18/24 correct paraphrases (75%) and said "needs checking" on 10/72 answers; the old word-overlap marker accepted 14/24 contradictions and only 3/24 paraphrases, and the old marker plus MiniLM similarity accepted 22/24 contradictions. Median check time is about 14 ms in Node and roughly 100 ms warm in a browser; the first use downloads about 110 MB. On a second, separate challenge set (56 cases: incomplete, mixed true/false, contradictory and over-long answers; frozen before the fixes) the final checker wrongly accepted 0/40 non-complete answers and accepted 16/16 complete ones, abstaining on 43% (mostly the incomplete fragments). Caveats: small benchmarks written by us, cleaner contradictions than real students produce, single-sentence references, source-consistency rather than learning.

**What we learned.** "Overlaps with the source" is not "agrees with the source". A small NLI model catches negations, antonyms and swapped roles that similarity cannot, and abstaining is better than a confident mistake. A 1B-parameter model is not yet good enough to write reliable questions unsupervised.

**What's next.** Real student testing (so far none; a consent-based protocol is written), better question writing with a task-specific model, more languages (Hindi first), PDF chapters, teacher-shared chapter packs, and testing the forecast against real outcomes (today it is a model, not evidence of learning gains).

**Built with (tags):** javascript, vite, vercel, transformers.js, onnx, nli, deberta, sentence-embeddings, minilm, tesseract.js, webllm, webgpu, spaced-repetition, sm-2, localstorage, playwright, html, css

**Technologies, frameworks, APIs, AI models:** Vite, vanilla JS; transformers.js with Xenova/nli-deberta-v3-xsmall (NLI) and all-MiniLM-L6-v2 (embeddings); WebLLM with Llama-3.2-1B-Instruct / Qwen2.5-1.5B-Instruct (experimental); tesseract.js; Playwright and node:test; Vercel hosting. No hosted AI APIs, no API keys.

**AI-use disclosure:** Built with Claude Code and Codex; the team reviewed, directed and tested all code.

**Judging fit (official weights):** Best AI Use & Ethics 25% (on-device neural answer checking, abstention, measured benchmark with caveats, privacy); Social Impact 25% (free, no account or API key, answers processed on-device, English factual sections; the app needs a connection for its first-use model downloads of about 110 MB; no student trial has been run yet, a consent-based protocol is in docs/STUDENT_TRIAL.md); Coding 20% (modules, tests, frozen benchmark, e2e); UX & Accessibility 15% (keyboard keys, labelled controls, mobile layout checked, source highlighting); Creativity 15% (source-backed answer checking plus spaced repetition).

## Testing instructions for judges
1. Open https://chaptercoach.vercel.app (no login).
2. Click **Photosynthesis** (or any sample). First run downloads a ~23 MB embedding model; questions appear with the engine named.
3. Answer a question; the source sentence is highlighted in the chapter panel. For an "Explain" question, type an answer in your own words; the first time, an ~87 MB NLI model downloads, then you get a verdict (supported / contradicts / needs checking) and the closest source sentence.
4. Open **Answer-check lab**: click "A correct paraphrase" then "Compare both checkers", then "A contradiction". The old marker accepts the contradiction; the new check flags it.
5. **Progress & forecast**: click **Load SIMULATED 14-day history (demo)** (labelled fake data) and **Skip one day (demo)**.
6. **Trust & method**: held-out benchmark table, span/overlap numbers, limits.
7. Optional: paste your own text or upload a photo of a page (OCR). Experimental: the on-device language model (WebGPU, ~1 GB; usually falls back to rules).

## Demo video script (target 3:15; limit 2-5 min)
| Time | Show | Say |
|---|---|---|
| 0:00-0:15 | Home page | "Making revision cards from my own textbook takes time, and AI-written quizzes can be wrong. ChapterCoach makes source-linked practice, checks my answers against the textbook sentence, and schedules what to revise. It runs on my device with no account and no API key." |
| 0:15-0:40 | Click Photosynthesis; questions appear (point to engine line) | "One click on a sample chapter. I get ten questions graded easy to hard, and the app says which engine wrote them: rules for the templates, with MiniLM embeddings helping on-device." |
| 0:40-1:10 | Answer an MCQ; show highlighted source and the "source located" chip | "Every question shows the textbook sentence it came from, highlighted in the chapter. That check confirms the question points at a real sentence; it does not prove the wording is true." |
| 1:10-2:00 | Practise an Explain question: type a vague fragment ("a plant needs sunlight") and see "needs checking"; then the Answer-check lab: paraphrase, then contradiction | "Here is the AI part. A student writes: plants produce their own food from sunlight. The old word-overlap marker only gives partial credit. The new check, a small NLI model running in my browser, says the source supports it. Now the answer 'photosynthesis is NOT the process...'. The old marker approves it, because the words overlap. The NLI model says it contradicts the source. When it is unsure, it says 'needs checking' and lets me compare with the source and rate myself." |
| 2:00-2:25 | Trust tab benchmark table | "On 72 labelled answers from passages we froze before tuning, the new check wrongly accepted none of 24 contradictions, versus 14 for word overlap and 22 for overlap plus MiniLM similarity. It accepted 75% of correct paraphrases and abstained on 14%. The benchmark is small and written by us, so treat it as evidence, not a guarantee." |
| 2:25-2:45 | Upload a real photo of a textbook page (not an app screenshot), show OCR text | "For my own textbook I photograph a page; tesseract reads it on-device. I check the text, then generate." |
| 2:45-3:10 | Progress tab, simulated history | "SM-2 schedules reviews. This history is simulated and labelled as such, so you can see the 30-day forecast: blue if I review on schedule, orange if I don't. It is a model fitted to my answers, not proof of learning." |
| 3:10-3:25 | Repo / URL | "I also tried an on-device language model to write questions; small models were unreliable, so that stays experimental. Built with Claude Code and Codex; I reviewed, directed and tested all code. Link below." |

Shot list: 01-home, 02-question, 03-answered-source-highlighted, 10-answer-check-lab, 06-trust, a real photo of a textbook page (record yourself; do not use 07-ocr.png, which is a synthetic image), 05-progress-forecast.

## Owner checklist
- [ ] **Check your age.** Participants must be under 18 at entry; you turn 18 in January 2027. Register and submit in December 2026 or before your birthday, not in February.
- [ ] Register on Devpost for Teens in AI Global Challenge 2027 and accept its terms (the build agent did not register).
- [ ] **Fill in the organisers' prize registration form** (linked on the hackathon overview page); required to be eligible for prizes.
- [ ] Re-read the official rules page for anything that changed (AI core component, age, team size 1-5).
- [ ] Open the live URL once on your phone and laptop; click through the testing steps above.
- [ ] Record the 2-5 min demo video from the script (use your own voice), upload to YouTube/Vimeo as public or unlisted, paste the link.
- [ ] Paste the Devpost fields above, add repo + live URLs, tags, choose the track *AI for Education & Access to Learning*, choose a team name.
- [ ] Optional but valuable: run the 5-8 student pilot in docs/STUDENT_TRIAL.md and add the real counts (with sample size) to the write-up; otherwise say no trial was run.
- [ ] Optionally replace "SIMULATED" demo claims only if you gather real usage (do not invent users or metrics).
- [ ] Click Submit yourself before the deadline (16 Feb 2027 00:15 IST) and before turning 18.
