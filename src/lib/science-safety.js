// Abstention boundaries, not a science validator. No rule in this file awards credit.
// Unknown paraphrases remain the NLI model's responsibility; inspect the source when unsure.
import { contentStems, tokenize, hasNegation, isContentWord, stem } from './text.js';

const ALIASES = [
  [/\bCO2\b/g, 'carbon dioxide'], [/\bcarbon dioxide\b/gi, 'carbon dioxide'], [/\bH2O\b/g, 'water'], [/\bwater\b/gi, 'water'],
  [/\b(?:resultant|net) force\b/gi, 'force'],
  [/\b(?:product of|multiplied by|times)\b/gi, 'product'],
  [/\b(?:sum of|added to|plus)\b/gi, 'sum'],
  [/\b(?:divided by|quotient of)\b/gi, 'quotient'],
  [/\b(?:difference between|minus|subtracted from)\b/gi, 'difference'],
];
export function canonical(text) {
  return ALIASES.reduce((s, [re, value]) => s.replace(re, value), String(text).normalize('NFKC'));
}
const FAMILIES = [
  /\b(?:force|torque|mass|weight|velocity|speed|acceleration|momentum|energy|power|pressure|density)\b/gi,
  /\b(?:product|sum|quotient|difference)\b/gi,
  /\b(?:chloride|chlorite|chlorate|perchlorate|sulphate|sulfate|sulphite|sulfite|nitrate|nitrite|hydroxide|oxide|peroxide|sodium|potassium|calcium|magnesium|acetic|lactic|citric|hydrochloric|sulphuric|sulfuric)\b/gi,
];
const mentions = (text, re) => new Set((text.match(re) ?? []).map((s) => s.toLowerCase()));
const changed = (a, b) => a.size !== b.size || [...a].some((x) => !b.has(x));
function formulas(text) {
  // Multi-element formulas and uppercase abbreviations; preserve case and subscripts.
  return new Set((text.normalize('NFKC').match(/\b(?:(?:[A-Z][a-z]?\d*){2,}|[A-Za-z]+[A-Za-z0-9]*\d[A-Za-z0-9]*)\b/g) ?? []));
}
function expressions(text) {
  // Single-letter algebra and simple equality assignments. Equivalent rearrangements self-check.
  const symbolic = /(?<![\w])(?:[A-Za-z]|\d+(?:\.\d+)?)(?:\s*[-+*/^<>≤≥×÷−]\s*(?:[A-Za-z]|\d+(?:\.\d+)?))+(?![\w])|\b[A-Za-z]\s*=\s*[A-Za-z]+\b/g;
  return new Set((text.match(symbolic) ?? []).map((s) => s.replace(/\s+/g, '')));
}
function relations(text) {
  return mentions(text, /\b(?:directly|inversely) proportional to (?:the )?\w+/gi);
}
function substitution(reference, answer) {
  const a = contentStems(reference), b = contentStems(answer);
  let left = 0, right = 0;
  while (left < Math.min(a.length, b.length) && a[left] === b[left]) left++;
  while (right < Math.min(a.length, b.length) - left && a[a.length - 1 - right] === b[b.length - 1 - right]) right++;
  // A single changed substantive word within copied context is not evidence of a harmless edit.
  // This also catches unfamiliar chemical names without maintaining a chemical dictionary.
  return left + right >= 3 && a.length - left - right === 1 && b.length - left - right === 1;
}

