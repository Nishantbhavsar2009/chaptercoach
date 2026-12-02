// Question-conditioned challenge set (round 2). Usage: node scripts/challenge-eval.mjs [--write] [--rows]
// Frozen (sha256 checked) and never used for tuning. Reported separately from benchmark/heldout.json.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { legacyExplain } from '../src/lib/marking.js';
import { assessAnswer } from '../src/lib/assess.js';
import { loadEmbedder } from '../src/lib/embed.js';
import { loadNLI } from '../src/lib/nli.js';
import { contentStems } from '../src/lib/text.js';

const raw = fs.readFileSync(new URL('../benchmark/challenge.json', import.meta.url));
const want = fs.readFileSync(new URL('../benchmark/challenge.sha256', import.meta.url), 'utf8').split(/\s+/)[0];
if (crypto.createHash('sha256').update(raw).digest('hex') !== want) { console.error('FROZEN CHALLENGE SET CHANGED'); process.exit(2); }
const B = JSON.parse(raw);
const embedder = await loadEmbedder(), nli = await loadNLI();

const cases = [];
for (const r of B.refs) {
  for (const a of r.answers) cases.push({ ...r, text: a.text, label: a.label });
  const contra = r.answers.find((a) => a.label === 'contradiction').text;
  cases.push({ ...r, text: (r.ref + ' ').repeat(15) + contra, label: 'truncation' }); // false ending after 15 true repetitions
}
const wilson = (k, n) => { if (!n) return [0, 0]; const z = 1.96, ph = k / n, d = 1 + z * z / n, c = ph + z * z / (2 * n), m = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)); return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)].map((x) => Math.round(x * 100)); };
const pct = (k, n) => `${Math.round(100 * k / n)}% (${k}/${n}, 95% CI ${wilson(k, n).join('-')}%)`;

const rows = [];
for (const c of cases) {
  const q = { answer: c.ref, focus: c.focus, requiredKeys: [...new Set(contentStems(c.ref))].slice(0, 5) };
  const lex = (await legacyExplain(q, c.text, null)).result === 'correct';
  const lexE = (await legacyExplain(q, c.text, embedder)).result === 'correct';
  // round-1 behaviour: NLI + MiniLM, 256-token truncation, no focus gate (emulated by wrapping the classifier)
  const trunc = { classify: async ([[p, h]]) => nli.classify([[p, h.split(/\s+/).slice(0, 120).join(' ')]]) };
  const r1 = await assessAnswer({ answer: c.text, reference: c.ref }, { embedder, nli: trunc });
  const r2 = await assessAnswer({ answer: c.text, reference: c.ref, focus: c.focus }, { embedder, nli });
  rows.push({ ...c, lex, lexE, r1: r1.verdict, r2: r2.verdict, mode2: r2.mode, focusMissing: r2.focusMissing });
}
const by = (l) => rows.filter((r) => r.label === l);
const bad = ['incomplete', 'mixed', 'contradiction', 'truncation'];
const sys = (name, acc, abst) => ({
  system: name,
  ...Object.fromEntries(bad.map((l) => [`falseAccept_${l}`, pct(by(l).filter(acc).length, by(l).length)])),
  falseAcceptAllNonComplete: pct(rows.filter((r) => r.label !== 'complete' && acc(r)).length, rows.filter((r) => r.label !== 'complete').length),
  completeAccepted: pct(by('complete').filter(acc).length, by('complete').length),
  abstained: abst ? pct(rows.filter(abst).length, rows.length) : '0%',
  abstainedOnComplete: abst ? pct(by('complete').filter(abst).length, by('complete').length) : '0%',
});
const out = {
  n: rows.length, balance: Object.fromEntries(['complete', ...bad].map((l) => [l, by(l).length])),
  systems: [
    sys('Lexical baseline (original marker, no model)', (r) => r.lex),
    sys('Original marker + MiniLM similarity', (r) => r.lexE),
    sys('Round-1 system (NLI+MiniLM, no completeness gate, truncating)', (r) => r.r1 === 'supported', (r) => r.r1 === 'needs-check'),
    sys('Current system (reciprocal completeness, overflow abstention)', (r) => r.r2 === 'supported', (r) => r.r2 === 'needs-check'),
  ],
  generatedAt: new Date().toISOString(),
};
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--rows')) for (const r of rows) console.log(r.label.padEnd(13), 'r1:' + r.r1.padEnd(12), 'r2:' + r.r2.padEnd(12), r.mode2.padEnd(9), r.focusMissing ? 'FOCUS-MISSING' : '', '|', r.text.slice(0, 70));
if (process.argv.includes('--write')) fs.writeFileSync(new URL('../src/data/challenge-results.json', import.meta.url), JSON.stringify(out, null, 1));
