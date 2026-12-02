// localStorage persistence. No accounts, no network. Everything is validated on load/import.
import { dayIndex, DAY } from './sm2.js';
import { normalizeAnswer } from './text.js';

const KEY = 'chaptercoach.v1';
export const LIMITS = { chapters: 20, textChars: 30000, questions: 60, history: 60 };

const empty = () => ({ v: 1, chapters: [], cards: {}, clockOffsetDays: 0, demo: false, activeChapter: null, disputes: [] });

let mem = null;
let storageOk = true;

export function load() {
  if (mem) return mem;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    mem = raw ? sanitize(JSON.parse(raw)) : empty();
  } catch { mem = empty(); }
  return mem;
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); storageOk = true; } catch { storageOk = false; }
  return storageOk;
}
export const storageWorks = () => storageOk;

const str = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '');
const num = (x, d = 0) => (Number.isFinite(x) ? x : d);
const safeId = (x, n) => {
  const id = str(x, n).trim();
  return id && !Object.hasOwn(Object.prototype, id) ? id : '';
};

export function sanitize(o, { trustGrounding = true, report = null } = {}) {
  const s = empty();
  if (!o || typeof o !== 'object') return s;
  if (report) {
    report.chaptersIn = Array.isArray(o.chapters) ? o.chapters.length : 0;
    report.questionsIn = (Array.isArray(o.chapters) ? o.chapters : []).reduce((n, c) => n + (Array.isArray(c?.questions) ? c.questions.length : 0), 0);
  }
  s.clockOffsetDays = Math.max(0, Math.min(400, num(o.clockOffsetDays)));
  s.demo = !!o.demo;
  s.disputes = (Array.isArray(o.disputes) ? o.disputes : []).slice(-50).map((d) => ({ t: num(d?.t), qid: str(d?.qid, 40), verdict: str(d?.verdict, 20), answer: str(d?.answer, 300) }));
  const chapterIds = new Set(), questionIds = new Set();
  for (const c of (Array.isArray(o.chapters) ? o.chapters : []).slice(0, LIMITS.chapters)) {
    const id = safeId(c?.id, 60);
    if (!id || chapterIds.has(id)) continue;
    const ctext = str(c.text, LIMITS.textChars);
    const qin = (Array.isArray(c.questions) ? c.questions : []).slice(0, LIMITS.questions);
    const questions = qin.filter((q) => validQuestion(q, ctext)).map((q) => cleanQuestion(q, trustGrounding)).filter((q) => {
      if (questionIds.has(q.id)) return false;
      questionIds.add(q.id); return true;
    });
    if (report) report.questionsOut += questions.length;
    if (!questions.length) continue; // a chapter with no valid question is dropped
    chapterIds.add(id);
    s.chapters.push({
      id, title: str(c.title, 120) || 'Untitled chapter', text: str(c.text, LIMITS.textChars),
      createdAt: num(c.createdAt), engine: str(c.engine, 60), questions, stats: c.stats && typeof c.stats === 'object' ? {
        candidates: num(c.stats.candidates), grounded: num(c.stats.grounded), dropped: num(c.stats.dropped), shown: num(c.stats.shown),
      } : null, sample: !!c.sample,
    });
  }
  const ids = new Set(s.chapters.flatMap((c) => c.questions.map((q) => q.id)));
  for (const [id, c] of Object.entries(o.cards && typeof o.cards === 'object' ? o.cards : {})) {
    if (!ids.has(id) || !c) continue;
    s.cards[id] = {
      id, ease: Math.max(1.3, Math.min(4, num(c.ease, 2.5))), reps: Math.max(0, num(c.reps)), interval: Math.max(0, num(c.interval)),
      due: num(c.due, -1), last: num(c.last), lapses: Math.max(0, num(c.lapses)),
      history: (Array.isArray(c.history) ? c.history : []).slice(-LIMITS.history).map((h) => ({
        t: num(h?.t), q: Math.max(0, Math.min(5, num(h?.q))), ok: !!h?.ok, iv: num(h?.iv), prevIv: h?.prevIv == null ? null : num(h.prevIv), prevT: h?.prevT == null ? null : num(h.prevT),
      })),
    };
  }
  s.activeChapter = s.chapters.some((c) => c.id === o.activeChapter) ? o.activeChapter : s.chapters[0]?.id ?? null;
  return s;
}

