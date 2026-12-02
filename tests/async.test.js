import test from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from '../src/lib/async.js';
import { createNLIClassifier, NLI_MAX_TOKENS } from '../src/lib/nli.js';
import { createEmbedder } from '../src/lib/embed.js';

test('timeout helper returns values, propagates errors and bounds a stalled promise', async () => {
  assert.equal(await withTimeout(Promise.resolve(42), 100, 'work'), 42);
  await assert.rejects(withTimeout(Promise.reject(new Error('failed')), 100, 'work'), /failed/);
  await assert.rejects(withTimeout(new Promise(() => {}), 10, 'work'), /work timed out/);
});
test('cancellation stops waiting and late completion cannot replace the cancellation', async () => {
  const c = new AbortController();
  let finish;
  const work = new Promise((r) => { finish = r; });
  const result = withTimeout(work, 1000, 'check', c.signal);
  c.abort();
  await assert.rejects(result, { name: 'AbortError' });
  finish('late result');
  await assert.rejects(withTimeout(Promise.resolve('cached'), 1000, 'check', c.signal), { name: 'AbortError' });
});
test('NLI token budget counts the entire pair, never truncates or invokes inference on overflow', async () => {
  const calls = [];
  const tokenizer = (p, opts) => {
    assert.equal(opts.truncation, false);
    assert.equal(p[0], 'long premise');
    assert.match(opts.text_pair[0], /false ending$/);
    return { input_ids: { dims: [1, NLI_MAX_TOKENS + 1] } };
  };
  const model = Object.assign(async (i) => { calls.push(i); }, { config: { id2label: { 0: 'contradiction', 1: 'entailment', 2: 'neutral' } } });
  const nli = createNLIClassifier(tokenizer, model);
  assert.deepEqual(await nli.classify([['long premise', 'true prefix '.repeat(100) + 'false ending']]), [{ tooLong: true, tokens: 257 }]);
  assert.equal(calls.length, 0);
});
test('NLI accepts exactly the token budget and maps configured labels, not hardcoded positions', async () => {
  const tokenizer = () => ({ input_ids: { dims: [1, NLI_MAX_TOKENS] } });
  const model = Object.assign(async () => ({ logits: { data: [9, 0, 0] } }), { config: { id2label: { 0: 'entailment', 1: 'neutral', 2: 'contradiction' } } });
  const [r] = await createNLIClassifier(tokenizer, model).classify([['p', 'h']]);
  assert.ok(r.entailment > .99);
  assert.ok(r.contradiction < .01);
  assert.throws(() => createNLIClassifier(tokenizer, { config: { id2label: { 0: 'unknown' } } }), /label map/);
});
test('stalled NLI and embedding inference both reject within their deadline', async () => {
  const model = Object.assign(() => new Promise(() => {}), { config: { id2label: { 0: 'contradiction', 1: 'entailment', 2: 'neutral' } } });
  const nli = createNLIClassifier(() => ({ input_ids: { dims: [1, 3] } }), model, { timeoutMs: 10 });
  await assert.rejects(nli.classify([['p', 'h']]), /timed out/);
  const embedder = createEmbedder(() => new Promise(() => {}), { timeoutMs: 10 });
  await assert.rejects(embedder.embed(['text']), /timed out/);
});
test('embedding wrapper keeps vector slices separate', async () => {
  const e = createEmbedder(async () => ({ dims: [2, 2], data: Float32Array.from([1, 0, 0, 1]) }));
  assert.deepEqual(await e.embed(['first', 'second']), [Float32Array.from([1, 0]), Float32Array.from([0, 1])]);
});
