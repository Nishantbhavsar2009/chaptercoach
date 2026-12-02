// Source-backed semantic answer assessment.
//  - MiniLM embeddings: similarity of the answer to the source sentence and to its concept units (clauses),
//    and retrieval of the most relevant corrective sentence in the chapter.
//  - NLI (premise = source sentence, hypothesis = student's answer): entailment / contradiction / neutral.
// Combined conservatively: anything not clearly supported or clearly contradicted/off-topic is "needs-check".
import { tokenize, contentStems, hasNegation } from './text.js';
import { cosine } from './grounding.js';

// Thresholds were chosen on benchmark/dev.json ONLY (see scripts/assess-eval.mjs) — never on heldout.json.
export const THRESH = { contradiction: 0.5, entailment: 0.8, cos: 0.55, offTopicCos: 0.3, offTopicEntail: 0.3 };

export { hasNegation };

export function conceptUnits(ref) {
  return ref.split(/[,;]\s+|\s+(?:and|whereas|while|so|because|which|that|but|when)\s+/i).map((s) => s.trim()).filter((s) => tokenize(s).length >= 3);
}

/** Most relevant chapter sentence for a piece of text (embedding retrieval; lexical fallback). */
export async function retrieveSource(text, sentences, embedder) {
  const cands = sentences.filter((s) => !s.heading);
  if (!cands.length) return null;
  if (embedder) {
    try {
      const vs = await embedder.embed([text, ...cands.map((s) => s.text)]);
      let best = 0, bi = 0;
      for (let i = 1; i < vs.length; i++) { const c = cosine(vs[0], vs[i]); if (c > best) { best = c; bi = i - 1; } }
      return { sentence: cands[bi], score: best };
    } catch { /* lexical */ }
  }
  const mine = new Set(contentStems(text));
  let best = -1, bi = 0;
  cands.forEach((s, i) => { const o = contentStems(s.text).filter((t) => mine.has(t)).length / Math.max(4, contentStems(s.text).length); if (o > best) { best = o; bi = i; } });
  return { sentence: cands[bi], score: best };
}

/** Does the answer address the asked-about concept? (every content stem of the focus appears, prefix-tolerant) */
export function addressesFocus(answer, focus) {
  const f = contentStems(focus || '');
  if (!f.length) return true;
  const mine = [...new Set(contentStems(answer))];
  return f.every((w) => mine.some((m) => m === w || (w.length > 4 && (m.startsWith(w) || w.startsWith(m)) && Math.min(m.length, w.length) > 4)));
}

/**
 * @param {{answer:string, reference:string, focus?:string}} input  focus = the concept the question asks about
 * @returns {{verdict:'supported'|'contradicted'|'incomplete'|'needs-check', mode:string, nli:object|null, cos:number|null, missing:string[], negationMismatch:boolean, focusMissing:boolean, ms:number, error?:string}}
 */
export async function assessAnswer({ answer, reference, focus = '' }, { embedder = null, nli = null, thresh = THRESH } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance : Date).now();
  const t0 = now();
  const done = (o) => ({ ms: Math.round(now() - t0), focusMissing: false, ...o });
  const negationMismatch = hasNegation(answer) !== hasNegation(reference);
  if (tokenize(answer).length < 3) return done({ verdict: 'incomplete', mode: 'length', nli: null, cos: null, missing: [], negationMismatch });

  let cos = null, missing = [];
  if (embedder) {
    try {
      const units = conceptUnits(reference);
      const vs = await embedder.embed([answer, reference, ...units]);
      cos = cosine(vs[0], vs[1]);
      missing = units.filter((_, i) => cosine(vs[0], vs[i + 2]) < 0.4);
    } catch { cos = null; }
  }
  if (!nli) {
    // No contradiction detector available: never confirm. Only reject answers that are clearly off-topic.
    const mine = new Set(contentStems(answer));
    const cov = contentStems(reference).filter((t) => mine.has(t)).length / Math.max(1, new Set(contentStems(reference)).size);
    const off = cos != null ? cos < thresh.offTopicCos : cov < 0.15;
    return done({ verdict: off ? 'incomplete' : 'needs-check', mode: embedder ? 'embeddings-only' : 'lexical-only', nli: null, cos, missing, negationMismatch });
  }
  let r;
  try { [r] = await nli.classify([[reference, answer]]); }
  catch (e) { return done({ verdict: 'needs-check', mode: 'error', nli: null, cos, missing, negationMismatch, error: String(e?.message ?? e).slice(0, 120) }); }
  if (!r || r.tooLong) return done({ verdict: 'needs-check', mode: 'too-long', nli: null, cos, missing, negationMismatch, tooLong: true });
  let verdict = 'needs-check', focusMissing = false;
  if (r.contradiction >= thresh.contradiction) verdict = 'contradicted';
  else if (r.entailment >= thresh.entailment && (cos == null || cos >= thresh.cos) && !negationMismatch) {
    // Supported by the source is not the same as answering the question: a vague true fragment must not earn full credit.
    if (focus && !addressesFocus(answer, focus)) { verdict = 'needs-check'; focusMissing = true; } else verdict = 'supported';
  } else if (r.entailment < thresh.offTopicEntail && r.contradiction < 0.2 && (cos != null ? cos < thresh.offTopicCos : false)) verdict = 'incomplete';
  return done({ verdict, mode: 'neural', nli: r, cos, missing, negationMismatch, focusMissing });
}
