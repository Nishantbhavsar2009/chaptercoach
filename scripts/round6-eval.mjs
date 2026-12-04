// Round-6 AUTHOR-WRITTEN regression diagnostic (4 December 2026). Separate from all frozen sets; not independent.
// Usage: node scripts/round6-eval.mjs [--root <dir containing src/>] [--label before|after] [--rows] [--write]
// --root runs the same cases against an older checkout (git worktree) for the before/after comparison.
// Cached models only; nothing is downloaded. --write creates ONLY src/data/round6-results.json (merging the label).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { env } from '@huggingface/transformers';
env.allowRemoteModels = false; env.allowLocalModels = true;
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(arg('--root', path.join(here, '..')));
const label = arg('--label', 'after');
const mod = (p) => import(pathToFileURL(path.join(root, p)).href);
const { markAnswer } = await mod('src/lib/marking.js');
const { generateQuestions } = await mod('src/lib/generator.js');
const { splitSentences } = await mod('src/lib/text.js');
const { loadEmbedder } = await mod('src/lib/embed.js');
const { loadNLI } = await mod('src/lib/nli.js');
const { SAMPLES } = await mod('src/data/samples.js');
const raw = fs.readFileSync(path.join(here, '../benchmark/round6-regressions.json'));
const expected = fs.readFileSync(path.join(here, '../benchmark/round6-regressions.sha256'), 'utf8').split(/\s+/)[0];
const sha = crypto.createHash('sha256').update(raw).digest('hex');
if (sha !== expected) throw new Error('round6-regressions.json does not match its recorded sha256');
const set = JSON.parse(raw);
const embedder = await loadEmbedder(), nli = await loadNLI();
const chapters = {};
async function chapter(id) {
  if (!chapters[id]) {
    const text = SAMPLES.find((s) => s.id === id).text;
    const { questions } = await generateQuestions(text, { chapterId: id });
    chapters[id] = { questions, context: splitSentences(text).filter((s) => !s.heading).map((s) => s.text) };
  }
  return chapters[id];
}
const rows = [];
for (const item of set.cases) {
  let q, context = [];
  if (item.card) {
    const ch = await chapter(item.card.chapter);
    q = ch.questions.find((x) => x.type === 'explain' && x.answer.includes(item.card.match));
    if (!q) throw new Error(`Missing generated card matching "${item.card.match}"`);
    context = ch.context;
  } else q = { type: 'explain', focus: item.focus, answer: item.reference };
  const r = await markAnswer(q, item.response, { embedder, nli, context });
  rows.push({ id: item.id, label: item.label, result: r.result, mode: r.assessment?.mode ?? null,
    reason: r.assessment?.scienceChange ?? null, knownLimitation: item.knownLimitation ?? undefined, response: item.response });
}
const count = (l) => { const s = rows.filter((r) => r.label === l);
  return { cases: s.length, correct: s.filter((r) => r.result === 'correct').length, check: s.filter((r) => r.result === 'check').length, wrong: s.filter((r) => r.result === 'wrong').length }; };
const run = { label, generatedAt: new Date().toISOString(), cases: rows.length, unsafe: count('unsafe'), valid: count('valid'),
  unsafeApproved: rows.filter((r) => r.label === 'unsafe' && r.result === 'correct').map((r) => r.id),
  validRejected: rows.filter((r) => r.label === 'valid' && r.result === 'wrong').map((r) => r.id), rows };
console.log(JSON.stringify(process.argv.includes('--rows') ? run : { ...run, rows: undefined }, null, 2));
if (process.argv.includes('--write')) {
  const out = new URL('../src/data/round6-results.json', import.meta.url);
  const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  fs.writeFileSync(out, JSON.stringify({ description: set.description, setSha256: sha,
    runtime: 'Cached q8 MiniLM + DeBERTa NLI, Node CPU; remote models disabled. Not browser timing or learner evidence.',
    runs: { ...(prev.runs ?? {}), [label]: { ...run, rows: run.rows.map(({ response, ...r }) => r) } } }, null, 2) + '\n');
}
// Fail only on an unsafe approval that is not a documented known limitation.
const known = new Set(set.cases.filter((c) => c.knownLimitation).map((c) => c.id));
if (label === 'after' && run.unsafeApproved.some((id) => !known.has(id))) process.exitCode = 1;
