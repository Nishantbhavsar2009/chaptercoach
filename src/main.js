import './style.css';
import { SAMPLES } from './data/samples.js';
import { generateQuestions, analyzePassage } from './lib/generator.js';
import { markAnswer, legacyExplain } from './lib/marking.js';
import { assessAnswer, retrieveSource } from './lib/assess.js';
import { loadNLI, NLI_MODEL } from './lib/nli.js';
import { newCard, review, isDue, isNew, qualityFrom, DAY, dayIndex } from './lib/sm2.js';
import { fitK, forecast, recall } from './lib/forecast.js';
import * as store from './lib/store.js';
import { loadEmbedder, EMBED_MODEL } from './lib/embed.js';
import { LLM_MODELS, webgpuAvailable, loadLLM, generateWithLLM, combineStats } from './lib/llm.js';
import { ocrImage } from './lib/ocr.js';
import { simulateHistory } from './lib/demo.js';
import { hashString, normalizePassage, splitSentences } from './lib/text.js';
import { withTimeout } from './lib/async.js';
import EVAL from './data/eval-results.json';
import ASSESS from './data/assess-heldout.json';
import CHALLENGE from './data/challenge-results.json';
import COMPLETENESS from './data/completeness-results.json';
import ROUND4 from './data/round4-results.json';
import EVAL4 from './data/round4-evaluations.json';

// ---------- tiny DOM helper (never uses innerHTML: all text is set via textContent) ----------
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'checked' || k === 'disabled' || k === 'value' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  if (tag === 'table') {
    const ths = (n) => (n.tagName === 'TH' ? [n] : [...(n.children ?? [])].flatMap(ths));
    const heads = ths(el).map((th) => th.textContent.trim()).filter(Boolean).slice(0, 3).join(', ');
    const scroll = h('div', { class: 'table-scroll', role: 'region', tabindex: '0', 'aria-label': heads ? `Scrollable table: ${heads}` : 'Scrollable results table' });
    scroll.append(el); return scroll;
  }
  return el;
}
const $app = document.getElementById('app');

// ---------- state ----------
const S = {
  tab: 'chapter',
  draft: { title: '', text: '' },
  opts: { count: 10, engine: 'standard', model: 0, useEmbeddings: true },
  gpu: { checked: false, ok: false, reason: '' },
  embedder: null, embedderState: 'idle', nli: null, nliState: 'idle',
  models: { embedding: null, nli: null }, // latest download progress per model, for the visible "On-device AI" panel
  busy: false, status: '', progress: null,
  session: null, flash: '',
  lastStats: null,
};
const data = store.load();
const chapterById = (id) => data.chapters.find((c) => c.id === id);
const activeChapter = () => chapterById(data.activeChapter);
const pct = (x) => `${Math.round(x * 100)}%`;
const engineLabel = (e) => ({ 'rules+embeddings': 'Rules + MiniLM embeddings (on-device)', 'rules+lexical': 'Rules + lexical matching (on-device, embeddings unavailable)' }[e] ?? e.replace('webllm:', 'On-device LLM: ').replace(' + rules top-up', ' + rules top-up'));

webgpuAvailable().then((g) => { S.gpu = { checked: true, ok: g.ok, reason: g.reason ?? '' }; if (S.tab === 'chapter') render(); });

