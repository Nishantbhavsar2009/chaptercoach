# ChapterCoach — ROUND-5 bug-hunt review

Reviewed **3 December 2026**, local HEAD **`67b2ae3f0f91b3a3c848b24a02eadef929cdd7be`**. Followed `../../AGENTS.md` and `../../CLAUDE.md`; read `BRIEF.md`, `SPEC.md`, `REVIEW4.md`, `CODEX_CHANGES.md`, README, submission package, release evidence, gallery captions/images, relevant implementation and tests. Scope is reproducible judge-facing defects, inaccurate claims and submission-rule gaps; no scorecard or feature wishlist.

**Material issues remain:** two reproduced answer-checking failures, one stale submission statement, and unfinished required submission fields. The first failure is reachable on the first Motion card.

## Verification and limitations

- **The live URL was unreachable from this review environment.** Web fetch could not access https://chaptercoach.vercel.app; shell `curl -I --max-time 15` failed to resolve its hostname. The browser connector was blocked by the approval policy, and the computer-use browser host was unavailable. **This does not establish that the public demo is down.** Deployed behavior and deployment identity were not independently verified.
- Local native-browser execution was also blocked: installed Playwright Chromium failed before assertions with macOS `bootstrap_check_in … Permission denied (1100)`; Vite could not bind `127.0.0.1:4173` (`EPERM`). UI reproductions below use the existing integration harness executing the actual app entrypoint, with **real cached MiniLM/NLI providers**, rather than a native DOM or mocked model verdicts.
- Existing dependencies were available; **`npm test`: 116/116 passed**. Production build passed with output/cache directed to `/private/tmp`; it emitted `assets/index-Cn8G10lC.js`, matching the bundle filename recorded in release evidence. That filename agreement does not establish live parity. The existing optional WebLLM chunk warning remains.
- **`node scripts/science-safety-eval.mjs`**, without `--write`, reproduced the documented 30-case diagnostic: **0/24 unsafe approved**, 24 self-checks; **4/5 valid full answers** and **1/1 concise answer** accepted. The new failures below are outside those cases. Remote model access was disabled; no datasets/models were downloaded or retrained.
- Inspected all six gallery PNGs against their captions. The shown paraphrase/contradiction verdicts agree with their captions, the forecast visibly says SIMULATED, and the phone composite explicitly says viewport screenshots rather than physical-device testing. No additional material gallery-caption defect was found. README's diagnostic counts agree with the rerun.
- Only `REVIEW5.md` was written. No implementation/evidence files were changed, and no commit, push, deployment, registration or submission was performed.

## Numbered findings

### 1. HIGH — The first Motion explanation approves a wrong dependence on mass

**Locations:** `src/lib/science-safety.js:32–55`, `src/lib/assess.js:133–146`, `src/lib/marking.js:34–39`; successful-recall persistence in `src/main.js:253–265`.

**Exact judge repro:**

1. In a fresh browser state, choose **Try a Motion explanation (instant practice)**.
2. The first card (`q17r84pj`) asks: **“What does the acceleration of an object depend on, according to the source?”**
3. Enter: **“The acceleration of an object is directly proportional to its mass and to the net force acting on it.”**
4. Choose **Check answer** and allow the checker to load.
5. Actual: **“Correct ✓ — Matches the source sentence (checked by an on-device NLI model).”** Choose **Good**: it is saved as successful recall, with history `q: 4`, `ok: true`, `reps: 1`, `lapses: 0`.

The bundled chapter explicitly says acceleration is **inversely proportional to mass**. Its narrowed reference for this card merely says it depends on force and mass; the answer adds a false relationship. Real-model forward entailment was **0.929477**, reverse entailment **0.988514**. The actual app-entrypoint reproduction with those real models produced the verdict and saved history above.

**Additional reproduced instance of the same trust failure:** normal Motion card `qelh699` accepts the full source answer with **“unless an unbalanced force acts on it” replaced by “when an unbalanced force acts on it.”** Actual: `correct`; entailment **0.984333**, reverse **0.943200**. The app harness also saved that answer as successful recall. This latter card is later in the queue; the first-card mass example needs no traversal.

**Cause:** the relationship guard compares proportional relationships only when both reference and answer already contain its recognized pattern. A generic “depends on” reference therefore permits added proportional claims. The near-copy guard compares content stems and does not reliably protect changed logical conditions. Reciprocal confidence from the same NLI model still becomes an unqualified correctness verdict.

**Suggested fix:** retain/check the relevant source relationship when forming a dependency question; abstain on added directional/proportional claims that the selected reference does not establish. Preserve conditional meaning such as “unless” separately from content-word overlap. Add regressions for both examples and valid paraphrases, retaining the frozen evaluations. Use **Needs checking** where the supported contract cannot safely establish correctness; do not solve this by threshold tuning on these examples.

### 2. HIGH — Spelled-out quantity swaps in the bundled photosynthesis reaction earn full credit

**Locations:** `src/lib/assess.js:71–96` (quantity extraction/comparison), `src/lib/science-safety.js:44–55`, `src/lib/marking.js:34–39`.

**Exact repro:** start the Photosynthesis quick sample, advance to its generated reaction explanation (`qn4r8pk`, prompt about “molecules”), then submit this answer with **Check answer**:

