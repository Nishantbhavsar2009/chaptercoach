// 4 December pass: failures found by probing the cached real models with new developer-written answers.
// The NLI model is mocked here as confidently wrong, so these tests prove the rule-level guards, not the model.
import test from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer } from '../src/lib/marking.js';
import { generateQuestions } from '../src/lib/generator.js';
import { splitSentences } from '../src/lib/text.js';
import { SAMPLES } from '../src/data/samples.js';
import { assessAnswer } from '../src/lib/assess.js';
import { argumentSwap, scientificChange } from '../src/lib/science-safety.js';

const confident = { classify: async (pairs) => pairs.map(() => ({ entailment: .98, contradiction: .01, neutral: .01 })) };
const embedding = { embed: async (texts) => texts.map(() => [1, 0]) };
async function card(chapter, match) {
  const text = SAMPLES.find((s) => s.id === chapter).text;
  const { questions } = await generateQuestions(text, { chapterId: chapter });
  const q = questions.find((x) => x.type === 'explain' && match.test(x.answer));
  assert.ok(q, `generated card ${match}`);
  return { q, context: splitSentences(text).filter((s) => !s.heading).map((s) => s.text) };
}

test('role swap: "a bullet recoils when a gun is fired" is never credited on the momentum card', async () => {
  const { q, context } = await card('motion', /gun recoils/);
  const swapped = q.answer.replace('a gun recoils when a bullet', 'a bullet recoils when a gun');
  assert.notEqual(swapped, q.answer);
  const r = await markAnswer(q, swapped, { nli: confident, embedder: embedding, context });
  assert.equal(r.result, 'check');
  assert.equal(r.assessment.mode, 'science-safety');
  assert.match(r.note, /swapped/);
  assert.equal((await markAnswer(q, q.answer, { nli: confident, embedder: embedding, context })).result, 'correct');
  assert.equal((await markAnswer(q, 'Conservation of momentum explains why a gun recoils when a bullet is fired.', { nli: confident, embedder: embedding, context })).result, 'correct');
});

test('argumentSwap flags near-copy transpositions of two roles', () => {
  for (const [ref, ans] of [
    ['It explains why a gun recoils when a bullet is fired.', 'It explains why a bullet recoils when a gun is fired.'],
    ['The Moon revolves around the Earth.', 'The Earth revolves around the Moon.'],
    ['Insulin lowers the level of glucose in the blood.', 'Glucose lowers the level of insulin in the blood.'],
    ['The cell membrane surrounds the cytoplasm.', 'The cytoplasm surrounds the cell membrane.'],
  ]) assert.ok(argumentSwap(ref, ans), ans);
});

test('argumentSwap leaves coordination, passive voice, rewording and identical answers alone', () => {
  for (const [ref, ans] of [
    ['Hydrochloric acid and sulphuric acid are strong acids.', 'Sulphuric acid and hydrochloric acid are strong acids.'],
    ['Acceleration depends on force and mass.', 'Acceleration depends on mass and force.'],
    ['Plants need carbon dioxide, water and sunlight.', 'Plants need sunlight, water and carbon dioxide.'],
    ['The heart pumps blood to the lungs.', 'Blood is pumped by the heart to the lungs.'],
    ['The acceleration of an object depends on the net force acting on it and on its mass.', 'An object’s acceleration depends on its mass and on the net force acting on it.'],
    ['Carbon dioxide enters the leaf through tiny pores called stomata.', 'Carbon dioxide enters the leaf through tiny pores called stomata.'],
    ['Carbon dioxide enters the leaf through tiny pores called stomata.', 'Carbon dioxide gets into the leaf through small pores known as stomata.'],
  ]) assert.equal(argumentSwap(ref, ans), null, ans);
  assert.equal(scientificChange('The heart pumps blood to the lungs.', 'Blood is pumped by the heart to the lungs.'), null);
});

