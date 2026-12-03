// REVIEW5 findings 1-2: a confident (mocked) NLI model must not be able to approve these changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer } from '../src/lib/marking.js';
import { generateQuestions } from '../src/lib/generator.js';
import { splitSentences } from '../src/lib/text.js';
import { SAMPLES } from '../src/data/samples.js';
import { quantitiesMatch, spellNumbers, assessAnswer } from '../src/lib/assess.js';
import { relationClaims, relationshipChange, conditionChange, roleChange } from '../src/lib/science-safety.js';

const confident = { classify: async (pairs) => pairs.map(() => ({ entailment: .98, contradiction: .01, neutral: .01 })) };
const embedding = { embed: async (texts) => texts.map(() => [1, 0]) };
async function card(chapter, id) {
  const text = SAMPLES.find((s) => s.id === chapter).text;
  const { questions } = await generateQuestions(text, { chapterId: chapter });
  const q = questions.find((x) => x.id === id);
  assert.ok(q, `generated card ${id}`);
  return { q, context: splitSentences(text).filter((s) => !s.heading).map((s) => s.text) };
}
const mark = (q, response, context = []) => markAnswer(q, response, { nli: confident, embedder: embedding, context });

test('REVIEW5 #1: first Motion card does not approve a direct dependence on mass', async () => {
  const { q, context } = await card('motion', 'q17r84pj');
  for (const bad of [
    'The acceleration of an object is directly proportional to its mass and to the net force acting on it.',
    'Acceleration increases as the mass of the object increases, and it also depends on the net force.',
    'The acceleration of an object depends on the net force acting on it and is independent of its mass.',
    'The greater the mass of an object, the greater its acceleration, and it also depends on the net force.',
  ]) assert.notEqual((await mark(q, bad, context)).result, 'correct', bad);
  // Without chapter context the added proportionality is still not credited (the reference does not state it).
  assert.equal((await mark(q, 'The acceleration of an object is directly proportional to its mass and to the net force acting on it.')).result, 'check');
  for (const ok of [q.answer, 'An object’s acceleration depends on its mass and on the net force on it.'])
    assert.equal((await mark(q, ok, context)).result, 'correct', ok);
});

test('REVIEW5 #1: "unless" is not "when"/"if"/"only if" on the first-law card', async () => {
  const { q, context } = await card('motion', 'qelh699');
  for (const c of ['when', 'if', 'only if']) assert.equal((await mark(q, q.answer.replace('unless', c), context)).result, 'check', c);
  assert.equal((await mark(q, q.answer, context)).result, 'correct');
  assert.equal((await mark(q, 'An object stays at rest or keeps moving in a straight line at constant speed if no unbalanced force acts on it.', context)).assessment.scienceChange ?? null, null);
});

test('dependence claims: denial vs assertion in either direction, and opposite signs', () => {
  assert.equal(relationshipChange('The period of a simple pendulum is independent of the mass of the bob.', 'The period of a simple pendulum depends on the mass of the bob.'), 'dependence the source denies');
  assert.equal(relationshipChange('Friction depends on the nature of the two surfaces in contact.', 'Friction is independent of the nature of the two surfaces in contact.'), 'denies a dependence the source states');
  assert.equal(relationshipChange('The rate of evaporation increases with temperature.', 'The rate of evaporation decreases with temperature.'), 'relationship that conflicts with the source');
  assert.equal(relationshipChange('The greater the mass of an object, the greater its inertia.', 'The greater the mass of an object, the smaller its inertia.'), 'relationship that conflicts with the source');
  assert.equal(relationshipChange('At constant temperature, the pressure of a gas is inversely proportional to its volume.', 'The pressure of a gas is inversely proportional to its volume when its temperature is constant.'), null);
  // A signed claim is accepted by this rule only when some source sentence states it.
  const ctx = ['The acceleration is directly proportional to the net force and inversely proportional to the mass.'];
  assert.equal(relationshipChange('The acceleration depends on the net force and on its mass.', 'The acceleration is inversely proportional to the mass.', ctx), null);
  assert.deepEqual(relationClaims(ctx[0]).map((c) => `${c.sign}${c.subject}|${c.variable}`), ['+acceler|force', '-acceler|mass']);
});

test('condition polarity', () => {
  assert.ok(conditionChange('A seed will not germinate unless water is available.', 'A seed will not germinate when water is available.'));
  assert.ok(conditionChange('Momentum stays constant when no external force acts on it.', 'Momentum stays constant when an external force acts on it.'));
  assert.equal(conditionChange('It stays at rest unless a force acts on it.', 'It stays at rest if no force acts on it.'), null);
});

