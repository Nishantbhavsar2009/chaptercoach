# SUBMISSION PACKAGE — ChapterCoach (Teens in AI Global Challenge 2027)

**Preparation status — 2 December 2026:** this write-up describes the locally tested follow-up. No deployment or push was performed. Verify the final live build before copying these fields to Devpost; existing screenshots and earlier browser timings are historical. Student trial, physical-device timings and video remain undone.

- **Repo (public):** https://github.com/Nishantbhavsar2009/chaptercoach
- **Live demo:** https://chaptercoach.vercel.app (no login, no sign-up)
- **Devpost:** https://teens-in-ai.devpost.com/
- **Track to select:** AI for Education & Access to Learning
- **Team name:** (owner to choose; suggestion: "ChapterCoach")
- **Deadline:** 15 Feb 2027, 11:45 PM PKT = **Tue 16 Feb 2027, 00:15 IST**. Participants must be under 18 at entry; **owner must confirm age and entry eligibility directly**. The earlier January-birthday statement is unverified. [Official overview](https://teens-in-ai.devpost.com/) and [rules](https://teens-in-ai.devpost.com/rules) checked 2 December 2026; no registration/submission was performed.

## Devpost fields

**Title:** ChapterCoach: practice questions with sources, scheduled for you

**Tagline (short description):** Turn English factual textbook sections into source-linked practice. On-device answer checking flags uncertainty; explicit recall ratings schedule revision.

**Inspiration.** Making revision cards from my own textbook takes time, and quizzes written by AI can be wrong with no way to check them. I wanted something a school student can open with no account or API key, where every question points at the textbook sentence it came from, and where a student's own explanation is judged against that sentence by a model running on their device.

**What it does.** Pick a sample, paste an English factual section, or photograph a page (OCR). ChapterCoach writes about ten multiple-choice, fill-in and explanation questions, with cited source sentences. For explanations, on-device NLI checks source → answer support/contradiction, then answer → required source meaning for focused questions. MiniLM measures similarity and retrieves a corrective sentence. Uncertainty, changed quantities or failed checks require comparing with the source and explicitly rating recall. The conservative check can abstain on valid concise answers; it is not a validated grader or unit-conversion calculator. SM-2 schedules revision; a 30-day forecast models recall from answer history, without claiming measured learning. Progress stays in localStorage. First use downloads about 110 MB; loading has cancel/retry and reduced-assistance paths. Cancelling stops waiting; underlying transfers may continue. Reliable offline reopening is not promised.

**How we built it.** Vite + vanilla JS; existing demo hosted on Vercel. Rules generate question templates. Xenova/nli-deberta-v3-xsmall and all-MiniLM-L6-v2 run through transformers.js on WASM; tesseract.js provides OCR. Span/overlap checks locate answers in real source spans without proving semantic truth. Optional experimental WebLLM generation stays secondary, with per-engine totals. Node unit and UI lifecycle integration tests cover cancellation, failures, keyboard ratings, sanitized imports and scheduling. Cached real-model evaluations report source consistency and separate diagnostic sets. On 2 December 2026 the Playwright smoke suite passed 21/21 against the live site (headless Chromium, desktop + 390px phone viewport, including the instant sample) and the workflow suite passed 11/11 locally; neither is a physical-phone test.

**Challenges.** Reviews found true fragments earning credit, silent truncation before a false ending, and negated fill answers passing. Regressions now check full-pair token overflow, contractions/alternatives and conservative semantic completeness. A literal-focus gate was too weak: repeating a term did not demonstrate understanding. Reciprocal NLI reduces false acceptance but increases self-checks. Separate quantity tests also exposed confident rejection of valid unit conversions, so changed quantities/units now require self-check. These fixes address observed failures without claiming reliable grading for all student answers. Small local LLMs still repeat themselves and break JSON; that generation path remains experimental.

**Accomplishments.** The frozen 72-case **source-consistency** evaluation reproduced: 0/24 contradictions and 0/24 wrong answers accepted, 18/24 correct paraphrases accepted, 10/72 self-checks; word overlap accepted 14/24 contradictions and overlap plus MiniLM accepted 22/24. It does not measure question completeness. On the separate frozen 56-case challenge, current reciprocal checking accepted 0/40 non-complete and 15/16 complete answers, with 25/56 self-checks (the preserved historical result was 16/16 and 24/56). A new 16-case developer diagnostic accepted 0/8 incomplete fragments and 4/7 full paraphrases; one valid concise answer also required self-check. A separate numeric/unit diagnostic reports errors and equivalent conversions by class. All sets are small and self-authored; there are no independent student labels or learning outcomes. Earlier 14 ms Node and roughly 100 ms warm-browser timings measured the older source-consistency path, not cold startup or this follow-up's complete practice check.

**What we learned.** "Overlaps with the source" is not "agrees with the source". A small NLI model catches negations, antonyms and swapped roles that similarity cannot, and abstaining is better than a confident mistake. A 1B-parameter model is not yet good enough to write reliable questions unsupervised.

**What's next.** Real student testing (so far none; a consent-based protocol is written), better question writing with a task-specific model, more languages (Hindi first), PDF chapters, teacher-shared chapter packs, and testing the forecast against real outcomes (today it is a model, not evidence of learning gains).

**Built with (tags):** javascript, vite, vercel, transformers.js, onnx, nli, deberta, sentence-embeddings, minilm, tesseract.js, webllm, webgpu, spaced-repetition, sm-2, localstorage, playwright, html, css

**Technologies, frameworks, APIs, AI models:** Vite, vanilla JS; transformers.js with Xenova/nli-deberta-v3-xsmall (NLI) and all-MiniLM-L6-v2 (embeddings); WebLLM with Llama-3.2-1B-Instruct / Qwen2.5-1.5B-Instruct (experimental); tesseract.js; Playwright and node:test; Vercel hosting. No hosted AI APIs, no API keys.

**AI-use disclosure:** Built with Claude Code and Codex; the team reviewed, directed and tested all code.

**Judging fit (official weights):** Best AI Use & Ethics 25% (local neural checking, abstention, separate measured evaluations and caveats); Social Impact 25% (free, no account/API key, local processing, English factual sections; first use needs ~110 MB; no trial yet, protocol in docs/STUDENT_TRIAL.md); Coding 20% (unit/integration tests, frozen evaluations and opt-in browser workflows); UX & Accessibility 15% (labelled controls, keyboard ratings, cancel/retry, scrollable Trust tables; physical-phone verification pending); Creativity 15% (source-linked checking plus explicit recall scheduling).

## Testing instructions for judges
1. Open https://chaptercoach.vercel.app (no login).
2. Tap **▶ Start the Photosynthesis sample (instant, no download)** at the top. Questions appear immediately (rules + lexical matching, no model download; ~80 ms in our headless-Chromium e2e on the live site). The **On-device AI status** panel under each question shows the MiniLM (~23 MB) and DeBERTa NLI (~87 MB) models and their download progress; tap **Load the AI answer checker now** (it auto-starts in the background only when the browser reports Wi-Fi/ethernet, or a fast connection on a non-touch desktop, and never with Save-Data; iPhone Safari exposes no connection info, so there it waits for the button). The sample cards further down still run the fuller MiniLM path (~23 MB first).
3. Answer a question; the source sentence is highlighted in the chapter panel. For an "Explain" question, type an answer in your own words; the first time, an ~87 MB NLI model downloads, then you get a verdict (supported / contradicts / needs checking) and the closest source sentence.
   Try a complete paraphrase and a true-but-vague fragment. Use **Cancel check / self-check** if loading is slow, then rate recall explicitly; no schedule changes before a rating. A valid concise answer may still need self-check. Retry is available. Cold start within 30 seconds is a target, not a measured promise.
4. Open **Answer-check lab**: click "A correct paraphrase" then "Compare both checkers", then "A contradiction". The old marker accepts the contradiction; the new check flags it.
5. **Progress & forecast**: click **Load SIMULATED 14-day history (demo)** (labelled fake data) and **Skip one day (demo)**.
6. **Trust & method**: source-consistency benchmark, current completeness diagnostic, explicitly historical challenge table, span/overlap numbers and limits. In a 390px viewport, tables should scroll within labelled focusable regions; verify this on a real phone.
7. Optional: paste your own text or upload a photo of a page (OCR). Experimental: the on-device language model (WebGPU, ~1 GB; usually falls back to rules).

## Demo video script (target 3:15; limit 2-5 min)
| Time | Show | Say |
|---|---|---|
| 0:00-0:15 | Home page | "ChapterCoach turns English textbook sections into source-linked practice. An on-device model checks my explanation; when it is unsure, I compare with the source and rate recall before revision is scheduled." |
| 0:15-0:40 | Tap **Start the Photosynthesis sample (instant, no download)**; point at the On-device AI status panel | "One tap gives me practice questions straight away, with no download. The answer-checking AI, about 110 MB, loads in the background while I practise; the panel shows its progress. If loading is slow, I can cancel, self-check and retry." |
| 0:40-1:10 | Answer an MCQ; show highlighted source and the "source located" chip | "Every question shows the textbook sentence it came from, highlighted in the chapter. That check confirms the question points at a real sentence; it does not prove the wording is true." |
| 1:10-2:00 | Normal Explain question about raw materials: enter "A plant needs sunlight."; compare source; click "Partly" and show summary/next review; then lab contradiction | "This sentence is true, but it does not demonstrate the full source meaning. The checker asks for self-check. I compare, rate Partly, and only then does the schedule update. Self-rating is labelled separately from the model's verdict. In the lab, the old marker approves a negated claim; NLI flags the contradiction." |
| 2:00-2:25 | Trust tab benchmark table | "On 72 labelled answers from passages we froze before tuning, the new check wrongly accepted none of 24 contradictions, versus 14 for word overlap and 22 for overlap plus MiniLM similarity. It accepted 75% of correct paraphrases and abstained on 14%. The benchmark is small and written by us, so treat it as evidence, not a guarantee." |
| 2:25-2:45 | Upload a real photo of a textbook page (not an app screenshot), show OCR text | "For my own textbook I photograph a page; tesseract reads it on-device. I check the text, then generate." |
| 2:45-3:10 | Progress tab, simulated history | "SM-2 schedules reviews. This history is simulated and labelled as such, so you can see the 30-day forecast: blue if I review on schedule, orange if I don't. It is a model fitted to my answers, not proof of learning." |
| 3:10-3:25 | Repo / URL | "I also tried an on-device language model to write questions; small models were unreliable, so that stays experimental. Built with Claude Code and Codex; I reviewed, directed and tested all code. Link below." |

Shot list: 01-home, 02-question, 03-answered-source-highlighted, 10-answer-check-lab, 06-trust, a real photo of a textbook page (record yourself; do not use 07-ocr.png, which is a synthetic image), 05-progress-forecast.

## Owner checklist
- [ ] **Confirm your age and entry eligibility directly.** Participants must be 13+ and under 18 at entry; the earlier birthday assumption has not been verified.
- [ ] Register on Devpost for Teens in AI Global Challenge 2027 and accept its terms (the build agent did not register).
- [ ] **Fill in the organisers' prize registration form** (linked on the hackathon overview page); required to be eligible for prizes.
- [ ] Re-read the official rules page for anything that changed (AI core component, age, team size 1-5).
- [ ] After separately authorized publication, verify the final live URL on laptop and a modest phone. Record cold/cached sample → explanation → explicit rating → next review times, model transfer sizes, cancelled/failing load fallback, and Trust table scrolling. Do not copy historical desktop timings as current phone evidence.
- [ ] Record the 2-5 min demo video from the script (use your own voice), upload to YouTube/Vimeo as public or unlisted, paste the link.
- [ ] Paste the Devpost fields above, add repo + live URLs, tags, choose the track *AI for Education & Access to Learning*, choose a team name.
- [ ] Optional but valuable: run the 5-8 student pilot in docs/STUDENT_TRIAL.md and add the real counts (with sample size) to the write-up; otherwise say no trial was run.
- [ ] Optionally replace "SIMULATED" demo claims only if you gather real usage (do not invent users or metrics).
- [ ] Click Submit yourself before the deadline (16 Feb 2027 00:15 IST) and before turning 18.
