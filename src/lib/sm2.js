// SM-2 spaced repetition (Piotr Wozniak, 1987), plain implementation.
export const DAY = 86400000;

/** Local calendar-day index for a timestamp. */
export function dayIndex(ms) { return Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / DAY); }

export function newCard(id) {
  return { id, ease: 2.5, reps: 0, interval: 0, due: -1, last: 0, lapses: 0, history: [] };
}

/** quality: 0-5 (SM-2 scale). Returns a NEW card. */
export function review(card, quality, nowMs) {
  const q = Math.max(0, Math.min(5, quality));
  let { ease, reps, interval, lapses } = card;
  if (q < 3) { reps = 0; interval = 1; lapses += 1; }
  else {
    reps += 1;
    interval = reps === 1 ? 1 : reps === 2 ? 6 : Math.round(interval * ease);
  }
  ease = Math.max(1.3, ease + 0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  const prev = card.history[card.history.length - 1];
  const entry = { t: nowMs, q, ok: q >= 3, iv: interval, prevIv: prev?.iv ?? null, prevT: prev?.t ?? null };
  return { ...card, ease, reps, interval, lapses, last: nowMs, due: dayIndex(nowMs) + interval, history: [...card.history, entry].slice(-60) };
}

export const isNew = (c) => !c || c.reps === 0 && c.history.length === 0;
export const isDue = (c, nowMs) => isNew(c) || c.due <= dayIndex(nowMs);

/** Map marking result + student's self-rating to an SM-2 quality. */
export function qualityFrom(result, rating = 'good') {
  if (result === 'check') return rating === 'yes' ? 4 : rating === 'partly' ? 3 : 1; // learner self-assessment after comparing with the source
  if (result === 'wrong') return 1;
  if (result === 'partial') return 3;
  return rating === 'hard' ? 3 : rating === 'easy' ? 5 : 4;
}