const squash = (x) => String(x).replace(/\s+/g, ' ').trim();
export function validQuestion(q, chapterText) {
  if (!q || !safeId(q.id, 40) || !['mcq', 'fill', 'explain', 'short'].includes(q.type)) return false;
  if (typeof q.prompt !== 'string' || typeof q.answer !== 'string' || !q.prompt || !q.answer) return false;
  const ev = q.evidence;
  if (!ev || !Number.isInteger(ev.start) || !Number.isInteger(ev.end) || ev.start < 0 || ev.end <= ev.start || ev.end > chapterText.length) return false;
  if (squash(chapterText.slice(ev.start, ev.end)) !== squash(ev.text ?? '')) return false; // evidence must really be in the chapter
  if (q.type === 'mcq') {
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6 || !q.options.every((o) => typeof o === 'string' && o)) return false;
    if (!Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex >= q.options.length) return false;
    if (new Set(q.options.map(squash)).size !== q.options.length) return false;
    if (normalizeAnswer(q.options[q.answerIndex]) !== normalizeAnswer(q.answer)) return false; // stated answer must be the option the index points at
  }
  return true;
}
function cleanQuestion(q, trustGrounding = true) {
  return {
    id: safeId(q.id, 40), type: q.type, difficulty: Math.max(1, Math.min(3, num(q.difficulty, 2))), prompt: str(q.prompt, 600), answer: str(q.answer, 600),
    options: Array.isArray(q.options) ? q.options.slice(0, 6).map((o) => str(String(o), 200)) : undefined,
    answerIndex: Number.isInteger(q.answerIndex) ? q.answerIndex : undefined, focus: q.focus ? str(q.focus, 100) : undefined,
    requiredKeys: Array.isArray(q.requiredKeys) ? q.requiredKeys.slice(0, 8).map((k) => str(String(k), 80)) : undefined, hint: q.hint ? str(q.hint, 100) : undefined,
    evidence: { start: q.evidence.start, end: q.evidence.end, text: str(q.evidence.text, 800), sentenceIdx: num(q.evidence.sentenceIdx) },
    answerSpan: Array.isArray(q.answerSpan) ? q.answerSpan.slice(0, 2).map((x) => num(x)) : undefined,
    engine: str(q.engine, 60), source: str(q.source, 60), // imported grounding flags are NOT trusted: they are dropped and the UI shows no verification for them
    grounding: trustGrounding && q.grounding && typeof q.grounding === 'object' ? { ok: !!q.grounding.ok, answerCoverage: num(q.grounding.answerCoverage), overlap: num(q.grounding.overlap), cos: q.grounding.cos == null ? null : num(q.grounding.cos) } : undefined,
  };
}

export const now = () => Date.now() + load().clockOffsetDays * DAY;
export const today = () => dayIndex(now());

export function addChapter(ch) {
  const s = load();
  s.chapters = [ch, ...s.chapters.filter((c) => c.id !== ch.id)].slice(0, LIMITS.chapters);
  s.activeChapter = ch.id;
  const ids = new Set(s.chapters.flatMap((c) => c.questions.map((q) => q.id)));
  for (const id of Object.keys(s.cards)) if (!ids.has(id)) delete s.cards[id];
  save();
}
export function addDispute(d) {
  const s = load();
  s.disputes = [...(s.disputes ?? []), { t: Date.now(), qid: str(d.qid, 40), verdict: str(d.verdict, 20), answer: str(d.answer, 300) }].slice(-50);
  save();
}
export function deleteChapter(id) {
  const s = load();
  s.chapters = s.chapters.filter((c) => c.id !== id);
  if (s.activeChapter === id) s.activeChapter = s.chapters[0]?.id ?? null;
  const ids = new Set(s.chapters.flatMap((c) => c.questions.map((q) => q.id)));
  for (const k of Object.keys(s.cards)) if (!ids.has(k)) delete s.cards[k];
  save();
}
export function resetAll() { mem = empty(); try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
export function exportJSON() { return JSON.stringify(load(), null, 1); }
/** Validate an export file WITHOUT touching current state. Throws on a wrong/empty file. */
export function parseImport(text) {
  if (text.length > 5_000_000) throw new Error('File too large');
  let o;
  try { o = JSON.parse(text); } catch { throw new Error('Not valid JSON'); }
  if (!o || typeof o !== 'object' || o.v !== 1 || !Array.isArray(o.chapters)) throw new Error('Not a ChapterCoach progress file (expected {"v":1,"chapters":[...]})');
  const report = { chaptersIn: 0, chaptersOut: 0, questionsIn: 0, questionsOut: 0 };
  const next = sanitize(o, { trustGrounding: false, report });
  report.chaptersOut = next.chapters.length;
  if (report.chaptersIn > 0 && report.chaptersOut === 0) throw new Error('No valid chapters found in this file; nothing was imported');
  return { next, report };
}
/** Replace state IN PLACE so every holder of load() sees it. */
export function applyImport(next) {
  if (!mem) load();
  for (const k of Object.keys(mem)) delete mem[k];
  Object.assign(mem, next);
  save();
  return mem;
}
export function importJSON(text) { return applyImport(parseImport(text).next); }