function setStatus(msg, progress = null) {
  S.status = msg; S.progress = progress;
  const el = document.getElementById('status');
  if (el) paintStatus(el); else render();
}
function paintStatus(el) {
  el.replaceChildren(h('span', {}, S.status), S.progress != null ? h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(S.progress * 100)}%` })) : null);
  el.hidden = !S.status;
}

// ---------- engine plumbing ----------
async function ensureEmbedder(signal, { quiet = false } = {}) {
  if (S.embedder) return S.embedder;
  if (!S.embedderPromise) {
    S.embedderState = 'loading';
    if (quiet) paintModels(); else { setStatus('Loading embeddings (~23 MB on first use)…'); render(); }
    S.embedderPromise = loadEmbedder({ onProgress: modelProgress('embedding') })
      .then((e) => { S.embedder = e; S.embedderState = 'ready'; return e; })
      .catch(() => { S.embedderState = 'failed'; return null; })
      .finally(() => { S.embedderPromise = null; paintModels(); });
  }
  return withTimeout(S.embedderPromise, 120000, 'Loading embeddings', signal);
}

const modelProgress = (label) => (p) => {
  if (p.status === 'progress' && p.total) {
    const key = label === 'embedding' ? 'embedding' : 'nli';
    const prev = S.models[key];
    // The weights file is the big one; keep showing whichever file is largest so the bar does not jump backwards.
    if (!prev || p.total >= prev.total || p.file === prev.file) { S.models[key] = { file: p.file, loaded: p.loaded, total: p.total }; paintModels(); }
  }
  if ((S.busy && !S.generationController?.signal.aborted || S.session?.checking && !S.session.checkController?.signal.aborted || S.lab?.busy && !S.lab.controller?.signal.aborted) && p.status === 'progress' && p.total) {
    setStatus(`Downloading ${label} model (${Math.round(p.loaded / 1e6)} / ${Math.round(p.total / 1e6)} MB)…`, p.loaded / p.total);
  }
};
async function ensureNLI(signal, { quiet = false } = {}) {
  if (S.nli) return S.nli;
  if (!S.nliPromise) {
    S.nliState = 'loading';
    if (quiet) paintModels(); else setStatus('Loading answer checking (~87 MB on first use; ~110 MB with embeddings)…');
    S.nliPromise = loadNLI({ onProgress: modelProgress('answer-checking') })
      .then((n) => { S.nli = n; S.nliState = 'ready'; return n; })
      .catch(() => { S.nliState = 'failed'; return null; })
      .finally(() => { S.nliPromise = null; paintModels(); });
  }
  return withTimeout(S.nliPromise, 180000, 'Loading answer checking', signal);
}

/** Load MiniLM + NLI on demand (also after a page reload). Resolves to whatever is available. */
async function ensureAssessors(signal) {
  const [embedder, nli] = await Promise.all([ensureEmbedder(signal), ensureNLI(signal)]);
  setStatus('');
  return { embedder, nli, signal };
}
/** Start downloading MiniLM + NLI in the background while the learner practises (no status takeover). */
function preloadAssessors() {
  if (S.embedder && S.nli) return;
  ensureEmbedder(undefined, { quiet: true }).catch(() => {});
  ensureNLI(undefined, { quiet: true }).catch(() => {});
}
const mb = (x) => Math.round(x / 1e6);
function modelRow(name, size, role, state, prog) {
  const ready = state === 'ready', failed = state === 'failed', loading = state === 'loading';
  const pctDone = loading && prog?.total ? prog.loaded / prog.total : null;
  return h('li', {},
    h('span', { class: `chip ${ready ? 'ok' : failed ? 'bad' : loading ? 'warn' : ''}` }, ready ? 'ready' : failed ? 'unavailable' : loading ? (pctDone != null ? `downloading ${Math.round(pctDone * 100)}%` : 'loading…') : 'not loaded'),
    h('b', {}, name), ` (${size}) — ${role}`,
    pctDone != null ? h('div', { class: 'bar', role: 'progressbar', 'aria-label': `${name} download`, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(pctDone * 100)) }, h('i', { style: `width:${Math.round(pctDone * 100)}%` })) : null,
    loading && prog?.total ? h('span', { class: 'small muted' }, ` ${mb(prog.loaded)} / ${mb(prog.total)} MB`) : null);
}
function modelsPanel() {
  const allReady = S.embedder && S.nli;
  const anyLoading = S.embedderState === 'loading' || S.nliState === 'loading';
  return h('div', { class: 'card models', id: 'models-panel', 'aria-live': 'polite' },
    h('h2', {}, 'On-device AI status'),
    h('ul', { class: 'modellist' },
      h('li', {}, h('span', { class: 'chip ok' }, 'ready'), h('b', {}, 'Question writer + source verifier'), ' (built in, 0 MB) — picks fact sentences, writes questions, keeps only those whose answer is in a real source sentence'),
      modelRow('MiniLM embeddings', '~23 MB', 'finds the closest source sentence to what you wrote and picks plausible wrong options', S.embedderState, S.models.embedding),
      modelRow('DeBERTa NLI answer checker', '~87 MB', 'reads the source sentence and your explanation and decides: supported, contradicts, or “needs checking”', S.nliState, S.models.nli)),
    allReady ? h('p', { class: 'small muted' }, 'All models are on this device. Nothing you type is uploaded.')
      : anyLoading ? h('p', { class: 'small muted' }, 'Downloading in the background — keep practising. Multiple-choice and fill-in questions work right now; written explanations use the checker once it is ready (cached by your browser after the first time).')
      : h('div', { class: 'row' }, h('button', { onclick: () => { preloadAssessors(); } }, (S.embedderState === 'failed' || S.nliState === 'failed') ? 'Retry loading the answer checker' : 'Load the AI answer checker now (~110 MB, once)'),
        h('span', { class: 'small muted' }, 'No automatic download. Choosing Check answer for an explanation loads these models; you can self-check without downloading. On mobile data you may prefer Wi-Fi.')));
}
let paintQueued = false;
function paintModels() {
  if (paintQueued) return; paintQueued = true;
  setTimeout(() => { paintQueued = false; const el = document.getElementById('models-panel'); if (!el?.parentNode) return; const fresh = modelsPanel(); if (el.replaceWith) el.replaceWith(fresh); else el.parentNode.replaceChildren(...el.parentNode.children.map((c) => (c === el ? fresh : c))); }, 50);
}
const markingMode = () => (S.nli && S.embedder ? 'neural: MiniLM + NLI (on-device)' : S.nli ? 'NLI only; reduced assistance (embeddings unavailable)' : S.nliState === 'failed' ? 'self-check only (answer-checking model unavailable)' : S.nliState === 'loading' ? 'loading the answer-checking models…' : 'will load on first free-text answer (~110 MB; reuse depends on browser cache)');

async function runGeneration({ title, text, sample = null, quick = false, explanationFirst = false }) {
  if (S.busy) return;
  const clean = normalizePassage(text);
  if (clean.length < 200) { setStatus('Please give me at least a paragraph (200+ characters) to work with.'); return; }
  if (clean.length > store.LIMITS.textChars) { setStatus(`That is long — please use one chapter section at a time (max ${store.LIMITS.textChars.toLocaleString()} characters).`); return; }
  S.busy = true; S.generationController = new AbortController(); render();
  try {
    let embedder = null;
    if (!quick && (S.opts.useEmbeddings || S.opts.engine === 'llm')) {
      try { embedder = await ensureEmbedder(S.generationController.signal); }
      catch { setStatus('Continuing with reduced assistance: lexical generation; explanations remain self-checked without models.'); }
    }
    const id = sample ? sample.id : 'c' + hashString(clean).toString(36);
    let result = null, notice = '', llmRes = null, rulesRes = null;
    if (!quick && S.opts.engine === 'llm') {
      try {
        setStatus('Loading the on-device language model (first time downloads ~0.7–1 GB, then it is cached)…', 0);
        const model = LLM_MODELS[S.opts.model];
        const engine = await loadLLM(model, { onProgress: (p) => setStatus(`Model: ${p.text?.slice(0, 90) ?? 'loading'}`, p.progress ?? null) });
        llmRes = await generateWithLLM(clean, { engine, count: S.opts.count, chapterId: id, embedder, onStatus: setStatus, modelLabel: model.id.split('-MLC')[0] });
        result = llmRes;
        if (llmRes.questions.length < S.opts.count) {
          rulesRes = await generateQuestions(clean, { count: S.opts.count, embedder, chapterId: id, onStatus: setStatus });
          const used = new Set(llmRes.questions.map((q) => q.evidence.sentenceIdx));
          const extra = rulesRes.questions.filter((q) => !used.has(q.evidence.sentenceIdx)).slice(0, S.opts.count - llmRes.questions.length);
          result = { ...llmRes, questions: [...llmRes.questions, ...extra].sort((x, y) => x.evidence.start - y.evidence.start), engine: llmRes.questions.length ? `${llmRes.engine} + rules top-up` : rulesRes.engine };
          if (!llmRes.questions.length) notice = 'The on-device model produced no question that passed the checks, so the rules engine wrote the whole set. ';
        }
      } catch (e) {
        notice = `On-device LLM unavailable (${String(e?.message ?? e).slice(0, 120)}). Used the rules engine instead. `;
        result = null; llmRes = null;
      }
    }
    if (!result) { rulesRes = await generateQuestions(clean, { count: S.opts.count, embedder, chapterId: id, onStatus: setStatus }); result = rulesRes; }
    result.stats = combineStats(llmRes, rulesRes, result.questions);
    if (!result.questions.length) { setStatus('I could not find enough factual sentences to build verified questions. Try a longer or more explanatory passage.'); return; }
    const chapter = { id, title: title || sample?.title || 'Pasted chapter', text: result.analysis.text, createdAt: Date.now(), engine: result.engine, questions: result.questions, stats: { candidates: result.stats.candidates, grounded: result.stats.grounded, dropped: result.stats.dropped, shown: result.stats.shown }, sample: !!sample };
    store.addChapter(chapter);
    S.lastStats = result.stats;
    const st = result.stats;
    S.flash = llmRes
      ? `${notice}${st.shown} questions: ${st.llm.shown} written by the on-device LLM (${st.llm.accepted} of its ${st.llm.candidates} candidates passed the span/overlap checks), ${st.rules?.shown ?? 0} by the rules engine · engine: ${engineLabel(result.engine)}`
      : `${notice}${st.shown} questions · ${st.grounded}/${st.candidates} candidates passed the span/overlap checks${st.dropped ? ` (${st.dropped} dropped)` : ''} · engine: ${engineLabel(result.engine)}`;
    if (quick) S.flash = `Instant start: ${st.shown} questions, rules + lexical matching. The AI checker downloads separately (~110 MB), only when you choose to load or check an explanation. Every one is tied to a highlighted source sentence. The neural answer checker for written explanations is shown below.`;
    S.status = ''; S.progress = null;
    startSession(id);
    if (explanationFirst) {
      const first = chapter.questions.find((q) => q.type === 'explain' && /depends? on/.test(q.answer))
        ?? chapter.questions.find((q) => q.type === 'explain');
      if (first) S.session.queue = [first.id, ...S.session.queue.filter((qid) => qid !== first.id)];
    }
    S.tab = 'practice';
  } catch (e) {
    setStatus('Something went wrong: ' + String(e?.message ?? e).slice(0, 160));
  } finally { S.busy = false; S.generationController = null; render(); }
}

// ---------- practice session ----------
function queueFor(chapter) {
  const t = store.now();
  return chapter.questions
    .filter((q) => isDue(data.cards[q.id], t))
    .sort((a, b) => a.difficulty - b.difficulty || a.evidence.start - b.evidence.start)
    .slice(0, 15).map((q) => q.id);
}
function startSession(chapterId) {
  const ch = chapterById(chapterId);
  data.activeChapter = chapterId; store.save();
  S.session = ch ? { chapterId, queue: queueFor(ch), i: 0, answered: null, results: [], peeked: false, input: '' } : null;
}

async function submitAnswer(response, { selfCheck = false } = {}) {
  const se = S.session; if (!se || se.answered || se.checking) return;
  const ch = chapterById(se.chapterId); const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  let ctx = { embedder: S.embedder, nli: S.nli };
  let m;
  const controller = new AbortController(); se.checkController = controller;
  try {
    if (selfCheck) {
      se.answered = { result: 'check', score: 0.5, response, note: 'Self-check chosen. Compare your explanation with the highlighted source, then rate your recall.' };
      return;
    }
    if (q.type === 'explain' && String(response ?? '').trim()) {
      se.checking = true; render();
      ctx = await ensureAssessors(controller.signal);
    }
    // The whole chapter is passed as context so an answer cannot gain credit by contradicting another source sentence.
    m = await markAnswer(q, response, { ...ctx, context: splitSentences(ch.text).filter((s) => !s.heading).map((s) => s.text) });
    if (q.type === 'explain' && m.result !== 'correct') {
      try { m.retrieved = await retrieveSource(String(response), splitSentences(ch.text), ctx.embedder, { signal: controller.signal }); } catch { /* optional */ }
    }
    if (controller.signal.aborted) throw new Error('Check cancelled');
  } catch (e) {
    // Any failure in the models: never score; hand the decision to the learner.
    m = { result: 'check', score: 0.5, note: controller.signal.aborted ? 'Check cancelled. Reduced assistance: compare with the source and rate yourself, or retry the neural check. Model transfers may continue in the background.' : `The answer check failed to run (${String(e?.message ?? e).slice(0, 80)}). Compare with the source and rate yourself, or retry.` };
  } finally { se.checking = false; se.checkController = null; setStatus(''); if (selfCheck) render(); }
  se.answered = { ...m, response };
  render();
}
function commit(rating) {
  const se = S.session; if (!se?.answered || se.checking) return;
  if (se.answered.result === 'check' && !['yes', 'partly', 'no'].includes(rating)) return;
  const ch = chapterById(se.chapterId); const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  let quality = qualityFrom(se.answered.result, rating);
  if (se.peeked) quality = Math.min(quality, se.answered.result === 'wrong' ? 1 : 3);
  const t = store.now();
  const before = data.cards[q.id] ?? newCard(q.id);
  const after = review(before, quality, t);
  data.cards[q.id] = after; store.save();
  const verdict = se.answered.result;
  const outcome = verdict === 'check' ? (rating === 'yes' ? 'correct' : rating === 'partly' ? 'partial' : 'wrong') : verdict;
  se.results.push({ id: q.id, result: outcome, verdict, selfRated: verdict === 'check', interval: after.interval, peeked: se.peeked });
  S.flash = `Recall rating saved${verdict === 'check' ? ' (self-rated)' : ''}. Next review for this card: in ${after.interval} day${after.interval === 1 ? '' : 's'}.${se.peeked ? ' The source was shown, so this was assisted recall.' : ''}`;
  se.i += 1; se.answered = null; se.peeked = false; se.input = ''; se.tryNote = null;
  render(); document.getElementById('qtop')?.focus();
}

// ---------- rendering ----------
function render() {
  const active = document.activeElement?.id;
  const keepScroll = window.scrollY;
  $app.replaceChildren(h('div', { class: 'wrap' }, header(), tabs(), h('main', { id: 'main', tabindex: '-1' }, h('div', { id: 'panel', role: 'tabpanel', 'aria-labelledby': `tab-${S.tab}` }, S.tab === 'chapter' ? viewChapter() : S.tab === 'practice' ? viewPractice() : S.tab === 'progress' ? viewProgress() : S.tab === 'lab' ? viewLab() : viewTrust())), footer()));
  if (active && document.getElementById(active)) document.getElementById(active).focus({ preventScroll: true });
  window.scrollTo(0, keepScroll);
  if (S.tab === 'practice') scrollSource();
}

function header() {
  return h('header', { class: 'top' },
    h('h1', { class: 'logo' }, h('i', { 'aria-hidden': 'true' }, '✓'), 'ChapterCoach'),
    h('div', { class: 'tag' }, 'Turn English factual textbook sections into source-linked practice, then let spaced repetition decide what to revise. Runs on your device: no account, no API key.'));
}
function dueCount() { const t = store.now(); return data.chapters.reduce((n, c) => n + c.questions.filter((q) => isDue(data.cards[q.id], t) && !isNew(data.cards[q.id])).length, 0); }
function tabs() {
  const defs = [['chapter', '1 · Chapter'], ['practice', '2 · Practice'], ['progress', '3 · Progress & forecast'], ['lab', 'Answer-check lab'], ['trust', 'Trust & method']];
  const due = dueCount();
  const go = (k) => { S.tab = k; if (k === 'practice' && (!S.session || S.session.i >= S.session.queue.length) && activeChapter()) startSession(data.activeChapter); render(); document.getElementById(`tab-${k}`)?.focus(); };
  return h('nav', { 'aria-label': 'Sections' }, h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Sections', onkeydown: (e) => {
    const i = defs.findIndex(([k]) => k === S.tab); const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (step && e.target?.getAttribute?.('role') === 'tab') { e.preventDefault(); go(defs[(i + step + defs.length) % defs.length][0]); }
  } }, defs.map(([k, label]) => h('button', {
    role: 'tab', id: `tab-${k}`, 'aria-controls': 'panel', tabindex: S.tab === k ? '0' : '-1', 'aria-selected': S.tab === k ? 'true' : 'false', onclick: () => { S.tab = k; if (k === 'practice' && (!S.session || S.session.i >= S.session.queue.length) && activeChapter()) startSession(data.activeChapter); render(); },
  }, label, k === 'progress' && due ? h('span', { class: 'badge', title: 'cards due for review' }, h('span', { class: 'sr' }, ', '), due, h('span', { class: 'sr' }, ' due')) : null))));
}
function footer() {
  return h('footer', {}, 'Built with Claude Code and Codex. Automated checks and limitations are documented; owner review of the final release is pending. · Progress is stored only in this browser (localStorage). · Sample chapters are original text written for this project (CC0).');
}

// ---- chapter tab ----
function viewChapter() {
  const gpuMsg = !S.gpu.checked ? 'Checking WebGPU…' : S.gpu.ok ? 'WebGPU detected — the on-device LLM can run on this device.' : `On-device LLM unavailable: ${S.gpu.reason} Use the default rules engine with optional embeddings.`;
  const fileInput = h('input', { type: 'file', accept: 'image/*', id: 'photo', class: 'sr', tabindex: '-1', 'aria-label': 'Photograph or upload a textbook page (OCR)', onchange: onPhoto });
  const ta = h('textarea', { id: 'text', placeholder: 'Paste a textbook section here (200–30,000 characters), or pick a sample above, or photograph a page.', oninput: (e) => { S.draft.text = e.target.value; } }, S.draft.text);
  const quickSample = SAMPLES[0];
  return h('div', {},
    h('section', { class: 'card hero', 'aria-labelledby': 'hero-h' },
      h('h2', { id: 'hero-h' }, 'See it work in 10 seconds'),
      h('p', {}, 'One tap turns a sample biology section into practice questions. Answer one and the exact textbook sentence it came from lights up, so you can check the app instead of trusting it.'),
      h('button', { class: 'primary big', id: 'quickstart', disabled: S.busy, onclick: () => { S.draft = { title: quickSample.title, text: quickSample.text }; runGeneration({ title: quickSample.title, text: quickSample.text, sample: quickSample, quick: true }); } }, '▶ Start the Photosynthesis sample (start instantly; AI downloads separately (~110 MB))'),
      h('button', { disabled: S.busy, onclick: () => { const sample = SAMPLES.find((s) => s.id === 'motion'); runGeneration({ title: sample.title, text: sample.text, sample, quick: true, explanationFirst: true }); } }, 'Try a Motion explanation (instant practice)'),
      h('p', { class: 'small muted' }, 'Then write an explanation in your own words: a small AI model on your phone or laptop checks whether the source supports it.')),
    h('section', { class: 'card', 'aria-labelledby': 'how-h' }, h('h2', { id: 'how-h' }, 'How the AI works (all on your device)'),
      h('ol', { class: 'steps' },
        h('li', {}, h('b', {}, 'Writes questions from your chapter. '), 'It picks fact sentences and turns them into multiple-choice, fill-in and “explain” questions. A verifier drops any question whose answer is not in a real sentence of your text.'),
        h('li', {}, h('b', {}, 'Shows its source. '), 'Every question is linked to the sentence it came from, highlighted after you answer.'),
        h('li', {}, h('b', {}, 'Checks your explanation. '), 'A natural-language-inference model (DeBERTa, ~87 MB, runs in the browser) reads the source and your answer and decides: supported, contradicts the source, or not sure.'),
        h('li', {}, h('b', {}, 'Says “needs checking” when unsure. '), 'Instead of guessing a mark, it shows you the source and asks you to rate yourself. A wrong “correct!” teaches a wrong fact; an honest “not sure” does not.'),
        h('li', {}, h('b', {}, 'Plans your revision. '), 'Spaced repetition (SM-2) brings back what you got wrong sooner.')),
      h('p', { class: 'small muted' }, 'No account, no API key, no server: your text and answers never leave your device. Measured limits are on the Trust & method tab.')),
    h('div', { class: 'card' }, h('h2', {}, 'Try the on-device answer check'),
      h('p', { class: 'muted small' }, 'A student writes “Photosynthesis is NOT the process by which green plants make their own food using light energy.” The old word-overlap marker approves it. Watch an on-device NLI model catch it (first use downloads ~110 MB).'),
      h('p', { class: 'muted small' }, 'Cold startup depends on your connection and device; 30 seconds is a demo target, not a measured guarantee. You can stop waiting and retry.'),
      h('button', { class: 'primary', disabled: S.busy || S.lab.busy, onclick: () => { S.tab = 'lab'; S.lab.i = 0; S.lab.text = LAB[0].cases[1][1]; render(); runLab(); } }, 'Run the contradiction demo')),
    h('div', { class: 'card' }, h('h2', {}, 'Try a sample chapter (one click)'),
      h('p', { class: 'muted small' }, 'Original English factual sections written for this project. Default generation may download ~23 MB; explanation checking adds ~87 MB. You can continue with reduced assistance if loading is slow.'),
      h('div', { class: 'samples' }, SAMPLES.map((s) => h('button', { class: 'sample', disabled: S.busy, onclick: () => { S.draft = { title: s.title, text: s.text }; runGeneration({ title: s.title, text: s.text, sample: s }); } }, h('b', {}, s.title), h('span', {}, `${s.text.split(/\s+/).length} words`))))),
    h('div', { class: 'card' }, h('h2', {}, 'Or use your own chapter'),
      h('label', { for: 'title' }, 'Title (optional)'), h('input', { type: 'text', id: 'title', maxlength: 100, value: S.draft.title, oninput: (e) => { S.draft.title = e.target.value; } }),
      h('label', { for: 'text' }, 'Chapter text'), ta,
      h('div', { class: 'row', style: 'margin-top:10px' },
        fileInput, h('button', { onclick: () => fileInput.click(), disabled: S.busy }, '📷 Photograph / upload a page (OCR)'),
        h('span', { class: 'muted small' }, 'Text is read on your device with tesseract.js. Check the text before generating — OCR can make mistakes.'))),
    h('div', { class: 'card' }, h('h2', {}, 'Engine'),
      h('label', {}, h('input', { type: 'radio', name: 'eng', checked: S.opts.engine === 'standard', onchange: () => { S.opts.engine = 'standard'; render(); } }), ' Default: sentence selection + key terms + optional neural embeddings (MiniLM, ~23 MB)'),
      h('label', {}, h('input', { type: 'radio', name: 'eng', checked: S.opts.engine === 'llm', disabled: S.gpu.checked && !S.gpu.ok, onchange: () => { S.opts.engine = 'llm'; render(); } }), ' EXPERIMENTAL: on-device language model (WebGPU, one-time download ~0.7–1 GB). 1–1.5B models are weak: most of their questions are dropped by the verifier and the rules engine tops up.'),
      h('p', { class: 'muted small' }, gpuMsg),
      S.opts.engine === 'llm' ? h('select', { 'aria-label': 'Model', onchange: (e) => { S.opts.model = +e.target.value; } }, LLM_MODELS.map((m, i) => h('option', { value: i, selected: i === S.opts.model }, m.label))) : null,
      S.opts.engine === 'standard' ? h('label', {}, h('input', { type: 'checkbox', checked: S.opts.useEmbeddings, onchange: (e) => { S.opts.useEmbeddings = e.target.checked; } }), ' Use neural embeddings for distractors, grounding and marking (falls back to lexical matching if the download fails)') : null,
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('label', { for: 'count', style: 'margin:0' }, 'Questions'),
        h('select', { id: 'count', style: 'width:auto', onchange: (e) => { S.opts.count = +e.target.value; } }, [6, 10, 15].map((n) => h('option', { value: n, selected: n === S.opts.count }, n))),
        h('button', { class: 'primary', disabled: S.busy, onclick: () => runGeneration({ title: S.draft.title, text: S.draft.text }) }, S.busy ? 'Working…' : 'Generate verified questions'),
        S.busy && S.generationController && !S.generationController.signal.aborted && S.embedderState === 'loading' ? h('button', { onclick: () => S.generationController.abort() }, 'Continue with reduced assistance') : null),
      h('div', { id: 'status', class: 'status', role: 'status', 'aria-live': 'polite', hidden: !S.status }, S.status, S.progress != null ? h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(S.progress * 100)}%` })) : null)),
    data.chapters.length ? h('div', { class: 'card' }, h('h2', {}, 'Your chapters (saved in this browser)'), chaptersTable()) : null);
}
function chaptersTable() {
  const t = store.now();
  return h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'Questions', 'Engine', 'Due', ''].map((x) => h('th', {}, x)))),
    h('tbody', {}, data.chapters.map((c) => h('tr', {},
      h('td', {}, c.title), h('td', {}, `${c.questions.length}`), h('td', { class: 'small' }, engineLabel(c.engine)),
      h('td', {}, `${c.questions.filter((q) => isDue(data.cards[q.id], t)).length}`),
      h('td', {}, h('button', { onclick: () => { startSession(c.id); S.tab = 'practice'; render(); } }, 'Practice'), ' ', h('button', { class: 'danger', 'aria-label': `Delete ${c.title}`, onclick: () => { if (confirm('Delete this chapter and its progress?')) { store.deleteChapter(c.id); S.session = null; render(); } } }, 'Delete'))))));
}
async function onPhoto(e) {
  const f = e.target.files?.[0]; if (!f) return;
  S.busy = true; setStatus('Reading the page with OCR (first run downloads the OCR engine ~10 MB)…', 0);
  try {
    const r = await ocrImage(f, { onProgress: (p) => setStatus('Reading the page with OCR…', p) });
    S.draft = { title: S.draft.title || 'Photographed page', text: r.text };
    setStatus(`OCR finished (confidence ${Math.round(r.confidence)}%). Check and fix the text below, then generate.`);
  } catch (err) { setStatus('OCR failed: ' + String(err?.message ?? err).slice(0, 150)); }
  finally { S.busy = false; render(); }
}

