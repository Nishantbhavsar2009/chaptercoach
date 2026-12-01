import './style.css';
import { SAMPLES } from './data/samples.js';
import { generateQuestions, analyzePassage } from './lib/generator.js';
import { markAnswer } from './lib/marking.js';
import { newCard, review, isDue, isNew, qualityFrom, DAY, dayIndex } from './lib/sm2.js';
import { fitK, forecast, recall } from './lib/forecast.js';
import * as store from './lib/store.js';
import { loadEmbedder, EMBED_MODEL } from './lib/embed.js';
import { LLM_MODELS, webgpuAvailable, loadLLM, generateWithLLM } from './lib/llm.js';
import { ocrImage } from './lib/ocr.js';
import { simulateHistory } from './lib/demo.js';
import { hashString, normalizePassage } from './lib/text.js';
import EVAL from './data/eval-results.json';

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
  return el;
}
const $app = document.getElementById('app');

// ---------- state ----------
const S = {
  tab: 'chapter',
  draft: { title: '', text: '' },
  opts: { count: 10, engine: 'standard', model: 0, useEmbeddings: true },
  gpu: { checked: false, ok: false, reason: '' },
  embedder: null, embedderState: 'idle',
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
async function ensureEmbedder() {
  if (S.embedder) return S.embedder;
  if (S.embedderState === 'failed') return null;
  S.embedderState = 'loading';
  try {
    S.embedder = await loadEmbedder({ onProgress: (p) => { if (p.status === 'progress' && p.total) setStatus(`Downloading embedding model (${Math.round(p.loaded / 1e6)} / ${Math.round(p.total / 1e6)} MB, one-time)…`, p.loaded / p.total); } });
    S.embedderState = 'ready';
  } catch (e) {
    S.embedderState = 'failed';
    setStatus('Embedding model could not be downloaded (offline?). Using lexical matching instead — everything still works.');
  }
  return S.embedder;
}

async function runGeneration({ title, text, sample = null }) {
  if (S.busy) return;
  const clean = normalizePassage(text);
  if (clean.length < 200) { setStatus('Please give me at least a paragraph (200+ characters) to work with.'); return; }
  if (clean.length > store.LIMITS.textChars) { setStatus(`That is long — please use one chapter section at a time (max ${store.LIMITS.textChars.toLocaleString()} characters).`); return; }
  S.busy = true; render();
  try {
    const embedder = S.opts.useEmbeddings || S.opts.engine === 'llm' ? await ensureEmbedder() : null;
    const id = sample ? sample.id : 'c' + hashString(clean).toString(36);
    let result = null, notice = '';
    if (S.opts.engine === 'llm') {
      try {
        setStatus('Loading the on-device language model (first time downloads ~0.7–1 GB, then it is cached)…', 0);
        const model = LLM_MODELS[S.opts.model];
        const engine = await loadLLM(model, { onProgress: (p) => setStatus(`Model: ${p.text?.slice(0, 90) ?? 'loading'}`, p.progress ?? null) });
        result = await generateWithLLM(clean, { engine, count: S.opts.count, chapterId: id, embedder, onStatus: setStatus, modelLabel: model.id.split('-MLC')[0] });
        if (result.questions.length < Math.min(4, S.opts.count)) { notice = 'The small on-device model produced few verifiable questions; topped up with the rules engine. '; }
        if (result.questions.length < S.opts.count) {
          const top = await generateQuestions(clean, { count: S.opts.count, embedder, chapterId: id, onStatus: setStatus });
          const used = new Set(result.questions.map((q) => q.evidence.sentenceIdx));
          const extra = top.questions.filter((q) => !used.has(q.evidence.sentenceIdx)).slice(0, S.opts.count - result.questions.length);
          if (extra.length) { result.questions = [...result.questions, ...extra].sort((a, b) => a.evidence.start - b.evidence.start); result.engine += ' + rules top-up'; }
          result.stats.shown = result.questions.length;
        }
      } catch (e) {
        notice = `On-device LLM unavailable (${String(e?.message ?? e).slice(0, 120)}). Used the rules engine instead. `;
        result = null;
      }
    }
    if (!result) result = await generateQuestions(clean, { count: S.opts.count, embedder, chapterId: id, onStatus: setStatus });
    if (!result.questions.length) { setStatus('I could not find enough factual sentences to build verified questions. Try a longer or more explanatory passage.'); return; }
    const chapter = { id, title: title || sample?.title || 'Pasted chapter', text: result.analysis.text, createdAt: Date.now(), engine: result.engine, questions: result.questions, stats: { ...result.stats, dropReasons: undefined }, sample: !!sample };
    store.addChapter(chapter);
    S.lastStats = result.stats;
    S.flash = `${notice}${result.stats.shown} questions · ${result.stats.grounded}/${result.stats.candidates} candidates passed the grounding check${result.stats.dropped ? ` (${result.stats.dropped} dropped)` : ''} · engine: ${engineLabel(result.engine)}`;
    S.status = ''; S.progress = null;
    startSession(id);
    S.tab = 'practice';
  } catch (e) {
    setStatus('Something went wrong: ' + String(e?.message ?? e).slice(0, 160));
  } finally { S.busy = false; render(); }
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

async function submitAnswer(response) {
  const se = S.session; if (!se || se.answered) return;
  const ch = chapterById(se.chapterId); const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  const embedder = S.embedder; // only use if already loaded
  const m = await markAnswer(q, response, embedder);
  se.answered = { ...m, response };
  render();
}
function commit(rating) {
  const se = S.session; const ch = chapterById(se.chapterId); const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  let quality = qualityFrom(se.answered.result, rating);
  if (se.peeked) quality = Math.min(quality, se.answered.result === 'wrong' ? 1 : 3);
  const t = store.now();
  const before = data.cards[q.id] ?? newCard(q.id);
  const after = review(before, quality, t);
  data.cards[q.id] = after; store.save();
  se.results.push({ id: q.id, result: se.answered.result, interval: after.interval, peeked: se.peeked });
  se.i += 1; se.answered = null; se.peeked = false; se.input = '';
  render(); document.getElementById('qtop')?.focus();
}

// ---------- rendering ----------
function render() {
  const active = document.activeElement?.id;
  const keepScroll = window.scrollY;
  $app.replaceChildren(h('div', { class: 'wrap' }, header(), tabs(), S.tab === 'chapter' ? viewChapter() : S.tab === 'practice' ? viewPractice() : S.tab === 'progress' ? viewProgress() : viewTrust(), footer()));
  if (active && document.getElementById(active)) document.getElementById(active).focus({ preventScroll: true });
  window.scrollTo(0, keepScroll);
  if (S.tab === 'practice') scrollSource();
}

function header() {
  return h('header', { class: 'top' },
    h('div', { class: 'logo' }, h('i', {}, '✓'), 'ChapterCoach'),
    h('div', { class: 'tag' }, 'Turn any chapter into practice questions where every question shows its source sentence — then let spaced repetition decide what to revise. Runs on your device: no account, no API key.'));
}
function dueCount() { const t = store.now(); return data.chapters.reduce((n, c) => n + c.questions.filter((q) => isDue(data.cards[q.id], t) && !isNew(data.cards[q.id])).length, 0); }
function tabs() {
  const defs = [['chapter', '1 · Chapter'], ['practice', '2 · Practice'], ['progress', '3 · Progress & forecast'], ['trust', 'Trust & method']];
  const due = dueCount();
  return h('nav', { class: 'tabs', role: 'tablist' }, defs.map(([k, label]) => h('button', {
    role: 'tab', 'aria-selected': S.tab === k ? 'true' : 'false', onclick: () => { S.tab = k; if (k === 'practice' && (!S.session || S.session.i >= S.session.queue.length) && activeChapter()) startSession(data.activeChapter); render(); },
  }, label, k === 'progress' && due ? h('span', { class: 'badge', title: 'cards due for review' }, due) : null)));
}
function footer() {
  return h('footer', {}, 'Built with Claude Code and Codex; the team reviewed, directed and tested all code. · Progress is stored only in this browser (localStorage). · Sample chapters are original text written for this project (CC0).');
}

// ---- chapter tab ----
function viewChapter() {
  const gpuMsg = !S.gpu.checked ? 'Checking WebGPU…' : S.gpu.ok ? 'WebGPU detected — the on-device LLM can run on this device.' : `On-device LLM unavailable: ${S.gpu.reason} The always-on engine below works everywhere.`;
  const fileInput = h('input', { type: 'file', accept: 'image/*', id: 'photo', class: 'sr', onchange: onPhoto });
  const ta = h('textarea', { id: 'text', placeholder: 'Paste a textbook section here (200–30,000 characters), or pick a sample above, or photograph a page.', oninput: (e) => { S.draft.text = e.target.value; } }, S.draft.text);
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, 'Try a sample chapter (one click)'),
      h('p', { class: 'muted small' }, 'Original explanatory texts written for this project — not copied from any textbook.'),
      h('div', { class: 'samples' }, SAMPLES.map((s) => h('button', { class: 'sample', disabled: S.busy, onclick: () => { S.draft = { title: s.title, text: s.text }; runGeneration({ title: s.title, text: s.text, sample: s }); } }, h('b', {}, s.title), h('span', {}, `${s.text.split(/\s+/).length} words`))))),
    h('div', { class: 'card' }, h('h2', {}, 'Or use your own chapter'),
      h('label', { for: 'title' }, 'Title (optional)'), h('input', { type: 'text', id: 'title', maxlength: 100, value: S.draft.title, oninput: (e) => { S.draft.title = e.target.value; } }),
      h('label', { for: 'text' }, 'Chapter text'), ta,
      h('div', { class: 'row', style: 'margin-top:10px' },
        fileInput, h('button', { onclick: () => fileInput.click(), disabled: S.busy }, '📷 Photograph / upload a page (OCR)'),
        h('span', { class: 'muted small' }, 'Text is read on your device with tesseract.js. Check the text before generating — OCR can make mistakes.'))),
    h('div', { class: 'card' }, h('h2', {}, 'Engine'),
      h('label', {}, h('input', { type: 'radio', name: 'eng', checked: S.opts.engine === 'standard', onchange: () => { S.opts.engine = 'standard'; render(); } }), ' Fast & always works — sentence selection + key terms + neural embeddings (MiniLM, ~23 MB)'),
      h('label', {}, h('input', { type: 'radio', name: 'eng', checked: S.opts.engine === 'llm', disabled: S.gpu.checked && !S.gpu.ok, onchange: () => { S.opts.engine = 'llm'; render(); } }), ' EXPERIMENTAL: on-device language model (WebGPU, one-time download ~0.7–1 GB). 1–1.5B models are weak: most of their questions are dropped by the verifier and the rules engine tops up.'),
      h('p', { class: 'muted small' }, gpuMsg),
      S.opts.engine === 'llm' ? h('select', { 'aria-label': 'Model', onchange: (e) => { S.opts.model = +e.target.value; } }, LLM_MODELS.map((m, i) => h('option', { value: i, selected: i === S.opts.model }, m.label))) : null,
      S.opts.engine === 'standard' ? h('label', {}, h('input', { type: 'checkbox', checked: S.opts.useEmbeddings, onchange: (e) => { S.opts.useEmbeddings = e.target.checked; } }), ' Use neural embeddings for distractors, grounding and marking (falls back to lexical matching if the download fails)') : null,
      h('div', { class: 'row', style: 'margin-top:8px' },
        h('label', { for: 'count', style: 'margin:0' }, 'Questions'),
        h('select', { id: 'count', style: 'width:auto', onchange: (e) => { S.opts.count = +e.target.value; } }, [6, 10, 15].map((n) => h('option', { value: n, selected: n === S.opts.count }, n))),
        h('button', { class: 'primary', disabled: S.busy, onclick: () => runGeneration({ title: S.draft.title, text: S.draft.text }) }, S.busy ? 'Working…' : 'Generate verified questions')),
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
        h('span', { class: 'chip ok', title: 'The grounding verifier found the answer in the cited source sentence' }, 'source verified ✓')),
      h('div', { class: 'prompt' }, promptNodes(q)),
      answerArea(q, ans),
      ans ? feedback(q, ans) : h('div', { class: 'row' }, h('button', { onclick: () => { se.peeked = true; render(); }, disabled: se.peeked, title: 'Showing the source counts as a hint: this card is scheduled sooner' }, se.peeked ? 'Source shown (counts as a hint)' : '👁 Peek at source (hint)'))));
  return h('div', { class: 'grid2' }, left, chapterPane(ch, q, reveal));
}
function promptNodes(q) {
  const parts = q.prompt.split('_____');
  return parts.flatMap((p, i) => (i < parts.length - 1 ? [p, h('span', { class: 'blank', 'aria-label': 'blank' }, ' ')] : [p]));
}
function answerArea(q, ans) {
  const se = S.session;
  if (q.type === 'mcq') {
    return h('div', { class: 'opts', role: 'group', 'aria-label': 'Options' }, q.options.map((o, i) => h('button', {
      class: 'opt' + (ans ? (i === q.answerIndex ? ' right' : i === ans.response ? ' wrong' : '') : ''), disabled: !!ans, onclick: () => submitAnswer(i),
    }, h('kbd', {}, i + 1), o)));
  }
  const input = q.type === 'fill' ? h('input', { type: 'text', id: 'resp', autocomplete: 'off', value: se.input, 'aria-label': 'Your answer', disabled: !!ans, oninput: (e) => { se.input = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !ans) submitAnswer(se.input); } })
    : h('textarea', { id: 'resp', 'aria-label': 'Your answer', style: 'min-height:90px', disabled: !!ans, oninput: (e) => { se.input = e.target.value; } }, se.input);
  return h('div', {}, input, q.hint ? h('p', { class: 'muted small' }, `Hint: ${q.hint}`) : null, ans ? null : h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'primary', onclick: () => submitAnswer(se.input) }, 'Check answer')));
}
function feedback(q, ans) {
  const se = S.session;
  const label = { correct: 'Correct ✓', partial: 'Partly right', wrong: 'Not quite' }[ans.result];
  const g = q.grounding;
  return h('div', {},
    h('div', { class: `fb ${ans.result}`, role: 'status' }, label, ans.note ? h('span', { class: 'n' }, ans.note) : null),
    h('h3', {}, 'Source sentence'), h('blockquote', { class: 'src' }, q.evidence.text),
    g ? h('p', { class: 'muted small' }, `Grounding check: answer coverage in source ${pct(g.answerCoverage)} · stem/source word overlap ${pct(g.overlap)}${g.cos != null ? ` · embedding similarity ${g.cos}` : ''}`) : null,
    q.type !== 'mcq' && ans.result !== 'correct' ? h('p', {}, h('b', {}, 'Model answer: '), q.type === 'explain' ? q.evidence.text : q.answer) : null,
    h('h3', {}, ans.result === 'wrong' ? 'Scheduled for tomorrow' : 'How did that feel?'),
    h('div', { class: 'row' }, ans.result === 'wrong' ? h('button', { class: 'primary', id: 'next', onclick: () => commit('good') }, 'Next →') : [
      h('button', { onclick: () => commit('hard') }, 'Hard'), h('button', { class: 'primary', id: 'next', onclick: () => commit('good') }, 'Good'), h('button', { onclick: () => commit('easy') }, 'Easy')]));
}
function viewDone(ch, se) {
  const t = store.now();
  const right = se.results.filter((r) => r.result === 'correct').length;
  const nextDue = ch.questions.filter((q) => data.cards[q.id]).map((q) => data.cards[q.id].due).filter((d) => d > dayIndex(t)).sort((a, b) => a - b)[0];
  const stillDue = ch.questions.filter((q) => isDue(data.cards[q.id], t)).length;
  return h('div', { class: 'card' },
    h('h2', {}, se.results.length ? 'Session complete' : 'Nothing due right now'),
    se.results.length ? h('p', {}, `You answered ${right} of ${se.results.length} correctly. Each answer updated its SM-2 schedule:`) : h('p', {}, `All questions in “${ch.title}” are scheduled for later${nextDue != null ? ` — next review in ${nextDue - dayIndex(t)} day(s)` : ''}.`),
    se.results.length ? h('ul', { class: 'qlist' }, se.results.map((r) => { const q = ch.questions.find((x) => x.id === r.id); return h('li', {}, h('span', { class: `chip ${r.result === 'correct' ? 'ok' : r.result === 'partial' ? 'warn' : 'bad'}` }, r.result), `${q.prompt.slice(0, 80).replace('_____', '___')}… → next review in ${r.interval} day${r.interval === 1 ? '' : 's'}`); })) : null,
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
      h('p', { class: 'small muted' }, 'Everything lives in this browser’s localStorage. Nothing is uploaded.'),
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
  const f = e.target.files?.[0]; if (!f) return;
  try { const next = store.importJSON(await f.text()); Object.assign(data, next); S.session = null; render(); } catch (err) { alert('Could not import: ' + String(err?.message ?? err).slice(0, 100)); }
}

// ---- trust tab ----
function viewTrust() {
  const ch = activeChapter();
  const c = EVAL.controls;
  const rows = EVAL.chapters.map((x) => { const m = x.modes.embeddings ?? x.modes.lexical; return h('tr', {}, h('td', {}, x.title), h('td', {}, m.candidates), h('td', {}, m.grounded), h('td', {}, `${m.groundedPct}%`), h('td', {}, m.shown)); });
  const ctl = (label, k, what) => h('tr', {}, h('td', {}, label), h('td', { class: 'small muted' }, what), h('td', {}, `${c[k].ok}/${c[k].n}`), h('td', {}, `${c[k].pct}%`));
  return h('div', {},
    h('div', { class: 'card' }, h('h2', {}, 'How every question is checked'),
      h('p', {}, 'Whatever engine writes a question — the rules engine or the on-device LLM — the same verifier then decides whether it is shown. A question is kept only if all of these hold:'),
      h('ol', {}, h('li', {}, 'its cited source span really exists in the chapter text (offsets and text match);'), h('li', {}, 'the correct answer is found in that span (≥ 80% of its words);'), h('li', {}, 'the question stem is about that span (word overlap ≥ 40%, or embedding similarity ≥ 0.55);'), h('li', {}, 'for multiple choice: no wrong option is also stated in the span, and options are distinct.')),
      h('p', { class: 'small muted' }, 'Grounded means “answerable from, and consistent with, the cited sentence”. It does not prove the sentence itself is correct — always check your textbook for anything surprising.'),
      S.lastStats && ch ? h('p', {}, h('b', {}, 'Your current chapter: '), `${S.lastStats.grounded} of ${S.lastStats.candidates} candidate questions passed (${S.lastStats.dropped} dropped), ${S.lastStats.shown} shown. Engine: ${engineLabel(ch.engine)}.`) : null),
    h('div', { class: 'card' }, h('h2', {}, 'Measured on the bundled sample chapters'),
      h('p', { class: 'small muted' }, `Generated ${EVAL.generatedAt.slice(0, 10)} with ${EVAL.embedModel ?? 'lexical matching only'} by scripts/eval.mjs (rerun it to reproduce). Candidates are generated before the verifier drops any; the app then shows the top ${S.opts.count}.`),
      h('table', {}, h('thead', {}, h('tr', {}, ['Chapter', 'Candidates', 'Grounded', '% grounded', 'Shown'].map((x) => h('th', {}, x)))), h('tbody', {}, rows)),
      h('h3', {}, 'Does the verifier catch bad questions? (negative controls)'),
      h('p', { class: 'small muted' }, `We corrupted the ${EVAL.totalQuestionsChecked} questions above in five ways and checked the verifier rejects them. These are synthetic corruptions, a sanity test of the checker — not a measure of how often an LLM hallucinates.`),
      h('table', {}, h('thead', {}, h('tr', {}, ['Corruption', 'What we did', 'Rejected', '%'].map((x) => h('th', {}, x)))), h('tbody', {},
        ctl('Wrong source span', 'wrongSpan', 'pointed the question at a different sentence'), ctl('Fabricated answer', 'fabricatedAnswer', 'answer swapped for a term from another chapter'), ctl('Plausible wrong answer', 'plausibleWrongAnswer', 'answer swapped for a real term from the same chapter that the source lacks'),
        ctl('Off-topic stem', 'offTopicStem', 'question text taken from a different chapter'), ctl('Forged span', 'forgedSpan', 'edited the quoted source text'))),
      h('p', { class: 'small' }, `Clean questions accepted: ${c.untouchedAccepted.ok}/${c.untouchedAccepted.n}.`),
      h('ul', { class: 'small muted' }, EVAL.notes.map((n) => h('li', {}, n)))),
    h('div', { class: 'card' }, h('h2', {}, 'Models and privacy'),
      h('ul', {}, h('li', {}, h('b', {}, 'On-device LLM (optional): '), 'WebLLM + Llama-3.2-1B-Instruct or Qwen2.5-1.5B-Instruct (4-bit), running on your GPU via WebGPU. Model weights are downloaded from Hugging Face the first time and cached by your browser.'),
        h('li', {}, h('b', {}, 'Embeddings: '), `${EMBED_MODEL} via transformers.js (ONNX, WASM, 8-bit) — used for distractor choice, the grounding check and marking free-text answers.`), h('li', {}, h('b', {}, 'OCR: '), 'tesseract.js (WASM) with English language data fetched once from a CDN.'),
        h('li', {}, h('b', {}, 'Spaced repetition: '), 'SM-2 (Wozniak, 1987). ', h('b', {}, 'Forecast: '), 'one-parameter forgetting-curve fit to your own answers.'),
        h('li', {}, h('b', {}, 'Privacy: '), 'your chapter text, photos and answers never leave your device — there is no server and no analytics. Only model/OCR files are downloaded. Progress is in localStorage.')),
      h('h3', {}, 'Known limits'),
      h('ul', { class: 'small' }, h('li', {}, 'The rules engine writes cloze-style questions from definitional sentences; it will not write deep reasoning questions.'), h('li', {}, 'Distractors can occasionally also be defensible answers (e.g. “salt” vs “sodium chloride”). Use “Peek at source” if unsure.'),
        h('li', {}, 'The on-device LLM path is experimental: in our test on a WebGPU laptop, Llama-3.2-1B and Qwen2.5-1.5B returned parseable JSON but their questions often had repeated or unsupported options, so the verifier dropped most of them (e.g. 0 of 5 for Qwen on the photosynthesis sample) and the rules engine filled the set. It needs a WebGPU browser (recent desktop Chrome/Edge, some Android) and a ~1 GB download; small models make mistakes, which is exactly why every question is verified against its source.'), h('li', {}, 'English text only.'))));
}

// keyboard: 1-4 choose, Enter = Good/Next
document.addEventListener('keydown', (e) => {
  if (S.tab !== 'practice' || !S.session || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
  const se = S.session; const ch = activeChapter(); if (!ch || se.i >= se.queue.length) return;
  const q = ch.questions.find((x) => x.id === se.queue[se.i]);
  if (!se.answered && q.type === 'mcq' && /^[1-4]$/.test(e.key) && q.options[+e.key - 1] != null) submitAnswer(+e.key - 1);
  else if (se.answered && e.key === 'Enter') commit('good');
});

render();
