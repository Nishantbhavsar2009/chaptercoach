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

**Inspiration.** Students revise by re-reading. Flashcards and spaced repetition work better, but making cards from your own chapter is slow, hosted AI tools need accounts or keys (and many exclude under-18s), and AI-written questions can be wrong with no way to check. I wanted a tool a school student can open on a phone with no account, where every question can be verified against the textbook sentence it came from.

**What it does.** You pick a sample chapter, paste text, or photograph a page (OCR). ChapterCoach writes about ten multiple-choice, fill-in and "explain" questions graded Easy/Medium/Hard. Each question is checked by a grounding verifier: its source span must exist, contain the answer, match the question, and for multiple choice no wrong option may also be stated in the source. Failing questions are dropped and counted. You answer, get marked, and the source sentence is highlighted in the chapter. SM-2 spaced repetition schedules each question and a Progress tab shows a 30-day retention forecast fitted to your own answers. Progress stays in your browser's localStorage; there are no accounts.

**How we built it.** Vite + vanilla JS on Vercel. A deterministic engine selects definitional sentences, extracts key terms and builds cloze/MCQ items; MiniLM sentence embeddings (transformers.js, WASM) pick distractors, check grounding and mark free-text answers. tesseract.js does OCR. An optional, experimental WebLLM engine (Llama-3.2-1B or Qwen2.5-1.5B on WebGPU) can write questions, but everything it writes goes through the same verifier. The UI always says which engine produced the questions. Tests cover SM-2, the forecast fit, marking and text handling; a groundedness evaluation and a Playwright smoke test run against the live site.

**Challenges.** Keyword extraction without a POS tagger produced verbs and adjectives as "key terms", so I added a small lexicon plus noun-likeness statistics. Small on-device LLMs repeat themselves and break JSON; a WebLLM grammar option crashed, so I removed it and rely on tolerant parsing plus the verifier. Headless browsers have no WebGPU, so automated tests cover the fallback path and the LLM path was checked by hand.

**Accomplishments.** On the three bundled chapters 39 of 40 candidate questions passed grounding (97.5%, high by construction). The verifier rejected 100% of 138 synthetic corruptions (wrong span, fabricated or plausible-but-unsupported answer, off-topic stem, forged span) and accepted all 30 clean questions. The whole app works offline-ish: if the embedding model cannot download, a lexical fallback still produces verified questions.

**What we learned.** "Grounded" is a useful, checkable property that is different from "true". A 1B-parameter model is not yet good enough to write reliable questions unsupervised, which is exactly why verification matters. SM-2 intervals plus a one-parameter fit give a forecast that is easy to explain.

**What's next.** Better distractor ambiguity detection (e.g. "salt" vs "sodium chloride"), more question types, Hindi and other languages, PDF chapters, teacher-shared chapter packs, and testing the forecast against real student outcomes (so far it is a model, not evidence of learning gains).

**Built with (tags):** javascript, vite, vercel, webllm, webgpu, transformers.js, onnx, tesseract.js, sentence-embeddings, llama-3.2, qwen2.5, spaced-repetition, sm-2, localstorage, playwright, html, css

**Technologies, frameworks, APIs, AI models:** Vite, vanilla JS; transformers.js with all-MiniLM-L6-v2; WebLLM with Llama-3.2-1B-Instruct / Qwen2.5-1.5B-Instruct (experimental); tesseract.js; Playwright and node:test for testing; Vercel hosting. No hosted AI APIs, no API keys.

**AI-use disclosure:** Built with Claude Code and Codex; the team reviewed, directed and tested all code.

## Testing instructions for judges
1. Open https://chaptercoach.vercel.app (no login).
2. Click **Photosynthesis** (or any sample). First run downloads a ~23 MB embedding model (a few seconds); questions appear with the engine named.
3. Answer a question; the source sentence is highlighted in the chapter panel.
4. Open **Progress & forecast**, click **Load SIMULATED 14-day history (demo)** to see the forecast (clearly labelled as fake data), and **Skip one day (demo)** to watch SM-2 bring cards back.
5. Open **Trust & method** for the measured groundedness numbers and negative controls.
6. Optional: paste your own text, or upload a photo/screenshot of a page (OCR). Optional/experimental: choose the on-device language model (needs WebGPU and a ~1 GB download; the rules engine tops up).

## Demo video script (target 3:00; limit 2-5 min)
| Time | Show | Say |
|---|---|---|
| 0:00-0:20 | Home page | "Revising by re-reading doesn't work, and AI quiz tools need accounts or keys, and can make things up. ChapterCoach turns any chapter into practice questions where every question shows the sentence it came from. It runs entirely in your browser." |
| 0:20-0:50 | Click Photosynthesis; questions appear (point to engine line and "14/14 passed grounding check") | "One click on a sample chapter. In a few seconds I get ten questions, graded easy to hard. The app tells me which engine wrote them: rules plus a small embedding model running on my device. Every candidate was checked against its source before I saw it." |
| 0:50-1:30 | Answer 2 questions; show highlighted source, rating buttons, peek button | "I answer, it marks me, and the source sentence is highlighted in the chapter so I can check the question myself. If I peek at the source, it counts as a hint and the card comes back sooner. I tell it how hard it felt and SM-2 schedules the next review." |
| 1:30-1:55 | Upload the OCR screenshot (docs/screenshots/07-ocr.png or a textbook photo) | "For my own textbook I can photograph a page. Text is read on-device with tesseract.js. I check the text, then generate." |
| 1:55-2:30 | Progress tab: load simulated history (say it is simulated), show chart, skip a day | "This is simulated data, labelled as such, so you can see the forecast. The blue line is predicted recall if I review on schedule; orange is if I do nothing. The curve is fitted to my own answers, and it is an estimate, not proof of learning." |
| 2:30-2:50 | Trust tab | "Here are the measured results: 39 of 40 candidates grounded on the bundled chapters, and the verifier rejected every one of 138 deliberately corrupted questions. I also tested an on-device LLM; small models were unreliable, so it is marked experimental and its output is verified the same way." |
| 2:50-3:00 | Home / repo URL | "ChapterCoach: no account, no key, nothing leaves your device. Built with Claude Code and Codex; I reviewed, directed and tested all code." |

Shot list: 01-home, 02-question, 03-answered-source-highlighted, 07-ocr, 05-progress-forecast, 06-trust (in docs/screenshots/). Record the live site at 1280x800, light mode.

## Owner checklist
- [ ] **Check your age.** Participants must be under 18 at entry; you turn 18 in January 2027. Register and submit in December 2026 or before your birthday, not in February.
- [ ] Register on Devpost for Teens in AI Global Challenge 2027 and accept its terms (the build agent did not register).
- [ ] **Fill in the organisers' prize registration form** (linked on the hackathon overview page); required to be eligible for prizes.
- [ ] Re-read the official rules page for anything that changed (AI core component, age, team size 1-5).
- [ ] Open the live URL once on your phone and laptop; click through the testing steps above.
- [ ] Record the 2-5 min demo video from the script (use your own voice), upload to YouTube/Vimeo as public or unlisted, paste the link.
- [ ] Paste the Devpost fields above, add repo + live URLs, tags, choose the track *AI for Education & Access to Learning*, choose a team name.
- [ ] Optionally replace "SIMULATED" demo claims only if you gather real usage (do not invent users or metrics).
- [ ] Click Submit yourself before the deadline (16 Feb 2027 00:15 IST) and before turning 18.
