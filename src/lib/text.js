import { isVerbOrModifier } from './lexicon.js';
// Text utilities: normalisation, sentence splitting (offset preserving), tokenising, stemming, key terms.

export const STOPWORDS = new Set(`a about above after again against all also am an and any are as at be because been before being below
between both but by can could did do does doing down during each either else even ever every few for from further had has have having he
her here hers him his how however i if in into is it its itself just like may me might more most much must my no nor not now of off on once
only or other our out over own per same she should so some such than that the their theirs them then there these they this those through
thus to too under until up upon us very was we were what when where whether which while who whom why will with within without would you your
yours often usually generally called known one two three four five six seven eight nine ten first second third many several various
different called called called give gives given make makes made take takes taken use used using uses called become becomes became
type types kind way ways called example examples called called also called thing things`.split(/\s+/));

const ABBREV = new Set(['e.g', 'i.e', 'fig', 'figs', 'etc', 'vs', 'approx', 'no', 'dr', 'mr', 'mrs', 'ms', 'st', 'eq', 'ref', 'sec', 'cf']);

/** Collapse single newlines & repeated spaces; keep paragraph breaks. Hyphenated line-wraps are re-joined. */
export function normalizePassage(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/­/g, '')
    .replace(/([A-Za-z])-\n(?=[a-z])/g, '$1') // re-join "photo-\nsynthesis"
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n\n')
    .replace(/(?<!\n)\n(?!\n)/g, ' ')
    .trim();
}

/**
 * Split normalised text into sentences with [start,end) offsets into that same text.
 * @returns {{idx:number,start:number,end:number,text:string,heading:boolean}[]}
 */
