import test from 'node:test';
import assert from 'node:assert/strict';
import { assessAnswer, retrieveSource } from '../src/lib/assess.js';

const supported = { contradiction: 0.01, entailment: 0.97, neutral: 0.02 };
const uncertain = { contradiction: 0.01, entailment: 0.1, neutral: 0.89 };
const reference = 'A plant needs three raw materials for photosynthesis: carbon dioxide, water and sunlight.';
const focus = 'carbon dioxide';
const embedder = { embed: async (texts) => texts.map(() => Float32Array.from([1, 0])) };
// Directional mocks model the inference outcome, rather than using focus words as the oracle.
function directional(answer, reverse = supported) {
  return { classify: async (pairs) => pairs.map(([premise, hypothesis]) =>
    premise === reference && hypothesis === answer ? supported : reverse) };
}

test('question completeness abstains on true fragments, including a fragment containing the focus', async () => {
  for (const answer of ['A plant needs sunlight.', 'Plants need raw materials for photosynthesis.', 'Carbon dioxide is a material.']) {
    const result = await assessAnswer({ answer, reference, focus }, { embedder, nli: directional(answer, uncertain) });
    assert.equal(result.verdict, 'needs-check', answer);
    assert.equal(result.focusMissing, true, answer);
    assert.equal(result.completeness.entailment, uncertain.entailment);
  }
});

test('full paraphrases can pass without any literal focus wording', async () => {
  const answer = 'To make its food, vegetation requires CO2, H2O and light from the Sun.';
  const pairs = [];
  const nli = { classify: async (batch) => { pairs.push(...batch); return batch.map(() => supported); } };
  const result = await assessAnswer({ answer, reference, focus }, { embedder, nli });
  assert.equal(result.verdict, 'supported');
  assert.equal(result.focusMissing, false);
  assert.deepEqual(pairs, [[reference, answer], [answer, reference]]);
});

test('completeness checks a complete focus-specific source sentence, retaining source meaning', async () => {
  const source = 'Chlorophyll absorbs light energy. Stomata allow gases to pass through a leaf.';
  const answer = 'The green pigment captures the energy of sunlight.';
  const pairs = [];
  const nli = { classify: async (batch) => { pairs.push(...batch); return batch.map(() => supported); } };
  assert.equal((await assessAnswer({ answer, reference: source, focus: 'chlorophyll' }, { nli })).verdict, 'supported');
  assert.deepEqual(pairs[1], [answer, 'Chlorophyll absorbs light energy.']);
});

test('source-consistency mode without a focus remains a single directional check', async () => {
  const answer = 'A plant needs sunlight.';
  const pairs = [];
  const nli = { classify: async (batch) => { pairs.push(...batch); return batch.map(() => supported); } };
  assert.equal((await assessAnswer({ answer, reference }, { embedder, nli })).verdict, 'supported');
  assert.deepEqual(pairs, [[reference, answer]]);
});

test('source contradiction cannot be rescued by a completeness check', async () => {
  let calls = 0;
  const nli = { classify: async () => { calls++; return [{ contradiction: 0.95, entailment: 0.02, neutral: 0.03 }]; } };
  assert.equal((await assessAnswer({ answer: 'Carbon dioxide prevents photosynthesis.', reference, focus }, { nli })).verdict, 'contradicted');
  assert.equal(calls, 1);
});

test('invalid or nonfinite source NLI probabilities always abstain', async () => {
  const invalid = [null, {}, { entailment: 0.99 }, { ...supported, contradiction: NaN },
    { ...supported, neutral: Infinity }, { ...supported, entailment: '0.97' },
    { ...supported, contradiction: -0.01 }, { ...supported, entailment: 1.1 },
    { contradiction: 1, entailment: 1, neutral: 1 }];
  for (const value of invalid) {
    const nli = { classify: async () => [value] };
    const result = await assessAnswer({ answer: reference, reference, focus }, { nli });
    assert.equal(result.verdict, 'needs-check', JSON.stringify(value));
    assert.equal(result.mode, 'error');
  }
});

test('malformed, overflowing or failing reciprocal inference abstains', async () => {
  for (const reverse of [undefined, { ...supported, neutral: NaN }, { tooLong: true, tokens: 300 }, new Error('Reverse check failed')]) {
    let calls = 0;
    const nli = { classify: async () => {
      if (++calls === 1) return [supported];
      if (reverse instanceof Error) throw reverse;
      return [reverse];
    } };
    const result = await assessAnswer({ answer: reference, reference, focus }, { nli });
    assert.equal(result.verdict, 'needs-check');
    assert.equal(result.mode, reverse?.tooLong ? 'too-long' : 'error');
  }
});

