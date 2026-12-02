// Separate developer-authored diagnostic set; no frozen set or published result is modified.
// Usage: node scripts/completeness-eval.mjs [--rows] [--write]
// Uses cached models ONLY; fails rather than downloading missing files.
import fs from 'node:fs';
import { env } from '@huggingface/transformers';
import { assessAnswer, addressesFocus, THRESH } from '../src/lib/assess.js';
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI } from '../src/lib/nli.js';

env.allowRemoteModels = false;
env.allowLocalModels = true;
const set = JSON.parse(fs.readFileSync(new URL('../benchmark/completeness-regressions.json', import.meta.url), 'utf8'));
const embedder = await loadEmbedder(), nli = await loadNLI();
const rows = [];
for (const item of set.cases) {
  const sourceOnly = await assessAnswer({ answer: item.answer, reference: item.reference }, { embedder, nli });
  const result = await assessAnswer(item, { embedder, nli });
  rows.push({ ...item, sourceConsistency: sourceOnly.verdict,
    previousLiteralGate: sourceOnly.verdict === 'supported' && !addressesFocus(item.answer, item.focus) ? 'needs-check' : sourceOnly.verdict,
    verdict: result.verdict, sourceNLI: result.nli, completenessNLI: result.completeness ?? null, cos: result.cos, mode: result.mode, ms: result.ms });
}
const groups = [...new Set(rows.map((r) => r.label))];
const count = (field) => Object.fromEntries(groups.map((label) => {
  const selected = rows.filter((r) => r.label === label);
  return [label, { cases: selected.length, supported: selected.filter((r) => r[field] === 'supported').length,
    abstained: selected.filter((r) => r[field] === 'needs-check').length }];
}));
const out = { description: set.description, thresholds: THRESH, runtime: 'Node WASM/CPU, q8, cached models only; not a browser startup measurement',
  generatedAt: new Date().toISOString(), cases: rows.length,
  sourceConsistency: count('sourceConsistency'), previousLiteralGate: count('previousLiteralGate'), reciprocalCompleteness: count('verdict'), rows };
console.log(JSON.stringify(process.argv.includes('--rows') ? out : { ...out, rows: undefined }, null, 2));
if (process.argv.includes('--write')) fs.writeFileSync(new URL('../src/data/completeness-results.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
