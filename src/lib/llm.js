// Engine A: on-device LLM via WebLLM (WebGPU). No API, no key — the model runs in the student's browser.
// Everything the model writes is passed through the SAME grounding verifier as the rules engine.
import { analyzePassage } from './generator.js';
import { filterGrounded } from './grounding.js';
import { findTerm, hashString, tokenize, contentStems, rng, shuffle, normalizeAnswer } from './text.js';

export const LLM_MODELS = [
  { id: 'Llama-3.2-1B-Instruct-q4f16_1-MLC', fallback32: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', label: 'Llama 3.2 1B Instruct (smaller, ~0.7 GB)' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', fallback32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC', label: 'Qwen2.5 1.5B Instruct (better JSON, ~1 GB)' },
];

export async function webgpuAvailable() {
  try {
    if (typeof navigator === 'undefined' || !navigator.gpu) return { ok: false, reason: 'This browser has no WebGPU.' };
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return { ok: false, reason: 'No WebGPU adapter found.' };
    return { ok: true, f16: adapter.features.has('shader-f16') };
  } catch (e) { return { ok: false, reason: String(e?.message ?? e) }; }
}

export const SYSTEM = 'You are a careful school exam-question writer. You write questions ONLY from the numbered sentences you are given. Never use outside knowledge. Reply with a single JSON object and nothing else.';

/** Group sentences into windows of consecutive, question-worthy sentences. */
export function windows(sentences, { maxSentences = 4, minWords = 8 } = {}) {
  const usable = sentences.filter((s) => !s.heading && tokenize(s.text).length >= minWords);
  const out = [];
  for (let i = 0; i < usable.length; i += maxSentences) out.push(usable.slice(i, i + maxSentences));
  return out.filter((w) => w.length);
}

export function buildPrompt(win, n = 2) {
  const body = win.map((s, i) => `[${i + 1}] ${s.text}`).join('\n');
  return `Sentences:\n${body}\n\nWrite ${n} questions that a student can answer using only these sentences. Make one multiple-choice question (exactly 4 options) and, if n>1, one short-answer question.\nReturn JSON exactly like:\n{"questions":[{"type":"mcq","question":"...","options":["...","...","...","..."],"answer":0,"evidence":2},{"type":"short","question":"...","answer":"a short phrase copied from the sentence","evidence":1}]}\nRules: "evidence" is the number of the ONE sentence that contains the answer; "answer" for mcq is the 0-based index of the correct option; the correct option and any short answer must use words that appear in that sentence; wrong options must be plausible but NOT stated in the sentences.`;
}

/** Tolerant JSON extraction from model text. */
export function parseModelJSON(text) {
  if (!text) return [];
  let t = String(text).trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return [];
  t = t.slice(a, b + 1);
  try {
    const o = JSON.parse(t);
    return Array.isArray(o?.questions) ? o.questions : [];
  } catch {
    // salvage individual question objects
    const found = [];
    for (const m of t.matchAll(/\{[^{}]*?(?:\[[^\]]*\][^{}]*?)?\}/g)) { try { const q = JSON.parse(m[0]); if (q?.question) found.push(q); } catch { /* skip */ } }
    return found;
  }
}