test('pending assessment calls are bounded and embedding failure cannot silently confirm', async () => {
  const pending = () => new Promise(() => {});
  const options = { timeoutMs: 5, nli: { classify: async () => [supported] } };
  for (const badEmbedder of [{ embed: pending }, { embed: async () => { throw new Error('Embedding failed'); } }]) {
    const result = await assessAnswer({ answer: reference, reference, focus }, { ...options, embedder: badEmbedder });
    assert.equal(result.verdict, 'needs-check');
    assert.equal(result.mode, 'error');
  }
  const result = await assessAnswer({ answer: reference, reference, focus }, { timeoutMs: 5, nli: { classify: pending } });
  assert.equal(result.verdict, 'needs-check');
  assert.match(result.error, /timed out/i);
});

test('pending reciprocal inference is bounded and abort cannot return supported', async () => {
  let calls = 0;
  const nli = { classify: async () => ++calls === 1 ? [supported] : new Promise(() => {}) };
  const result = await assessAnswer({ answer: reference, reference, focus }, { timeoutMs: 5, nli });
  assert.equal(result.verdict, 'needs-check');
  assert.equal(result.mode, 'error');
  const controller = new AbortController();
  controller.abort();
  const cancelled = await assessAnswer({ answer: reference, reference, focus }, { signal: controller.signal, nli: { classify: async () => [supported] } });
  assert.equal(cancelled.verdict, 'needs-check');
});

test('pending source retrieval falls back to lexical matching', async () => {
  const sentences = [{ text: 'Chlorophyll absorbs sunlight.' }, { text: 'Stomata exchange gases.' }];
  const result = await retrieveSource('Gases pass through stomata.', sentences, { embed: () => new Promise(() => {}) }, { timeoutMs: 5 });
  assert.equal(result.sentence, sentences[1]);
});

test('different or omitted numeric quantities self-check before either positive or negative NLI verdicts', async () => {
  const numeric = 'An object moving at a speed of 10 metres per second travels 50 metres in 5 seconds.';
  const responses = [
    'An object moving at a speed of 20 metres per second travels 50 metres in 5 seconds.',
    'An object moving at a speed of 10 kilometres per second travels 50 metres in 5 seconds.',
    'An object moving at a speed of 36 kilometres per hour travels 50 metres in 5 seconds.',
    'The object moves at a constant speed.'
  ];
  let calls = 0;
  for (const answer of responses) for (const scores of [supported, { contradiction: 0.99, entailment: 0.005, neutral: 0.005 }]) {
    const nli = { classify: async () => { calls++; return [scores]; } };
    const result = await assessAnswer({ answer, reference: numeric, focus: 'speed' }, { nli });
    assert.equal(result.verdict, 'needs-check', answer);
    assert.equal(result.mode, 'quantities');
  }
  assert.equal(calls, 0, 'the classifier must not override quantitative uncertainty');
});

test('unchanged quantities and normalized numeric notation can still be supported', async () => {
  const numeric = 'An object has a speed of 10m/s and covers 50 metres in 5 seconds.';
  for (const answer of [numeric, numeric.replace('10m/s', '10.0m/s')]) {
    const nli = { classify: async (pairs) => pairs.map(() => supported) };
    assert.equal((await assessAnswer({ answer, reference: numeric, focus: 'speed' }, { nli })).verdict, 'supported');
  }
});

test('common attached units, squared units and temperature units distinguish quantities', async () => {
  const pairs = [
    ['The pressure is 50Pa under these conditions.', 'The pressure is 50kPa under these conditions.'],
    ['The pressure is 50 pascals under these conditions.', 'The pressure is 0.05 kilopascals under these conditions.'],
    ['The temperature is 20 degrees Celsius.', 'The temperature is 20 degrees Fahrenheit.'],
    ['The temperature is 20°C under these conditions.', 'The temperature is 20°F under these conditions.'],
    ['Its acceleration is 4m/s² in this example.', 'Its acceleration is 4m/s in this example.'],
    ['Its acceleration is 4 metres per second squared.', 'Its acceleration is 4 metres per second.']
  ];
  for (const [reference, answer] of pairs) {
    const nli = { classify: async () => [supported] };
    const result = await assessAnswer({ answer, reference }, { nli });
    assert.equal(result.verdict, 'needs-check', answer);
    assert.equal(result.mode, 'quantities');
  }
});

test('new numeric claims self-check but chemical formula digits do not change nonnumeric assessment', async () => {
  const nli = { classify: async (pairs) => pairs.map(() => supported) };
  const result = await assessAnswer({ answer: 'The plant needs CO2 for 10 seconds.', reference, focus }, { nli });
  assert.equal(result.verdict, 'needs-check');
  assert.equal(result.mode, 'quantities');
  assert.equal((await assessAnswer({ answer: 'The plant needs CO2, H2O and sunlight.', reference, focus }, { nli })).verdict, 'supported');
});
