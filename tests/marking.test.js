import test from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer } from '../src/lib/marking.js';

const fill = { type: 'fill', answer: 'chloroplasts' };
test('fill-in tolerates a one-letter slip, rejects wrong answers', async () => {
  assert.equal((await markAnswer(fill, 'Chloroplasts')).result, 'correct');
  assert.equal((await markAnswer(fill, 'chloroplast')).result, 'correct');
  assert.equal((await markAnswer(fill, 'chlorophyll')).result, 'wrong');
  assert.equal((await markAnswer(fill, '')).result, 'wrong');
});
test('mcq marking by index', async () => {
  const q = { type: 'mcq', options: ['a', 'b'], answerIndex: 1 };
  assert.equal((await markAnswer(q, 1)).result, 'correct');
  assert.equal((await markAnswer(q, 0)).result, 'wrong');
});
test('explain marks by key-idea coverage', async () => {
  const q = { type: 'explain', focus: 'inertia', answer: 'Inertia is the tendency of an object to resist any change in its state of motion.', requiredKeys: ['tendenc', 'object', 'resist', 'change', 'state'] };
  assert.equal((await markAnswer(q, 'It is the tendency of an object to resist a change in its state')).result, 'correct');
  assert.equal((await markAnswer(q, 'when things get heavy')).result, 'wrong');
  assert.equal((await markAnswer(q, 'objects resist')).result, 'wrong'); // too short
});