// ---- practice tab ----
function chapterPane(ch, q, reveal) {
  const ranges = [];
  if (q && reveal) { ranges.push([q.evidence.start, q.evidence.end, 'src', 'src-hl']); if (q.answerSpan) ranges.push([q.answerSpan[0], q.answerSpan[1], 'ans']); }
  const nodes = []; let pos = 0;
  const sorted = ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const text = ch.text;
  if (sorted.length) {
    const [s0, e0] = sorted[0]; nodes.push(text.slice(0, s0));
    const inner = sorted[1];
    const srcEl = h('mark', { class: 'src', id: 'srcmark' });
    if (inner && inner[0] >= s0 && inner[1] <= e0) srcEl.append(text.slice(s0, inner[0]), h('mark', { class: 'ans' }, text.slice(inner[0], inner[1])), text.slice(inner[1], e0));
    else srcEl.append(text.slice(s0, e0));
    nodes.push(srcEl, text.slice(e0)); pos = e0;
  } else nodes.push(text);
  return h('div', { class: 'card sticky' }, h('h2', {}, ch.title), h('p', { class: 'muted small' }, reveal ? 'Highlighted: the source sentence for this question.' : 'The source sentence is highlighted after you answer (or peek).'), h('div', { class: 'chapter-text', id: 'chapter-text', tabindex: '0', role: 'region', 'aria-label': 'Chapter text' }, nodes));
}
function scrollSource() {
  const m = document.getElementById('srcmark'), box = document.getElementById('chapter-text');
  if (m && box) box.scrollTop = Math.max(0, m.offsetTop - box.offsetTop - box.clientHeight / 3);
}
function viewPractice() {
  const ch = activeChapter();
  if (!ch) return h('div', { class: 'card' }, h('h2', {}, 'No chapter yet'), h('p', {}, 'Pick a sample chapter on the first tab to get started.'), h('button', { class: 'primary', onclick: () => { S.tab = 'chapter'; render(); } }, 'Choose a chapter'));
  const se = S.session ?? (startSession(ch.id), S.session);
  if (se.i >= se.queue.length) return viewDone(ch, se);
  const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  const ans = se.answered;
  const reveal = !!ans || se.peeked;
  const left = h('div', {},
    S.flash ? h('div', { class: 'status', role: 'status' }, S.flash) : null,
    h('div', { class: 'card' },
      h('div', { class: 'row' }, h('h2', { id: 'qtop', tabindex: '-1', style: 'margin:0' }, `Question ${se.i + 1} of ${se.queue.length}`),
        h('span', { class: 'chip' }, { mcq: 'Multiple choice', fill: 'Fill the blank', explain: 'Explain', short: 'Short answer' }[q.type]),
        h('span', { class: 'chip' }, ['', 'Easy', 'Medium', 'Hard'][q.difficulty]),
        h('span', { class: 'chip', title: 'Which engine wrote this question' }, q.engine === 'rules+embeddings' ? 'rules + MiniLM' : q.engine === 'rules+lexical' ? 'rules + lexical' : q.engine?.replace('webllm:', 'LLM ')),
        q.grounding?.ok ? h('span', { class: 'chip ok', title: 'The span/overlap check found the answer in the cited source sentence. It does not verify that the wording is true.' }, 'source located ✓') : h('span', { class: 'chip warn', title: 'Imported question: the quoted span exists in the chapter, but the answer/overlap check has not been re-run.' }, 'imported source span (not re-checked)')),
      h('div', { class: 'prompt' }, promptNodes(q)),
      q.type === 'explain' ? h('p', { class: 'muted small' }, `Explanation checking: ${markingMode()}.`) : null,
      se.checking ? [h('div', { class: 'status', role: 'status', id: 'status' }, 'Checking your answer against the source with on-device models…'), h('button', { onclick: () => se.checkController?.abort() }, 'Cancel check / self-check')] : null,
      answerArea(q, ans),
      ans ? feedback(q, ans) : h('div', { class: 'row' }, h('button', { onclick: () => { se.peeked = true; render(); }, disabled: se.peeked, title: 'Showing the source counts as a hint: this card is scheduled sooner' }, se.peeked ? 'Source shown (counts as a hint)' : '👁 Peek at source (hint)'))));
  left.append(modelsPanel());
  return h('div', { class: 'grid2' }, left, chapterPane(ch, q, reveal));
}
function promptNodes(q) {
  const parts = q.prompt.split('_____');
  return parts.flatMap((p, i) => (i < parts.length - 1 ? [p, h('span', { class: 'blank' }, h('span', { class: 'sr' }, 'blank'), ' ')] : [p]));
}
function answerArea(q, ans) {
  const se = S.session;
  if (q.type === 'mcq') {
    return h('div', { class: 'opts', role: 'group', 'aria-label': 'Options' }, q.options.map((o, i) => h('button', {
      class: 'opt' + (ans ? (i === q.answerIndex ? ' right' : i === ans.response ? ' wrong' : '') : ''), disabled: !!ans || se.checking, onclick: () => submitAnswer(i),
    }, h('kbd', {}, i + 1), o)));
  }
  const input = q.type === 'fill' ? h('input', { type: 'text', id: 'resp', autocomplete: 'off', value: se.input, 'aria-label': 'Your answer', disabled: !!ans, oninput: (e) => { se.input = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !ans) submitAnswer(se.input); } })
    : h('textarea', { id: 'resp', 'aria-label': 'Your answer (up to 600 characters)', maxlength: 600, style: 'min-height:90px', disabled: !!ans, oninput: (e) => { se.input = e.target.value; } }, se.input);
  input.disabled = !!ans || !!se.checking;
  return h('div', {}, ans || se.checking ? null : tryAnswers(q), input, q.type === 'explain' ? h('p', { class: 'muted small' }, 'One or two sentences (up to 600 characters). Check answer loads the AI models (~110 MB) if needed. Or choose self-check without downloading.') : null, q.hint ? h('p', { class: 'muted small' }, `Hint: ${q.hint}`) : null, ans ? null : h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'primary', disabled: se.checking, onclick: () => submitAnswer(se.input) }, 'Check answer'), q.type === 'explain' ? h('button', { disabled: se.checking, onclick: () => submitAnswer(se.input, { selfCheck: true }) }, 'Self-check without download') : null));
}
// One-tap example answers for the bundled samples, so a first-time visitor can see all three verdicts without
// inventing an answer. Tapping only fills the box: checking (and any model download) still needs Check answer.
function tryAnswers(q) {
  const ch = chapterById(S.session.chapterId);
  if (q.type !== 'explain' || !ch?.sample) return null;
  const set = SAMPLES.find((s) => s.id === ch.id)?.tryAnswers?.find((t) => q.answer.includes(t.match));
  if (!set) return null;
  return h('div', { class: 'try', role: 'group', 'aria-labelledby': 'try-label' },
    h('p', { class: 'muted small', id: 'try-label' }, 'Example answers to try (written by the developer, not by students). Tap one, then Check answer:'),
    h('div', { class: 'tryopts' }, set.answers.map(([label, text]) => h('button', { class: 'chipbtn',
      onclick: () => { S.session.input = text; S.session.tryNote = `Example answer filled in: “${label}”. Press Check answer to check it, or edit it first.`; render(); document.getElementById('resp')?.focus(); } },
      h('b', {}, label), h('span', { class: 'extext' }, text)))),
    h('p', { class: 'muted small', role: 'status', 'aria-live': 'polite' }, S.session.tryNote ?? ''));
}
function feedback(q, ans) {
  const label = { correct: 'Correct ✓', partial: 'Partly right', wrong: 'Not quite', check: 'Needs checking' }[ans.result];
  const g = q.grounding, as = ans.assessment;
  return h('div', {},
    h('div', { class: `fb ${ans.result === 'check' ? 'partial' : ans.result}`, role: 'status' }, label, ans.note ? h('span', { class: 'n' }, ans.note) : null),
    ans.result === 'check' ? h('details', { class: 'small' }, h('summary', {}, 'Why “needs checking”?'), h('p', {}, 'The on-device checker was not confident enough (or could not run), so it abstains instead of guessing. Read the highlighted source sentence, compare it with what you wrote, and rate yourself honestly. Your rating, not the model, sets when this card comes back.')) : null,
    q.type === 'explain' && ans.result === 'check' ? h('button', { onclick: () => { const response = ans.response; S.session.answered = null; submitAnswer(response); } }, 'Retry neural check') : null,
    q.type === 'explain' && ans.result !== 'correct' ? h('button', { onclick: () => { S.session.input = String(ans.response ?? ''); S.session.answered = null; S.session.peeked = true; render(); document.getElementById('resp')?.focus(); } }, 'Revise explanation') : null,
    h('h3', {}, 'Source sentence'), h('blockquote', { class: 'src' }, q.evidence.text),
    q.type === 'explain' && q.answer !== q.evidence.text ? [h('h3', {}, 'Meaning requested by this question'), h('blockquote', {}, q.answer)] : null,
    as && ans.retrieved && ans.retrieved.sentence.idx !== q.evidence.sentenceIdx ? [h('h3', {}, 'Closest passage to what you wrote'), h('blockquote', { class: 'src' }, ans.retrieved.sentence.text)] : null,
    as ? h('p', { class: 'muted small' }, `Answer check (${as.mode}, ${as.ms} ms): ${as.nli ? `entailment ${as.nli.entailment.toFixed(2)} · contradiction ${as.nli.contradiction.toFixed(2)} · neutral ${as.nli.neutral.toFixed(2)}` : 'no NLI model'}${as.completeness ? ` · required-meaning support ${as.completeness.entailment.toFixed(2)}` : ''}${as.cos != null ? ` · similarity to source ${as.cos.toFixed(2)}` : ''}${as.negationMismatch ? ' · negation differs from the source' : ''}${as.missing?.length ? ` · possibly missing: ${as.missing.slice(0, 2).join(' / ')}` : ''}`) : null,
    g ? h('p', { class: 'muted small' }, `Span/overlap check: answer found in source ${pct(g.answerCoverage)} · stem/source word overlap ${pct(g.overlap)}${g.cos != null ? ` · embedding similarity ${g.cos}` : ''} (this confirms the question points at its source; it does not prove the wording is true)`) : null,
    q.type !== 'explain' && q.type !== 'mcq' && ans.result !== 'correct' ? h('p', {}, h('b', {}, 'Model answer: '), q.answer) : null,
    q.type === 'explain' ? h('p', { class: 'small' }, h('button', { class: 'linklike', title: 'Saves this case on your device only (included if you export your progress) so a teacher or the developers can review it', onclick: (e) => { store.addDispute({ qid: q.id, verdict: ans.result, answer: String(ans.response ?? '').slice(0, 300) }); e.target.textContent = 'Saved on this device ✓'; e.target.disabled = true; } }, 'This check looks wrong')) : null,
    h('h3', {}, ans.result === 'wrong' ? 'Next will schedule this for tomorrow' : ans.result === 'check' ? 'Compare with the source, then rate yourself' : 'How did that feel?'),
    h('div', { class: 'row' }, ans.result === 'wrong' ? h('button', { class: 'primary', id: 'next', onclick: () => commit('good') }, 'Next →')
      : ans.result === 'check' ? [h('button', { class: 'primary', id: 'next', onclick: () => commit('yes') }, 'I had it'), h('button', { onclick: () => commit('partly') }, 'Partly'), h('button', { onclick: () => commit('no') }, 'Not really')]
      : [h('button', { onclick: () => commit('hard') }, 'Hard'), h('button', { class: 'primary', id: 'next', onclick: () => commit('good') }, 'Good'), h('button', { onclick: () => commit('easy') }, 'Easy')]));
}
function viewDone(ch, se) {
  const t = store.now();
  const right = se.results.filter((r) => r.result === 'correct').length;
  const nextDue = ch.questions.filter((q) => data.cards[q.id]).map((q) => data.cards[q.id].due).filter((d) => d > dayIndex(t)).sort((a, b) => a - b)[0];
  const stillDue = ch.questions.filter((q) => isDue(data.cards[q.id], t)).length;
  return h('div', { class: 'card' },
    h('h2', {}, se.results.length ? 'Session complete' : 'Nothing due right now'),
    se.results.length ? h('p', {}, `${right} of ${se.results.length} answers recorded as recalled (${se.results.filter((r) => r.selfRated).length} self-rated; learner ratings are not model confirmations). Each rating updated its SM-2 schedule:`) : h('p', {}, `All questions in “${ch.title}” are scheduled for later${nextDue != null ? ` — next review in ${nextDue - dayIndex(t)} day(s)` : ''}.`),
    se.results.length ? h('ul', { class: 'qlist' }, se.results.map((r) => { const q = ch.questions.find((x) => x.id === r.id); return h('li', {}, h('span', { class: `chip ${r.result === 'correct' ? 'ok' : r.result === 'partial' ? 'warn' : 'bad'}` }, `${r.selfRated ? 'self-rated ' : ''}${r.result}`), `${r.selfRated ? '(model verdict: needs checking) ' : ''}${q.prompt.slice(0, 80).replace('_____', '___')}… → next review in ${r.interval} day${r.interval === 1 ? '' : 's'}`); })) : null,
    h('div', { class: 'row' },
      stillDue ? h('button', { class: 'primary', onclick: () => { startSession(ch.id); render(); } }, `Practise ${stillDue} more`) : null,
      h('button', { onclick: () => { S.tab = 'progress'; render(); } }, 'See retention forecast'),
      h('button', { title: 'Demo control: moves the app clock forward one day so you can watch SM-2 bring cards back', onclick: () => { data.clockOffsetDays += 1; store.save(); startSession(ch.id); render(); } }, '⏭ Skip one day (demo)')));
}

