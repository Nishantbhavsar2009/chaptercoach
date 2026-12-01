# NOTES (resume cold)
- Repo: https://github.com/Nishantbhavsar2009/chaptercoach  Live: https://chaptercoach.vercel.app (Vercel project `chaptercoach`, installCommand uses --ignore-scripts because onnxruntime-node postinstall times out on Vercel).
- Done: core libs (src/lib), UI (src/main.js), tests (npm test, 13 pass), eval (npm run eval -> src/data/eval-results.json), e2e (scripts/e2e.mjs, 13/13 on live), deploy.
- Local port 4391 used for preview (4173 belongs to another agent).
- IN PROGRESS: WebLLM path loads and runs on WebGPU (headed Chromium) but first run yielded 0 parsed candidates -> debugging prompt/parse (scripts/webgpu-check.mjs).
- TODO: README.md, SUBMISSION_PACKAGE.md, final screenshots, commit/push, redeploy.
- Decisions: Llama-3.2-1B default LLM; rules engine always available; sample texts original (CC0); demo history is labelled SIMULATED.
