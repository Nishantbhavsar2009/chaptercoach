// Separate developer-authored diagnostic set; never modifies frozen cases/results or tunes thresholds.
// Usage: node scripts/numeric-unit-eval.mjs [--rows] [--write]
// Uses cached models ONLY, failing rather than downloading missing assets.
import fs from 'node:fs';
import { env } from '@huggingface/transformers';
import { assessAnswer, THRESH } from '../src/lib/assess.js';
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI } from '../src/lib/nli.js';

env.allowRemoteModels = false;
env.allowLocalModels = true;
const set = JSON.parse(fs.readFileSync(new URL('../benchmark/numeric-unit-regressions.json', import.meta.url), 'utf8'));
const embedder = await loadEmbedder(), nli = await loadNLI();
const rows = [];
for (const item of set.cases) {
  const answer = item.repeatReference ? (item.reference + ' ').repeat(item.repeatReference) + item.ending : item.answer;
  const result = await assessAnswer({ answer, reference: item.reference, focus: item.focus }, { embedder, nli });
  rows.push({ ...item, answer, verdict: result.verdict, mode: result.mode, sourceNLI: result.nli,
    completenessNLI: result.completeness ?? null, cos: result.cos, ms: result.ms });
}
const classes = [...new Set(rows.map((r) => r.class))];
const summary = Object.fromEntries(classes.map((label) => {
  const selected = rows.filter((r) => r.class === label);
  return [label, { cases: selected.length, supported: selected.filter((r) => r.verdict === 'supported').length,
    abstained: selected.filter((r) => r.verdict === 'needs-check').length,
    rejected: selected.filter((r) => r.verdict === 'contradicted' || r.verdict === 'incomplete').length }];
}));
const invalidClasses = new Set(['number-error', 'unit-error', 'mixed-ending', 'long-late-contradiction']);
const out = { description: set.description, thresholds: THRESH,
  runtime: 'Node WASM/CPU, q8, cached models only; not browser startup or student evidence',
  generatedAt: new Date().toISOString(), cases: rows.length, summary,
  wronglyAccepted: rows.filter((r) => invalidClasses.has(r.class) && r.verdict === 'supported').map((r) => r.id), rows };
console.log(JSON.stringify(process.argv.includes('--rows') ? out : { ...out, rows: undefined }, null, 2));
if (process.argv.includes('--write')) fs.writeFileSync(new URL('../src/data/numeric-unit-results.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
