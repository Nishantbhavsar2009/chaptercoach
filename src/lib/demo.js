// Clearly-labelled SIMULATED review history so judges can see the forecast without waiting days.
import { newCard, review, DAY } from './sm2.js';
import { hashString, rng } from './text.js';

/** Simulate `days` days of study on the given questions with a student whose true memory scale is `trueK`. */
export function simulateHistory(questions, nowMs, { days = 14, trueK = 0.6 } = {}) {
  const rand = rng(hashString('demo' + questions.map((q) => q.id).join()));
  const cards = {};
  for (const q of questions) {
    let c = newCard(q.id);
    let t = nowMs - days * DAY + Math.floor(rand() * 3600000);
    const end = nowMs - 3600000;
    while (t <= end) {
      const elapsed = c.history.length ? (t - c.last) / DAY : 0;
      const p = c.history.length ? Math.pow(0.9, elapsed / (Math.max(1, c.interval) * trueK)) : 0.55;
      const ok = rand() < p;
      c = review(c, ok ? (rand() < 0.3 ? 5 : 4) : 1, t);
      // student reviews roughly on schedule, sometimes a day late
      t += Math.max(1, c.interval + (rand() < 0.35 ? 1 : 0)) * DAY;
    }
    cards[q.id] = c;
  }
  return cards;
}