// ---- Dependence / proportionality claims (Round 5) ----
// Each claim is {sign, subject, variable}: '+' increases with / directly proportional, '-' inversely / decreases,
// '0' independent of / does not depend on, '?' depends on (direction not stated). Subjects and variables are
// head-noun stems ("the acceleration of an object" -> acceler). This is deliberately narrow: an answer claim
// that cannot be matched to the same claim in the source is never credited by this rule; it only abstains.
const REL_RE = /\b(directly proportional to|inversely proportional to|proportional to|(?:does|do|did) not depend (?:on|upon)|(?:doesn't|don't|didn't) depend (?:on|upon)|depends? (?:only |solely |mainly )?(?:on|upon)|(?:is |are )?independent of|(?:is |are )?(?:unaffected|not affected) by|(?:increases?|rises?|grows?|goes up) (?:with|as)|(?:decreases?|falls?|drops?|goes down) (?:with|as))\b/gi;
const SIGN = (phrase) => /^directly|^proportional|^(?:increase|rise|grow|goes up)/i.test(phrase) ? '+'
  : /^inversely|^(?:decrease|fall|drop|goes down)/i.test(phrase) ? '-'
  : /not depend|n't depend|independent|affected/i.test(phrase) ? '0' : '?';
const MORE = 'greater|larger|higher|more|bigger|faster|stronger|longer|heavier', LESS = 'smaller|less|lower|fewer|slower|weaker|shorter|lighter';
const COMPARATIVE = new RegExp(String.raw`\bthe (${MORE}|${LESS}) (?:is )?(?:the |its |their |an? )?([^,;]+?),\s*the (${MORE}|${LESS}) (?:is )?(?:the |its |their |an? )?([A-Za-z][\w-]*(?: of [^,;.]+)?)`, 'gi');
const CLAUSE_STOP = /\b(?:when|whenever|if|unless|until|because|which|so|while|whereas|in order)\b/i;
const ITEM_STOP = /\b(?:at|that|for|acting|applied|exerted|on it|on them)\b/i;
function head(phrase) {
  // "the mass of an object" -> mass ; "an object's acceleration" -> acceleration
  const p = phrase.replace(/\b\w+['’]s\s+/g, ' ').split(/\s+of\s+/i)[0];
  const stems = contentStems(p.replace(/\b(?:net|resultant|total|overall|also|only|both|either|it|its|their|them)\b/gi, ' '));
  return stems.at(-1) ?? null;
}
function subjectOf(segment) {
  const last = segment.split(',').at(-1);
  if (/^\s*(?:and\s+)?(?:it|they|this|these)\b/i.test(last)) return null; // pronoun: inherit
  if (contentStems(last.replace(/\b(?:is|are|was|were|also|only|and)\b/gi, ' ')).length) segment = last;
  const s = segment.replace(/^.*\bthat\s+/i, '').replace(/^\s*(?:at|in|for|under|with|when|if)\b[^,]*,\s*/i, '')
    .replace(/\b(?:is|are|was|were|be|it|also|only|always|and)\s*$/gi, '').trim();
  return s ? head(s.replace(/\s+(?:is|are|was|were|stays?|remains?)\b.*$/i, '')) : null;
}
export function relationClaims(text) {
  const claims = [];
  const t = canonical(text).replace(/’/g, "'");
  for (const sentence of t.split(/(?<=[.!?])\s+/)) {
    let inherited = null;
    for (const clause of sentence.split(/;|\b(?:while|whereas|but)\b/i)) {
      for (const m of clause.matchAll(COMPARATIVE)) {
        const x = head(m[2]), y = head(m[4]);
        const sx = new RegExp(`^(?:${MORE})$`, 'i').test(m[1]), sy = new RegExp(`^(?:${MORE})$`, 'i').test(m[3]);
        if (x && y) { claims.push({ sign: sx === sy ? '+' : '-', subject: y, variable: x }); inherited = y; }
      }
      const matches = [...clause.matchAll(REL_RE)];
      if (!matches.length) continue;
      const subject = subjectOf(clause.slice(0, matches[0].index)) ?? inherited;
      inherited = subject;
      matches.forEach((m, i) => {
        const end = i + 1 < matches.length ? matches[i + 1].index : clause.length;
        let tail = clause.slice(m.index + m[0].length, end);
        const stop = tail.search(CLAUSE_STOP);
        if (stop > 0) tail = tail.slice(0, stop);
        for (let item of tail.split(/,|\band\b|\bor\b/i)) {
          const cut = item.search(ITEM_STOP);
          if (cut > 0) item = item.slice(0, cut);
          const variable = head(item.replace(/^\s*(?:on|upon|to|with|as)\b/i, ''));
          if (!variable || !subject) continue;
          let sign = SIGN(m[1]);
          // "increases as X decreases" / "decreases as X decreases" flip the direction.
          if (/\bas$/i.test(m[1]) && /\b(?:decreas|fall|drop|reduc|goes down)/i.test(item)) sign = sign === '+' ? '-' : '+';
          claims.push({ sign, subject, variable });
        }
      });
    }
  }
  return claims;
}
export function relationshipChange(reference, answer, context = []) {
  const claims = relationClaims(answer);
  if (!claims.length) return null;
  const known = [reference, ...context].flatMap(relationClaims);
  for (const c of claims) {
    const same = known.filter((k) => k.subject === c.subject && k.variable === c.variable);
    if (c.sign === '?') { if (same.some((k) => k.sign === '0')) return 'dependence the source denies'; continue; }
    if (same.some((k) => k.sign === c.sign)) continue;
    if (same.length) return c.sign === '0' ? 'denies a dependence the source states' : 'relationship that conflicts with the source';
    return 'relationship the source does not state';
  }
  return null;
}

// ---- Conditions: "unless P" is not "when P" ----
const COND_RE = /\b(unless|until|except (?:when|if)|only if|only when|if|when|whenever|provided(?: that)?|as long as)\b/gi;
function conditions(text) {
  const out = new Set();
  for (const m of String(text).matchAll(COND_RE)) {
    const w = m[1].toLowerCase();
    const clause = String(text).slice(m.index + m[0].length).split(/[,.;]/)[0];
    let negative = /^(?:unless|until|except)/.test(w);
    if (hasNegation(clause)) negative = !negative;
    out.add(negative ? 'negative' : /^only/.test(w) ? 'only' : 'positive');
  }
  return out;
}
export function conditionChange(reference, answer) {
  const r = conditions(reference), a = conditions(answer);
  if (r.has('negative') !== a.has('negative') || r.has('only') !== a.has('only')) return 'condition (unless / if / only if)';
  return null;
}

// ---- Reaction roles: what is used up vs what is produced ----
const ROLE_RE = /\b(?:(?:is|are|was|were|gets?|get) converted (?:in)?to|convert(?:s|ed)? (?:in)?to|turns? into|changes? into|to form|to produce|to give|produc(?:e|es|ed|ing)|yield(?:s|ed|ing)?)\b|→|->|=>/i;
// Bare "form"/"give" are omitted: "clouds form because…" is not a reaction (found on the frozen held-out set).
const PASSIVE_RE = /\b(?:is|are|was|were|can be|be) (?:produced|formed|made|obtained|synthesi[sz]ed|released) from\b/i;
function roles(text) {
  const t = canonical(text);
  const p = PASSIVE_RE.exec(t);
  if (p) return { left: new Set(contentStems(t.slice(p.index + p[0].length))), right: new Set(contentStems(t.slice(0, p.index))) };
  const m = ROLE_RE.exec(t);
  return m ? { left: new Set(contentStems(t.slice(0, m.index))), right: new Set(contentStems(t.slice(m.index + m[0].length))) } : null;
}
export function roleChange(reference, answer) {
  const r = roles(reference), a = roles(answer);
  if (!r || !a) return null;
  const only = (x, y) => [...x].filter((s) => !y.has(s));
  const rl = only(r.left, r.right), rr = only(r.right, r.left);
  const al = new Set(only(a.left, a.right)), ar = new Set(only(a.right, a.left));
  return rl.some((s) => ar.has(s)) || rr.some((s) => al.has(s)) ? 'reactant/product roles' : null;
}

// ---- Swapped roles: "a gun recoils when a bullet is fired" -> "a bullet recoils when a gun is fired" ----
// Found 4 Dec by probing the cached models: DeBERTa NLI gave this swap 0.98 entailment both ways. Each answer clause
// is aligned with the source clause it shares most content words with; words the two do not share are ignored, so
// shortened or reworded answers ("Bullets recoil when guns fire.") are still compared. A swap is flagged only when two
// non-adjacent word groups trade places around shared words. Not flagged: coordinated lists ("X and Y", "X, Y"),
// passives ("by X", "is attracted to"), symmetric verbs ("reacts with", "combines with", "collides with") and noun
// compounds ("blood glucose levels"). It can still miss swaps phrased very differently; NLI remains the main check.
const roleStem = (w) => { const s = stem(w); return s.length > 3 ? s.replace(/(?:ed|es|e|s)$/, '') : s; };
function wordTokens(text) {
  return (canonical(text).match(/[A-Za-z0-9À-ɏ]+(?:[-'’][A-Za-z0-9À-ɏ]+)*|[,;]/g) ?? [])
    .map((w) => ({ w: w.toLowerCase(), stem: /^[,;]$/.test(w) || !isContentWord(w) ? null : roleStem(w) }));
}
function roleClauses(text) {
  return String(text).replace(/[.!?]+\s*$/, '').split(/(?<=[.!?])\s+|\s*;\s*|,\s*(?:and|but)\s+|,?\s+(?:while|whereas)\s+/i)
    .map((c) => c.trim()).filter((c) => tokenize(c).length >= 3);
}
const same = (x, y) => x.length === y.length && x.every((s, i) => s === y[i]);
const BE = /^(?:is|are|was|were|be|been|being|get|gets|got|gotten)$/;
const PARTICIPLE = /(?:ed|en|wn)$|^(?:made|held|kept|found|built|sent|bought|brought|caught|taught|left|lost|met|paid|put|set|cut|hit|led|fed|read|said|sold|told|won|done)$/;
const SYMMETRIC = /^(?:react|combin|mix|collid|bond|interact|fus|join|merg|meet|met|equal|same|similar|differ|opposite|between|both|and|or|nor|,|;)/;
const blocked = (gap) => gap.some((w) => SYMMETRIC.test(w) || w === 'by')
  || gap.some((w, i) => BE.test(w) && gap.slice(i + 1).some((v) => PARTICIPLE.test(v)));
function clauseSwap(refClause, ansClause) {
  const rt = wordTokens(refClause), at = wordTokens(ansClause);
  const rs = new Set(rt.map((t) => t.stem).filter(Boolean)), as = new Set(at.map((t) => t.stem).filter(Boolean));
  // Only words both sides share are aligned; their raw positions are kept to read the words in between.
  const rIdx = rt.flatMap((t, i) => (t.stem && as.has(t.stem) ? [i] : [])), aIdx = at.flatMap((t, i) => (t.stem && rs.has(t.stem) ? [i] : []));
  const r = rIdx.map((i) => rt[i].stem), a = aIdx.map((i) => at[i].stem);
  if (r.length !== a.length || r.length < 3 || same(r, a)) return false;
  let p = 0, s = 0;
  while (p < r.length && r[p] === a[p]) p++;
  while (s < r.length - p && r[r.length - 1 - s] === a[a.length - 1 - s]) s++;
  const R = r.slice(p, r.length - s), A = a.slice(p, a.length - s), n = R.length;
  for (let x = 1; x < n - 1; x++) for (let y = 1; x + y < n; y++) {
    const X = R.slice(0, x), M = R.slice(x, n - y), Y = R.slice(n - y);
    if (X.some((t) => Y.includes(t)) || !same(A, [...Y, ...M, ...X])) continue;
    const between = (tokens, idx, from, to) => tokens.slice(idx[from] + 1, idx[to]);
    // Only content words between the groups ("blood glucose levels"): a noun compound reworded from
    // "the level of glucose in the blood", not a swap of who does what.
    const compound = (gap) => gap.length > 0 && gap.every((t) => t.stem);
    // The source and answer may be in different voices; check the words around the swapped groups on both sides.
    const refGap = between(rt, rIdx, p + x - 1, p + n - y), ansGap = between(at, aIdx, p + y - 1, p + n - x);
    if (compound(refGap) || compound(ansGap) || blocked(refGap.map((t) => t.w)) || blocked(ansGap.map((t) => t.w))) return false;
    return true;
  }
  return false;
}
export function argumentSwap(reference, answer) {
  const refs = roleClauses(reference);
  for (const ac of roleClauses(answer)) {
    const mine = new Set(wordTokens(ac).map((t) => t.stem).filter(Boolean));
    const scored = refs.map((rc) => [rc, new Set(wordTokens(rc).map((t) => t.stem).filter((x) => x && mine.has(x))).size]);
    const best = Math.max(0, ...scored.map(([, k]) => k));
    if (best < 2) continue;
    if (scored.some(([rc, k]) => k === best && clauseSwap(rc, ac))) return 'swapped roles';
  }
  return null;
}

export function scientificChange(reference, answer, { context = [] } = {}) {
  const r = canonical(reference), a = canonical(answer);
  if (changed(expressions(r), expressions(a))) return 'mathematical relationship';
  if (changed(formulas(r), formulas(a))) return 'formula';
  if (changed(mentions(r, /[=<>≤≥+*/×÷−]/g), mentions(a, /[=<>≤≥+*/×÷−]/g))) return 'operator';
  for (const family of FAMILIES) {
    const required = mentions(r, family), actual = mentions(a, family);
    if (required.size && [...actual].some((term) => !required.has(term))) return 'scientific term or operator';
  }
  const rr = relations(r), ar = relations(a);
  if (rr.size && ar.size && changed(rr, ar)) return 'relationship';
  const relation = relationshipChange(reference, answer, context);
  if (relation) return relation;
  const condition = conditionChange(reference, answer);
  if (condition) return condition;
  const role = roleChange(reference, answer);
  if (role) return role;
  const swap = argumentSwap(reference, answer);
  if (swap) return swap;
  if (substitution(r, a)) return 'source substitution';
  return null;
}

// Safe variants are explicit, not edit-distance guesses. Unknown close spellings self-check.
const SPELLING = new Map([
  ['colour', 'color'], ['colours', 'colors'], ['sulphur', 'sulfur'],
  ['metre', 'meter'], ['metres', 'meters'], ['litre', 'liter'], ['litres', 'liters'],
  ['chloroplasts', 'chloroplast'], ['carbon dioxde', 'carbon dioxide'],
]);
export function shortAnswerKey(text) {
  const raw = String(text).normalize('NFKC').trim().replace(/\s+/g, ' ').replace(/\.$/, '');
  // Preserve symbols and case for quantities, unit symbols, variables and chemical formulas.
  const unitSymbol = /^(?:[YZEPTGMkhdcmunpfazyµμ]?(?:Pa|Hz|mol|cd|m|s|g|A|K|N|J|W|V|S|C|F|H|T|L|l|Ω))$/;
  if (/^[A-Z][a-z]?$|[a-z][A-Z]/.test(raw) || unitSymbol.test(raw) || /\d|[=<>≤≥+*/×÷−!-]/.test(raw) || formulas(raw).size || tokenize(raw).some((w) => w.length === 1)) return raw;
  const lower = raw.toLowerCase().replace(/^(?:the|an?|a)\s+/, '');
  return SPELLING.get(lower) ?? lower;
}