// ---- progress tab ----
function allCards() { return Object.values(data.cards); }
function viewProgress() {
  const t = store.now();
  const cards = allCards();
  const fit = fitK(cards);
  const f = forecast(cards, fit.k, t, 30);
  const studied = cards.filter((c) => c.history.length);
  const reviews = studied.reduce((n, c) => n + c.history.length, 0);
  const due = dueCount();
  const nowRecall = studied.length ? studied.reduce((a, c) => a + recall((t - c.last) / DAY, c.interval, fit.k), 0) / studied.length : null;
  const mature = studied.filter((c) => c.interval >= 21).length;
  return h('div', {},
    data.demo ? h('div', { class: 'banner' }, 'This device contains SIMULATED demo review history (generated by a script, not real studying). Reset to remove it.') : null,
    data.clockOffsetDays ? h('div', { class: 'banner' }, `Demo clock: ${data.clockOffsetDays} day(s) ahead of real time.`) : null,
    h('div', { class: 'tiles' },
      tile(studied.length, 'cards studied'), tile(reviews, 'reviews logged'), tile(due, 'due for review now'),
      tile(nowRecall == null ? '—' : pct(nowRecall), 'predicted recall today (avg)'), tile(mature, 'cards with ≥ 21-day interval')),
    h('div', { class: 'card' }, h('h2', {}, 'Retention forecast — next 30 days'),
      studied.length ? [chart(f), h('div', { class: 'legend' }, h('span', {}, h('i', { style: 'background:#e8590c' }), 'If you do not revise'), h('span', {}, h('i', { style: 'background:#3b5bdb' }), 'If you review each card on its SM-2 due date'), h('span', {}, h('i', { style: 'background:#888;height:2px' }), '90% target')),
        h('p', { class: 'small muted' }, fit.calibrated
          ? `Calibrated on ${fit.n} of your own review outcomes: you recalled ${pct(fit.observedRecall)} of cards at their scheduled review (SM-2 assumes about 90%), so your personal memory scale is ×${fit.k.toFixed(2)} of the default.`
          : `Not enough reviews yet (${fit.n}; need 8) to personalise — using a default memory scale of ×${fit.k.toFixed(2)}. Answer more questions and the curve adapts to you.`),
        h('details', {}, h('summary', {}, 'Show the numbers'), h('table', {}, h('thead', {}, h('tr', {}, ['Day', 'No revision', 'Following schedule'].map((x) => h('th', {}, x)))), h('tbody', {}, [0, 1, 3, 7, 14, 30].map((d) => h('tr', {}, h('td', {}, d), h('td', {}, pct(f.doNothing[d])), h('td', {}, pct(f.follow[d])))))))
        , h('p', { class: 'small muted' }, 'This is a model-based estimate (forgetting curve R = 0.9^(t / (interval × k))) fitted to your own answers — a planning aid, not a measurement of how much you have really learned.')]
        : h('p', { class: 'muted' }, 'Answer a few questions on the Practice tab, or load the clearly-labelled simulated history below, and your forecast will appear here.')),
    h('div', { class: 'card' }, h('h2', {}, 'By chapter'), data.chapters.length ? progressTable() : h('p', { class: 'muted' }, 'No chapters yet.')),
    h('div', { class: 'card' }, h('h2', {}, 'Data & demo controls'),
      h('p', { class: 'small muted' }, `Everything lives in this browser’s localStorage. Nothing is uploaded.${data.disputes?.length ? ` ${data.disputes.length} answer check(s) you flagged as wrong are saved here and included in an export.` : ''}`),
      h('div', { class: 'row' },
        h('button', { onclick: loadDemoHistory, disabled: !activeChapter() }, 'Load SIMULATED 14-day history (demo)'),
        h('button', { onclick: () => { data.clockOffsetDays += 1; store.save(); if (data.activeChapter) startSession(data.activeChapter); render(); } }, '⏭ Skip one day (demo)'),
        h('button', { onclick: doExport }, 'Export JSON'),
        h('label', { class: 'btn', style: 'margin:0' }, 'Import JSON', h('input', { type: 'file', accept: 'application/json', class: 'sr', onchange: doImport })),
        h('button', { class: 'danger', onclick: () => { if (confirm('Delete ALL chapters and progress from this browser?')) { store.resetAll(); location.reload(); } } }, 'Reset everything'))));
}
const tile = (v, l) => h('div', { class: 'tile' }, h('b', {}, v), h('span', {}, l));
function progressTable() {
  const t = store.now();
  return h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'New', 'Learning', 'Mature (≥21 d)', 'Due now', 'Weakest (lowest predicted recall)'].map((x) => h('th', {}, x)))),
    h('tbody', {}, data.chapters.map((c) => {
      const cs = c.questions.map((q) => ({ q, c: data.cards[q.id] }));
      const fit = fitK(allCards());
      const weak = cs.filter((x) => x.c?.history.length).map((x) => ({ x, r: recall((t - x.c.last) / DAY, x.c.interval, fit.k) })).sort((a, b) => a.r - b.r)[0];
      return h('tr', {}, h('td', {}, c.title), h('td', {}, cs.filter((x) => !x.c || !x.c.history.length).length), h('td', {}, cs.filter((x) => x.c?.history.length && x.c.interval < 21).length), h('td', {}, cs.filter((x) => x.c && x.c.interval >= 21).length),
        h('td', {}, cs.filter((x) => isDue(x.c, t)).length), h('td', { class: 'small' }, weak ? `${pct(weak.r)} — ${weak.x.q.prompt.slice(0, 60).replace('_____', '___')}…` : '—'));
    })));
}
function chart(f) {
  const W = 640, H = 260, L = 38, R = 12, T = 12, B = 30;
  const x = (d) => L + (d / 30) * (W - L - R), y = (v) => T + (1 - v) * (H - T - B);
  const path = (arr) => arr.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, a = {}, ...kids) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); for (const k of kids) e.append(k); return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Retention forecast. Without revision average predicted recall falls to ${pct(f.doNothing[30])} after 30 days; following the SM-2 schedule it is ${pct(f.follow[30])}.` });
  for (const v of [0, 0.25, 0.5, 0.75, 1]) { svg.append(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), el('text', { x: 4, y: y(v) + 4 }, `${v * 100}%`)); }
  for (const d of [0, 5, 10, 15, 20, 25, 30]) svg.append(el('text', { x: x(d) - (d === 30 ? 14 : 6), y: H - 8 }, `${d}d`));
  svg.append(el('line', { x1: L, x2: W - R, y1: y(0.9), y2: y(0.9), stroke: '#888', 'stroke-dasharray': '4 4' }));
  svg.append(el('path', { d: path(f.doNothing), fill: 'none', stroke: '#e8590c', 'stroke-width': 3 }), el('path', { d: path(f.follow), fill: 'none', stroke: '#3b5bdb', 'stroke-width': 3 }));
  return svg;
}
function loadDemoHistory() {
  const ch = activeChapter(); if (!ch) return;
  if (!confirm('Load SIMULATED review history for the current chapter? It replaces this chapter’s progress and is labelled as demo data.')) return;
  const cards = simulateHistory(ch.questions, Date.now() + data.clockOffsetDays * DAY, { days: 14, trueK: 0.6 });
  Object.assign(data.cards, cards); data.demo = true; store.save(); S.session = null; render();
}
function doExport() {
  const blob = new Blob([store.exportJSON()], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'chaptercoach-progress.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function doImport(e) {
  const input = e.target; const f = input.files?.[0]; if (!f) return;
  try {
    const { next, report } = store.parseImport(await f.text()); // validates without touching current data
    const msg = `Import ${report.chaptersOut} chapter(s) with ${report.questionsOut} valid question(s)? ${report.chaptersIn - report.chaptersOut} chapter(s) and ${report.questionsIn - report.questionsOut} question(s) rejected or omitted.\n\nThis REPLACES the ${data.chapters.length} chapter(s) currently saved in this browser. Imported questions are not re-verified.`;
    if (!confirm(msg)) return;
    store.applyImport(next); S.session = null; render();
  } catch (err) { alert('Nothing was imported: ' + String(err?.message ?? err).slice(0, 160)); }
  finally { input.value = ''; }
}

// ---- answer-check lab: old lexical marker vs new MiniLM + NLI ----
const LAB = [
  { ref: 'Photosynthesis is the process by which green plants make their own food using light energy.', label: 'Photosynthesis', cases: [
    ['A correct paraphrase', 'Plants produce their own food from sunlight, and that is called photosynthesis.'],
    ['A contradiction (old marker approves it)', 'Photosynthesis is not the process by which green plants make their own food using light energy.'],
    ['A confident wrong claim', 'Photosynthesis is the process by which animals digest their food using heat.']] },
  { ref: 'The acceleration is directly proportional to the net force and inversely proportional to the mass.', label: 'Newton’s second law', cases: [
    ['A correct paraphrase', 'Push harder and it speeds up more, but a heavier object speeds up less.'],
    ['Swapped roles (old marker approves it)', 'The acceleration is inversely proportional to the net force and directly proportional to the mass.']] },
];
S.lab = { i: 0, text: LAB[0].cases[0][1], result: null, busy: false };
async function runLab() {
  const L = S.lab; if (L.busy) return; L.busy = true; L.result = null; L.error = ''; render();
  const controller = new AbortController(); L.controller = controller;
  try {
    const ref = LAB[L.i].ref, text = L.text;
    const { embedder, nli } = await ensureAssessors(controller.signal);
    const q = { answer: ref, focus: '', requiredKeys: [] };
    const lex = await legacyExplain(q, text, null), lexE = embedder ? await withTimeout(legacyExplain(q, text, embedder), 20000, 'Baseline similarity', controller.signal) : null;
    const neu = await assessAnswer({ answer: text, reference: ref }, { embedder, nli, signal: controller.signal });
    if (controller.signal.aborted) throw new Error('Check cancelled; model transfers may continue in the background');
    L.result = { lex, lexE, neu };
  } catch (e) { L.error = `The check could not run (${String(e?.message ?? e).slice(0, 100)}). Try again.`; }
  finally { L.busy = false; L.controller = null; setStatus(''); render(); }
}
// red only when the old marker accepted something the new check says is NOT supported; green when both agree
const oldChip = (old, verdict) => (old === 'correct' ? (verdict === 'supported' ? 'ok' : verdict === 'needs-check' ? 'warn' : 'bad') : '');
const legacyWord = (r) => ({ correct: 'ACCEPTED as correct', partial: 'partial (not accepted)', wrong: 'rejected' }[r] ?? r);
const newWord = (v) => ({ supported: 'Supported by the source', contradicted: 'Contradicts the source', incomplete: 'Does not address the source', 'needs-check': 'Needs checking (not sure)' }[v]);
function viewLab() {
  const L = S.lab, ex = LAB[L.i], r = L.result;
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, 'Answer-check lab: old word-overlap marker vs on-device neural check'),
      h('p', { class: 'muted small' }, 'The old marker counted shared key words (optionally plus MiniLM similarity). The new check asks a small NLI model whether the source sentence supports or contradicts your answer, and says “needs checking” when it is unsure. Models: MiniLM + ' + NLI_MODEL + ' (~110 MB, first use only).'),
      h('label', {}, 'Source sentence'), h('select', { 'aria-label': 'Source sentence', disabled: L.busy, onchange: (e) => { L.i = +e.target.value; L.text = LAB[L.i].cases[0][1]; L.result = null; render(); } }, LAB.map((x, i) => h('option', { value: i, selected: i === L.i }, x.label))),
      h('blockquote', { class: 'src' }, ex.ref),
      h('div', { class: 'row' }, ex.cases.map(([name, t]) => h('button', { disabled: L.busy, onclick: () => { L.text = t; L.result = null; render(); } }, name))),
      h('label', { for: 'labtext' }, 'A student’s answer (edit it or write your own)'),
      h('textarea', { id: 'labtext', maxlength: 600, disabled: L.busy, style: 'min-height:70px', oninput: (e) => { L.text = e.target.value; } }, L.text),
      h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'primary', disabled: L.busy, onclick: runLab }, L.busy ? 'Checking…' : 'Compare both checkers'), L.busy ? h('button', { onclick: () => L.controller?.abort() }, 'Cancel check') : null),
      h('div', { id: 'status', class: 'status', role: 'status', 'aria-live': 'polite', hidden: !S.status }, S.status, S.progress != null ? h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(S.progress * 100)}%` })) : null)),
    L.error ? h('div', { class: 'status', role: 'alert' }, L.error) : null,
    r ? h('div', { class: 'grid2' },
      h('div', { class: 'card' }, h('h3', {}, 'Old: word overlap'), h('p', {}, h('span', { class: `chip ${oldChip(r.lex.result, r.neu.verdict)}` }, 'no model: ' + legacyWord(r.lex.result))), r.lexE ? h('p', {}, h('span', { class: `chip ${oldChip(r.lexE.result, r.neu.verdict)}` }, '+ MiniLM similarity: ' + legacyWord(r.lexE.result))) : null),
      h('div', { class: 'card' }, h('h3', {}, 'New: MiniLM + NLI'), h('p', {}, h('span', { class: `chip ${r.neu.verdict === 'supported' ? 'ok' : r.neu.verdict === 'needs-check' ? 'warn' : 'bad'}` }, newWord(r.neu.verdict))),
        h('p', { class: 'small muted' }, r.neu.nli ? `entailment ${r.neu.nli.entailment.toFixed(2)} · contradiction ${r.neu.nli.contradiction.toFixed(2)} · neutral ${r.neu.nli.neutral.toFixed(2)} · similarity ${r.neu.cos?.toFixed(2) ?? '–'} · ${r.neu.ms} ms${r.neu.negationMismatch ? ' · negation differs' : ''}` : `NLI model unavailable (${r.neu.mode}); free-text answers are self-checked.`))) : null,
    h('p', { class: 'small muted' }, 'A red chip on the old side means the old marker accepted something the new check does not support; amber means the new check is unsure; green means both agree. This lab shows examples; the numbers that matter are the held-out benchmark on the Trust tab.'));
}

