# Historical improvements — 2 December 2026 (judge-panel pass)

**Historical developer report, preceding Round 4.** Source feature commit `39f46f7`, tests `eb970e5`, documentation `9c562da`; local base `9ec0fcc`. The reported deployment below does not identify its published commit/build and was not independently reproduced. It does not describe the current local pass. See [release status](docs/RELEASE_STATUS.md). Round 4 removes automatic model preloading and changes checker behavior; the counts and timings below stay historical. Screenshots in `docs/screenshots/` also predate Round 4; exact source build capture identities were not recorded.

## Internal mock score (not independent judging)
Weights: Best AI Use & Ethics 25 · Social Impact 25 · Coding & Implementation 20 · UX & Accessibility 15 · Creativity 15.

| Criterion | Before | After | Why it moved |
|---|---|---|---|
| AI use & ethics (25) | 19 | 20 | Abstention ("needs checking") was buried in Trust-tab prose; now explained in plain language on the home screen and inline on every "needs checking" verdict. Model roles visible in a status panel. |
| Social impact (25) | 15 | 15 | Unchanged: still no student trial, English-only. Biggest remaining gap. |
| Coding (20) | 16 | 16 | Already strong (77 unit/UI tests, frozen benchmarks). New test + e2e for the instant path. |
| UX & accessibility (15) | 9 | 12 | First 30 s no longer blocked by a 23–110 MB download; mobile source pane no longer sticky/overlong; h1, tabpanel landmark, arrow-key tabs, 44px targets, reduced motion, labelled progress bars. |
| Creativity (15) | 11 | 11 | Unchanged. |
| **Total** | **70** | **74** | Judges' estimate, not a measurement. |

Top 5 changes a 3-minute judge would value (1–4 implemented today):
1. **Instant one-tap sample** — DONE. Rules + lexical engine, no download; questions and a source highlight in well under a second (80 ms in headless Chromium on the live site).
2. **Progressive, visible model loading** — DONE. "On-device AI status" panel shows the built-in verifier, MiniLM (~23 MB) and DeBERTa NLI (~87 MB) with per-model download %, MB and retry. Background preload only on Wi-Fi/ethernet or fast non-touch desktop (never Save-Data); otherwise a button, to respect phone data.
3. **Plain-language "How the AI works" + "Why needs checking?"** — DONE.
4. **Mobile + accessibility polish** — DONE (see table above).
5. **Real evidence of impact (student trial, physical-phone timing)** — NOT DONE: needs the owner and real students; nothing was invented.

Benchmarks and headline numbers were not touched (no frozen file or result JSON edited).

## Verification
- `npm test`: 77/77 (76 previous + 1 new quick-start UI test).
- `npm run build`: OK.
- `scripts/e2e.mjs` (Playwright): 21/21 locally and **21/21 against https://chaptercoach.vercel.app** after deploy, including the new phone-viewport quick-start checks (no Hugging Face/WASM request, source highlight, no horizontal overflow). Cold lab check incl. ~110 MB download: 17.0 s on this Mac's connection (headless desktop, not a phone).
- `scripts/workflow-e2e.mjs`: 11/11 locally.
- Live bundle verified to contain the new hero text.

## Commits
- `feat: instant one-tap sample, visible on-device AI status …`
- `test: quick-start UI test and phone e2e …`
- `docs: …` (this file, README "Try it in 30 seconds", SUBMISSION_PACKAGE judge steps and video 0:15–0:40)

## Left for the owner
- On a real mid-range Android phone and an iPhone: tap the instant sample, then "Load the AI answer checker", note cold and cached times, and answer one Explain question. Report the times only if you measured them.
- Re-record the video using the new 0:15–0:40 shot (instant sample + AI status panel).
- Run the 5–8 student pilot (docs/STUDENT_TRIAL.md) if possible. It is the biggest score lever (Social Impact 25%).
- Confirm eligibility (under 18 at entry), fill the organisers' prize form, then submit yourself before Tue 16 Feb 2027 00:15 IST.
