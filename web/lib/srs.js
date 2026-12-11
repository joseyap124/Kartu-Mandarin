// Spaced repetition (a simplified SM-2, the method behind Anki and Knowt's review mode).
// Ratings: 0 = Lagi (again), 1 = Sulit (hard), 2 = Baik (good), 3 = Mudah (easy).

const DAY = 86400000;
const MIN_EASE = 1.3;
const MAX_EASE = 3;

export const RATINGS = ['Lagi', 'Sulit', 'Baik', 'Mudah'];

function startOfDay(ms) {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Days until the next review for this rating, or 0 for "again in a minute". */
export function nextInterval(card, rating) {
  const ivl = card.ivl || 0;
  const ease = card.ease || 2.5;
  if (rating === 0) return 0;
  if (rating === 1) return ivl ? Math.max(ivl + 1, Math.round(ivl * 1.2)) : 1;
  if (rating === 2) return ivl ? Math.max(ivl + 1, Math.round(ivl * ease)) : 1;
  return ivl ? Math.max(ivl + 2, Math.round(ivl * ease * 1.3)) : 4;
}

/** Returns the card's new review fields; the card itself is not changed. */
export function schedule(card, rating, now = Date.now()) {
  let ease = card.ease || 2.5;
  if (rating === 0) ease -= 0.2;
  if (rating === 1) ease -= 0.15;
  if (rating === 3) ease += 0.15;
  ease = Math.min(MAX_EASE, Math.max(MIN_EASE, Math.round(ease * 100) / 100));
  const ivl = nextInterval(card, rating);
  return {
    ease,
    ivl,
    reps: (card.reps || 0) + 1,
    lapses: (card.lapses || 0) + (rating === 0 && card.ivl ? 1 : 0),
    // Due at the start of the local day, so a card is ready all of that day.
    due: ivl ? startOfDay(now) + ivl * DAY : now + 60000,
  };
}

export function isDue(card, now = Date.now()) {
  return (card.due || 0) <= now;
}

export function isNew(card) {
  return !card.reps;
}

/** Cards to review now: those already studied that are due, then up to newLimit new ones. */
export function reviewQueue(cards, { now = Date.now(), newLimit = 15 } = {}) {
  const due = cards.filter((c) => !isNew(c) && isDue(c, now)).sort((a, b) => (a.due || 0) - (b.due || 0));
  const fresh = cards.filter(isNew).slice(0, newLimit);
  return [...due, ...fresh];
}

export function intervalLabel(days) {
  if (!days) return '1 mnt';
  if (days < 30) return `${days} hr`;
  if (days < 365) return `${Math.round(days / 30)} bln`;
  return `${(days / 365).toFixed(1).replace('.0', '')} thn`;
}

/** "Dikuasai": learned in Learn mode, or reviewed to an interval of three weeks or more. */
export function isMastered(card) {
  return card.lv >= 2 || (card.ivl || 0) >= 21;
}
