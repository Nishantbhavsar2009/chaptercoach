# NOTES (resume cold)
- Repo: https://github.com/Nishantbhavsar2009/chaptercoach  Live: https://chaptercoach.vercel.app (Vercel project `chaptercoach`; vercel.json installCommand uses --ignore-scripts because onnxruntime-node postinstall times out on Vercel).
- Done: core libs, UI, tests (npm test, 13 pass), eval (npm run eval), e2e (scripts/e2e.mjs, 13/13 on live), deploy.
- WebLLM: fixed a bug (response_format json_object -> GrammarMatcherInitError; removed). Path now runs on WebGPU (headed Chromium, scripts/webgpu-check.mjs). Quality of 1B/1.5B models is poor; verifier drops most output; rules top-up fills. Shipped as EXPERIMENTAL, rules engine default.
- Local preview port 4391 (4173 belongs to another agent).
- Remaining at time of writing: README.md, SUBMISSION_PACKAGE.md, final commit/push, redeploy, re-run e2e on live.
- Decisions: samples are original CC0 text; demo history labelled SIMULATED; no secrets.
