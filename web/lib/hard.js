// "Kata sering salah": words the learner keeps getting wrong. Pure, tested in test/hard.test.js.
// Every graded answer (Belajar, Tes, Dengar, Nada, Tulis, and "Lagi" in Ulasan) updates two fields:
//   miss  — wrong answers since the word last left the list;
//   okrun — right answers in a row since the last wrong one.
// A word is on the list from its second wrong answer, and leaves it after three right answers in a row.
// Mode Kartu is not counted: it is the learner's own judgement and can be undone.

export const HARD_FROM = 2;
export const HARD_CLEAR = 3;

/** Returns the card's new `miss` and `okrun`; the card itself is not changed. */
export function markAnswer(card, ok) {
  const miss = card.miss || 0;
  if (!ok) return { miss: miss + 1, okrun: 0 };
  if (!miss) return { miss: 0, okrun: 0 };
  const okrun = (card.okrun || 0) + 1;
  return okrun >= HARD_CLEAR ? { miss: 0, okrun: 0 } : { miss, okrun };
}

export const isHard = (card) => (card.miss || 0) >= HARD_FROM;

/** The hard cards, most missed first; one card per hanzi + pinyin (the same word can sit in two sets). */
export function hardCards(cards) {
  const best = new Map();
  for (const c of cards) {
    if (!isHard(c)) continue;
    const k = `${c.h}|${c.p}`;
    if (!best.has(k) || c.miss > best.get(k).miss) best.set(k, c);
  }
  return [...best.values()].sort((a, b) => b.miss - a.miss || (a.okrun || 0) - (b.okrun || 0));
}