/** Turn raw model questions for one window into question objects (not yet verified). */
export function toQuestions(raw, win, chapterId, engine = 'webllm') {
  const out = [];
  const rand = rng(hashString(win.map((s) => s.text).join('|')));
  for (const r of raw) {
    if (!r || typeof r.question !== 'string' || r.question.length < 8 || r.question.length > 300) continue;
    const evNum = Number.isInteger(r.evidence) ? r.evidence : parseInt(r.evidence, 10);
    let sent = win[evNum - 1];
    const claimed = r.type === 'mcq' && Array.isArray(r.options) ? r.options[r.answer] : r.answer;
    if (typeof claimed !== 'string' || !claimed.trim()) continue;
    // if the cited sentence does not contain the answer, try to find which sentence in the window does (the verifier decides)
    if (!sent || !findTerm(sent.text, claimed)) sent = win.find((s) => findTerm(s.text, claimed)) ?? sent;
    if (!sent) continue;
    const base = { source: chapterId, engine, evidence: { start: sent.start, end: sent.end, text: sent.text, sentenceIdx: sent.idx }, difficulty: 2 };
    if (r.type === 'mcq' && Array.isArray(r.options) && r.options.length === 4 && r.options.every((o) => typeof o === 'string') && Number.isInteger(r.answer) && r.answer >= 0 && r.answer < 4) {
      const correct = r.options[r.answer];
      const opts = shuffle(r.options, rand);
      const m = findTerm(sent.text, correct);
      out.push({ ...base, type: 'mcq', prompt: r.question.trim(), options: opts, answerIndex: opts.indexOf(correct), answer: correct, answerSpan: m ? [sent.start + m[0], sent.start + m[1]] : undefined });
    } else if (r.type === 'short' || r.type === 'fill') {
      const m = findTerm(sent.text, claimed);
      out.push({ ...base, type: 'short', prompt: r.question.trim(), answer: claimed.trim(), focus: undefined, answerSpan: m ? [sent.start + m[0], sent.start + m[1]] : undefined, requiredKeys: [...new Set(contentStems(claimed))].slice(0, 5) });
    }
  }
  for (const q of out) q.id = 'q' + hashString(`${chapterId}|${q.type}|${q.evidence.start}|${q.answer}|${q.prompt}`).toString(36);
  return out;
}

let enginePromise = null, engineModel = null;

export async function loadLLM(modelChoice, { onProgress } = {}) {
  const gpu = await webgpuAvailable();
  if (!gpu.ok) throw new Error(gpu.reason);
  const modelId = gpu.f16 ? modelChoice.id : modelChoice.fallback32;
  if (enginePromise && engineModel === modelId) return enginePromise;
  engineModel = modelId;
  enginePromise = (async () => {
    const webllm = await import('@mlc-ai/web-llm');
    return webllm.CreateMLCEngine(modelId, { initProgressCallback: (p) => onProgress?.(p) });
  })().catch((e) => { enginePromise = null; throw e; });
  return enginePromise;
}

/**
 * Generate with the on-device LLM, then verify groundedness. Pure orchestration; `engine` can be mocked in tests.
 */
export async function generateWithLLM(rawText, { engine, count = 10, chapterId = 'chapter', embedder = null, onStatus = () => {}, modelLabel = 'webllm' } = {}) {
  const an = analyzePassage(rawText);
  const wins = windows(an.sentences);
  const all = [];
  let w = 0;
  for (const win of wins) {
    if (all.length >= count + 6) break;
    w++;
    onStatus(`On-device model is writing questions… (${w}/${Math.min(wins.length, Math.ceil((count + 6) / 2))})`);
    let text = '';
    try {
      const res = await engine.chat.completions.create({
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: buildPrompt(win, 2) }],
        temperature: 0.3, max_tokens: 600, response_format: { type: 'json_object' },
      });
      text = res.choices?.[0]?.message?.content ?? '';
    } catch (e) { onStatus(`Model error on one chunk (${String(e?.message ?? e).slice(0, 80)}); continuing…`); continue; }
    all.push(...toQuestions(parseModelJSON(text), win, chapterId, `webllm:${modelLabel}`));
  }
  // de-duplicate near-identical prompts
  const seen = new Set();
  const uniq = all.filter((q) => { const k = normalizeAnswer(q.prompt); if (seen.has(k)) return false; seen.add(k); return true; });
  onStatus('Verifying every model-written question against its source sentence…');
  const { kept, dropped } = await filterGrounded(uniq, an.text, embedder, { minAnswerCoverage: 0.8, minOverlap: 0.3 });
  const questions = kept.slice(0, count).sort((a, b) => a.evidence.start - b.evidence.start);
  return {
    analysis: an, questions, engine: `webllm:${modelLabel}`,
    stats: { candidates: uniq.length, grounded: kept.length, dropped: dropped.length, dropReasons: dropped.map((d) => d.reasons).flat(), shown: questions.length },
  };
}
