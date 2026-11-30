// Retention forecast from the student's own answer history.
// Model: recall probability after t days for a card last reviewed with scheduled interval I is
//        R(t) = 0.9 ^ (t / (I * k))     (SM-2 intervals target ~90% recall; k is the student's personal scale)
// k is fitted by maximum likelihood on the student's own review outcomes with a weak prior at k = 1.
// This is a model-based estimate, not a measurement of real learning.
import { DAY, dayIndex } from './sm2.js';

const TARGET = 0.9;
export const recall = (days, interval, k) => Math.pow(TARGET, Math.max(0, days) / (Math.max(0.5, interval) * k));

/** Collect (elapsed/interval, outcome) pairs from all cards' histories. */
export function observations(cards) {
  const obs = [];
  for (const c of cards) {
    for (const h of c.history) {
      if (h.prevT == null || !h.prevIv) continue;
      obs.push({ x: (h.t - h.prevT) / DAY / h.prevIv, y: h.ok ? 1 : 0 });
    }
  }
  return obs;
}

export function fitK(cards, { priorWeight = 3 } = {}) {
  const obs = observations(cards);
  let best = { k: 1, ll: -Infinity };
  for (let i = 0; i <= 80; i++) {
    const k = Math.exp(Math.log(0.2) + (Math.log(5) - Math.log(0.2)) * (i / 80));
    let ll = -priorWeight * Math.log(k) ** 2;
    for (const o of obs) {
      const p = Math.min(0.999, Math.max(0.001, Math.pow(TARGET, o.x / k)));
      ll += o.y ? Math.log(p) : Math.log(1 - p);
    }
    if (ll > best.ll) best = { k, ll };
  }
  const observed = obs.length ? obs.reduce((a, o) => a + o.y, 0) / obs.length : null;
  return { k: best.k, n: obs.length, calibrated: obs.length >= 8, observedRecall: observed };
}

/**
 * Average predicted recall per day for studied cards.
 * @returns {{days:number[], doNothing:number[], follow:number[], nCards:number}}
 */
export function forecast(cards, k, nowMs, horizon = 30) {
  const studied = cards.filter((c) => c.history.length);
  const days = Array.from({ length: horizon + 1 }, (_, i) => i);
  const doNothing = [], follow = [];
  const today = dayIndex(nowMs);
  const nowFrac = nowMs / DAY;
  for (const d of days) {
    let a = 0, b = 0;
    for (const c of studied) { a += recall(nowFrac + d - c.last / DAY, c.interval, k); }
    doNothing.push(studied.length ? a / studied.length : 0);
    follow.push(0);
  }
  // follow-the-schedule: each card is reviewed (successfully) on its due day; recall is measured at start of each day
  for (const c of studied) {
    let last = c.last / DAY, interval = c.interval, ease = c.ease, reps = c.reps, due = c.due - today;
    for (const d of days) {
      follow[d] += recall(nowFrac + d - last, interval, k);
      if (due <= d) { // reviewed during day d
        reps += 1;
        interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.max(1, Math.round(interval * ease));
        last = nowFrac + d; due = d + interval;
      }
    }
  }
  for (const d of days) follow[d] = studied.length ? follow[d] / studied.length : 0;
  return { days, doNothing, follow, nCards: studied.length };
}
