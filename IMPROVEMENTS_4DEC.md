# Improvements — 4 December 2026 (ECC pass, branch `ecc-pass-4dec`)

Local branch only: not pushed, not deployed. The live site still serves the Round-5 build until the owner publishes.
REVIEW5's fixable items were already closed in `a817cc2`, so this pass probed the cached real models with new
developer-written answers (72 cases) to look for new failures, then picked three changes.

| # | Change | Judging criterion | Evidence |
|---|---|---|---|
| 1 | **Swapped-roles guard** (`argumentSwap` in `science-safety.js`). “…why a **bullet** recoils when a **gun** is fired” was marked **Correct** on the bundled momentum card (NLI entailment 0.98 both ways). Now self-checks. After code review, each answer clause is aligned with the matching source clause and only shared words are compared, so shortened or reworded swaps (“Bullets recoil when guns fire.”) are caught too. Passives, symmetric verbs (“reacts with”), lists and noun compounds are excluded. Swaps phrased very differently can still slip through. | Best AI Use & Ethics (25%): wrong answers accepted is the worst failure | `tests/round6.test.js`; real models: correct → check |
| 2 | **Clause-order rescue** (`assess.js`). “Bases turn red litmus blue, and acids turn blue litmus red.” was marked **wrong** (contradiction 0.87) against the same facts in the other order. If every clause is separately supported, the verdict is now self-check. This can only turn a rejection into a self-check; it never awards credit. | AI Use & Ethics; UX (a correct student told “wrong”) | `tests/round6.test.js`; real models: wrong → check |
| 3 | **One-tap example answers** on the sample explanation cards (Motion entry: torque / mass does not matter / correct paraphrase; also momentum and stomata cards). They fill the box only: no check and no download until **Check answer**. They are labelled as written by the developer. | “Wow in 30 s” demo path; UX & Accessibility (15%) | UI test in `tests/ui-workflows.test.js`; 3 new e2e checks; axe-core 0 violations (light/dark, desktop/390 px) |

## Measured numbers (cached q8 models, Node CPU; before = `76aff87`, after = this branch)
- Frozen held-out (72): 0/24 contradictions, 0/24 wrong approved; 17/24 paraphrases; 11/72 abstain. **Unchanged.**
- Frozen dev (36): 0/12, 0/12; 9/12 paraphrases; 6/36 abstain. **Unchanged.**
- Frozen challenge (56), current system: 0/40 non-complete approved, 14/16 complete, 26/56 abstain. **Unchanged.** The *historical Round-1 emulation* column (which calls current code with a truncating NLI) moved one “mixed” case from contradicted to needs-check (abstain 22/56 → 23/56). No false approval.
- Completeness (16), numeric/unit (13), Round-4 science-safety (30: 0/24 unsafe approved, 4/5 + 1/1 valid), Round-5 (45: 0/31 unsafe approved, 13/14 valid): **no verdict changes.**
- New **author-written** Round-6 set (`benchmark/round6-regressions.json`, 72 cases; written by the same developer while probing, before the fixes; the fixes target failures it found, so it is not independent): unsafe approved 2/54 → **1/54**; valid falsely rejected 1/18 → **0/18** (valid self-checks 2 → 3). Remaining known failure: the converse “All warm-blooded animals are mammals” is still approved.
- No thresholds changed. No frozen file edited (`git diff 76aff87 -- benchmark/` shows only the two new round6 files).

## Verification
- `npm test`: 135/135 pass (125 before + 10 new).
- Code-review follow-up, checked with the real cached models: the three reworded swaps → Needs checking; “Guns recoil when bullets are fired.” → Needs checking (NLI, not the guard); “Iron is attracted to a magnet.” → Correct. “Chlorine reacts with sodium to form salt.” and “Oxygen combines with hydrogen to form water.” are no longer flagged by the guard, but the NLI model itself marks them **wrong**. That false rejection existed before this pass and is still open.
- Example answers now show their full text, and a polite live region announces the fill.
- `npm run build`, then local `dist` on `127.0.0.1:4513`: `scripts/e2e.mjs` 24/24 (21 + 3 new); `scripts/workflow-e2e.mjs` 12/12.

## Not done / owner
- Not deployed. After the owner publishes, rerun `BASE_URL=https://chaptercoach.vercel.app node scripts/e2e.mjs` and update `docs/RELEASE_STATUS.md`.
- The Trust tab still shows the Round-4/5 evidence. It does not show the Round-6 set.
- Still for the owner: physical-phone timing, screen-reader check, student trial, narrated video, eligibility and submission.
