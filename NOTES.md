# NOTES (resume cold)
- Repo: https://github.com/Nishantbhavsar2009/chaptercoach  Live: https://chaptercoach.vercel.app (Vercel project `chaptercoach`; vercel.json installCommand uses --ignore-scripts because onnxruntime-node postinstall times out on Vercel).
- Done: core libs, UI, tests (npm test, 13 pass), eval (npm run eval), e2e (scripts/e2e.mjs, 13/13 on live), deploy.
- WebLLM: fixed a bug (response_format json_object -> GrammarMatcherInitError; removed). Path now runs on WebGPU (headed Chromium, scripts/webgpu-check.mjs). Quality of 1B/1.5B models is poor; verifier drops most output; rules top-up fills. Shipped as EXPERIMENTAL, rules engine default.
- Local preview port 4391 (4173 belongs to another agent).
- ALL DONE: README, SUBMISSION_PACKAGE, redeployed, e2e 13/13 on live. Awaiting Codex review.
- Decisions: samples are original CC0 text; demo history labelled SIMULATED; no secrets.

## Review fix pass (REVIEW.md, 55/100) — status log
- BRIEF.md updated with official weights.
- NLI model verified: Xenova/nli-deberta-v3-xsmall, labels 0=contradiction 1=entailment 2=neutral, Apache-2.0 (base cross-encoder card), ~87 MB q8, ~5-20 ms/pair in Node WASM. NOTE: transformers.js text-classification pipeline IGNORES text_pair; must use AutoTokenizer(text_pair)+AutoModelForSequenceClassification (src/lib/nli.js).
- Held-out benchmark frozen in commit b80d906 (benchmark/heldout.json, sha256 in heldout.sha256, 72 cases/4 unseen passages). Thresholds tuned ONLY on benchmark/dev.json (36 cases): entailment 0.8 (was 0.9 a priori).
- Run: node scripts/assess-eval.mjs heldout --write  -> src/data/assess-heldout.json (single run, report whatever it says).
- TODO list: wire assess into marking/UI ('check' result + self-rating), lazy-load NLI, lab tab (old vs new), grounding wording + negated stem rule, import fix (in-place + validation), experimental counts, tests, docs/README/SUBMISSION edits, eval regen, e2e, redeploy, push.
- Assessment benchmark done (heldout: NEW 0/24 contradiction accepted, 0/24 wrong, 18/24 paraphrase (75%), abstain 10/72=14%; lexical 14/24=58% contradictions accepted, 3/24 paraphrases; orig+MiniLM 22/24 contradictions accepted). Latency node median 14 ms; browser cold 12.1s warm ~100 ms. UI wired, e2e 16/16 local. TODO: docs (README, SUBMISSION, SPEC), REVIEW.md in repo, redeploy, live e2e, push.
- DONE (review fix pass): all MUST FIX items implemented, docs/README/SUBMISSION/SPEC updated, REVIEW.md in repo, redeployed https://chaptercoach.vercel.app, live e2e 16/16 (cold NLI first use 10.7 s, warm ~100 ms). 19 unit tests. Thresholds: entailment 0.8 (a-priori 0.9, lowered on dev only), contradiction 0.5, cos 0.55.
- Not done / owner: real student testing, real textbook-page photo for the video, browser timings on phones, WebLLM stays experimental.

## Round 2 (REVIEW2.md, 66/100) — in progress
Plan: #1 question-conditioned completeness gate (focus must be addressed else needs-check) + NEW separate benchmark/challenge.json (frozen before eval); #2 fill-in: contractions, alternatives/hedges; #3 NLI token-overflow => needs-check (no silent truncation) + UI maxlength; #4 try/catch/finally + timeouts for inference & embedder; #5 import: mcq answer/index consistency, truthful chip, envelope + confirm + rejected report; #6 trust note text, single stats object w/ per-engine totals, offline claim, Enter key on 'check', lab chip colours. Top3: grading validity (above), student-trial protocol + local "dispute" log (no invented users), 30-second neural demo button.
- ROUND 2 DONE: focus/completeness gate, overflow abstention (256-token NLI window, 600-char input cap), fill-in contractions/alternatives/hedges, inference try/catch+timeouts, import validation (parseImport/applyImport, confirm, answer/index consistency, truthful chip), stats single object (combineStats), Enter key for 'check', lab chip colours, trust note, disputes log, 30-s contradiction demo button, docs/STUDENT_TRIAL.md (protocol only; NO trial run).
- Numbers: heldout unchanged (0/24, 0/24, 18/24 paraphrases, 10/72 abstain); challenge set (frozen 6c33b48, 56 cases): round-2 0/40 non-complete accepted, 16/16 complete, 43% abstain; round-1 emulation 4/40. Span check 39/40, 126/126. 28 unit tests, e2e 17/17 local.
- Real-model regression: node scripts/regress-review2.mjs (all pass).

