# SUBMISSION PACKAGE — ChapterCoach (Teens in AI Global Challenge 2027)

**Preparation status (3 December 2026):** the live site serves the Round-5 commit (Vercel `dpl_7yCvumh8SKtexZFEfxFhE53afKVV`): the Round-4 checker, the accessibility pass, and the Round-5 dependence/quantity fixes. Automated live smoke test: 21/21. See [release status](docs/RELEASE_STATUS.md). Still outstanding: the student trial, independent labels, physical-phone timings, and the final narrated video with a real textbook photo.

- **Repo (public):** https://github.com/Nishantbhavsar2009/chaptercoach
- **Live demo:** https://chaptercoach.vercel.app (no login, no sign-up)
- **Devpost:** https://teens-in-ai.devpost.com/
- **Track to select:** AI for Education & Access to Learning
- **Team name:** **⚠ OWNER ACTION — NOT YET CHOSEN.** Pick the final team name and enter it on Devpost yourself (suggestion: "ChapterCoach"). Nothing in this package fills it in.
- **Presentation video link (required, 2–5 minutes):** **⚠ OWNER ACTION — NO LINK YET.** Record/narrate the final video, review it, upload it yourself, and paste its accessible URL here and on Devpost: `<FINAL VIDEO URL — owner to add>`. The local silent draft below must not be submitted as-is.
- **Deadline:** 15 Feb 2027, 11:45 PM PKT = **Tue 16 Feb 2027, 00:15 IST**. Participants must be under 18 at entry; **owner must confirm age and entry eligibility directly**. The earlier January-birthday statement is unverified. [Official overview](https://teens-in-ai.devpost.com/) and [rules](https://teens-in-ai.devpost.com/rules) checked 2 December 2026; no registration/submission was performed.

## Devpost fields

**Title:** ChapterCoach: practice questions with sources, scheduled for you

**Tagline (short description):** Turn English factual textbook sections into source-linked practice. On-device answer checking flags uncertainty; explicit recall ratings schedule revision.

**Inspiration.** Making revision cards from my own textbook takes time, and quizzes written by AI can be wrong with no way to check them. I wanted something a school student can open with no account or API key, where every question points at the textbook sentence it came from, and where a student's own explanation is judged against that sentence by a model running on their device.

**What it does.** Pick a sample, paste an English factual section, or photograph a page (OCR). ChapterCoach writes about ten multiple-choice, fill-in and explanation questions, with cited source sentences. For explanations, on-device NLI checks source → answer support/contradiction, then answer → required source meaning for focused questions. MiniLM measures similarity and retrieves a corrective sentence. Uncertainty, changed quantities or failed checks require comparing with the source and explicitly rating recall. The conservative check can abstain on valid concise answers; it is not a validated grader or unit-conversion calculator. SM-2 schedules revision; a 30-day forecast models recall from answer history, without claiming measured learning. Progress stays in localStorage. AI checking first use downloads about 110 MB, with an explicit load/check choice; quick practice and self-check need no model download; loading has cancel/retry and reduced-assistance paths. Cancelling stops waiting; underlying transfers may continue. Reliable offline reopening is not promised.

**How we built it.** Vite and vanilla JS, hosted on Vercel. Rules write source-linked question templates. DeBERTa NLI and MiniLM run through transformers.js on the device; tesseract.js handles OCR. Conservative guards send detected scientific substitutions and uncertain spelling to self-check. Templates now explicitly ask for a definition, dependence or energy conversion where supported; full source citations remain visible. Explanation checks also refuse credit for added or reversed dependence/proportionality claims, changed "unless"/"if" conditions, swapped reactants and products, and changed counts written as words ("six molecules of water"), and they check an answer against related chapter sentences, not just the narrowed reference. Automated unit and UI integration tests cover the correction/rating loop, cancellation, opt-in downloads, imports and scheduling. The current build is published at https://chaptercoach.vercel.app; on 3 December 2026 an automated headless-Chromium smoke test (scripts/e2e.mjs) passed against it (see docs/RELEASE_STATUS.md for the exact build). It has not yet been tested on a physical phone or with a screen reader.

**Challenges.** Reviews found true fragments earning credit, silent truncation before a false ending, and negated fill answers passing. Regressions now check full-pair token overflow, contractions/alternatives and conservative semantic completeness. A literal-focus gate was too weak: repeating a term did not demonstrate understanding. Reciprocal NLI reduces false acceptance but increases self-checks. Separate quantity tests also exposed confident rejection of valid unit conversions, so changed quantities/units now require self-check. These fixes address observed failures without claiming reliable grading for all student answers. Small local LLMs still repeat themselves and break JSON; that generation path remains experimental.

**Accomplishments and limits.** In the current cached-model diagnostic, none of 24 unsafe answers received automatic approval: all required self-check. Four of five valid full answers and one targeted concise answer were accepted; one valid CO2/H2O paraphrase was falsely rejected. On the unchanged 72-case source-consistency set, the current checker approved 0/24 contradictions and 0/24 wrong answers, accepted 17/24 paraphrases and abstained on 11/72; the old word-overlap baseline approved 14/24 contradictions. On the unchanged 56-case challenge it approved 0/40 non-complete and 14/16 complete answers, with 26/56 self-checks. A separate Round-5 set of 45 developer-authored cases (dependence, condition, quantity and reactant/product changes) went from 6/31 unsafe answers approved to 0/31, while valid controls accepted rose from 12/14 to 13/14. These small self-authored sets are regression evidence, not independent validation. Extra safety reduced paraphrase acceptance from the earlier 18/24. No students, learning gains, preparation-time savings or phone-speed results are claimed.

**What we learned.** "Overlaps with the source" is not "agrees with the source". A small NLI model catches negations, antonyms and swapped roles that similarity cannot, and abstaining is better than a confident mistake. A 1B-parameter model is not yet good enough to write reliable questions unsupervised.

**What's next.** Real student testing (so far none; a consent-based protocol is written), better question writing with a task-specific model, more languages (Hindi first), PDF chapters, teacher-shared chapter packs, and testing the forecast against real outcomes (today it is a model, not evidence of learning gains).

**Built with (tags):** javascript, vite, vercel, transformers.js, onnx, nli, deberta, sentence-embeddings, minilm, tesseract.js, webllm, webgpu, spaced-repetition, sm-2, localstorage, playwright, html, css

**Technologies, frameworks, APIs, AI models:** Vite, vanilla JS; transformers.js with Xenova/nli-deberta-v3-xsmall (NLI) and all-MiniLM-L6-v2 (embeddings); WebLLM with Llama-3.2-1B-Instruct / Qwen2.5-1.5B-Instruct (experimental); tesseract.js; Playwright and node:test; Vercel hosting. No hosted AI APIs, no API keys.

**AI-use disclosure:** Built with Claude Code and Codex. Automated checks and limitations are documented; owner review of the final release is pending.

**Judging fit (official weights):** Best AI Use & Ethics 25% (local neural checking, abstention, separate measured evaluations and caveats); Social Impact 25% (free, no account/API key, local processing, English factual sections; AI checking first use needs ~110 MB; quick practice/self-check need no model download; no trial yet, protocol in docs/STUDENT_TRIAL.md); Coding 20% (unit/integration tests, frozen evaluations and opt-in browser workflows); UX & Accessibility 15% (labelled controls, landmarks, keyboard ratings, reduced-motion support, cancel/retry, scrollable Trust tables; Lighthouse accessibility 100 and 0 axe-core violations across 9 desktop/phone states on the live build; screen-reader and physical-phone verification pending); Creativity 15% (source-linked checking plus explicit recall scheduling).

## Testing instructions for judges
On 3 December 2026, the draft-video script ran steps 2–6 against the live build `ae3823b`, and `scripts/e2e.mjs` covered OCR from step 7 (headless Chromium, laptop). Re-check on the final published build before submitting. Judges can use https://chaptercoach.vercel.app instead of step 1.

1. Run `npm install`, `npm run dev`, then open the local URL. No account or key is required.
2. Choose **Try a Motion explanation (instant practice)**. It opens a normal generated explanation asking what acceleration depends on, without model transfer.
3. Answer: “The acceleration of an object depends on the net torque acting on it and on its mass.” (or tap the example button **Subtly wrong: torque instead of force**, which fills in the same text; the other two examples show a **Not quite** and a **Correct ✓** verdict). **Check answer** downloads ~110 MB if needed; **Self-check without download** bypasses it. The changed-science case requires self-check. Inspect the cited sentence: it says **net force**.
4. Choose **Revise explanation**, replace torque with force and check again. This is a source-supported correction, not a claim about an observed learner. No review is saved before an explicit rating. Choose **Good** (or a self-rating if models are unavailable). Seeing the source counts as a hint, so the card returns in one day.
5. Complete the session or open Progress to inspect the scheduled review. The demo clock and simulated history are labelled controls, not impact evidence.
6. Open **Trust & method**. The current panel reports false approvals, false rejection and abstention separately; historical tables stay labelled historical. A valid CO2/H2O paraphrase still fails in the new diagnostic.
7. For your own text, paste an English factual section or upload a page; inspect OCR text before generating. Source checks locate spans rather than prove truth. Retry/cancel and reduced assistance remain available.

## Devpost gallery (ready to upload)
Six 1600×900 PNGs and a 1:1 thumbnail are in [`media/gallery/`](media/gallery/CAPTIONS.md), captured from the live build on 3 December 2026. Captions and upload order are in `media/gallery/CAPTIONS.md`. A 9-second hero GIF (`media/hero.gif`, 1.6 MB) shows the torque → self-check → revise loop; use it as the README/Devpost header. The simulated forecast history is labelled SIMULATED in the image and the caption. Phone images come from a viewport, not a physical phone.

## Demo video script (target 2:55; owner must record)

**Silent draft available locally (not uploaded, not committed):** `media/video/draft-demo.mp4` (2:56, 1280×720, silent), `draft-demo-captioned.mp4` (the voiceover lines below burned in as captions) and `draft-demo.srt` (the same lines, timed to the shots). A Playwright script drove the live site through the shot list below; the models were pre-cached, so it does not show a cold download. Regenerate it with `node scripts/media/video.mjs <url> <profile-dir> <out-dir>`, then run `captions.mjs` and `encode-captioned.sh`. It is a **pacing guide to narrate over**. The final video should use your own voice and, ideally, a real textbook photo through OCR. In the draft's captions, one line differs from the table: "This recording must state whether models were already cached" became "In this draft recording the models were already cached." Do not publish the draft as-is.


| Time | Show | Voiceover |
|---|---|---|
| 0:00–0:15 | Own textbook section or the clearly labelled original sample | “ChapterCoach turns my English textbook section into practice, shows the source behind each check, and schedules what to revisit.” |
| 0:15–0:30 | Motion explanation entry, model-status panel | “Practice starts immediately. The AI checker downloads separately, about 110 MB; I choose when to load it. This recording must state whether models were already cached.” |
| 0:30–1:00 | Torque answer → self-check → cited force sentence → revise → recall rating | “This changes force to torque. The app asks me to inspect the source. I correct it, then explicitly rate recall. Because I saw the source, it schedules this sooner.” |
| 1:00–1:25 | Next review / Progress | “The rating updates spaced repetition. This is a working task demonstration; no student trial or learning benefit has been measured.” |
| 1:25–2:00 | Current evidence panel | “None of 24 unsafe diagnostic answers was approved; all required self-check. Five of six valid examples were accepted; one was wrongly rejected. These examples are developer-written, not independent validation.” |
| 2:00–2:25 | Frozen-set evidence and a limitation | “On 72 frozen source-consistency cases, no contradiction was approved, compared with 14 of 24 for word overlap. It accepted 17 of 24 paraphrases. Safety rules increased abstention; this remains fallible.” |
| 2:25–2:45 | Download cancellation and source/self-check fallback | “Text is processed on-device, with no account or API key. A real device timing still needs measuring. Cancelling stops waiting; transfers may continue.” |
| 2:45–2:55 | Repo/URL and disclosure | “Built with Claude Code and Codex, with human direction and review. Real student testing and modest-device measurements are the next evidence we need.” |

Record only behavior reproduced on the final published build. Replace the device/pilot lines with actual counts and timings only after measuring them. Use real page OCR only if freshly verified; the historical OCR screenshot is synthetic. Historical screenshots were not refreshed in Round 4.

## Owner checklist
- [ ] **Confirm your age and entry eligibility directly.** Participants must be 13+ and under 18 at entry; the earlier birthday assumption has not been verified.
- [ ] Register on Devpost for Teens in AI Global Challenge 2027 and accept its terms (the build agent did not register).
- [ ] **Fill in the organisers' prize registration form** (linked on the hackathon overview page); required to be eligible for prizes.
- [ ] Re-read the official rules page for anything that changed (AI core component, age, team size 1-5).
- [ ] After separately authorized publication, verify the final live URL on laptop and a modest phone. Record cold/cached sample → explanation → explicit rating → next review times, model transfer sizes, cancelled/failing load fallback, and Trust table scrolling. Do not copy historical desktop timings as current phone evidence.
- [ ] Record the 2-5 min demo video from the script (use your own voice). Use `media/video/draft-demo-captioned.mp4` as a pacing guide, and photograph a real textbook page for the OCR shot. State whether the models were cached. Upload to YouTube/Vimeo as public or unlisted and paste the link.
- [ ] Upload the six gallery images and the square thumbnail from `media/gallery/`, with the captions in `CAPTIONS.md`.
- [ ] Paste the Devpost fields above, add repo + live URLs, tags, choose the track *AI for Education & Access to Learning*, choose a team name.
- [ ] Optional but valuable: run the 5-8 student pilot in docs/STUDENT_TRIAL.md and add the real counts (with sample size) to the write-up; otherwise say no trial was run.
- [ ] Keep simulated history labelled SIMULATED. Record actual trial outcomes separately; never relabel generated data as real usage.
- [ ] Click Submit yourself before the deadline (16 Feb 2027 00:15 IST) after confirming eligibility under the official entry rules.
