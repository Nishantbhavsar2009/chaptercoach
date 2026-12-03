# Devpost gallery: ChapterCoach

Captured on **3 December 2026** from the live site https://chaptercoach.vercel.app (deployment recorded in `docs/RELEASE_STATUS.md`). Headless Chromium on a laptop: 1280×720 viewport at 1.25× scale, giving 1600×900 PNGs. The phone shots use a 390×844 viewport at 2×. **They were not taken on a physical phone.** The answer-check models were already in the browser cache. Upload in this order. Devpost captions are below.

| # | File | Caption |
|---|---|---|
| 1 | `01-grounded-question.png` | Every question cites its source: answer it and the sentence it came from lights up in the chapter. |
| 2 | `02-paraphrase-accepted.png` | A correct paraphrase in the student's own words: the on-device NLI check finds the source supports it. |
| 3 | `03-contradiction-caught.png` | The 30-second demo: word overlap accepts "is not the process…", and the on-device NLI check flags the contradiction. |
| 4 | `04-schedule-forecast.png` | Spaced repetition plus a 30-day retention forecast. This history is SIMULATED and labelled in the app; it is not student data. |
| 5 | `05-trust-tab.png` | Trust & method: false approvals, false rejections and self-checks reported separately, with the limits stated. |
| 6 | `06-mobile.png` | On a phone-sized screen: start instantly, answer, and see the source highlighted. (Viewport screenshots, not a physical-device test.) |

**Thumbnail (1:1):** `thumbnail-square.png` (1080×1080). Caption: "Practice from your textbook; every question is linked to its source sentence."

Total size of the PNGs: about 1.3 MB.

## How these were made (reproducible)
1. `node scripts/media/gallery.mjs https://chaptercoach.vercel.app /tmp/raw /tmp/profile` captures the raw frames. It runs the real flows (quick start, answer-check lab, Motion explanation, simulated history, Trust tab, phone viewport).
2. `node scripts/media/compose.mjs /tmp/raw media/gallery` copies and crops the frames, then builds the phone composite and the square thumbnail.

The pixels are unedited. The only added elements are the phone frames, the titles and the captions on the composites.
