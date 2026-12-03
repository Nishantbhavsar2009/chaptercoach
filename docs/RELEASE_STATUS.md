# Release evidence

## Current publication: 3 December 2026 (Round 5)
| Field | Value |
|---|---|
| Published source | The Round-5 commit that adds this row (REVIEW5 fixes), deployed from that exact working tree before committing |
| Vercel deployment | `dpl_7yCvumh8SKtexZFEfxFhE53afKVV`, aliased to https://chaptercoach.vercel.app |
| Live bundle | `assets/index-CjOd7Hpe.js`, same as the local `npm run build` |
| Automated checks | `npm test` 125/125; `scripts/e2e.mjs` 21/21 on the local dist (python http.server) and 21/21 on the live URL (headless Chromium, laptop). Live cold first neural check 6.1 s locally served / warm ~135 ms; desktop numbers only |
| Not re-run | Lighthouse/axe (no UI markup changed), gallery and video (captured from `ae3823b`; the checker change does not alter those shots' verdicts but they were not re-captured) |

`docs/screenshots/` (8 PNGs) were overwritten by `scripts/e2e.mjs` during the live run above, so they now show the Round-5 live build (headless Chromium), replacing the older pre-Round-4 captures described further down.

Still not verified: a physical phone, a screen reader, cold/cached timings on mobile data.

## Previous publication: 3 December 2026 (presentation polish, historical)
| Field | Value |
|---|---|
| Published commit | `ae3823b` (accessibility and presentation polish on top of Round-4 `65f18da`) |
| Vercel deployment | `dpl_CMESZzT4rKpR2EmPhgGLzheSLeYr`, aliased to https://chaptercoach.vercel.app |
| Live bundle | `assets/index-Cn8G10lC.js`, identical to a local `npm run build` of `ae3823b` |
| Automated checks on the live URL | `scripts/e2e.mjs`: 21/21 (headless Chromium, laptop, 3 Dec 2026). Cold first neural check, including the ~110 MB model transfer, took 6.9 s on this laptop's connection; a warm check took 123 ms. These are desktop numbers, not phone evidence |
| Accessibility | Lighthouse (default mobile emulation, 3 runs): accessibility 94 → 100; best practices 100 → 100; SEO 100 → 100; performance median 100 → 100 (one "before" run scored 75 under heavy machine load). axe-core: 0 violations across 9 desktop/phone states, light and dark (`scripts/media/axe.mjs`) |
| Gallery/video source | `media/gallery` and the draft video were captured from this build |

Before the 3 December pass, the live bundle hash matched a local build of `65f18da`, so the Round-4 changes were already public before this pass. Still not verified: a physical modest phone, a screen reader, and cold/cached timings on mobile data. The owner must check those before submitting.

## Earlier record: 2 December 2026 (historical)

The current Round-4 workspace is **local only**, based on commit `9ec0fcc` (2 December 2026, 19:48 IST). No commit, push or deployment was performed in this pass. The public URL is https://chaptercoach.vercel.app, but parity with these changes is unverified.

| Record | Identifiable source | What is established |
|---|---|---|
| Earlier Codex fixes | `824a6a0`, 2 December 2026, 14:49 IST | Local git records the fixes; the old “not deployed” wording referred to that work at the time |
| Later instant-start/status-panel work | `39f46f7` (feature), `eb970e5` (tests), `9c562da` (docs), 2 December 2026, 19:45–19:48 IST | Local git records the changes. IMPROVEMENTS_2DEC.md reports publication and 21/21 live browser checks, but records no deployment ID or exact published commit |
| Round-4 fixes | Uncommitted workspace on `9ec0fcc`; docs/ROUND4_PLAN.md | Local automated verification only; see CODEX_CHANGES.md |

**Published build identity remains unknown.** A read-only fetch of the public URL failed in this environment on 2 December 2026. This does not establish that the site is down. No trustworthy deployment metadata tying a published artifact to a commit/build was available. The earlier deployment report is historical developer evidence, not independent proof of current live behavior.

Screenshots in `docs/screenshots/` predate Round 4. Their exact capture build IDs were not recorded; the quick-start image is associated with the later 2 December feature pass, and the other images with earlier work. Historical 80 ms instant-start, 17 s cold desktop, 21/21 smoke and 11/11 workflow numbers must not be described as current/physical-device results.

Before submission, the owner must record one exact **published commit SHA + deployment ID/immutable URL**, then verify that same artifact's sample → explanation → source correction → explicit rating → next-review journey on laptop and a modest phone. Record cold transfer separately from cached inference, plus cancellation/self-check, source highlighting and narrow-screen behavior. Only then update the write-up's live assertions. Publication requires separate authorization; registration and submission remain owner actions.
