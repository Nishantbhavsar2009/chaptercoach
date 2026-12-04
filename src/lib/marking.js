// Marks a student's response.
//  mcq   : index match.
//  fill / short : strict match with explicit spelling variants with a negation guard.
//  explain : semantic assessment against the source sentence (MiniLM + NLI, see assess.js). If the NLI model is not
//            available or the evidence is uncertain the result is 'check': the learner compares with the highlighted
//            source and rates themselves. The app never confirms a free-text explanation on word overlap alone.
import { levenshtein, contentStems, tokenize, hasNegation } from './text.js';
import { cosine } from './grounding.js';
import { scientificChange, shortAnswerKey } from './science-safety.js';
import { assessAnswer, quantitiesMatch, THRESH } from './assess.js';

/** @returns {Promise<{result:'correct'|'partial'|'wrong'|'check', score:number, note:string, assessment?:object}>} */
export async function markAnswer(q, response, { embedder = null, nli = null, signal, timeoutMs, context = [] } = {}) {
  if (q.type === 'mcq') {
    const ok = response === q.answerIndex;
    return { result: ok ? 'correct' : 'wrong', score: ok ? 1 : 0, note: ok ? '' : `Correct answer: ${q.options[q.answerIndex]}` };
  }
  const text = String(response ?? '').trim();
  if (!text) return { result: 'wrong', score: 0, note: 'No answer given.' };

  if (q.type === 'fill' || q.type === 'short') {
    if (hasNegation(text) && !hasNegation(q.answer)) return { result: 'wrong', score: 0, note: `Your answer is negated. Expected: ${q.answer}` };
    if (/\b(?:or|and\/or|versus|vs)\b|\//i.test(text) && !/\b(?:or|\/)\b/i.test(q.answer)) return { result: 'wrong', score: 0, note: `Give one answer, not alternatives. Expected: ${q.answer}` };
    if (/\b(?:maybe|perhaps|probably|possibly|guess|think|not sure|might)\b/i.test(text)) return { result: 'check', score: 0.5, note: 'Your answer is hedged. Compare it with the model answer and rate yourself.' };
    const a = shortAnswerKey(q.answer), r = shortAnswerKey(text);
    if (r === a) return { result: 'correct', score: 1, note: text === q.answer ? '' : 'Accepted spelling or formatting variant.' };
    if (!quantitiesMatch(text, q.answer) || scientificChange(q.answer, text)) return { result: 'check', score: 0.5, note: 'A quantity, unit, formula or scientific term may differ. Compare with the source and rate yourself.' };
    const distance = levenshtein(a, r);
    if (distance <= 2) return { result: 'check', score: 0.5, note: 'This may be a spelling slip, but it could change the meaning. Compare with the source and rate yourself.' };
    return { result: 'wrong', score: 0, note: `Expected: ${q.answer}` };
  }

  // explain
  const a = await assessAnswer({ answer: text, reference: q.answer, focus: q.focus ?? '', context }, { embedder, nli, signal, timeoutMs });
  const pending = a.mode === 'error' ? 'The answer check failed to run, so please self-check: compare with the source and rate yourself.' : a.mode === 'science-safety' ? `A scientific term, formula, operator, relationship, condition or who-does-what may differ (${a.scienceChange}). The checker cannot safely verify this change: compare with the source and rate yourself.` : a.mode === 'clause-order' ? 'Each part of your answer matches the source, but in a different order or combination, and the checker could not confirm the whole. Compare with the source and rate yourself.' : a.mode === 'source-conflict' ? `Your answer may conflict with another sentence in the source: “${a.conflict}” The checker will not mark it correct. Compare with the source and rate yourself.` : a.mode === 'quantities' ? 'The quantities or units differ from the source. This checker cannot verify arithmetic or unit conversions: compare with the source and rate yourself.' : a.mode === 'too-long' ? 'Your answer is too long to check reliably. Shorten it to a sentence or two, or compare with the source and rate yourself.' : a.focusMissing ? `The checker could not confirm the required meaning about “${q.focus}”. Your answer may be incomplete or a valid concise paraphrase. Compare with the source and rate yourself.` : nli ? 'Not sure: the checker could not confirm or reject this. Compare with the source and rate yourself.' : 'Free-text answers are self-checked in this mode (the answer-checking model is not loaded). Compare with the source and rate yourself.';
  const map = { supported: ['correct', 1, 'Matches the source sentence (checked by an on-device NLI model).'], contradicted: ['wrong', 0, 'This contradicts the source sentence.'],
    incomplete: ['wrong', 0, a.missing.length ? `Missing: ${a.missing.slice(0, 2).join('; ')}` : 'This does not address the source sentence.'],
    'needs-check': ['check', 0.5, pending] }[a.verdict];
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
