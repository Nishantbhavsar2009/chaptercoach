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

// ---- round 2 regressions (Codex REVIEW2) ----
test('fill/short: contractions, alternatives and hedges never earn full credit', async () => {
  const f = { type: 'fill', answer: 'carbon dioxide' };
  for (const bad of ["isn't carbon dioxide", 'isn’t carbon dioxide', 'carbon dioxide or oxygen', 'carbon dioxide/oxygen', 'not carbon dioxide']) assert.equal((await markAnswer(f, bad)).result, 'wrong', bad);
  assert.equal((await markAnswer({ type: 'fill', answer: 'sodium chloride' }, 'sodium chloride or glucose')).result, 'wrong');
  assert.equal((await markAnswer(f, 'maybe carbon dioxide')).result, 'check');
  assert.equal((await markAnswer(f, 'carbon dioxde')).result, 'correct'); // genuine spelling slip
  assert.equal((await markAnswer({ type: 'short', answer: 'inertia' }, "isn't inertia")).result, 'wrong');
});
const emb = { embed: async (t) => t.map(() => Float32Array.from([1, 0])) };
const nliOf = (r) => ({ classify: async () => [r] });
const q1 = { type: 'explain', focus: 'carbon dioxide', answer: 'A plant needs three raw materials for photosynthesis: carbon dioxide, water and sunlight.' };
test('supported-but-incomplete answers (do not address the asked concept) need checking, not full credit', async () => {
  const strong = { contradiction: 0.0, entailment: 0.97, neutral: 0.03 };
  for (const a of ['A plant needs sunlight.', 'Plants need raw materials for photosynthesis.']) {
    const directional = { classify: async ([[premise]]) => [premise === q1.answer ? strong : { contradiction: 0.01, entailment: 0.1, neutral: 0.89 }] };
    const m = await markAnswer(q1, a, { nli: directional, embedder: emb });
    assert.equal(m.result, 'check', a); assert.match(m.note, /could not confirm the required meaning/);
  }
  assert.equal((await markAnswer(q1, 'Plants need water, sunlight and carbon dioxide for photosynthesis.', { nli: nliOf(strong), embedder: emb })).result, 'correct');
});
test('answers longer than the NLI window are never confirmed (no silent truncation)', async () => {
  const m = await markAnswer(q1, q1.answer + ' Carbon dioxide prevents photosynthesis.', { nli: nliOf({ tooLong: true, tokens: 400 }), embedder: emb });
  assert.equal(m.result, 'check'); assert.equal(m.assessment.mode, 'too-long'); assert.match(m.note, /too long/);
});
test('inference errors degrade to self-check instead of throwing', async () => {
  const boom = { classify: async () => { throw new Error('Inference failed'); } };
  const m = await markAnswer(q1, 'Carbon dioxide is one of three things a plant needs.', { nli: boom, embedder: emb });
  assert.equal(m.result, 'check'); assert.equal(m.assessment.mode, 'error');
});

test('quantity self-check explains the unit-conversion limit rather than rejecting a valid conversion', async () => {
  const q = { type: 'explain', focus: 'speed', answer: 'The speed of the car is 10 metres per second.' };
  const m = await markAnswer(q, 'The speed of the car is 36 kilometres per hour.', { nli: nliOf({ contradiction: .99, entailment: .005, neutral: .005 }) });
  assert.equal(m.result, 'check');
  assert.match(m.note, /cannot verify arithmetic or unit conversions/);
});
