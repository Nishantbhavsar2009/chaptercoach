import test from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer } from '../src/lib/marking.js';

const fill = { type: 'fill', answer: 'carbon dioxide' };
test('fill-in: spelling slip ok, negation and wrong answers rejected', async () => {
  assert.equal((await markAnswer({ type: 'fill', answer: 'chloroplasts' }, 'chloroplast')).result, 'correct');
  assert.equal((await markAnswer(fill, 'Carbon dioxide')).result, 'correct');
  assert.equal((await markAnswer(fill, 'not carbon dioxide')).result, 'wrong');
  assert.equal((await markAnswer(fill, 'oxygen')).result, 'wrong');
});
test('short (LLM) answers: one-word exact answers are accepted', async () => {
  assert.equal((await markAnswer({ type: 'short', answer: 'inertia' }, 'Inertia')).result, 'correct');
  assert.equal((await markAnswer({ type: 'short', answer: 'inertia' }, 'not inertia')).result, 'wrong');
});
test('mcq by index', async () => {
  const q = { type: 'mcq', options: ['a', 'b'], answerIndex: 1 };
  assert.equal((await markAnswer(q, 1)).result, 'correct');
  assert.equal((await markAnswer(q, 0)).result, 'wrong');
});
test('explain without the NLI model never auto-confirms (self-check), even on high overlap or negation', async () => {
  const q = { type: 'explain', focus: 'inertia', answer: 'Inertia is the tendency of an object to resist any change in its state of motion.' };
  const neg = await markAnswer(q, 'Inertia is not the tendency of an object to resist any change in its state of motion.');
  assert.notEqual(neg.result, 'correct');
  const exact = await markAnswer(q, 'Inertia is the tendency of an object to resist any change in its state of motion.');
  assert.equal(exact.result, 'check');
  assert.equal((await markAnswer(q, 'hm')).result, 'wrong');
});
test('explain with a mocked NLI: contradiction -> wrong, entailment -> correct, neutral -> check', async () => {
  const q = { type: 'explain', answer: 'Condensation occurs when water vapour cools and forms droplets of liquid water.' };
  const mk = (r) => ({ classify: async () => [r] });
  const emb = { embed: async (t) => t.map(() => Float32Array.from([1, 0])) }; // cos = 1
  const run = (r, ans) => markAnswer(q, ans, { nli: mk(r), embedder: emb });
  assert.equal((await run({ contradiction: 0.97, entailment: 0.01, neutral: 0.02 }, 'Vapour is heated into droplets forming clouds')).result, 'wrong');
  assert.equal((await run({ contradiction: 0.01, entailment: 0.95, neutral: 0.04 }, 'Cooling turns the gas back into small drops')).result, 'correct');
  assert.equal((await run({ contradiction: 0.05, entailment: 0.5, neutral: 0.45 }, 'Cooling turns the gas back into small drops')).result, 'check');
  assert.equal((await run({ contradiction: 0.01, entailment: 0.99, neutral: 0 }, 'It is not that cooling makes drops')).result, 'check'); // negation mismatch => never auto-confirm
});
