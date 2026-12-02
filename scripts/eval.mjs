// Groundedness evaluation on the bundled sample chapters (+ adversarial negative controls).
// Usage: node scripts/eval.mjs [--lexical-only]
import fs from 'node:fs';
import { SAMPLES } from '../src/data/samples.js';
import { generateQuestions, analyzePassage } from '../src/lib/generator.js';
import { verifyQuestion } from '../src/lib/grounding.js';
import { loadEmbedder, EMBED_MODEL } from '../src/lib/embed.js';
import { rng, hashString, findTerm } from '../src/lib/text.js';

const lexicalOnly = process.argv.includes('--lexical-only');
let embedder = null;
if (!lexicalOnly) { try { embedder = await loadEmbedder(); } catch (e) { console.error('embedder unavailable:', e.message); } }

const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const results = { generatedAt: new Date().toISOString(), embedModel: embedder ? EMBED_MODEL : null, chapters: [], controls: {}, notes: [] };

const allQs = [];
for (const s of SAMPLES) {
  const row = { id: s.id, title: s.title, modes: {} };
  for (const [mode, emb] of [['lexical', null], ['embeddings', embedder]]) {
    if (mode === 'embeddings' && !embedder) continue;
    const r = await generateQuestions(s.text, { chapterId: s.id, embedder: emb });
    const types = {}, diffs = { 1: 0, 2: 0, 3: 0 };
    for (const q of r.questions) { types[q.type] = (types[q.type] ?? 0) + 1; diffs[q.difficulty]++; }
    row.modes[mode] = {
      engine: r.engine, sentences: r.analysis.sentences.length, keyTerms: r.analysis.terms.length,
      candidates: r.stats.candidates, grounded: r.stats.grounded, dropped: r.stats.dropped, shown: r.stats.shown,
      groundedPct: pct(r.stats.grounded, r.stats.candidates), types, difficulty: diffs,
      dropReasons: r.stats.dropReasons,
    };
    if (mode === (embedder ? 'embeddings' : 'lexical')) for (const q of r.questions) allQs.push({ q, chapter: s, an: r.analysis });
  }
  results.chapters.push(row);
}

// ---- negative controls: corrupt grounded questions and check the verifier rejects them ----
const ctl = { wrongSpan: [0, 0], fabricatedAnswer: [0, 0], plausibleWrongAnswer: [0, 0], offTopicStem: [0, 0], forgedSpan: [0, 0], untouchedAccepted: [0, 0] };
const foreignTerms = (ch) => SAMPLES.filter((x) => x.id !== ch.id).flatMap((x) => analyzePassage(x.text).terms.slice(0, 12).map((t) => t.term)).filter((t) => !findTerm(ch.text, t));
for (const { q, chapter, an } of allQs) {
  const rand = rng(hashString(q.id));
  const text = an.text;
  // untouched
  ctl.untouchedAccepted[1]++;
  if ((await verifyQuestion(q, text, embedder)).grounded) ctl.untouchedAccepted[0]++;
  // wrong span: point at a different sentence that does not contain the answer
  const others = an.sentences.filter((s) => !s.heading && s.idx !== q.evidence.sentenceIdx && (q.type === 'explain' ? !findTerm(s.text, q.focus) : !findTerm(s.text, q.answer)));
  if (others.length) {
    const s = others[Math.floor(rand() * others.length)];
    const bad = { ...q, evidence: { start: s.start, end: s.end, text: s.text, sentenceIdx: s.idx } };
    ctl.wrongSpan[1]++;
    if (!(await verifyQuestion(bad, text, embedder)).grounded) ctl.wrongSpan[0]++;
  }
  // fabricated answer (term from another chapter): mcq/fill only
  if (q.type === 'mcq' || q.type === 'fill') {
    const pool = foreignTerms(chapter);
    const fake = pool[Math.floor(rand() * pool.length)];
    let bad;
    if (q.type === 'mcq') { const options = q.options.slice(); options[q.answerIndex] = fake; bad = { ...q, options, answer: fake }; } else bad = { ...q, answer: fake };
    ctl.fabricatedAnswer[1]++;
    if (!(await verifyQuestion(bad, text, embedder)).grounded) ctl.fabricatedAnswer[0]++;
  }
  // plausible-but-unsupported answer: a real key term from the SAME chapter that the cited sentence does not contain
  if (q.type === 'mcq' || q.type === 'fill') {
    const same = an.terms.map((t) => t.term).filter((t) => !findTerm(q.evidence.text, t));
    const fake = same[Math.floor(rand() * same.length)];
    let bad;
    if (q.type === 'mcq') { const options = q.options.slice(); options[q.answerIndex] = fake; bad = { ...q, options, answer: fake }; } else bad = { ...q, answer: fake };
    ctl.plausibleWrongAnswer[1]++;
    if (!(await verifyQuestion(bad, text, embedder)).grounded) ctl.plausibleWrongAnswer[0]++;
  }
  // off-topic stem: question text taken from a different chapter's sentence, evidence unchanged
  const foreign = SAMPLES.find((x) => x.id !== chapter.id && x.id !== SAMPLES[(SAMPLES.indexOf(chapter) + 1) % 3].id) ?? SAMPLES[0];
  const fs2 = analyzePassage(SAMPLES[(SAMPLES.indexOf(chapter) + 1) % SAMPLES.length].text).sentences.filter((s) => !s.heading && s.text.split(' ').length > 9);
  const stemText = fs2[Math.floor(rand() * fs2.length)].text.replace(/\b(\w{5,})\b/, '_____');
  ctl.offTopicStem[1]++;
  if (!(await verifyQuestion({ ...q, prompt: q.type === 'explain' ? stemText : stemText, focus: q.type === 'explain' ? 'zzz-unrelated' : q.focus }, text, embedder)).grounded) ctl.offTopicStem[0]++;
  // forged span text
  ctl.forgedSpan[1]++;
  if (!(await verifyQuestion({ ...q, evidence: { ...q.evidence, text: q.evidence.text + ' (edited)' } }, text, embedder)).grounded) ctl.forgedSpan[0]++;
}
results.controls = Object.fromEntries(Object.entries(ctl).map(([k, [a, b]]) => [k, { n: b, ok: a, pct: pct(a, b) }]));
results.totalQuestionsChecked = allQs.length;
results.notes = [
  'Rules-engine questions are built FROM a source sentence, so their groundedness is high by construction; the number that matters is how reliably the verifier REJECTS corrupted questions (negative controls).',
  'The on-device LLM path (WebGPU) is not part of this offline evaluation: headless CI has no WebGPU. Its output goes through the same verifier in the app and the drop count is shown live.',
  "The span/overlap check confirms a question points at a real source sentence that contains its answer and shares its wording. It does not verify that the question's meaning agrees with the sentence, and it does not prove the sentence is true.",
];
fs.writeFileSync(new URL('../src/data/eval-results.json', import.meta.url), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results, null, 1));