// NLI mock: the whole reordered answer looks contradictory, but each of its clauses is entailed by the source.
const reference = 'Acids turn blue litmus red, and bases turn red litmus blue.';
const clauseNli = (falseClause = null) => ({ classify: async (pairs) => pairs.map(([premise, hypothesis]) => {
  if (premise === reference && /^Bases turn red litmus blue, and acids/.test(hypothesis)) return { entailment: .1, contradiction: .87, neutral: .03 };
  if (premise === reference && falseClause && hypothesis.includes(falseClause)) return { entailment: .01, contradiction: .97, neutral: .02 };
  if (premise === reference) return { entailment: .97, contradiction: .01, neutral: .02 };
  return { entailment: .5, contradiction: .1, neutral: .4 };
}) });

test('clause order: a correct answer with its clauses reordered is not marked wrong', async () => {
  const r = await assessAnswer({ answer: 'Bases turn red litmus blue, and acids turn blue litmus red.', reference }, { nli: clauseNli() });
  assert.equal(r.verdict, 'needs-check');
  assert.equal(r.mode, 'clause-order');
  const m = await markAnswer({ type: 'explain', answer: reference }, 'Bases turn red litmus blue, and acids turn blue litmus red.', { nli: clauseNli() });
  assert.equal(m.result, 'check');
  assert.match(m.note, /order/);
});

test('clause order: a reordered answer with one false clause stays wrong', async () => {
  const bad = 'Bases turn red litmus blue, and acids turn red litmus blue.';
  const r = await assessAnswer({ answer: bad, reference }, { nli: clauseNli('acids turn red litmus blue') });
  assert.equal(r.verdict, 'contradicted');
});

test('clause order: a one-clause contradiction is still rejected without extra model calls', async () => {
  let calls = 0;
  const nli = { classify: async (pairs) => { calls += pairs.length; return pairs.map(() => ({ entailment: .01, contradiction: .98, neutral: .01 })); } };
  const r = await assessAnswer({ answer: 'Acids turn red litmus blue.', reference: 'Acids turn blue litmus red.' }, { nli });
  assert.equal(r.verdict, 'contradicted');
  assert.equal(calls, 1);
});

// Code-review follow-up (4 Dec). Author-written cases, not independent data.
test('role swap: shortened, reworded and plural swaps on the momentum card are not credited', async () => {
  const { q, context } = await card('motion', /gun recoils/);
  for (const bad of [
    'A bullet recoils when a gun is fired.',
    'Conservation of momentum explains why a bullet recoils when a gun is fired.',
    'Bullets recoil when guns fire.',
  ]) {
    const r = await markAnswer(q, bad, { nli: confident, embedder: embedding, context });
    assert.equal(r.result, 'check', bad);
    assert.equal(r.assessment.scienceChange, 'swapped roles', bad);
  }
  for (const ok of ['A gun recoils when a bullet is fired.', 'Guns recoil when bullets are fired.'])
    assert.equal((await markAnswer(q, ok, { nli: confident, embedder: embedding, context })).result, 'correct', ok);
});

test('argumentSwap: symmetric verbs and be + participle passives are not flagged', () => {
  for (const [ref, ans] of [
    ['A magnet attracts iron.', 'Iron is attracted to a magnet.'],
    ['Iron is attracted to a magnet.', 'A magnet attracts iron.'],
    ['Sodium reacts with chlorine to form salt.', 'Chlorine reacts with sodium to form salt.'],
    ['Hydrogen combines with oxygen to form water.', 'Oxygen combines with hydrogen to form water.'],
    ['Vinegar mixes with oil when shaken.', 'Oil mixes with vinegar when shaken.'],
    ['The car collides with the truck.', 'The truck collides with the car.'],
    ['Plants release oxygen and absorb carbon dioxide during photosynthesis.', 'During photosynthesis plants absorb carbon dioxide and release oxygen.'],
    ['Sodium hydroxide and potassium hydroxide are common alkalis.', 'Two common alkalis are sodium hydroxide and potassium hydroxide.'],
    // Noun-compound rewording found by the real-model Round-6 rerun after the alignment change:
    ['Insulin lowers the level of glucose in the blood.', 'Insulin reduces blood glucose levels.'],
  ]) assert.equal(argumentSwap(ref, ans), null, ans);
});
