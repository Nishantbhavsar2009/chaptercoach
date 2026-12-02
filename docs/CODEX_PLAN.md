# PRD: ChapterCoach remaining review fixes

## 1. Problem
Round 2 fixed most review blockers, but first-run model loading cannot be cancelled, pending embedding calls can stall practice, keyboard shortcuts can override focused rating buttons, and workflow coverage is incomplete. The current focus-word gate is not semantic completeness checking.

## 2. Goal
Make the default practice/check/rate/schedule journey dependable, conservative and accurately described.

## 3. Success Criteria
- New behaviour has automated regression coverage; `npm test` passes.
- Errors, stalls and cancelled checking leave a usable retry/self-check path and never schedule without a learner rating.
- Enter/Space activate the selected rating once; summaries distinguish learner ratings from model verdicts.
- Saved explanations load assessment after reload; import rejection/cancellation preserves progress; Trust tables fit phone viewports through accessible scrolling.
- Frozen datasets and published historical results remain unchanged; new cases are separate and explicitly self-authored.

## 4. Users
English-speaking students and judges, including people on limited connections or keyboards.

## 5. Scope
In scope: remaining SHOULD FIX and code/docs portions of the top-three recommendations, verification and honest handoff. Out of scope: deployment, commits, pushes, registration, submission, student recruitment, trial results, video recording and physical-device claims.

## 6. Existing System Check
Read parent CLAUDE.md/AGENTS.md, REVIEW.md, REVIEW2.md, NOTES.md, README/SUBMISSION_PACKAGE, existing libraries, unit tests and Playwright script. Round 2 already adds overflow detection, import preview/confirmation, combined statistics, local disputes and trial protocol. Extend these; keep vanilla JS/node:test/Playwright with no new dependencies.

## 7. Constraints
No secrets, fabricated claims or edits to frozen benchmark files. Work only inside this project; parent STATUS.md is outside writable scope. Model transfer cancellation is best effort: stop waiting and ignore late callbacks; a library download may continue in the background. No promise of a 30-second cold start or reliable offline reopening.

## 8. Proposed Approach (score gain per hour)
1. Keyboard/rating correctness and truthful summaries (UX + Coding).
2. Bounded async work, shared model loads, cancel/retry/reduced assistance, download disclosure (AI Ethics + UX + Coding).
3. Semantic question coverage with separate regression evidence (AI Ethics + Coding).
4. Focused saved-chapter/import/failure/phone Trust workflow tests and documentation (Coding + UX); keep human trial as an owner action (Impact).

## 9. Implementation Plan
Write failing unit/workflow tests, add reusable timeout/cancellation handling, extend model plumbing and practice/lab controls, fix keyboard routing and table overflow, implement conservative semantic coverage, run tests/build/workflows and available real-model evaluations without rewriting historical outputs, then write CODEX_CHANGES.md and update claims.

## 10. Risks
Model calls cannot always be stopped mid-inference; late work must not publish stale results. Reciprocal entailment may increase abstention and must be reported. Browser/native sandbox or unavailable model caches can block empirical checks; record actual outcomes and do not substitute mock results for real model evidence.

## 11. Open Questions
Physical phone timing, independent student labels, consent-based trial and final live video remain human tasks. No blocking implementation questions.

## 12. Approval
Pre-approved by the owner's orchestrator in the task request; proceed without a separate sign-off. No publication or destructive external action is authorized.