export function splitSentences(text) {
  const out = [];
  const n = text.length;
  let start = 0;
  const push = (s, e) => {
    while (s < e && /\s/.test(text[s])) s++;
    while (e > s && /\s/.test(text[e - 1])) e--;
    if (e - s < 2) return;
    const t = text.slice(s, e);
    const words = t.split(/\s+/).length;
    const heading = !/[.!?:;]["')\]]*$/.test(t) && words <= 9;
    out.push({ idx: out.length, start: s, end: e, text: t, heading });
  };
  for (let i = 0; i < n; i++) {
    const c = text[i];
    if (c === '\n' && text[i + 1] === '\n') {
      push(start, i);
      start = i + 2;
      i++;
      continue;
    }
    if (c === '.' || c === '!' || c === '?') {
      let j = i;
      while (j + 1 < n && /[.!?"')\]]/.test(text[j + 1])) j++;
      const next = text[j + 1];
      if (j + 1 < n && !/\s/.test(next)) { i = j; continue; } // decimals, "pH.", urls
      // abbreviation check
      const before = text.slice(start, i).match(/([A-Za-z.]+)$/);
      const tok = before ? before[1].toLowerCase().replace(/\.$/, '') : '';
      if (c === '.' && (ABBREV.has(tok) || /^[a-z]$/i.test(tok) && /[A-Z]/.test(before?.[1] ?? ''))) { i = j; continue; }
      // next non-space must look like a sentence start (capital, digit, quote, bracket) or end of text
      let k = j + 1;
      while (k < n && /[ ]/.test(text[k])) k++;
      if (k < n && text[k] !== '\n' && !/[A-Z0-9"'(\[‘“]/.test(text[k])) { i = j; continue; }
      push(start, j + 1);
      start = j + 1;
      i = j;
    }
  }
  if (start < n) push(start, n);
  return out.map((s, i) => ({ ...s, idx: i }));
}

export function tokenize(s) {
  return (String(s).match(/[A-Za-z0-9À-ɏ]+(?:[-'’][A-Za-z0-9À-ɏ]+)*/g) ?? []);
}

/** Very light stemmer — good enough for overlap matching, not linguistics. */
export function stem(w) {
  w = w.toLowerCase().replace(/’/g, "'");
  if (w.length <= 3 || /\d/.test(w)) return w;
  if (w.endsWith("'s")) w = w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return w.slice(0, -3) + 'y';
  if (w.endsWith('sses')) return w.slice(0, -2);
  if (/(ches|shes|xes|zes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) w = w.slice(0, -1);
  if (w.length > 6 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 5 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 6 && w.endsWith('ation')) w = w.slice(0, -5);
  else if (w.length > 6 && w.endsWith('ly')) w = w.slice(0, -2);
  return w;
}

export function isContentWord(w) {
  const l = w.toLowerCase();
  if (STOPWORDS.has(l)) return false;
  if (/\d/.test(w) || /[A-Z].*[A-Z]/.test(w)) return true; // CO2, pH, DNA
  return l.length >= 3;
}

export function contentStems(s) {
  return tokenize(s).filter(isContentWord).map(stem);
}

export function normalizeAnswer(s) {
  return tokenize(String(s).toLowerCase().replace(/\b(the|a|an)\b/g, ' ')).map(stem).join(' ');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

/** Escape-free word-boundary find of `needle` in `hay` (case-insensitive). Returns [start,end) or null. */
export function findTerm(hay, needle) {
  if (!needle) return null;
  const esc = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
  const re = new RegExp(`(?<![A-Za-z0-9])${esc}(?![A-Za-z0-9])`, 'i');
  const m = re.exec(hay);
  return m ? [m.index, m.index + m[0].length] : null;
}

/** Small deterministic PRNG (mulberry32) + string hash so output is reproducible. */
export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const DETSET = new Set('the a an called its their each this these those some every our your his her of in from by through into with for on per to and or'.split(' '));
const NOT_TERMS = new Set('states moving equal opposite proportional upward downward larger smaller neutral acidic basic idea turn change simple tiny large small high higher low lower greater great major main common important necessary essential similar several various certain particular whole rest part parts amount number result results reason case order form forms level levels value values use state tendency idea relationship product total'.split(' '));
const NOUN_ING = new Set(['buoyancy']);
const DET = /^(?:the|a|an|this|these|those|each|every|its|their|our|some|most)\s+/i;
export function stripDeterminer(s) { return s.replace(DET, '').trim(); }

function trimDefinition(str) {
  const parts = str.trim().split(/\s+/);
  const keep = [];
  for (let i = 0; i < parts.length && i < 3; i++) {
    const w = parts[i].toLowerCase();
    if (i > 0 && ((STOPWORDS.has(w) && !/^(of|in)$/.test(w)) || isVerbOrModifier(w))) break;
    keep.push(parts[i]);
  }
  return keep.join(' ');
}

/**
 * Key-term extraction from one passage (frequency + definition patterns + a cheap noun-likeness test).
 * @returns {{term:string,score:number,count:number,words:number,definition:boolean,key:string}[]} sorted by score desc
 */
export function extractKeyTerms(sentences, { max = 60 } = {}) {
  const PUNCT = /^[,.;:()]$/;
  const sentToks = sentences.filter((s) => !s.heading).map((s) => ({
    s, toks: [...s.text.matchAll(/[A-Za-z0-9À-ɏ]+(?:[-'’][A-Za-z0-9À-ɏ]+)*|[,.;:()]/g)].map((m) => m[0]),
  }));
  // pass 1: per-word noun-likeness statistics (preceded by determiner/preposition? followed by another content word?)
  const ws = new Map();
  for (const { toks } of sentToks) {
    toks.forEach((t, i) => {
      if (PUNCT.test(t) || !isContentWord(t)) return;
      const k = stem(t);
      const e = ws.get(k) ?? { n: 0, det: 0, nextContent: 0, sentenceInitial: 0 };
      e.n++;
      if (i > 0 && DETSET.has(toks[i - 1].toLowerCase())) e.det++;
      if (i === 0) e.sentenceInitial++;
      if (i + 1 < toks.length && !PUNCT.test(toks[i + 1]) && isContentWord(toks[i + 1])) e.nextContent++;
      ws.set(k, e);
    });
  }
  const nounish = (w, isUnigram) => {
    const low = w.toLowerCase();
    if (/^\d+(\.\d+)?$/.test(w) || NOT_TERMS.has(low)) return false;
    if (/\d|[A-Z].*[A-Z]/.test(w)) return true;
    const e = ws.get(stem(w));
    if (!e) return false;
    const detR = e.det / e.n;
    // verbs/adjectives are rejected unless the text also uses them like nouns ("the force", "a push")
    if ((isVerbOrModifier(low) || /(?:ly|ful|less|ous|ive)$/.test(low)) && detR < 0.25) return false;
    if (/(?:ed|ing)$/.test(low) && !NOUN_ING.has(low)) return false;
    if (isUnigram && e.nextContent / e.n > 0.5) return false; // a modifier ("light" in "light energy")
    return true;
  };

  const map = new Map();
  const bump = (surface, add, def = false) => {
    const clean = surface.replace(/^[\s,;:()"'‘“]+|[\s,;:()"'’”.]+$/g, '');
    if (!clean) return;
    const words = tokenize(clean);
    if (!words.length || words.length > 4) return;
    if (!words.some(isContentWord)) return;
    if (STOPWORDS.has(words[0].toLowerCase()) || STOPWORDS.has(words[words.length - 1].toLowerCase())) return;
    const head = words[words.length - 1];
    if (NOT_TERMS.has(head.toLowerCase()) || (words.length === 1 && NOT_TERMS.has(head.toLowerCase()))) return;
    const key = words.map(stem).join(' ');
    let e = map.get(key);
    if (!e) { e = { key, forms: new Map(), count: 0, words: words.length, definition: false, bonus: 0, head }; map.set(key, e); }
    e.forms.set(clean, (e.forms.get(clean) ?? 0) + 1);
    e.count += add;
    if (def) { e.definition = true; e.bonus += 4; }
  };
  for (const { s, toks } of sentToks) {
    for (const m of s.text.matchAll(/\b(?:(?:is|are)\s+)?(?:called|known as|termed|referred to as|named)\s+(?:the\s+|a\s+|an\s+)?([A-Za-z0-9][A-Za-z0-9 \-']{1,40}?)(?=[,.;:)]|\s+(?:and|which|that|or|when|because)\b|$)/gi)) bump(trimDefinition(m[1]), 1, true);
    const subj = s.text.match(/^(?:The |A |An |In |On )?([A-Z][A-Za-z0-9\-']*(?: [A-Za-z0-9\-']+){0,3}?) (?:is|are|refers to|means|occurs|occur|can be defined as)\b/);
    if (subj && !/^(?:This|These|That|Those|It|They)\b/.test(subj[1])) {
      const isDef = new RegExp('^(?:The |A |An |In |On )?' + subj[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' (?:is|are) (?:the|a|an)\\b').test(s.text) || /^.{0,60}?\b(?:means|refers to|can be defined as)\b/.test(s.text);
      bump(stripDeterminer(subj[1]), 1, isDef);
    }
    for (let i = 0; i < toks.length; i++) {
      for (let len = 1; len <= 3; len++) {
        const g = toks.slice(i, i + len);
        if (g.length < len || g.some((t) => PUNCT.test(t))) break;
        if (!isContentWord(g[0]) && len === 1) continue;
        if (len > 1 && (!isContentWord(g[0]) || !isContentWord(g[len - 1]))) continue;
        if (len === 3 && g.slice(1, -1).some((t) => isContentWord(t) === false && !/^(of|in|and)$/i.test(t))) continue;
        if (!nounish(g[len - 1], len === 1)) continue; // head word must look like a noun
        if (len > 1 && /(?:ed|ing)$/i.test(g[0]) && !/ing$/i.test(g[0])) continue;
        bump(g.join(' '), 1);
      }
    }
  }
  const terms = [];
  for (const e of map.values()) {
    const surface = [...e.forms.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const isAcr = /\d|[A-Z].*[A-Z]/.test(surface);
    const w0 = ws.get(stem(e.head));
    const singletonOk = e.words === 1 && w0 && w0.n === 1 && w0.det === 1 && w0.nextContent === 0 && surface.length >= 5 && w0.sentenceInitial === 0 && !isVerbOrModifier(surface);
    if (!e.definition && !isAcr && e.count < 2 && !singletonOk) continue;
    if (/^\d+$/.test(surface)) continue;
    const lengthBonus = e.words > 1 ? 1.5 : 1;
    const shortPenalty = surface.length < 4 && !isAcr ? 0.4 : 1;
    const score = (Math.max(e.count, 0.8) * lengthBonus + e.bonus + (isAcr ? 1.5 : 0)) * shortPenalty;
    const term = isAcr ? surface : surface.replace(/^([A-Z])([a-z])/, (_, a, b) => a.toLowerCase() + b);
    terms.push({ term, score, count: e.count, words: e.words, definition: e.definition, key: e.key });
  }
  terms.sort((a, b) => b.score - a.score || a.term.localeCompare(b.term));
  const kept = [];
  for (const t of terms) {
    const dominated = t.words === 1 && kept.some((k) => k.words > 1 && k.key.split(' ').includes(t.key) && t.count <= k.count * 1.5);
    if (!dominated) kept.push(t);
    if (kept.length >= max) break;
  }
  return kept;
}

const NEG = /\b(?:not|no|never|none|neither|nor|cannot|without)\b|n['’]t\b/i;
export const hasNegation = (s) => NEG.test(String(s));
