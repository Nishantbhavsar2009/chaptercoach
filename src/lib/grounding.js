// Groundedness verifier — shared by BOTH engines (rules+embeddings and WebLLM).
// A question is "grounded" only if (1) its evidence span really exists in the passage, (2) the correct
// answer is supported by that span, (3) the question stem is about that span, and (4) for MCQs no wrong
// option is also stated in the span (otherwise the question would have two right answers).
import { contentStems, normalizeAnswer, findTerm, tokenize, stem, isContentWord, hasNegation } from './text.js';

export function cosine(a, b) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d; // vectors are L2-normalised by the embedder
}

const squash = (s) => String(s).replace(/\s+/g, ' ').trim();

/** Token-stem coverage of `answer` by `span` in [0,1]. */
export function answerCoverage(answer, span) {
  const a = normalizeAnswer(answer).split(' ').filter(Boolean);
  if (!a.length) return 0;
  const sp = new Set(normalizeAnswer(span).split(' '));
  return a.filter((t) => sp.has(t)).length / a.length;
}

export function stemOverlap(stemText, span) {
  const q = contentStems(stemText);
  if (!q.length) return 0;
  const sp = new Set(contentStems(span));
  return q.filter((t) => sp.has(t)).length / q.length;
}

/**
 * @param q   question: {type, prompt, answer, options?, evidence:{start,end,text}}
 * @param passageText normalised passage text
 * @param embedder optional {embed(texts)->Promise<Float32Array[]>}
 */
export async function verifyQuestion(q, passageText, embedder = null, opts = {}) {
  const { minOverlap = 0.4, minCos = 0.55, minAnswerCoverage = 0.8 } = opts;
  const reasons = [];
  const ev = q.evidence;
  const out = { grounded: false, reasons, spanExists: false, answerCoverage: 0, overlap: 0, cos: null };
  if (!ev || !Number.isInteger(ev.start) || !Number.isInteger(ev.end) || ev.end <= ev.start || ev.end > passageText.length) {
    reasons.push('no-evidence-span');
    return out;
  }
  const span = passageText.slice(ev.start, ev.end);
  out.spanExists = squash(span) === squash(ev.text ?? span);
  if (!out.spanExists) { reasons.push('span-text-mismatch'); return out; }

  if (q.type === 'mcq' || q.type === 'fill' || q.type === 'short') {
    out.answerCoverage = answerCoverage(q.answer, span);
    if (out.answerCoverage < minAnswerCoverage) reasons.push('answer-not-in-span');
  } else {
    // explain: the expected answer IS the span; require the asked-about term to be in it
    out.answerCoverage = q.focus ? (findTerm(span, q.focus) ? 1 : answerCoverage(q.focus, span)) : 1;
    if (out.answerCoverage < minAnswerCoverage) reasons.push('focus-not-in-span');
  }

  const stemText = (q.type === 'explain' ? q.focus ?? '' : String(q.prompt ?? '')).replace(/_{2,}/g, ' ');
  out.overlap = stemOverlap(stemText, span);
  let relevant = out.overlap >= minOverlap;
  if (embedder) {
    try {
      const [a, b] = await embedder.embed([stemText, span]);
      out.cos = cosine(a, b);
      relevant = relevant || out.cos >= minCos;
    } catch { /* embedder unavailable: lexical only */ }
  }
  if (!relevant) reasons.push('stem-not-about-span');
  // A question whose stem is negated ("which ... does NOT ...") while the source sentence is not cannot be confirmed by span/overlap checks.
  if (q.type !== 'explain' && hasNegation(stemText) && !hasNegation(span)) reasons.push('negated-stem-unverified');

  if (q.type === 'mcq' && Array.isArray(q.options)) {
    q.options.forEach((o, i) => {
      if (i === q.answerIndex) return;
      if (findTerm(span, o) || answerCoverage(o, span) === 1 && tokenize(o).some(isContentWord)) reasons.push('distractor-also-in-span');
    });
    if (new Set(q.options.map(normalizeAnswer)).size !== q.options.length) reasons.push('duplicate-options');
  }
  out.grounded = reasons.length === 0;
  return out;
}

/** Verify many, return {kept, dropped, report}. */
export async function filterGrounded(questions, passageText, embedder = null, opts) {
  const kept = [], dropped = [];
  for (const q of questions) {
    const g = await verifyQuestion(q, passageText, embedder, opts);
    q.grounding = { ok: g.grounded, answerCoverage: round(g.answerCoverage), overlap: round(g.overlap), cos: g.cos == null ? null : round(g.cos) };
    (g.grounded ? kept : dropped).push(g.grounded ? q : { q, reasons: g.reasons });
  }
  return { kept, dropped };
}
const round = (x) => Math.round(x * 100) / 100;
export { stem };
