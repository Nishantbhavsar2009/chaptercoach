// Abstention boundaries, not a science validator. No rule in this file awards credit.
// Unknown paraphrases remain the NLI model's responsibility; inspect the source when unsure.
import { contentStems, tokenize } from './text.js';

const ALIASES = [
  [/\bCO2\b/g, 'carbon dioxide'], [/\bcarbon dioxide\b/gi, 'carbon dioxide'], [/\bH2O\b/g, 'water'], [/\bwater\b/gi, 'water'],
  [/\b(?:resultant|net) force\b/gi, 'force'],
  [/\b(?:product of|multiplied by|times)\b/gi, 'product'],
  [/\b(?:sum of|added to|plus)\b/gi, 'sum'],
  [/\b(?:divided by|quotient of)\b/gi, 'quotient'],
  [/\b(?:difference between|minus|subtracted from)\b/gi, 'difference'],
];
function canonical(text) {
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
export function scientificChange(reference, answer) {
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
