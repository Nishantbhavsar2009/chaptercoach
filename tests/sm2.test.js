import test from 'node:test';
import assert from 'node:assert/strict';
import { newCard, review, isDue, qualityFrom, DAY, dayIndex } from '../src/lib/sm2.js';
import { fitK, forecast, recall } from '../src/lib/forecast.js';
import { simulateHistory } from '../src/lib/demo.js';

const T0 = Date.UTC(2026, 11, 1, 12);

test('SM-2 interval ladder 1, 6, then ease-multiplied', () => {
  let c = newCard('a');
  c = review(c, 4, T0); assert.equal(c.interval, 1);
  c = review(c, 4, T0 + DAY); assert.equal(c.interval, 6);
  c = review(c, 4, T0 + 7 * DAY); assert.equal(c.interval, Math.round(6 * c.history.length * 0 + 6 * 2.5));
});

test('failure resets repetitions, counts a lapse and lowers ease (floor 1.3)', () => {
  let c = newCard('a');
  for (let i = 0; i < 3; i++) c = review(c, 4, T0 + i * DAY);
  const before = c.ease;
  c = review(c, 1, T0 + 9 * DAY);
  assert.equal(c.reps, 0); assert.equal(c.interval, 1); assert.equal(c.lapses, 1); assert.ok(c.ease < before);
  for (let i = 0; i < 20; i++) c = review(c, 0, T0 + (10 + i) * DAY);
  assert.equal(c.ease, 1.3);
});

test('ease rises for perfect answers and due logic works', () => {
  let c = review(newCard('a'), 5, T0);
  assert.ok(c.ease > 2.5);
  assert.equal(isDue(c, T0), false);
  assert.equal(isDue(c, T0 + DAY), true);
  assert.equal(isDue(newCard('n'), T0), true);
  assert.equal(c.due, dayIndex(T0) + 1);
});

test('qualityFrom maps marking to SM-2 scale', () => {
  assert.equal(qualityFrom('wrong'), 1);
  assert.equal(qualityFrom('partial'), 3);
  assert.equal(qualityFrom('correct'), 4);
  assert.equal(qualityFrom('correct', 'easy'), 5);
  assert.equal(qualityFrom('correct', 'hard'), 3);
});

test('fitK recovers the direction of the true memory scale from simulated history', () => {
  const qs = Array.from({ length: 40 }, (_, i) => ({ id: 'q' + i }));
  const weak = Object.values(simulateHistory(qs, T0, { days: 40, trueK: 0.35 }));
  const strong = Object.values(simulateHistory(qs, T0, { days: 40, trueK: 1.5 }));
  const kw = fitK(weak), ks = fitK(strong);
  assert.ok(kw.n > 20 && ks.n > 20);
  assert.ok(kw.k < ks.k, `weak k ${kw.k} should be < strong k ${ks.k}`);
  assert.ok(kw.k < 0.8 && ks.k > 0.9);
});

test('forecast: following the schedule beats doing nothing; recall decays monotonically', () => {
  const qs = Array.from({ length: 12 }, (_, i) => ({ id: 'q' + i }));
  const cards = Object.values(simulateHistory(qs, T0, { days: 10, trueK: 0.7 }));
  const f = forecast(cards, 0.7, T0, 30);
  assert.equal(f.days.length, 31);
  assert.ok(f.follow[30] > f.doNothing[30]);
  for (let i = 1; i < f.doNothing.length; i++) assert.ok(f.doNothing[i] <= f.doNothing[i - 1] + 1e-9);
  assert.ok(recall(0, 5, 1) === 1 && recall(5, 5, 1) > 0.89 && recall(5, 5, 1) < 0.91);
});
