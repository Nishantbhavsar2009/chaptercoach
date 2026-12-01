// Benchmark for source-backed answer assessment. Usage: node scripts/assess-eval.mjs dev|heldout [--write]
// dev     : used to choose thresholds (scripts print the grid).
// heldout : frozen (sha256 checked); report ONLY, never tune on it.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { analyzePassage } from '../src/lib/generator.js';
import { findTerm } from '../src/lib/text.js';
import { legacyExplain } from '../src/lib/marking.js';
import { assessAnswer, THRESH } from '../src/lib/assess.js';
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI, NLI_MODEL } from '../src/lib/nli.js';

const set = process.argv[2] ?? 'dev';
const file = new URL(`../benchmark/${set === 'heldout' ? 'heldout' : 'dev'}.json`, import.meta.url);
const raw = fs.readFileSync(file);
if (set === 'heldout') {
  const want = fs.readFileSync(new URL('../benchmark/heldout.sha256', import.meta.url), 'utf8').split(/\s+/)[0];
  const got = crypto.createHash('sha256').update(raw).digest('hex');
  if (want !== got) { console.error('FROZEN BENCHMARK CHANGED', want, got); process.exit(2); }
}
const B = JSON.parse(raw);
let t = Date.now();
const embedder = await loadEmbedder(); const embedLoadMs = Date.now() - t;
t = Date.now(); const nli = await loadNLI(); const nliLoadMs = Date.now() - t;

const cases = [];
for (const p of B.passages) {
  const an = analyzePassage(p.refs.map((r) => r.ref).join('\n\n'));
  for (const r of p.refs) {
    const present = an.terms.filter((x) => findTerm(r.ref, x.term));
    const focus = present[0]?.term ?? '';
    const requiredKeys = [...new Set(present.filter((x) => x.term !== focus).map((x) => x.key))].slice(0, 5);
    for (const a of r.answers) cases.push({ passage: p.id, ref: r.ref, focus, requiredKeys, text: a.text, label: a.label });
  }
}
const wilson = (k, n) => { if (!n) return [0, 0]; const z = 1.96, ph = k / n, d = 1 + z * z / n, c = ph + z * z / (2 * n), m = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)); return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)].map((x) => Math.round(x * 100)); };
const pct = (k, n) => `${Math.round(100 * k / n)}% (${k}/${n}, 95% CI ${wilson(k, n).join('-')}%)`;

const rows = [];
for (const c of cases) {
  const q = { answer: c.ref, focus: c.focus, requiredKeys: c.requiredKeys };
  const lex = await legacyExplain(q, c.text, null);
  const lexE = await legacyExplain(q, c.text, embedder);
  const neu = await assessAnswer({ answer: c.text, reference: c.ref }, { embedder, nli });
  rows.push({ ...c, lex: lex.result, lexE: lexE.result, verdict: neu.verdict, nli: neu.nli, cos: neu.cos, ms: neu.ms });
}
const by = (l) => rows.filter((r) => r.label === l);
const stat = (name, acc, abst) => {
  const C = by('contradiction'), W = by('wrong'), P = by('correct');
  return {
    system: name,
    falseAcceptContradiction: pct(C.filter(acc).length, C.length),
    falseAcceptWrong: pct(W.filter(acc).length, W.length),
    paraphraseAcceptance: pct(P.filter(acc).length, P.length),
    abstention: abst ? pct(rows.filter(abst).length, rows.length) : '0% (never abstains)',
    abstentionOnParaphrases: abst ? pct(P.filter(abst).length, P.length) : '0%',
    contradictionsExplicitlyFlagged: name.startsWith('NEW') ? pct(C.filter((r) => r.verdict === 'contradicted').length, C.length) : 'n/a',
  };
};
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
const out = {
  set, n: rows.length, balance: { correct: by('correct').length, contradiction: by('contradiction').length, wrong: by('wrong').length },
  thresholds: THRESH, models: { embed: 'Xenova/all-MiniLM-L6-v2', nli: NLI_MODEL }, runtime: 'Node (onnxruntime WASM/CPU), q8',
  latencyMs: { median: ms[Math.floor(ms.length / 2)], p95: ms[Math.floor(ms.length * 0.95)], max: ms[ms.length - 1] }, loadMs: { embed: embedLoadMs, nli: nliLoadMs },
  systems: [
    stat('Lexical baseline (original marker, no model)', (r) => r.lex === 'correct'),
    stat('Original marker + MiniLM similarity', (r) => r.lexE === 'correct'),
    stat('NEW: MiniLM + NLI, conservative', (r) => r.verdict === 'supported', (r) => r.verdict === 'needs-check'),
  ],
  generatedAt: new Date().toISOString(),
};
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--rows')) for (const r of rows) console.log(r.label.padEnd(13), 'lex:' + r.lex.padEnd(8), 'lexE:' + r.lexE.padEnd(8), 'new:' + r.verdict.padEnd(12), r.nli ? `C${r.nli.contradiction.toFixed(2)} E${r.nli.entailment.toFixed(2)} N${r.nli.neutral.toFixed(2)}` : '', 'cos' + r.cos?.toFixed(2), '|', r.text.slice(0, 70));
if (process.argv.includes('--write')) fs.writeFileSync(new URL(`../src/data/assess-${set}.json`, import.meta.url), JSON.stringify(out, null, 1));