## Codex follow-up — 2 December 2026 (local only)
- Plan pre-approved by orchestrator and written to docs/CODEX_PLAN.md. Full changes, verification and owner actions: CODEX_CHANGES.md.
- Semantic reciprocal completeness replaces literal-focus grading; changed quantities/units self-check; bounded async cancellation/retry; native ratings; reserved/duplicate import IDs and preview counts fixed; scrollable Trust tables; historical/current claims separated.
- Final npm test: 76/76; production build passed. Real cached-model checks and frozen hashes passed; no frozen sets or historical outputs edited. Separate new diagnostic sets/results are developer-authored regression evidence only.
- Chromium launch blocked by macOS permission; 24 actual-entrypoint Node UI integration tests pass but do not establish native browser/phone behavior. New opt-in workflow-e2e script remains to run outside sandbox.
- No commit, push or deploy. Previous DONE/deployed/e2e notes above describe historical builds, not this follow-up. Still owner: student trial, independent labels, physical-device cold/cached journey, final live verification, real photo/video, eligibility and submission.

## 2 Dec judge-panel pass (committed, pushed, deployed)
- Instant sample (quick: true -> rules+lexical, no download), On-device AI status panel (#models-panel, paintModels), preloadAssessors (auto only if connectionLooksUnmetered). See IMPROVEMENTS_2DEC.md. Tests 77/77, e2e 21/21 live, workflow-e2e 11/11 local.


## Checkpoint — Round 4 local follow-up (2 December 2026)
- **Context:** current work is based on `9ec0fcc`; no commit, push or deployment is authorized or performed.
- **Decisions:** keep thresholds/frozen sets unchanged; abstain on detected scientific meaning changes; use strict short/fill matching with explicit safe variants; no automatic quick-start transfers. Existing historical publication notes above describe earlier builds with unverified deployed identity.
- **State:** added Motion explanation entry, revise-before-rating, no-download self-check and narrow source-clause tasks. Current evidence is separate from historical outputs; see docs/ROUND4_RESULTS.md and CODEX_CHANGES.md for final verification and risks.
- **Open threads:** student pilot, independent science labels, physical-device cold/cached timings, video, eligibility/registrations and final published-build verification remain owner work.
- **Watchout:** guards are limited; NLI can still reject a valid formula paraphrase. Increased abstention must be reported with false approvals. Browser/server sandbox permission failures do not prove a broken public demo.

## 3 Dec presentation-polish pass (overnight, autonomous) — DONE
- Published: commit `ae3823b`, Vercel `dpl_CMESZzT4rKpR2EmPhgGLzheSLeYr` (bundle index-Cn8G10lC.js). Before this pass, live already matched `65f18da` (same bundle hash as a local build), so Round 4 was already public. Docs commit follows; it does not change the app.
- Verification: npm test 116/116 (2 new a11y structure tests); build OK; e2e 21/21 on the local dist (python http.server :4513) and 21/21 on live, twice (after the working-tree deploy and after the commit deploy).
- Lighthouse on live (`npx lighthouse <url> --output json`, default mobile emulation, 3 runs each). Before: a11y 94 (label: OCR file input; landmark-one-main: <main role=tabpanel>), BP 100, SEO 100, perf 75/100/100 (the 75 was during load avg ~18–118). After: 100/100/100/100 in all 3 runs.
- axe-core (wcag2a/aa, 21aa, 22aa, best-practice) over 9 states (desktop: home, question, answered, progress, trust, lab; phone: home, question, answered). Before: aria-allowed-role, label, landmark-one-main, region, aria-prohibited-attr (.blank), color-contrast (ok chip 3.89, warn banner 4.24), landmark-unique (table regions). After: 0 violations in light and dark. Script: scripts/media/axe.mjs (axe-core added as devDependency).
- Fixes: <main id=main> wraps the tabpanel; <nav> wraps role=tablist (CSS .tabs); OCR input aria-label + tabindex -1; blank uses sr text; scrollable-table region names come from their header cells; --ok #1e6e30, --warn #8f4a00; dark mark.src text colour; skip link -> #main; global reduced-motion rule; focus outlines for regions/labels; answered options keep full opacity for right/wrong; tabs wrap below 560px; badge has sr " due" text; OG/Twitter/canonical/color-scheme tags + public/og.png.
- Media: media/gallery (6 x 1600x900 + 1080 square, 1.3 MB, CAPTIONS.md), media/hero.gif (9 s, 960x540, 1.6 MB, 2× speed). media/video/ (git-ignored, never upload): draft-demo.mp4 (2:56 silent), draft-demo-captioned.mp4, draft-demo.srt (21 cues from the package's voiceover lines, timed to recorded shot markers). Models were pre-cached for the recording. This ffmpeg has no drawtext/subtitles filter, so the captions are Chromium-rendered PNGs overlaid with ffmpeg (needs `-/filter_complex file`, run under bash).
- Decisions: thumbnail text says "every question is linked to its source sentence", not "every answer checked" (MCQs use an answer key). The forecast still uses labelled SIMULATED history. One caption line was changed from the script's instruction ("must state whether cached") to the fact ("In this draft recording the models were already cached").
- Owner: narrate the real video (with a real textbook photo), test on a physical phone and a screen reader, upload the gallery, and handle eligibility, registration and submission. Not touched: frozen benchmark files, thresholds, the Devpost site.
