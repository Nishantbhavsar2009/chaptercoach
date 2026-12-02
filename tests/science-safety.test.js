import test from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer } from '../src/lib/marking.js';
import { generateQuestions } from '../src/lib/generator.js';
import { SAMPLES } from '../src/data/samples.js';
const confident = { classify: async (pairs) => pairs.map(() => ({ entailment: .98, contradiction: .01, neutral: .01 })) };
const embedding = { embed: async (texts) => texts.map(() => [1, 0]) };

const substitutions = [
  ['The acceleration of an object depends on the net force acting on it and on its mass.', 'force', 'torque'],
  ['Momentum is the product of the mass of an object and its velocity.', 'product', 'sum'],
  ['Sodium chloride is common salt.', 'chloride', 'chlorite'],
  ['Sodium chloride is common salt.', 'chloride', 'chlorate'],
  ['Acetic acid in vinegar is a weak acid.', 'Acetic', 'Lactic'],
  ['The speed is the distance divided by the time.', 'divided by', 'multiplied by'],
  ['The acceleration is directly proportional to force and inversely proportional to mass.', 'directly proportional to force and inversely proportional to mass', 'inversely proportional to force and directly proportional to mass'],
  ['Water is represented by H2O in this reaction.', 'H2O', 'H2O2'],
];
for (const [reference, from, to] of substitutions) test(`confident NLI cannot approve scientific substitution: ${from} -> ${to}`, async () => {
  const response = reference.replace(from, to);
  const result = await markAnswer({ type: 'explain', focus: 'source meaning', answer: reference }, response, { nli: confident, embedder: embedding });
  assert.equal(result.result, 'check'); assert.match(result.note, /scientific|relationship|formula/i);
});

test('review failure through the generated Motion question requires self-check', async () => {
  const generated = await generateQuestions(SAMPLES.find((s) => s.id === 'motion').text, { chapterId: 'motion' });
  const q = generated.questions.find((q) => q.type === 'explain' && q.answer.includes('net force acting'));
  assert.ok(q); assert.equal((await markAnswer(q, q.answer.replace('net force', 'net torque'), { nli: confident, embedder: embedding })).result, 'check');
});

for (const type of ['fill', 'short']) {
  test(`${type}: quantities, units, formulas and different chemicals never pass as spelling slips`, async () => {
    for (const [answer, response] of [['100 kg', '200 kg'], ['10 newtons', '20 newtons'], ['10 m', '10 cm'], ['5 N', '5 n'], ['sodium chloride', 'sodium chlorate'], ['acetic acid', 'lactic acid'], ['H2O', 'H2O2'], ['CO', 'Co'], ['x + y', 'x - y'], ['x < y', 'x > y'], ['force', 'torque']]) {
      assert.notEqual((await markAnswer({ type, answer }, response)).result, 'correct', `${answer} / ${response}`);
    }
  });
  test(`${type}: harmless variants pass, unfamiliar near-spellings self-check`, async () => {
    for (const [answer, response] of [['carbon dioxide', 'carbon dioxde'], ['chloroplasts', 'chloroplast'], ['colour', 'color'], ['sulphur', 'sulfur'], ['inertia', 'Inertia']]) assert.equal((await markAnswer({ type, answer }, response)).result, 'correct', response);
    assert.equal((await markAnswer({ type, answer: 'sodium chloride' }, 'sodium chlorid')).result, 'check');
    assert.equal((await markAnswer({ type, answer: 'acceleration' }, 'aceleration')).result, 'check');
  });
}

test('scientific aliases and ordinary complete paraphrases are not literal-word gated', async () => {
  for (const [answer, response] of [
    ['Plants use carbon dioxide and water in photosynthesis.', 'Photosynthesis in plants uses CO2 and H2O.'],
    ['Momentum is the product of mass and velocity.', 'Momentum equals mass multiplied by velocity.'],
    ['The object accelerates because a net force acts on it.', 'A resultant force causes the object to accelerate.'],
  ]) assert.equal((await markAnswer({ type: 'explain', answer, focus: 'meaning' }, response, { nli: confident, embedder: embedding })).result, 'correct', response);
});

for (const type of ['fill', 'short']) test(`${type}: standalone SI symbols and factorial punctuation retain meaning`, async () => {
  for (const [answer, response] of [['Pa', 'pA'], ['mS', 'ms'], ['N', 'n'], ['n!', 'n'], ['CO2', 'Co2'], ['H2O', 'h2o']]) {
    assert.notEqual((await markAnswer({ type, answer }, response)).result, 'correct', `${answer} / ${response}`);
    assert.equal((await markAnswer({ type, answer }, answer)).result, 'correct', answer);
  }
});

test('explanation unit-symbol case and formula case cannot be erased by normalization', async () => {
  for (const [answer, response] of [
    ['The pressure is 5 Pa.', 'The pressure is 5 pA.'], ['The force is 5 N.', 'The force is 5 n.'],
    ['Carbon dioxide has the formula CO2.', 'Carbon dioxide has the formula Co2.'],
    ['Carbon dioxide has the formula CO2.', 'Carbon dioxide has the formula co2.'],
  ]) assert.equal((await markAnswer({ type: 'explain', answer }, response, { nli: confident })).result, 'check', response);
});

test('symbolic expressions preserve subtraction, variable order, powers and equality assignments', async () => {
  for (const [answer, response] of [
    ['The expression is x - y.', 'The expression is x y.'],
    ['The expression is x - y.', 'The expression is y - x.'],
    ['The expression is x^2.', 'The expression is x2.'],
    ['The relation is F = ma.', 'The relation is F = am.'],
  ]) assert.equal((await markAnswer({ type: 'explain', answer }, response, { nli: confident })).result, 'check', response);
});

for (const type of ['fill', 'short']) test(`${type}: single-element symbols and mixed-case unit prefixes remain case sensitive`, async () => {
  for (const [answer, response] of [['He', 'he'], ['Co', 'co'], ['Na', 'na'], ['daPa', 'dapa']]) assert.notEqual((await markAnswer({ type, answer }, response)).result, 'correct', `${answer} / ${response}`);
});

test('unrecognized unit suffixes cannot collapse to a matching bare number', async () => {
  for (const [answer, response] of [
    ['The capacitance is 5 nF.', 'The capacitance is 5 pF.'],
    ['The capacitance is 5 nanofarads.', 'The capacitance is 5 picofarads.'],
  ]) assert.equal((await markAnswer({ type: 'explain', answer }, response, { nli: confident })).result, 'check');
});
