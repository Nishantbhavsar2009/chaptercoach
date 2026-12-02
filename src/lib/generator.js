// Deterministic question generator ("Engine B"): sentence selection + key terms + cloze/MCQ construction.
// Neural embeddings (optional) improve distractor choice; everything is then checked by the grounding verifier.
import {
  normalizePassage, splitSentences, extractKeyTerms, findTerm, tokenize, stem, isContentWord,
  hashString, rng, shuffle, contentStems, levenshtein,
} from './text.js';
import { isVerbOrModifier } from './lexicon.js';
import { filterGrounded, cosine } from './grounding.js';

export function analyzePassage(raw) {
  const text = normalizePassage(raw);
  const sentences = splitSentences(text);
  const terms = extractKeyTerms(sentences);
  return { text, sentences, terms };
}

const NUM_RE = /\b\d+(?:\.\d+)?\b|[A-Z][a-z]?\d|=|%/;
const DEF_RE = /\b(?:is|are) (?:called|known as|termed|referred to as)\b|^[A-Z][^,]{2,50}? (?:is|are) (?:a|an|the)\b|\bmeans\b|\brefers to\b/;
const WEAK_START = /^(?:This|These|It|They|Such|Those|That|He|She|However|Therefore|Thus|Also|For example|For instance|Because)\b/;

export function scoreSentences(an) {
  const termScore = new Map(an.terms.map((t) => [t.key, t.score]));
  const maxT = Math.max(1, ...an.terms.map((t) => t.score));
  return an.sentences.map((s) => {
    if (s.heading) return { s, score: -Infinity, terms: [] };
    const words = tokenize(s.text).length;
    if (words < 8 || words > 40) return { s, score: -Infinity, terms: [] };
    const present = an.terms.filter((t) => findTerm(s.text, t.term));
    let score = present.reduce((a, t) => a + 0.5 + (t.score / maxT) * 1.5, 0);
    if (DEF_RE.test(s.text)) score += 3;
    if (NUM_RE.test(s.text)) score += 0.8;
    if (WEAK_START.test(s.text)) score -= 1.5;
    if (words > 30) score -= 1;
    if (!present.length) score = -Infinity;
    return { s, score, terms: present };
  });
}

function pickAnswer(item, an, used = new Set()) {
  const { s, terms } = item;
  const compoundNeighbour = (w) => w && isContentWord(w) && !isVerbOrModifier(w);
  const cands = terms.filter((t) => t.words <= 3 && !used.has(t.key)).map((t) => ({ t, m: findTerm(s.text, t.term) })).filter((x) => x.m)
    .filter(({ m: [a, b] }) => { // never blank half of a compound ("Sodium ___" when the term is "sodium hydroxide")
      let prev = (s.text.slice(0, a).match(/([A-Za-z0-9-]+)\s+$/) ?? [])[1];
      if (prev && /ing$/i.test(prev)) prev = prev; // keep: "washing soda" style compounds are caught below
      if (prev && /^(?:washing|baking|boiling|melting|freezing|cooking)$/i.test(prev)) return false;
      const next = (s.text.slice(b).match(/^\s+([A-Za-z0-9-]+)/) ?? [])[1];
      return !compoundNeighbour(prev) && !compoundNeighbour(next);
    });
  if (!cands.length) return null;
  // prefer definition terms; then higher score; discourage generic first-word blanks that leave no context
  cands.sort((a, b) => (b.t.definition - a.t.definition) || (b.t.score - a.t.score));
  const best = cands[0];
  const [a, b] = best.m;
  return { term: best.t, start: a, end: b, surface: s.text.slice(a, b) };
}

function trigrams(s) { const x = ` ${s.toLowerCase()} `; const o = new Set(); for (let i = 0; i < x.length - 2; i++) o.add(x.slice(i, i + 3)); return o; }
function jaccard(a, b) { let i = 0; for (const x of a) if (b.has(x)) i++; return i / (a.size + b.size - i || 1); }

function paragraphOf(an, pos) {
  const idx = an.text.lastIndexOf('\n\n', pos);
  return idx < 0 ? 0 : idx;
}

