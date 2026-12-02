// Source-backed semantic answer assessment.
//  - MiniLM embeddings: similarity of the answer to the source sentence and to its concept units (clauses),
//    and retrieval of the most relevant corrective sentence in the chapter.
//  - NLI (premise = source sentence, hypothesis = student's answer): entailment / contradiction / neutral.
// Combined conservatively: anything not clearly supported or clearly contradicted/off-topic is "needs-check".
import { tokenize, contentStems, hasNegation } from './text.js';
import { cosine } from './grounding.js';
import { withTimeout } from './async.js';
import { scientificChange } from './science-safety.js';

// Thresholds were chosen on benchmark/dev.json ONLY (see scripts/assess-eval.mjs) — never on heldout.json.
export const THRESH = { contradiction: 0.5, entailment: 0.8, cos: 0.55, offTopicCos: 0.3, offTopicEntail: 0.3 };

export { hasNegation };

export function conceptUnits(ref) {
  return ref.split(/[,;]\s+|\s+(?:and|whereas|while|so|because|which|that|but|when)\s+/i).map((s) => s.trim()).filter((s) => tokenize(s).length >= 3);
}

/** Most relevant chapter sentence for a piece of text (embedding retrieval; lexical fallback). */
export async function retrieveSource(text, sentences, embedder, { timeoutMs = 20000, signal } = {}) {
  const cands = sentences.filter((s) => !s.heading);
  if (!cands.length) return null;
  if (embedder && !signal?.aborted) {
    try {
      const vs = await withTimeout(embedder.embed([text, ...cands.map((s) => s.text)]), timeoutMs, 'Source retrieval', signal);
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

/** Lexical source-clause selection helper only. Never use literal focus presence to grade an answer. */
export function addressesFocus(answer, focus) {
  const f = contentStems(focus || '');
  if (!f.length) return true;
  const mine = [...new Set(contentStems(answer))];
  return f.every((w) => mine.some((m) => m === w || (w.length > 4 && (m.startsWith(w) || w.startsWith(m)) && Math.min(m.length, w.length) > 4)));
}

// Keep complete source sentences/semicolon clauses, rather than inventing a rubric or splitting lists
// into fragments. Requiring this meaning can abstain on a valid concise answer; that is intentional.
function focusReference(reference, focus) {
  const clauses = reference.split(/(?<=[.!?])\s+(?=[A-Z])|;\s+/).map((s) => s.trim()).filter(Boolean);
  const matching = clauses.filter((s) => addressesFocus(s, focus));
  return matching.length ? matching.join(' ') : reference;
}

function validProbabilities(result) {
  const scores = ['contradiction', 'entailment', 'neutral'].map((key) => result?.[key]);
  return scores.every((p) => typeof p === 'number' && Number.isFinite(p) && p >= 0 && p <= 1)
    && Math.abs(scores.reduce((sum, p) => sum + p, 0) - 1) < 0.01;
}

// A safety boundary, not a calculator: changed quantities/units need learner inspection even when
// NLI is confident. In particular, equivalent units must not be confidently marked contradictory.
const QUANTITY_UNIT = new RegExp(String.raw`^\s*(${[
  String.raw`degrees?\s+(?:Celsius|Fahrenheit)`,
  String.raw`(?:metres?|meters?|kilometres?|kilometers?)\s+per\s+(?:seconds?|hours?)(?:\s+squared)?`,
  String.raw`(?:square|cubic)\s+(?:metres?|meters?|centimetres?|centimeters?)`,
  String.raw`(?:kilopascals?|megapascals?|pascals?|kilograms?|milligrams?|grams?|tonnes?|newtons?|metres?|meters?|kilometres?|kilometers?|centimetres?|centimeters?|millimetres?|millimeters?|milliseconds?|seconds?|minutes?|hours?|days?|joules?|watts?|volts?|amperes?|kelvins?|litres?|liters?|millilitres?|milliliters?|percent)`,
  String.raw`(?:km|cm|mm|m)(?:\^?[23]|[²³])?(?:\s*\/\s*(?:s|h)(?:\^?[23]|[²³])?)?`,
  String.raw`(?:°\s*[CF]|kPa|MPa|Pa|kN|kg|mg|ml|ms|Hz|N|g|s|h|J|W|V|A|K|L|%)`
].join('|')})(?![\p{L}\p{N}_])`, 'iu');

function quantities(text) {
  // Avoid treating formula subscripts (CO2/H2O) as standalone numeric claims.
  const numbers = /(?<![\p{L}\p{N}_.])[-+]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?/gu;
  const mentions = new Set();
  let match;
  while ((match = numbers.exec(text))) {
    const suffix = text.slice(numbers.lastIndex);
    // Unknown unit spellings must not disappear into a bare matching number.
    // A following prose word may also cause abstention; this is safer than guessing units.
    const unit = QUANTITY_UNIT.exec(suffix) ?? /^\s*([A-Za-zµμΩ°][A-Za-zµμΩ°0-9²³^]*(?:\/\w+)?)/u.exec(suffix);
    const rawUnit = (unit?.[1] ?? '').replace(/\s+/g, ' ').trim();
    // Spelled-out names ignore case; SI symbols do not (Pa and pA differ).
    const unitKey = rawUnit.length > 3 && /^[a-z]+(?: [a-z]+)*$/i.test(rawUnit) ? rawUnit.toLowerCase() : rawUnit;
    mentions.add(`${Number(match[0].replaceAll(',', ''))}|${unitKey}`);
    if (unit) numbers.lastIndex += unit[0].length;
  }
  return mentions;
}

export function quantitiesMatch(answer, reference) {
  const required = quantities(reference), actual = quantities(answer);
  return required.size === actual.size && [...required].every((mention) => actual.has(mention));
}

/**
 * @param {{answer:string, reference:string, focus?:string}} input  focus = the concept the question asks about
 * @returns {{verdict:'supported'|'contradicted'|'incomplete'|'needs-check', mode:string, nli:object|null, cos:number|null, missing:string[], negationMismatch:boolean, focusMissing:boolean, ms:number, error?:string}}
 */
export async function assessAnswer({ answer, reference, focus = '' }, { embedder = null, nli = null, thresh = THRESH, timeoutMs = 20000, signal } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance : Date).now();
  const t0 = now();
  const done = (o) => ({ ms: Math.round(now() - t0), focusMissing: false, ...o });
  const negationMismatch = hasNegation(answer) !== hasNegation(reference);
  const failure = (e, cos = null, missing = []) => done({ verdict: 'needs-check', mode: 'error', nli: null, cos, missing, negationMismatch, error: String(e?.message ?? e).slice(0, 120) });
  if (signal?.aborted) return failure(new Error('Answer check cancelled'));
  if (!quantitiesMatch(answer, reference)) return done({ verdict: 'needs-check', mode: 'quantities', nli: null, cos: null, missing: [], negationMismatch });
  const scienceChange = scientificChange(reference, answer);
  if (scienceChange) return done({ verdict: 'needs-check', mode: 'science-safety', scienceChange, nli: null, cos: null, missing: [], negationMismatch });
  if (tokenize(answer).length < 3) return done({ verdict: 'incomplete', mode: 'length', nli: null, cos: null, missing: [], negationMismatch });

  let cos = null, missing = [];
  if (embedder) {
    try {
      const units = conceptUnits(reference);
      const vs = await withTimeout(embedder.embed([answer, reference, ...units]), timeoutMs, 'Answer embedding', signal);
      cos = cosine(vs[0], vs[1]);
      if (!Number.isFinite(cos)) throw new Error('Invalid answer embeddings');
      missing = units.filter((_, i) => cosine(vs[0], vs[i + 2]) < 0.4);
    } catch (e) { return failure(e); }
  }
  if (!nli) {
    // No contradiction detector available: never confirm. Only reject answers that are clearly off-topic.
    const mine = new Set(contentStems(answer));
    const cov = contentStems(reference).filter((t) => mine.has(t)).length / Math.max(1, new Set(contentStems(reference)).size);
    const off = cos != null ? cos < thresh.offTopicCos : cov < 0.15;
    return done({ verdict: off ? 'incomplete' : 'needs-check', mode: embedder ? 'embeddings-only' : 'lexical-only', nli: null, cos, missing, negationMismatch });
  }
  let r;
  try { [r] = await withTimeout(nli.classify([[reference, answer]]), timeoutMs, 'Answer check', signal); }
  catch (e) { return failure(e, cos, missing); }
  if (r?.tooLong === true) return done({ verdict: 'needs-check', mode: 'too-long', nli: null, cos, missing, negationMismatch, tooLong: true });
  if (!validProbabilities(r)) return failure(new Error('Invalid answer-check probabilities'), cos, missing);
  let verdict = 'needs-check', focusMissing = false, completeness = null;
  if (r.contradiction >= thresh.contradiction) verdict = 'contradicted';
  else if (r.entailment >= thresh.entailment && (cos == null || cos >= thresh.cos) && !negationMismatch) {
    verdict = 'supported';
    if (focus.trim()) {
      // Source -> response alone accepts true fragments. Response -> required source meaning must
      // also be confident. The response may paraphrase the focus without repeating its words.
      try { [completeness] = await withTimeout(nli.classify([[answer, focusReference(reference, focus)]]), timeoutMs, 'Answer completeness check', signal); }
      catch (e) { return failure(e, cos, missing); }
      if (completeness?.tooLong === true) return done({ verdict: 'needs-check', mode: 'too-long', nli: r, cos, missing, negationMismatch, tooLong: true });
      if (!validProbabilities(completeness)) return failure(new Error('Invalid completeness-check probabilities'), cos, missing);
      if (completeness.entailment < thresh.entailment || completeness.contradiction >= thresh.contradiction) {
        verdict = 'needs-check'; focusMissing = true;
      }
    }
  } else if (r.entailment < thresh.offTopicEntail && r.contradiction < 0.2 && (cos != null ? cos < thresh.offTopicCos : false)) verdict = 'incomplete';
  return done({ verdict, mode: 'neural', nli: r, cos, missing, negationMismatch, focusMissing, completeness });
}
