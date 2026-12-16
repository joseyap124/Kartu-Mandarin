/**
 * Placement test for the first start: a few "what does this word mean?" questions per HSK level,
 * starting at HSK 1 and going up while the learner keeps passing. It measures reading vocabulary
 * only, so the result is a suggestion, never a fixed level.
 */

export const PER_LEVEL = 5;
export const PASS = 4; // right answers out of PER_LEVEL to go on to the next level
export const LEVELS = 6;

const parts = (m) => String(m).split(/\s*[,;]\s*/).map((x) => x.trim().toLowerCase()).filter(Boolean);
/** A meaning short enough for a button: its first two parts. */
export const shortMeaning = (m) => String(m).split(/\s*[,;]\s*/).filter(Boolean).slice(0, 2).join(', ');

/** Words of one HSK level ({h, p, m, deck} as in dict.json), one per hanzi. */
export function levelPool(words, level) {
  const re = new RegExp(`^hsk${level}-`);
  const seen = new Set();
  return words.filter((w) => re.test(w.deck || '') && w.m && !seen.has(w.h) && seen.add(w.h));
}

/**
 * `n` questions for one level: a word and four meanings from the same level, of which one is right.
 * A wrong option never shares a meaning with the right one (看 "melihat" next to 见 "melihat").
 */
export function buildLevelQuiz(words, level, n = PER_LEVEL, rng = Math.random) {
  const pool = levelPool(words, level);
  const pick = (list) => list.splice(Math.floor(rng() * list.length), 1)[0];
  const left = [...pool];
  const out = [];
  while (out.length < n && left.length) {
    const w = pick(left);
    const mine = new Set(parts(w.m));
    const others = pool.filter((o) => o.h !== w.h && !parts(o.m).some((x) => mine.has(x)));
    const opts = [];
    const shown = new Set([shortMeaning(w.m)]);
    while (opts.length < 3 && others.length) {
      const o = pick(others);
      const s = shortMeaning(o.m);
      if (!shown.has(s)) { shown.add(s); opts.push(s); }
    }
    if (opts.length < 3) continue;
    opts.splice(Math.floor(rng() * 4), 0, shortMeaning(w.m));
    out.push({ h: w.h, p: w.p, level, opts, answer: shortMeaning(w.m) });
  }
  return out;
}

/**
 * What comes after a level's answers: `{ next }` to go on, or `{ result }` with the suggested level.
 * The suggestion is the first level not passed (HSK 6 when all are passed).
 */
export function afterLevel(level, right) {
  if (right >= PASS && level < LEVELS) return { next: level + 1 };
  return { result: right >= PASS ? LEVELS : level };
}
