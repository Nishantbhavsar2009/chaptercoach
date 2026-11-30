// Marks a student's response. Deterministic; embeddings (if loaded) only widen what counts as a paraphrase.
import { normalizeAnswer, levenshtein, contentStems, tokenize, stem } from './text.js';
import { cosine } from './grounding.js';

/** @returns {Promise<{result:'correct'|'partial'|'wrong', score:number, note:string}>} */
export async function markAnswer(q, response, embedder = null) {
  if (q.type === 'mcq') {
    const ok = response === q.answerIndex;
    return { result: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, note: ok ? '' : `Correct answer: ${q.options[q.answerIndex]}` };
  }
  const text = String(response ?? '').trim();
  if (!text) return { result: 'wrong', score: 0, note: 'No answer given.' };

  if (q.type === 'fill') {
    const a = normalizeAnswer(q.answer), r = normalizeAnswer(text);
    const dist = levenshtein(a, r);
    const tol = a.length >= 9 ? 2 : a.length >= 5 ? 1 : 0;
    const ok = r === a || dist <= tol || (a.split(' ').length > 1 && [...new Set(a.split(' '))].every((t) => r.split(' ').includes(t)));
    return { result: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, note: ok ? (dist ? 'Accepted (small spelling slip).' : '') : `Expected: ${q.answer}` };
  }

  // explain / short: coverage of the key ideas in the source sentence + optional embedding similarity
  const mine = new Set(contentStems(text));
  let keys = q.requiredKeys?.length ? q.requiredKeys : [...new Set(contentStems(q.answer))].slice(0, 8);
  if (q.focus) { const f = new Set(contentStems(q.focus)); keys = keys.filter((k) => !k.split(' ').every((w) => f.has(w))); }
  if (!keys.length) keys = [...new Set(contentStems(q.answer))].slice(0, 6);
  const hit = keys.filter((k) => k.split(' ').every((w) => mine.has(w) || [...mine].some((m) => m.startsWith(w) && w.length > 4))).length;
  const coverage = hit / keys.length;
  let sim = null;
  if (embedder && tokenize(text).length >= 3) {
    try { const [a, b] = await embedder.embed([text, q.answer]); sim = cosine(a, b); } catch { /* lexical only */ }
  }
  const tooShort = tokenize(text).length < 3;
  let result = 'wrong';
  if (!tooShort && (coverage >= 0.6 || (coverage >= 0.34 && sim != null && sim >= 0.55) || (sim != null && sim >= 0.75))) result = 'correct';
  else if (!tooShort && (coverage >= 0.34 || (sim != null && sim >= 0.5))) result = 'partial';
  return {
    result, score: result === 'correct' ? 1 : result === 'partial' ? 0.5 : 0,
    note: result === 'correct' ? '' : `Key ideas in the source: ${keys.slice(0, 5).join(', ')}`,
    coverage, sim,
  };
}
export { stem };
