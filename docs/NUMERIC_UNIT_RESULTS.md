# Earlier numeric and unit diagnostic

**Historical pre-Round-4 report.** Saved outputs remain unchanged. Round 4 extends conservative safety to fill/short answers and preserves SI-symbol/formula case; see [ROUND4_RESULTS.md](ROUND4_RESULTS.md).

Measured locally on 2 December 2026 with cached q8 MiniLM and NLI models in Node WASM/CPU. Remote model access was disabled; no model downloads or threshold changes were made. The diagnostic exposed false rejections of equivalent units, leading to the conservative production policy described below.

[`benchmark/numeric-unit-regressions.json`](../benchmark/numeric-unit-regressions.json) adds 13 developer-authored cases, each with one diagnostic class. These are regression examples created during implementation, **not independent held-out evidence** and not a validated physics/math assessment benchmark. Existing frozen benchmark sets, hashes and results were not modified.

Reproduce with `node scripts/numeric-unit-eval.mjs --rows`. `--write` writes only [`src/data/numeric-unit-results.json`](../src/data/numeric-unit-results.json).

| Diagnostic class | Cases | Accepted | Self-check / abstained | Rejected |
|---|---:|---:|---:|---:|
| Complete source facts | 3 | 3 | 0 | 0 |
| Wrong numeric value | 3 | 0 | 3 | 0 |
| Wrong unit / dimension | 3 | 0 | 3 | 0 |
| Mathematically equivalent units | 2 | 0 | 2 | 0 |
| True statement followed by false numeric ending | 1 | 0 | 1 | 0 |
| Repeated source with late numeric contradiction | 1 | 0 | 1 | 0 |

No incorrect answer in this small set was accepted. All ten answers whose numeric/unit mentions differed returned `needs-check` with mode `quantities`, before neural grading. This includes both mathematically correct conversions and incorrect numbers/units. The long case also exits through that safety policy because its late ending changes the pressure value; it does not score a prefix.

**Before the quantity policy, both correct unit conversions were confidently rejected.** The initial classifier diagnostic labelled these as contradictions:

- Source: speed **10 metres per second**. Answer: **36 kilometres per hour**, retaining the same 50 metres travelled in 5 seconds. Contradiction probability: **0.956**.
- Source: pressure **50 pascals**. Answer: **0.05 kilopascals**, retaining the same 100-newton force over 2 square metres. Contradiction probability: **0.995**.

Those conversions are mathematically equivalent. High NLI confidence does not establish numerical or dimensional correctness. The final checker therefore compares digit-number/common-unit mentions before NLI: different, missing or newly introduced numeric claims return self-check, even if NLI would confidently accept or reject them. Unchanged quantities remain eligible for the normal neural assessment; decimal notation such as `10.0` and `10` is normalized numerically. Common attached and written units include `m/s`, `km/h`, `Pa`, `kPa`, squared acceleration units and degrees Celsius/Fahrenheit. Formula digits in `CO2` and `H2O` are not treated as standalone numeric claims.

This is deliberately conservative, **not arithmetic verification or a unit-conversion calculator**. Correct alternate unit spellings/conversions may require self-check. The recognized units are not a comprehensive dimensional parser, and matching quantities do not prove that values are assigned to the correct entities; the remaining neural checks are still fallible. No classifier thresholds were tuned after the diagnostic.

`node --test tests/assessment-completeness.test.js` passes **14/14** tests. Before the quantity guard, the expanded suite produced **11 passes and 3 failures**. Added cases verify changed/missing quantities under both high-entailment and high-contradiction mocks, equivalent-unit self-check, unchanged and normalized quantities, common attached/temperature/squared units, newly introduced numeric claims and chemical-formula preservation.

These observations do not measure unseen performance, browser startup, modest-phone behavior, student usability or learning outcomes. The three complete cases repeat the source exactly and therefore test a basic acceptance path rather than paraphrase quality. No thresholds were tuned after seeing these results.
