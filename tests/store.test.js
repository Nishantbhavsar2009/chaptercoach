import test from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../src/lib/store.js';

const text = 'Photosynthesis is the process by which plants make food using light energy. It happens in leaves.';
const ev = { start: 0, end: 75, text: text.slice(0, 75), sentenceIdx: 0 };
const chapter = (qs) => ({ id: 'c1', title: 'T', text, questions: qs });
const goodMcq = { id: 'q1', type: 'mcq', prompt: '_____ is the process', options: ['Photosynthesis', 'Respiration', 'Digestion'], answerIndex: 0, answer: 'Photosynthesis', evidence: ev, grounding: { ok: true, answerCoverage: 1, overlap: 1, cos: null } };

test('malformed MCQ without options is rejected on import', () => {
  const s = store.sanitize({ chapters: [chapter([{ id: 'x', type: 'mcq', prompt: 'p', answer: 'a', evidence: ev }, goodMcq])] }, { trustGrounding: false });
  assert.equal(s.chapters[0].questions.length, 1);
  assert.equal(s.chapters[0].questions[0].id, 'q1');
});
test('evidence that is not in the chapter text is rejected', () => {
  const bad = { ...goodMcq, id: 'q2', evidence: { ...ev, text: 'something the chapter never says' } };
  const oob = { ...goodMcq, id: 'q3', evidence: { ...ev, end: 9999 } };
  const s = store.sanitize({ chapters: [chapter([bad, oob])] });
  assert.equal(s.chapters.length, 0);
});
test('imported grounding flags are not trusted, local ones are kept', () => {
  assert.equal(store.sanitize({ chapters: [chapter([goodMcq])] }, { trustGrounding: false }).chapters[0].questions[0].grounding, undefined);
  assert.equal(store.sanitize({ chapters: [chapter([goodMcq])] }).chapters[0].questions[0].grounding.ok, true);
});
test('importJSON keeps a single authoritative state object (import -> add -> delete)', () => {
  globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
  const held = store.load();
  store.importJSON(JSON.stringify({ v: 1, chapters: [chapter([goodMcq])] }));
  assert.equal(held, store.load(), 'holder of load() must see imported state');
  assert.equal(held.chapters.length, 1);
  store.addChapter({ ...chapter([goodMcq]), id: 'new', title: 'N' });
  assert.deepEqual(held.chapters.map((c) => c.id), ['new', 'c1']);
  store.deleteChapter('new');
  assert.deepEqual(held.chapters.map((c) => c.id), ['c1']);
});

test('MCQ whose answer text disagrees with answerIndex is rejected', () => {
  const bad = { ...goodMcq, id: 'q9', answerIndex: 1 }; // options[1] = Respiration but answer = Photosynthesis
  assert.equal(store.sanitize({ chapters: [chapter([bad])] }).chapters.length, 0);
});
test('parseImport rejects wrong files and leaves state untouched; reports rejected questions', () => {
  globalThis.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; }, removeItem(k) { delete this._d[k]; } };
  const held = store.load();
  store.importJSON(JSON.stringify({ v: 1, chapters: [chapter([goodMcq])] }));
  assert.throws(() => store.parseImport('{}'), /Not a ChapterCoach/);
  assert.throws(() => store.parseImport('not json'), /valid JSON/);
  assert.throws(() => store.parseImport(JSON.stringify({ v: 1, chapters: [{ id: 'x' }, 5] })), /No valid chapters/);
  assert.equal(held.chapters.length, 1, 'existing data preserved after a rejected import');
  const bad = { ...goodMcq, id: 'qbad', options: undefined };
  const { report } = store.parseImport(JSON.stringify({ v: 1, chapters: [chapter([goodMcq, bad])] }));
  assert.equal(report.questionsIn, 2); assert.equal(report.questionsOut, 1);
});

test('import preview counts all records omitted by limits, including rejected chapters', () => {
  const qs = Array.from({ length: store.LIMITS.questions + 2 }, (_, i) => ({ ...goodMcq, id: `q${i}` }));
  const chapters = [chapter(qs), { questions: [goodMcq] }, ...Array.from({ length: store.LIMITS.chapters }, (_, i) => ({ ...chapter([{ ...goodMcq, id: `other${i}` }]), id: `c${i + 2}` }))];
  const { report } = store.parseImport(JSON.stringify({ v: 1, chapters }));
  assert.equal(report.chaptersIn, chapters.length);
  assert.equal(report.questionsIn, qs.length + 1 + store.LIMITS.chapters);
  assert.equal(report.chaptersOut, store.LIMITS.chapters - 1);
  assert.equal(report.questionsOut, store.LIMITS.questions + store.LIMITS.chapters - 2);
});

test('reserved or empty imported question IDs are rejected without replacing progress', () => {
  const before = store.exportJSON();
  for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', '   ']) {
    assert.throws(() => store.parseImport(JSON.stringify({ v: 1, chapters: [chapter([{ ...goodMcq, id }])] })), /No valid chapters/);
    assert.equal(store.exportJSON(), before);
  }
});

test('duplicate or truncated-colliding question IDs never share a schedule', () => {
  const prefix = 'x'.repeat(40);
  const { next, report } = store.parseImport(JSON.stringify({ v: 1, chapters: [
    chapter([goodMcq, { ...goodMcq }, { ...goodMcq, id: prefix + 'a' }, { ...goodMcq, id: prefix + 'b' }]),
    { ...chapter([goodMcq]), id: 'another-chapter' },
  ] }));
  assert.deepEqual(next.chapters[0].questions.map((q) => q.id), ['q1', prefix]);
  assert.equal(next.chapters.length, 1);
  assert.equal(report.questionsIn, 5); assert.equal(report.questionsOut, 2);
});
