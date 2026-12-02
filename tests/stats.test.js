import test from 'node:test';
import assert from 'node:assert/strict';
import { combineStats } from '../src/lib/llm.js';

const rq = (n) => Array.from({ length: n }, (_, i) => ({ id: 'r' + i, engine: 'rules+embeddings' }));
const lq = (n) => Array.from({ length: n }, (_, i) => ({ id: 'l' + i, engine: 'webllm:Llama' }));

test('zero-yield LLM: combined totals are not 0-of-0, per-engine figures are separate', () => {
  const llm = { stats: { candidates: 0, grounded: 0, dropped: 0 } };
  const rules = { stats: { candidates: 14, grounded: 13, dropped: 1 } };
  const s = combineStats(llm, rules, rq(10));
  assert.deepEqual([s.candidates, s.grounded, s.dropped, s.shown], [14, 13, 1, 10]);
  assert.deepEqual(s.llm, { candidates: 0, accepted: 0, dropped: 0, shown: 0 });
  assert.equal(s.rules.shown, 10);
});
test('mixed set: LLM and rules questions are attributed to the right engine', () => {
  const s = combineStats({ stats: { candidates: 5, grounded: 3, dropped: 2 } }, { stats: { candidates: 14, grounded: 13, dropped: 1 } }, [...lq(3), ...rq(7)]);
  assert.equal(s.llm.shown, 3); assert.equal(s.rules.shown, 7); assert.equal(s.shown, 10); assert.equal(s.candidates, 19);
});
test('rules-only set has no llm block', () => {
  const s = combineStats(null, { stats: { candidates: 12, grounded: 12, dropped: 0 } }, rq(10));
  assert.equal(s.llm, null); assert.equal(s.shown, 10);
});
