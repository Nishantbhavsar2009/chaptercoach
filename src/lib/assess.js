// Source-backed semantic answer assessment.
//  - MiniLM embeddings: similarity of the answer to the source sentence and to its concept units (clauses),
//    and retrieval of the most relevant corrective sentence in the chapter.
//  - NLI (premise = source sentence, hypothesis = student's answer): entailment / contradiction / neutral.
// Combined conservatively: anything not clearly supported or clearly contradicted/off-topic is "needs-check".
import { tokenize, contentStems, hasNegation } from './text.js';
import { cosine } from './grounding.js';
import { withTimeout } from './async.js';
import { scientificChange, canonical } from './science-safety.js';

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

// Top-level clauses joined by ", and" / ";" / "while" / "whereas" / ", but". Fragments under three words are dropped.
function clauses(text) {
  return String(text).replace(/[.!?]+\s*$/, '').split(/\s*;\s*|,\s*(?:and|but)\s+|,?\s+(?:while|whereas)\s+/i)
    .map((s) => s.trim()).filter((s) => tokenize(s).length >= 3);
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

// Round 5: spelled-out counts ("six molecules") are quantities too. Only number words followed by a
// noun-like word are converted, so "one of", "no one" and "each one" are left alone.
const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NUMBER_WORD = new RegExp(String.raw`(?<![\p{L}\p{N}_'’-])(?<!\b(?:no|each|every|any|some|the|this|that|which)\s+)(${[...UNITS, ...Object.keys(TENS)].join('|')})(?:-(${UNITS.slice(1, 10).join('|')}))?(?:\s+(hundred|thousand))?(?=\s+(?!(?:of|another|other|the|a|an|and|or|is|are|was|were|by|to|that|which|who|can|may|must|at|in|on)\b)[\p{L}°µ%])`, 'giu');
const SPELLED = '\u2063'; // internal marker: this number was written as a word
export function spellNumbers(text, { mark = false } = {}) {
  return String(text).replace(NUMBER_WORD, (whole, a, b, scale) => {
    const lower = a.toLowerCase();
    let n = TENS[lower] ?? UNITS.indexOf(lower);
    if (b) n += UNITS.indexOf(b.toLowerCase());
    if (scale) n *= scale.toLowerCase() === 'hundred' ? 100 : 1000;
    return String(n) + (mark ? SPELLED : '');
  });
}
// "6 molecules of water": bind the count to what it counts, so swapping counts between substances is a change.
const ENTITY = /^\s+of\s+(?:the\s+)?([A-Za-z][\w-]*(?:\s+(?!(?:plus|and|or|producing|produces?|produced|to|into|with|gives?|yields?|forms?|react|reacts|is|are|was|were|in|on|at|by|for|from|that|which)\b)[A-Za-z][\w-]*){0,2})/i;

function quantities(text) {
  text = spellNumbers(text, { mark: true });
  // Avoid treating formula subscripts (CO2/H2O) as standalone numeric claims.
  const numbers = /(?<![\p{L}\p{N}_.])[-+]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?/gu;
  const mentions = [];
  let match;
  while ((match = numbers.exec(text))) {
    const spelled = text[numbers.lastIndex] === SPELLED;
    if (spelled) numbers.lastIndex += 1;
    const suffix = text.slice(numbers.lastIndex);
    // Unknown unit spellings must not disappear into a bare matching number.
    // A following prose word may also cause abstention; this is safer than guessing units.
    const known = QUANTITY_UNIT.exec(suffix);
    const unit = known ?? /^\s*([A-Za-zµμΩ°][A-Za-zµμΩ°0-9²³^]*(?:\/\w+)?)/u.exec(suffix);
    const rawUnit = (unit?.[1] ?? '').replace(/\s+/g, ' ').trim();
    // Spelled-out names ignore case; SI symbols do not (Pa and pA differ).
    const unitKey = rawUnit.length > 3 && /^[a-z]+(?: [a-z]+)*$/i.test(rawUnit) ? rawUnit.toLowerCase() : rawUnit;
    if (unit) numbers.lastIndex += unit[0].length;
    const entity = unit ? ENTITY.exec(text.slice(numbers.lastIndex)) : null;
    mentions.push({ n: Number(match[0].replaceAll(',', '')), unit: unitKey, measure: Boolean(known), spelled,
      entity: entity ? canonical(entity[1]).toLowerCase() : null });
  }
  return mentions;
}
// Same number, same counted substance ("of X"), and the same unit when it matters. Units are always compared for
// digit quantities and for recognised measurement units; for a spelled-out count of a plain noun ("two touching
// surfaces" vs "two surfaces") the following word is not treated as a unit.
function sameQuantity(a, r) {
  if (a.n !== r.n || a.entity !== r.entity) return false;
  const compareUnits = (!a.spelled && !r.spelled) || (a.measure || r.measure);
  return !compareUnits || a.unit === r.unit;
}

export function quantitiesMatch(answer, reference) {
  // Digit quantities in the source are required. Every quantity the answer states (digits or spelled-out words)
  // must be one the source states, bound to the same thing. A spelled-out count the answer simply omits is left
  // to the NLI checks, so "Plants need carbon dioxide, water and sunlight" is not forced to repeat "three".
  const ref = quantities(reference), actual = quantities(answer);
  return ref.filter((r) => !r.spelled).every((r) => actual.some((a) => sameQuantity(a, r)))
    && actual.every((a) => ref.some((r) => sameQuantity(a, r)));
}

/**
 * @param {{answer:string, reference:string, focus?:string}} input  focus = the concept the question asks about
 * @returns {{verdict:'supported'|'contradicted'|'incomplete'|'needs-check', mode:string, nli:object|null, cos:number|null, missing:string[], negationMismatch:boolean, focusMissing:boolean, ms:number, error?:string}}
 */
export async function assessAnswer({ answer, reference, focus = '', context = [] }, { embedder = null, nli = null, thresh = THRESH, timeoutMs = 20000, signal } = {}) {
  const now = () => (typeof performance !== 'undefined' ? performance : Date).now();
  const t0 = now();
  const done = (o) => ({ ms: Math.round(now() - t0), focusMissing: false, ...o });
  const negationMismatch = hasNegation(answer) !== hasNegation(reference);
  const failure = (e, cos = null, missing = []) => done({ verdict: 'needs-check', mode: 'error', nli: null, cos, missing, negationMismatch, error: String(e?.message ?? e).slice(0, 120) });
  if (signal?.aborted) return failure(new Error('Answer check cancelled'));
  if (!quantitiesMatch(answer, reference)) return done({ verdict: 'needs-check', mode: 'quantities', nli: null, cos: null, missing: [], negationMismatch });
  const scienceChange = scientificChange(reference, answer, { context });
  if (tokenize(answer).length < 3) return done({ verdict: scienceChange ? 'needs-check' : 'incomplete', mode: scienceChange ? 'science-safety' : 'length', scienceChange, nli: null, cos: null, missing: [], negationMismatch });
  if (scienceChange) {
    // A detected change never earns credit. A confident NLI contradiction may still reject it; otherwise self-check.
    let r = null;
    if (nli) { try { [r] = await withTimeout(nli.classify([[reference, answer]]), timeoutMs, 'Answer check', signal); } catch { r = null; } }
    if (r && r.tooLong !== true && validProbabilities(r) && r.contradiction >= thresh.contradiction) return done({ verdict: 'contradicted', mode: 'neural', scienceChange, nli: r, cos: null, missing: [], negationMismatch });
    return done({ verdict: 'needs-check', mode: 'science-safety', scienceChange, nli: r?.tooLong ? null : r, cos: null, missing: [], negationMismatch });
  }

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
  if (r.contradiction >= thresh.contradiction) {
    verdict = 'contradicted';
    // 4 Dec: the real model confidently rejected "Bases turn red litmus blue, and acids turn blue litmus red." against
    // "Acids turn blue litmus red, and bases turn red litmus blue." (contradiction 0.87). When both sides are lists of
    // clauses and every answer clause is separately supported by the source, withhold the "wrong" verdict and self-check.
    // This can only move a rejection to self-check; it never awards credit.
    const ac = clauses(answer), rc = clauses(reference);
    if (ac.length >= 2 && rc.length >= 2) {
      let cs;
      try { cs = await withTimeout(nli.classify(ac.map((c) => [reference, c])), timeoutMs, 'Clause check', signal); }
      catch (e) { return failure(e, cos, missing); }
      if (cs.every((x) => x?.tooLong !== true && validProbabilities(x) && x.entailment >= thresh.entailment && x.contradiction < thresh.contradiction))
        return done({ verdict: 'needs-check', mode: 'clause-order', nli: r, clauseNLI: cs, cos, missing, negationMismatch });
    }
  }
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
    if (verdict === 'supported' && context.length) {
      // Round 5: a narrowed reference ("depends on force and mass") cannot reject an added false claim
      // ("directly proportional to mass"). Check the answer against the most related OTHER source sentences;
      // a confident contradiction with any of them withholds credit (needs-check, never an automatic 'wrong').
      const key = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      // Only sentences touching what the answer ADDS beyond the reference are checked; restating the reference
      // is already covered by the two NLI checks above.
      const ref = key(reference), mine = new Set(contentStems(answer));
      const refStems = new Set(contentStems(reference)), added = [...mine].filter((t) => !refStems.has(t));
      const related = context.filter((s) => { const k = key(s); return k && !k.includes(ref) && !ref.includes(k); })
        .map((s) => [s, new Set(contentStems(s))]).filter(([, st]) => added.some((t) => st.has(t)))
        .map(([s, st]) => [s, [...st].filter((t) => mine.has(t)).length])
        .filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([s]) => s);
      if (related.length) {
        let rs;
        try { rs = await withTimeout(nli.classify(related.map((s) => [s, answer])), timeoutMs, 'Source consistency check', signal); }
        catch (e) { return failure(e, cos, missing); }
        const hit = rs.findIndex((x) => x?.tooLong !== true && validProbabilities(x) && x.contradiction >= thresh.contradiction);
        if (hit >= 0) return done({ verdict: 'needs-check', mode: 'source-conflict', conflict: related[hit], nli: r, cos, missing, negationMismatch, completeness, sourceNLI: rs[hit] });
      }
    }
  } else if (r.entailment < thresh.offTopicEntail && r.contradiction < 0.2 && (cos != null ? cos < thresh.offTopicCos : false)) verdict = 'incomplete';
  return done({ verdict, mode: 'neural', nli: r, cos, missing, negationMismatch, focusMissing, completeness });
}