test('REVIEW5 #2: spelled-out quantity and role swaps in the photosynthesis reaction never earn credit', async () => {
  const { q, context } = await card('photosynthesis', 'qn4r8pk');
  for (const bad of [
    'The overall reaction can be written as six molecules of carbon dioxide plus one molecule of water producing six molecules of glucose and six molecules of oxygen.',
    'The overall reaction can be written as five molecules of carbon dioxide plus six molecules of water producing one molecule of glucose and six molecules of oxygen.',
    'The overall reaction can be written as one molecule of glucose plus six molecules of oxygen producing six molecules of carbon dioxide and six molecules of water.',
    'The overall reaction can be written as six molecules of oxygen plus six molecules of water producing one molecule of glucose and six molecules of carbon dioxide.',
    'In the overall reaction, glucose and oxygen produce carbon dioxide and water.',
  ]) assert.equal((await mark(q, bad, context)).result, 'check', bad);
  for (const ok of [q.answer,
    'The overall reaction can be written as 6 molecules of carbon dioxide plus 6 molecules of water producing 1 molecule of glucose and 6 molecules of oxygen.',
    'Overall, six molecules of carbon dioxide and six molecules of water produce one molecule of glucose and six molecules of oxygen.',
  ]) assert.equal((await mark(q, ok, context)).result, 'correct', ok);
});

test('quantities: number words, entity binding, omission of a spelled count', () => {
  assert.equal(spellNumbers('six molecules of water, twenty-five metres, one of them, no one'), '6 molecules of water, 25 metres, one of them, no one');
  assert.equal(quantitiesMatch('2 molecules of oxygen and 1 molecule of hydrogen', 'two molecules of hydrogen and one molecule of oxygen'), false);
  assert.equal(quantitiesMatch('Two guard cells surround each stoma.', 'Each stoma is surrounded by two guard cells.'), true);
  assert.equal(quantitiesMatch('Each stoma is surrounded by three guard cells.', 'Each stoma is surrounded by two guard cells.'), false);
  assert.equal(quantitiesMatch('Plants need carbon dioxide, water and sunlight.', 'A plant needs three raw materials: carbon dioxide, water and sunlight.'), true);
  assert.equal(quantitiesMatch('It travels 50 metres.', 'It travels 50 metres in 5 seconds.'), false); // digit quantities stay required
});

test('reactant/product roles, including passive voice', () => {
  assert.ok(roleChange('Hydrochloric acid reacts with sodium hydroxide to form sodium chloride and water.', 'Sodium chloride reacts with water to form hydrochloric acid and sodium hydroxide.'));
  assert.ok(roleChange('Glucose and oxygen are produced from carbon dioxide and water.', 'Carbon dioxide and water are produced from glucose and oxygen.'));
  assert.equal(roleChange('Glucose and oxygen are produced from carbon dioxide and water.', 'Carbon dioxide and water are used to produce glucose and oxygen.'), null);
  assert.equal(roleChange('Hydrochloric acid reacts with sodium hydroxide to form sodium chloride and water.', 'Sodium hydroxide reacts with hydrochloric acid to form water and sodium chloride.'), null);
});

test('NLI source-consistency: a confident contradiction with another source sentence withholds credit', async () => {
  const reference = 'The acceleration of an object depends on the net force acting on it and on its mass.';
  const other = 'Heavier carts accelerate less for the same force.';
  const nli = { classify: async (pairs) => pairs.map(([p]) => p === other ? { entailment: .01, contradiction: .97, neutral: .02 } : { entailment: .98, contradiction: .01, neutral: .01 }) };
  const a = await assessAnswer({ answer: 'The acceleration of a heavier cart depends on the net force and its mass, and heavier carts accelerate more.', reference, focus: '', context: [reference, other] }, { nli, embedder: embedding });
  assert.equal(a.verdict, 'needs-check'); assert.equal(a.mode, 'source-conflict'); assert.equal(a.conflict, other);
});

test('a guarded change can still be rejected when NLI confidently contradicts it, never approved', async () => {
  const contra = { classify: async (pairs) => pairs.map(() => ({ entailment: .01, contradiction: .98, neutral: .01 })) };
  const q = { type: 'explain', focus: '', answer: 'The rate of evaporation increases with temperature.' };
  const m = await markAnswer(q, 'The rate of evaporation decreases with temperature.', { nli: contra, embedder: embedding });
  assert.equal(m.result, 'wrong');
});