function rankDistractors(answer, sent, an, vecs) {
  const ansKeys = new Set(answer.term.key.split(' '));
  const ansPara = paragraphOf(an, sent.s.start);
  const out = [];
  for (const t of an.terms) {
    if (t.key === answer.term.key) continue;
    const keys = t.key.split(' ');
    if (keys.every((k) => ansKeys.has(k)) || [...ansKeys].every((k) => keys.includes(k))) continue;
    if (findTerm(sent.s.text, t.term)) continue;
    const la = answer.term.term.toLowerCase(), lt = t.term.toLowerCase();
    if (la.length > 3 && levenshtein(la, lt) <= Math.max(2, Math.floor(la.length / 4))) continue; // leaf/leaves, stoma/stomata: spelling variants of the answer
    if (Math.abs(t.words - answer.term.words) > 1) continue;
    if (/^\d/.test(t.term) !== /^\d/.test(answer.term.term)) continue;
    const lenRatio = Math.min(t.term.length, answer.term.term.length) / Math.max(t.term.length, answer.term.term.length);
    const shape = 0.5 * (t.words === answer.term.words ? 1 : 0.4) + 0.3 * lenRatio + 0.2 * jaccard(trigrams(t.term), trigrams(answer.term.term));
    // lexical proxy for topical closeness: appears in the same paragraph as the answer sentence
    const m = findTerm(an.text, t.term);
    const sameParagraph = m && paragraphOf(an, m[0]) === ansPara ? 1 : 0;
    let sim = null;
    if (vecs) {
      const va = vecs.get(answer.term.term), vt = vecs.get(t.term);
      if (va && vt) sim = cosine(va, vt);
    }
    if (sim != null && sim > 0.82) continue; // near-synonym: would make the item ambiguous
    const score = sim != null ? 0.6 * sim + 0.3 * shape + 0.1 * sameParagraph : 0.7 * shape + 0.3 * sameParagraph;
    out.push({ t, score, sim });
  }
  out.sort((a, b) => b.score - a.score || a.t.term.localeCompare(b.t.term));
  return out;
}