> The overall reaction can be written as six molecules of carbon dioxide plus one molecule of water producing six molecules of glucose and six molecules of oxygen.

The cited source instead says **six molecules of water producing one molecule of glucose**. The answer reverses those quantities. Actual real-model result: **`correct`, score 1**, forward entailment **0.850202**, reverse entailment **0.937633**. This was reproduced through `markAnswer()` on the actual generated default card, not a fabricated question or a mocked classifier.

**Cause verified directly:** `quantitiesMatch(response, q.answer)` returns **`true`** and `scientificChange(q.answer, response)` returns **`null`**. The quantity extractor handles digit numerals, so the sample's written numbers bypass it; the other checks do not bind these counts to their substances. The broad submission wording that changed quantities require self-check (`SUBMISSION_PACKAGE.md:20,24`) does not hold for this bundled case.

**Suggested fix:** account for written-number quantities and their associated entities/multiplicity, or conservatively self-check reaction/coefficient answers that cannot be verified. Merely comparing the set of numbers would still miss this swap. Add this generated-card regression plus unchanged and valid-rewording controls. Bound the quantity-safety claim to what is actually checked until that passes.

**Read-only reproduction for findings 1–2 and the conditional example** (run from this directory with the already-cached models; writes no reports):

```sh
node --input-type=module <<'NODE'
import { env } from '@huggingface/transformers';
env.allowRemoteModels = false; env.allowLocalModels = true;
import { loadEmbedder } from './src/lib/embed.js';
import { loadNLI } from './src/lib/nli.js';
import { generateQuestions } from './src/lib/generator.js';
import { markAnswer } from './src/lib/marking.js';
import { SAMPLES } from './src/data/samples.js';
const embedder = await loadEmbedder(), nli = await loadNLI();
const cases = [
  ['motion', 'q17r84pj', 'The acceleration of an object is directly proportional to its mass and to the net force acting on it.'],
  ['motion', 'qelh699', 'The first law of motion states that an object stays at rest or keeps moving in a straight line at constant speed when an unbalanced force acts on it.'],
  ['photosynthesis', 'qn4r8pk', 'The overall reaction can be written as six molecules of carbon dioxide plus one molecule of water producing six molecules of glucose and six molecules of oxygen.'],
];
for (const [chapterId, id, response] of cases) {
  const sample = SAMPLES.find(s => s.id === chapterId);
  const { questions } = await generateQuestions(sample.text, { chapterId });
  const q = questions.find(q => q.id === id);
  if (!q) throw new Error(`Missing generated card ${id}`);
  const r = await markAnswer(q, response, { embedder, nli });
  console.log(JSON.stringify({ id, reference: q.answer, response, ...r }));
}
NODE
```

### 3. MEDIUM — Copy-ready Devpost prose still says the current version has not been published

**Location:** `SUBMISSION_PACKAGE.md:22`, contrasted with `SUBMISSION_PACKAGE.md:3,40`, `README.md:7` and `docs/RELEASE_STATUS.md`.

**Exact repro:** read the package's **How we built it** field. It ends **“This local version has not been verified in a native browser or published.”** The same package's current preparation status identifies published commit `ae3823b`, a Vercel deployment ID and 21/21 automated live checks; the judge instructions say the script ran against that live build on 3 December. The local build also reproduces the recorded bundle filename. These statements present incompatible current release states in the text the owner is instructed to paste into Devpost.

**Suggested fix:** replace the stale sentence with the dated published-build record and its actual test scope, while retaining the outstanding physical-phone/screen-reader checks. Describe historical unpublished work as historical. This review cannot independently validate the live deployment claim; the finding is the directly observable documentation contradiction, not an allegation that the deployment record is false.

### 4. MEDIUM — Required team name and final presentation link are still absent from the hand-off

**Locations:** `SUBMISSION_PACKAGE.md:9,54–56,78–80`.

**Exact repro:** follow the package's instruction to paste its Devpost fields. **Team name** remains **“(owner to choose; suggestion: \"ChapterCoach\")”**. The video section supplies a script and local silent draft paths, explicitly says they are not uploaded and must not be published as-is, and provides **no final presentation URL**. The local draft files do exist; `git ls-files media/video` returns no tracked video. This is an incomplete submission package, not proof that a separate Devpost draft lacks these fields or that the existing 2:56 draft violates the duration rule.

The [official overview](https://teens-in-ai.devpost.com/) requires a team name and a **2–5 minute presentation video**; the [official rules](https://teens-in-ai.devpost.com/rules) require the presentation materials by the deadline. Both pages were read during this review.

**Suggested fix:** the owner must choose the final team identity, finish/review the presentation, authorize its upload and put the actual accessible link in the package before submission. Narration and a real textbook photo are project recommendations, not additional organiser requirements found in those rules. Registration, prize-form completion and age eligibility remain explicitly unverified owner gates; this review does not infer a violation from unchecked boxes or a username. The public GitHub page was accessible and labelled Public, but its rendered README appeared older than the local release, so it was not used to establish current source/deployment parity.

No other material defect was verified in this scoped pass. Native-browser, physical-device, OCR-success and live-build behavior remain unverified here; passing Node tests does not close those limits.
