# Small student trial: protocol (NOT YET RUN)

**Status: no student has used ChapterCoach in a structured trial. This file is a protocol for the owner. Do not report any result until it has actually been run.**

## Why
Social Impact is 25% of the judging, and the project currently has a plausible need but no observed use. A small, honest trial is worth more than another feature.

## Who and consent
- 5-8 classmates or siblings, ideally a mix of devices (a phone and a laptop) and connection quality.
- Ask for verbal or written consent from each student (and a parent for under-18s where your school or the organisers expect it). No names or contact details are stored; record only "S1, S2...".
- Tell them: it is a school-project prototype, answers stay on their device, and they can stop at any time.

## Task (10-15 minutes each)
1. Give an unfamiliar textbook section (paste it, or photograph the page: use a section that is NOT one of the three samples).
2. Ask them to generate questions and practise at least 5, including 2 "Explain" questions written in their own words.
3. Ask them to press **"This check looks wrong"** whenever they disagree with a verdict (this saves the case on their device; export it from Progress > Export JSON).

## Record on paper (do not invent numbers)
| Item | How |
|---|---|
| Device and connection | phone/laptop, rough speed |
| Time from opening the page to the first usable question | stopwatch, include the first-use model downloads |
| Questions disputed as wrong or confusing | count, with a short note |
| Explanations: verdict the app gave vs what a teacher/the student thinks is right | table of agreements and disagreements |
| Would they use it again, and what stopped them | 1-2 sentences, in their words |

## Reporting rules
- Report counts exactly ("5 students; 3 finished all questions"), with the sample size every time.
- Never claim learning gains, retention improvement or "students loved it" from this; say what was observed.
- Report problems (slow downloads, wrong verdicts) as prominently as successes.
- Keep the raw table in this folder (without names) if you want it linked from the write-up.

## Round-4 addition: useful-task comparison and misconception evidence

Preparation only; no participants or results have been added.

- Choose two unfamiliar, similarly sized real textbook sections, A and B, outside the bundled samples and frozen benchmarks. Record citation and section length. Do not modify or train against the frozen sets.
- Alternate order across participants: half use their usual preparation method on A then ChapterCoach on B; half reverse tool/order. Predefine the endpoint: **five usable, source-correct practice questions**, checked by a teacher/peer. Record elapsed time and number of usable questions at a fixed 10-minute cutoff for both methods, including unfinished attempts. This small convenience sample does not establish a causal speed or learning benefit.
- Record first usable question, fifth usable question, first neural explanation verdict and completed correction→rating separately. Distinguish cold page/model transfer from cached inference. Note model bytes, device/browser, connection, cancellation and failure. Do not silently omit slow/failed attempts.
- For each explanation, keep anonymized source/question/answer, the app's verdict and an independent teacher/peer label (**complete, incomplete, incorrect, unclear**). Freeze these unfamiliar labels in a new dated file *before* looking at aggregate results or tuning anything. Report false approvals, false rejections and abstentions separately, with denominators. If no independent label is available, call it a disagreement, not an established model error.
- A misconception correction needs a before/after answer, source citation and the independent label. Keep the student's own recall rating separate from the model verdict. Record source-revealed answers as assisted, not successful unaided recall or proven retention.
- Use the header-only `STUDENT_TRIAL_RECORD.csv` as a worksheet. Keep names, contact details, identifiable screenshots and consent records out of the repository. Get permission before publishing any quote or answer text.

Report all recruited/consented/completed counts, timeouts and disputed questions. For 5–8 students, describe observed usability and preparation time, not broad adoption or retention gains. Update the README evidence panel only after actual data collection and review.
