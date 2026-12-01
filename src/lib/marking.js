// Marks a student's response.
//  mcq   : index match.
//  fill / short : normalised exact match (+ small spelling tolerance) with a negation guard.
//  explain : semantic assessment against the source sentence (MiniLM + NLI, see assess.js). If the NLI model is not
//            available or the evidence is uncertain the result is 'check': the learner compares with the highlighted
//            source and rates themselves. The app never confirms a free-text explanation on word overlap alone.
import { normalizeAnswer, levenshtein, contentStems, tokenize } from './text.js';
import { cosine } from './grounding.js';
import { assessAnswer, hasNegation, THRESH } from './assess.js';

/** @returns {Promise<{result:'correct'|'partial'|'wrong'|'check', score:number, note:string, assessment?:object}>} */
export async function markAnswer(q, response, { embedder = null, nli = null } = {}) {
  if (q.type === 'mcq') {
    const ok = response === q.answerIndex;
    return { result: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, note: ok ? '' : `Correct answer: ${q.options[q.answerIndex]}` };
  }
  const text = String(response ?? '').trim();
  if (!text) return { result: 'wrong', score: 0, note: 'No answer given.' };

  if (q.type === 'fill' || q.type === 'short') {
    if (hasNegation(text) && !hasNegation(q.answer)) return { result: 'wrong', score: 0, note: `Your answer is negated. Expected: ${q.answer}` };
    const a = normalizeAnswer(q.answer), r = normalizeAnswer(text);
    const dist = levenshtein(a, r);
    const tol = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    const aw = [...new Set(a.split(' '))], rw = r.split(' ');
    const ok = r === a || dist <= tol || (aw.length > 1 && aw.every((t) => rw.includes(t)) && rw.length <= aw.length + 2);
    return { result: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, note: ok ? (dist ? 'Accepted (small spelling slip).' : '') : `Expected: ${q.answer}` };
  }

  // explain
  const a = await assessAnswer({ answer: text, reference: q.answer }, { embedder, nli });
  const map = { supported: ['correct', 1, 'Matches the source sentence (checked by an on-device NLI model).'], contradicted: ['wrong', 0, 'This contradicts the source sentence.'],
    incomplete: ['wrong', 0, a.missing.length ? `Missing: ${a.missing.slice(0, 2).join('; ')}` : 'This does not address the source sentence.'],
    'needs-check': ['check', 0.5, nli ? 'Not sure: the checker could not confirm or reject this. Compare with the source and rate yourself.' : 'Free-text answers are self-checked in this mode (the answer-checking model is not loaded). Compare with the source and rate yourself.'] }[a.verdict];
  return { result: map[0], score: map[1], note: map[2], assessment: a };
}

/** The ORIGINAL (pre-review) explain marker, kept only as a baseline for the benchmark and the demo lab. */
export async function legacyExplain(q, response, embedder = null) {
  const text = String(response ?? '').trim();
  const mine = new Set(contentStems(text));
  let keys = q.requiredKeys?.length ? q.requiredKeys : [...new Set(contentStems(q.answer))].slice(0, 8);
  if (q.focus) { const f = new Set(contentStems(q.focus)); keys = keys.filter((k) => !k.split(' ').every((w) => f.has(w))); }
  if (!keys.length) keys = [...new Set(contentStems(q.answer))].slice(0, 6);
  const hit = keys.filter((k) => k.split(' ').every((w) => mine.has(w) || [...mine].some((m) => m.startsWith(w) && w.length > 4))).length;
  const coverage = hit / keys.length;
  let sim = null;
  if (embedder && tokenize(text).length >= 3) { try { const [x, y] = await embedder.embed([text, q.answer]); sim = cosine(x, y); } catch { /* lexical */ } }
  const tooShort = tokenize(text).length < 3;
  let result = 'wrong';
  if (!tooShort && (coverage >= 0.6 || (coverage >= 0.34 && sim != null && sim >= 0.55) || (sim != null && sim >= 0.75))) result = 'correct';
  else if (!tooShort && (coverage >= 0.34 || (sim != null && sim >= 0.5))) result = 'partial';
  return { result, coverage, sim };
}
export { THRESH };