// ---- trust tab ----
function viewTrust() {
  const ch = activeChapter();
  const c = EVAL.controls;
  const rows = EVAL.chapters.map((x) => { const m = x.modes.embeddings ?? x.modes.lexical; return h('tr', {}, h('td', {}, x.title), h('td', {}, m.candidates), h('td', {}, m.grounded), h('td', {}, `${m.groundedPct}%`), h('td', {}, m.shown)); });
  const ctl = (label, k, what) => h('tr', {}, h('td', {}, label), h('td', { class: 'small muted' }, what), h('td', {}, `${c[k].ok}/${c[k].n}`), h('td', {}, `${c[k].pct}%`));
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, 'Current local evidence — Round 4'),
      h('p', {}, `${ROUND4.cases} developer-authored diagnostic cases: ${ROUND4.groups.unsafe.correct}/${ROUND4.groups.unsafe.cases} unsafe answers approved; ${ROUND4.groups.unsafe.abstained}/${ROUND4.groups.unsafe.cases} required self-check. Valid full paraphrases/corrections: ${ROUND4.groups.valid.correct}/${ROUND4.groups.valid.cases} accepted, ${ROUND4.groups.valid.abstained} self-checks, ${ROUND4.groups.valid.rejected} falsely rejected. The targeted concise answer was accepted (${ROUND4.groups['valid-concise'].correct}/${ROUND4.groups['valid-concise'].cases}).`),
      h('p', {}, `Unchanged 72-case source-consistency set: ${EVAL4.sourceConsistency.systems[2].falseAcceptContradiction} contradictions approved; ${EVAL4.sourceConsistency.systems[2].paraphraseAcceptance} paraphrases accepted; ${EVAL4.sourceConsistency.systems[2].abstention} self-checks. The extra safety rules increased abstention; the historical table below is preserved.`),
      h('p', {}, `Unchanged 56-case challenge: ${EVAL4.challenge.systems[3].falseAcceptAllNonComplete} non-complete approved; ${EVAL4.challenge.systems[3].completeAccepted} complete accepted; ${EVAL4.challenge.systems[3].abstained} self-checks.`),
      h('p', { class: 'small muted' }, `Measured ${ROUND4.generatedAt.slice(0, 10)}, cached real models in Node. Small self-authored sets, not independent validation. One valid CO2/H2O paraphrase was falsely rejected. Scientific guards are bounded; this remains a fallible source-support assistant. No student trial or physical-device timing has been measured.`)),
    h('div', { class: 'card' }, h('h2', {}, 'Historical: NLI versus word overlap (held-out benchmark)'),
      h('p', { class: 'small muted' }, `${ASSESS.n} labelled student answers (${ASSESS.balance.correct} correct paraphrases, ${ASSESS.balance.contradiction} contradictions, ${ASSESS.balance.wrong} wrong/off-topic) on 4 passages that are not in the sample chapters. The benchmark file was frozen in git before any threshold tuning (thresholds were tuned on a separate 36-case dev set). One run, ${ASSESS.runtime}; ${ASSESS.generatedAt.slice(0, 10)}. Small and written by us: wide confidence intervals, not a guarantee.`),
      h('table', {}, h('thead', {}, h('tr', {}, ['Checker', 'Contradictions wrongly accepted', 'Wrong answers accepted', 'Paraphrases accepted', 'Abstained (“needs checking”)'].map((x) => h('th', {}, x)))),
        h('tbody', {}, ASSESS.systems.map((x) => h('tr', {}, h('td', {}, x.system), h('td', {}, x.falseAcceptContradiction), h('td', {}, x.falseAcceptWrong), h('td', {}, x.paraphraseAcceptance), h('td', {}, x.abstention))))),
      h('p', { class: 'small' }, `Source-consistency timing in Node/WASM: median ${ASSESS.latencyMs.median} ms, p95 ${ASSESS.latencyMs.p95} ms (not browser startup or phone timing; first use downloads ~110 MB). Historical abstention on correct paraphrases: ${ASSESS.systems[2].abstentionOnParaphrases}. This one-way benchmark does not measure question completeness. Practice adds a reverse check that your answer supports the required source meaning; uncertainty requires your explicit recall rating.`)),
    h('div', { class: 'card' }, h('h2', {}, 'Earlier reciprocal check: separate diagnostic cases'),
      h('p', { class: 'small muted' }, `${COMPLETENESS.cases} developer-authored regression cases, ${COMPLETENESS.generatedAt.slice(0, 10)}, cached real models in Node. No independent student labels or learning outcomes. Earlier check accepted ${COMPLETENESS.reciprocalCompleteness.incomplete.supported}/${COMPLETENESS.reciprocalCompleteness.incomplete.cases} incomplete fragments, ${COMPLETENESS.reciprocalCompleteness.complete.supported}/${COMPLETENESS.reciprocalCompleteness.complete.cases} full paraphrases and ${COMPLETENESS.reciprocalCompleteness['complete-concise'].supported}/${COMPLETENESS.reciprocalCompleteness['complete-concise'].cases} valid concise answers. All other cases required self-check. Answers can paraphrase the focus; copying a focus word is insufficient. These saved results precede Round 4. New supported definition prompts ask for the core source clause; other references can still require full source meaning and abstain on valid concise answers.`)),
    h('div', { class: 'card' }, h('h2', {}, 'Historical Round 2: incomplete, mixed or over-long answers (separate challenge set)'),
      h('p', { class: 'small muted' }, `${CHALLENGE.n} extra cases written after an independent review found failures: ${CHALLENGE.balance.complete} complete answers, ${CHALLENGE.balance.incomplete} true-but-incomplete fragments, ${CHALLENGE.balance.mixed} true-start/false-ending answers, ${CHALLENGE.balance.contradiction} contradictions, ${CHALLENGE.balance.truncation} very long answers with a false ending. The set was frozen before the fixes and never used for tuning; the question's asked-about concept is supplied. It is separate from, and does not change, the held-out table above. Small, self-written, and the incomplete fragments are easy; treat as a regression suite, not proof.`),
      h('p', { class: 'small' }, 'These saved results describe the previous literal-focus gate. The earlier reciprocal check (before Round 4) re-ran this unchanged set: 0/40 non-complete answers accepted, 15/16 complete accepted, 25/56 self-checks. The historical output is preserved; these are small self-authored tests, not proof of reliable grading.'),
      h('table', {}, h('thead', {}, h('tr', {}, ['Historical checker', 'Non-complete answers wrongly accepted', 'Complete answers accepted', 'Abstained'].map((x) => h('th', {}, x)))),
        h('tbody', {}, CHALLENGE.systems.map((x) => h('tr', {}, h('td', {}, x.system), h('td', {}, x.falseAcceptAllNonComplete), h('td', {}, x.completeAccepted), h('td', {}, x.abstained)))))),
    h('div', { class: 'card' }, h('h2', {}, 'How every question is checked'),
      h('p', {}, 'Whatever engine writes a question, the same span/overlap verifier decides whether it is shown. A question is kept only if all of these hold:'),
      h('ol', {}, h('li', {}, 'its cited source span really exists in the chapter text (offsets and text match);'), h('li', {}, 'the correct answer is found in that span (≥ 80% of its words);'), h('li', {}, 'the question stem is about that span (word overlap ≥ 40%, 30% for LLM-written questions, or embedding similarity ≥ 0.55);'), h('li', {}, 'for multiple choice: no wrong option is also stated in the span, and options are distinct;'), h('li', {}, 'a stem containing “not / never / no” is rejected unless the source sentence is also negated.')),
      h('p', { class: 'small muted' }, 'This check confirms that a question points at a real sentence that contains its answer and shares its wording. It does NOT prove the question’s meaning agrees with the sentence, and it does not prove the sentence is true. Meaning is checked only when you write an explanation (NLI, above).'),
      S.lastStats && ch ? h('p', {}, h('b', {}, 'Your current chapter: '), `${S.lastStats.grounded} of ${S.lastStats.candidates} candidates passed the span/overlap check (${S.lastStats.dropped} dropped), ${S.lastStats.shown} shown${S.lastStats.llm ? ` (LLM: ${S.lastStats.llm.shown} shown, ${S.lastStats.llm.accepted}/${S.lastStats.llm.candidates} accepted; rules: ${S.lastStats.rules?.shown ?? 0} shown)` : ''}. Engine: ${engineLabel(ch.engine)}.`) : null),
    h('div', { class: 'card' }, h('h2', {}, 'Span/overlap check on the bundled sample chapters'),
      h('p', { class: 'small muted' }, `Generated ${EVAL.generatedAt.slice(0, 10)} with ${EVAL.embedModel ?? 'lexical matching only'} by scripts/eval.mjs (rerun it to reproduce). Candidates are generated before the verifier drops any; the app then shows the top ${S.opts.count}.`),
      h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'Candidates', 'Grounded', '% grounded', 'Shown'].map((x) => h('th', {}, x)))), h('tbody', {}, rows)),
      h('h3', {}, 'Does the verifier catch bad questions? (negative controls)'),
      h('p', { class: 'small muted' }, `We corrupted the ${EVAL.totalQuestionsChecked} questions above in five ways and checked the verifier rejects them. These are synthetic corruptions (a sanity test), and the lexical-only verifier passes them too, so they say nothing about neural benefit.`),
      h('table', {}, h('thead', {}, h('tr', {}, ['Corruption', 'What we did', 'Rejected', '%'].map((x) => h('th', {}, x)))), h('tbody', {},
        ctl('Wrong source span', 'wrongSpan', 'pointed the question at a different sentence'), ctl('Fabricated answer', 'fabricatedAnswer', 'answer swapped for a term from another chapter'), ctl('Plausible wrong answer', 'plausibleWrongAnswer', 'answer swapped for a real term from the same chapter that the source lacks'),
        ctl('Off-topic stem', 'offTopicStem', 'question text taken from a different chapter'), ctl('Forged span', 'forgedSpan', 'edited the quoted source text'))),
      h('p', { class: 'small' }, `Clean questions accepted: ${c.untouchedAccepted.ok}/${c.untouchedAccepted.n}.`),
      h('ul', { class: 'small muted' }, EVAL.notes.map((n) => h('li', {}, n)))),
    h('div', { class: 'card' }, h('h2', {}, 'Models and privacy'),
      h('ul', {}, h('li', {}, h('b', {}, 'On-device LLM (optional): '), 'WebLLM + Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct (4-bit), running on your GPU via WebGPU. Model weights are downloaded from Hugging Face the first time and cached by your browser.'),
        h('li', {}, h('b', {}, 'Embeddings: '), `${EMBED_MODEL} via transformers.js (ONNX, WASM, 8-bit): distractor choice, similarity to the source, and retrieval of the closest corrective sentence.`), h('li', {}, h('b', {}, 'Answer checking (NLI): '), `${NLI_MODEL} (Apache-2.0 base model, ~87 MB 8-bit, WASM): does the source sentence support or contradict your explanation?`), h('li', {}, h('b', {}, 'OCR: '), 'tesseract.js (WASM) with English language data fetched once from a CDN.'),
        h('li', {}, h('b', {}, 'Spaced repetition: '), 'SM-2 (Wozniak, 1987). ', h('b', {}, 'Forecast: '), 'one-parameter forgetting-curve fit to your own answers.'),
        h('li', {}, h('b', {}, 'Privacy: '), 'your chapter text, photos and answers never leave your device — there is no server and no analytics. Only model/OCR files are downloaded. Progress is in localStorage.')),
      h('h3', {}, 'Known limits'),
      h('ul', { class: 'small' }, h('li', {}, 'The rules engine writes cloze-style questions from definitional sentences; it will not write deep reasoning questions.'), h('li', {}, 'Distractors can occasionally also be defensible answers (e.g. “salt” vs “sodium chloride”). Use “Peek at source” if unsure.'),
        h('li', {}, 'The on-device LLM path is experimental: in our test on a WebGPU laptop, Llama-3.2-1B and Qwen2.5-1.5B returned parseable JSON but their questions often had repeated or unsupported options, so the verifier dropped most of them (e.g. 0 of 5 for Qwen on the photosynthesis sample) and the rules engine filled the set. It needs a WebGPU browser (recent desktop Chrome/Edge, some Android) and a ~1 GB download; small models make mistakes, which is exactly why every question is verified against its source.'), h('li', {}, 'English text only.'))));
}

// keyboard: 1-4 choose, Enter = Good/Next
document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.repeat || S.tab !== 'practice' || !S.session || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(document.activeElement?.tagName)) return;
  const se = S.session; const ch = activeChapter(); if (!ch || se.i >= se.queue.length) return;
  const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  if (se.checking) return;
  if (!se.answered && q.type === 'mcq' && /^[1-4]$/.test(e.key) && q.options[+e.key - 1] != null) { e.preventDefault(); submitAnswer(+e.key - 1); }
  else if (se.answered && e.key === 'Enter' && se.answered.result !== 'check') { e.preventDefault(); commit('good'); } // 'check' needs an explicit self-rating
});

render();
