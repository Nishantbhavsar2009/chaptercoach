import test from 'node:test';
import assert from 'node:assert/strict';
import { explanationTask, generateQuestions } from '../src/lib/generator.js';
import { parseImport } from '../src/lib/store.js';
import { markAnswer } from '../src/lib/marking.js';
const nli = { classify: async (pairs) => pairs.map(() => ({ entailment: .98, contradiction: .01, neutral: .01 })) };

test('a definition asks only for its complete core clause, retaining incidental detail in the citation', async () => {
  const source = 'Osmosis is the movement of water through a selectively permeable membrane; the membrane separates two solutions.';
  const task = explanationTask(source, 'water');
  assert.match(task.prompt, /only the first source claim about “osmosis”/);
  assert.equal(task.answer, source.slice(0, source.indexOf(';')));
  assert.equal(task.focus, 'osmosis');
  const pairs = [];
  const result = await markAnswer({ type: 'explain', ...task }, task.answer, { nli: { classify: async (batch) => { pairs.push(...batch); return nli.classify(batch); } } });
  assert.equal(result.result, 'correct');
  assert.ok(pairs.every((pair) => pair.every((text) => !text.includes('two solutions'))), 'unasked incidental detail is not graded');
});

test('required conditions and negation are retained; ordinary lists are never split', () => {
  for (const source of [
    'Osmosis is the movement of water only when a selectively permeable membrane separates solutions.',
    'Diffusion is not the movement of particles against their concentration gradient.',
    'A plant needs carbon dioxide, water and sunlight for photosynthesis.'
  ]) assert.equal(explanationTask(source, 'movement').answer, source);
});

test('dependence and conversion prompts explicitly ask for the source relationship', () => {
  const dependence = explanationTask('The second law of motion says that the acceleration of an object depends on the net force acting on it and on its mass.', 'force');
  assert.match(dependence.prompt, /What does the acceleration of an object depend on/);
  assert.equal(dependence.answer, 'the acceleration of an object depends on the net force acting on it and on its mass.');
  const conversion = explanationTask('During photosynthesis, light energy is converted into chemical energy.', 'energy');
  assert.match(conversion.prompt, /what energy conversion takes place/);
  assert.equal(conversion.answer, 'During photosynthesis, light energy is converted into chemical energy.');
});

test('unrecognized structures ask for the full sentence meaning without inventing a rubric', () => {
  const source = 'Particles move randomly through the solution and collide with the membrane.';
  const task = explanationTask(source, 'particles');
  assert.match(task.prompt, /Restate the source sentence/);
  assert.equal(task.answer, source);
});

test('generated focused cards keep exact source offsets after extraction and survive storage', async () => {
  const text = 'Osmosis is the movement of water through a selectively permeable membrane; the membrane separates two solutions. Diffusion is the movement of particles from a region of higher concentration to lower concentration, which occurs without cellular energy. A catalyst is a substance that speeds up a reaction without being consumed, which can be recovered after the reaction. A membrane is a thin barrier around a cell, which controls movement of substances.';
  const generated = await generateQuestions(text, { chapterId: 'unfamiliar', count: 10 });
  const cards = generated.questions.filter((q) => q.type === 'explain');
  assert.ok(cards.length);
  const { next } = parseImport(JSON.stringify({ v: 1, chapters: [{ id: 'unfamiliar', title: 'New science', text: generated.analysis.text, questions: generated.questions }] }));
  assert.deepEqual(next.chapters[0].questions.map((q) => q.answer), generated.questions.map((q) => q.answer));
  assert.deepEqual(next.chapters[0].questions.map((q) => q.answerSpan), generated.questions.map((q) => q.answerSpan));
  for (const q of cards) {
    assert.equal(generated.analysis.text.slice(...q.answerSpan), q.answer);
    assert.equal(generated.analysis.text.slice(q.evidence.start, q.evidence.end), q.evidence.text);
    assert.ok(q.evidence.text.includes(q.answer));
    assert.doesNotMatch(q.prompt, /what does the chapter say/);
  }
});

test('relative clauses that contain the actual defining relationship are never omitted', () => {
  for (const source of [
    'Diffusion is the movement of particles, which proceeds from high to low concentration.',
    'An acid is a substance, which produces hydrogen ions in water.',
    'Diffusion is the movement of particles in a fluid, which proceeds from high to low concentration.'
  ]) assert.equal(explanationTask(source, 'source').answer, source);
});

test('a shortened semicolon task explicitly narrows the requested claim instead of asking for a full definition', () => {
  const source = 'Diffusion is the movement of particles in a medium; particles move from higher to lower concentration.';
  const task = explanationTask(source, 'particles');
  assert.match(task.prompt, /only the first source claim/);
  assert.doesNotMatch(task.prompt, /define/);
});