function difficultyOf(answer, sentence, an) {
  const freq = answer.term.count;
  let d = 2;
  if (tokenize(sentence.text).length > 26) d++;
  if (answer.term.words > 1) d++;
  if (freq <= 2) d++;
  if (freq >= 5) d--;
  if (answer.term.definition) d--;
  return Math.max(1, Math.min(3, Math.round((d - 1) / 1.7) + 1 > 3 ? 3 : Math.round((d - 1) / 1.7) + 1));
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

function lookup(an, s) { return { start: s.start, end: s.end, text: s.text, sentenceIdx: s.idx }; }

/** A narrow question contract: the answer is always an intact source clause, never an invented rubric. */
export function explanationTask(sentence, fallbackFocus) {
  const dependence = sentence.match(/^(?:The .+? says that )?(.+?) depends? on /);
  if (dependence) {
    const start = sentence.indexOf(dependence[1], dependence[0].startsWith('The ') && sentence.includes(' says that ') ? sentence.indexOf(' says that ') + 11 : 0);
    return { prompt: `What does ${dependence[1].replace(/^The /, 'the ')} depend on, according to the source?`, focus: dependence[1], answer: sentence.slice(start) };
  }
  if (/energy is converted into /i.test(sentence)) return {
    prompt: `${sentence.startsWith('During ') ? sentence.slice(0, sentence.indexOf(',')) + ', ' : ''}what energy conversion takes place, according to the source?`,
    focus: 'energy', answer: sentence,
  };
  const definition = sentence.match(/^(?:The |A |An )?([A-Z][A-Za-z0-9' -]{1,45}?) (?:is|are) (?:a|an|the) /);
  if (definition) {
    // A comma-relative clause can contain the actual definition. Never trim it.
    // A semicolon separates a complete definition from a separately stated detail.
    const relative = sentence.indexOf(';');
    const tail = relative < 0 ? '' : sentence.slice(relative);
    const preserve = /\b(?:only|if|when|unless|except|without|not|never|must|requires?)\b/i.test(tail);
    const answer = relative >= 0 && !preserve && contentStems(sentence.slice(0, relative)).length >= 4 ? sentence.slice(0, relative) : sentence;
    const focus = definition[1].toLowerCase();
    const prompt = answer !== sentence ? `Restate only the first source claim about “${focus}” (before the semicolon); the later claim is not required.` : `In your own words, define ${focus}.`;
    return { prompt, focus, answer };
  }
  return { prompt: `Restate the source sentence about “${fallbackFocus}” in your own words, including its conditions and relationships.`, focus: fallbackFocus, answer: sentence };
}

/** Build one question of `type` from a scored sentence, or null. */
function build(type, item, an, vecs, ctx) {
  const ans = pickAnswer(item, an, ctx.used);
  if (!ans) return null;
  const s = item.s;
  const blanked = (s.text.slice(0, ans.start) + '_____' + s.text.slice(ans.end)).replace(/\b(a|an) _____/gi, (m, a) => `${a[0] === 'A' ? 'A/an' : 'a/an'} _____`);
  const diff = difficultyOf(ans, s, an);
  const base = { difficulty: diff, evidence: lookup(an, s), answerSpan: [s.start + ans.start, s.start + ans.end], source: ctx.chapterId };

  if (type === 'mcq') {
    const ranked = rankDistractors(ans, item, an, vecs);
    if (ranked.length < 3) return null;
    const offsets = diff === 1 ? [0, 2, 4] : diff === 3 ? [0, 1, 2] : [0, 1, 3];
    const pick = offsets.map((o) => ranked[Math.min(o, ranked.length - 1)]).filter((x, i, a) => a.indexOf(x) === i);
    for (let i = 0; pick.length < 3 && i < ranked.length; i++) if (!pick.includes(ranked[i])) pick.push(ranked[i]);
    const upper = /^[A-Z]/.test(ans.surface) && ans.start === 0;
    const fmt = (x) => (upper ? cap(x) : x);
    const answerText = ans.surface;
    const opts = shuffle([answerText, ...pick.map((p) => fmt(p.t.term))], ctx.rand);
    return { ...base, termKey: ans.term.key, type: 'mcq', prompt: blanked, options: opts, answerIndex: opts.indexOf(answerText), answer: answerText };
  }
  if (type === 'fill') {
    return { ...base, termKey: ans.term.key, type: 'fill', prompt: blanked, answer: ans.surface, hint: `${ans.surface.length} letters, starts with "${ans.surface[0]}"` };
  }
  // explain
  const task = explanationTask(s.text, ans.surface);
  const start = s.start + s.text.indexOf(task.answer);
  const reqKeys = [...new Set(item.terms.filter((t) => findTerm(task.answer, t.term) && t.term.toLowerCase() !== task.focus.toLowerCase()).map((t) => t.key))].slice(0, 5);
  return { ...base, termKey: ans.term.key, type: 'explain', ...task, requiredKeys: reqKeys, answerSpan: [start, start + task.answer.length] };
}

/**
 * Generate questions deterministically.
 * @param {string} rawText
 * @param {{count?:number, embedder?:object|null, chapterId?:string, onStatus?:(s:string)=>void}} opts
 */
export async function generateQuestions(rawText, opts = {}) {
  const { count = 10, embedder = null, chapterId = 'chapter', onStatus = () => {} } = opts;
  const an = analyzePassage(rawText);
  const ctx = { chapterId, rand: rng(hashString(an.text)), used: new Set() };
  const scored = scoreSentences(an).filter((x) => x.score > -Infinity).sort((a, b) => b.score - a.score);

  let vecs = null, embedderUsed = false;
  if (embedder) {
    try {
      onStatus('Embedding key terms…');
      const strings = [...new Set(an.terms.map((t) => t.term))];
      const vs = await embedder.embed(strings);
      vecs = new Map(strings.map((s, i) => [s, vs[i]]));
      embedderUsed = true;
    } catch { vecs = null; }
  }

  const plan = ['mcq', 'explain', 'mcq', 'fill', 'explain', 'mcq', 'explain', 'mcq', 'fill', 'explain', 'mcq', 'fill'];
  const built = [];
  const usedAnswers = new Map();
  const target = count + 4; // oversample, the verifier may drop some
  let pi = 0;
  for (const item of scored) {
    if (built.length >= target) break;
    let q = null;
    for (let attempt = 0; attempt < plan.length && !q; attempt++) {
      const type = plan[(pi + attempt) % plan.length];
      if (type === 'explain' && !(item.score >= 3.5 || /^(?:The |A |An )?[A-Z]/.test(item.s.text))) continue;
      q = build(type, item, an, vecs, ctx);
      if (q) pi = (pi + attempt + 1) % plan.length;
    }
    if (!q) continue;
    ctx.used.add(q.termKey);
    built.push(q);
  }
  for (const q of built) q.id = 'q' + hashString(`${chapterId}|${q.type}|${q.evidence.start}|${q.answer}`).toString(36);
  for (const q of built) q.engine = embedderUsed ? 'rules+embeddings' : 'rules+lexical';

  onStatus('Verifying every question against its source sentence…');
  const { kept, dropped } = await filterGrounded(built, an.text, embedder);
  const questions = kept.slice(0, count).sort((a, b) => a.evidence.start - b.evidence.start);
  return {
    analysis: an,
    questions,
    engine: embedderUsed ? 'rules+embeddings' : 'rules+lexical',
    stats: { candidates: built.length, grounded: kept.length, dropped: dropped.length, dropReasons: dropped.map((d) => d.reasons).flat(), shown: questions.length },
  };
}

export { contentStems, isContentWord };
