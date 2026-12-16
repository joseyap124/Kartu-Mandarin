/**
 * Placement test for the first start: per HSK level a mix of questions (a word's meaning, a heard
 * sentence's meaning, word order), starting at HSK 1 and going up while the learner keeps passing.
 * It is short, so the result is a suggestion, never a fixed level. Speaking and writing are not tested.
 */

import { chunksOf, isWord } from './sentence.js';
import { meaningChoices } from './listen.js';

export const PER_LEVEL = 5;
export const UNSURE = 3; // 3 or 4 of 5: three more questions decide
export const EXTRA_LEVEL = 8;
export const PASS_EXTRA = 6; // of 8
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
    const answer = shortMeaning(w.m);
    // Wrong options of about the same length, so no option stands out by its length alone:
    // a random three from the twelve meanings closest in length.
    const near = [...new Set(pool.filter((o) => o.h !== w.h && !parts(o.m).some((x) => mine.has(x))).map((o) => shortMeaning(o.m)))]
      .filter((s) => s !== answer)
      .sort((a, b) => Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length))
      .slice(0, 12);
    const opts = [];
    while (opts.length < 3 && near.length) opts.push(pick(near));
    if (opts.length < 3) continue;
    opts.splice(Math.floor(rng() * 4), 0, answer);
    out.push({ h: w.h, p: w.p, level, opts, answer });
  }
  return out;
}

/**
 * A level after `asked` questions with `right` answers: 'pass', 'fail' or 'more'.
 * Five questions first: 5 of 5 passes, 2 or fewer fails. A score in between (3 or 4) is unsure,
 * so three more questions follow and 6 of 8 passes. It stops as soon as the outcome is certain.
 */
export function levelStep(right, asked) {
  const n = asked <= PER_LEVEL ? PER_LEVEL : EXTRA_LEVEL;
  const need = asked <= PER_LEVEL ? UNSURE : PASS_EXTRA;
  if (asked <= PER_LEVEL && right === PER_LEVEL) return 'pass';
  if (asked > PER_LEVEL && right >= PASS_EXTRA) return 'pass';
  if (right + (n - asked) < need) return 'fail';
  if (asked === EXTRA_LEVEL) return right >= PASS_EXTRA ? 'pass' : 'fail';
  return 'more';
}

/** After a level is decided: `{ next }` to go on, or `{ result }` with the suggested level (the first not passed). */
export function afterLevel(level, passed) {
  if (passed && level < LEVELS) return { next: level + 1 };
  return { result: passed ? LEVELS : level };
}

/**
 * Question types in a level, in order: the first five, then the three extra ones. Reading
 * (`arti`: a word in hanzi, pick its meaning), listening (`dengar`: hear a sentence, pick its
 * meaning) and word order (`susun`: put a sentence's words in order from its translation).
 */
export const TYPES = ['arti', 'dengar', 'susun', 'arti', 'dengar', 'susun', 'arti', 'dengar'];

/** Sentences fit for a test: listening up to 12 words, word order 4 to 8 tiles. */
const fitsDengar = (s) => s.words.filter(isWord).length <= 12;
const fitsSusun = (s) => { const n = chunksOf(s.words).length; return n >= 4 && n <= 8; };

/**
 * The eight questions of one level, mixed as in TYPES. `sentences` are that level's sentences
 * ({ zh, words, tr } as sentencesOf gives them); without them every question is `arti`.
 */
export function buildLevelMix(words, sentences, level, rng = Math.random) {
  const arti = buildLevelQuiz(words, level, EXTRA_LEVEL, rng).map((q) => ({ type: 'arti', ...q }));
  const pick = (list) => list.splice(Math.floor(rng() * list.length), 1)[0];
  // A sentence counts for this level only if it uses at least one word of the level: a story of
  // HSK 6 also has easy lines (大文问：“小周是谁？”) that would say nothing about HSK 6.
  const mine = new Set(levelPool(words, level).map((w) => w.h));
  const fit = (sentences || []).filter((s) => s.words.some(([w]) => mine.has(w)));
  const dengar = fit.filter(fitsDengar);
  const susun = fit.filter(fitsSusun);
  const used = new Set();
  const take = (list) => { let s; do { s = list.length ? pick(list) : null; } while (s && used.has(s.zh)); if (s) used.add(s.zh); return s; };
  return TYPES.map((type) => {
    if (type === 'dengar') {
      const s = dengar.length >= 4 && take(dengar);
      if (s) { const { opts, a } = meaningChoices(s, sentences, 4, rng); if (opts.length === 4) return { type, level, zh: s.zh, words: s.words, opts, answer: opts[a] }; }
    }
    if (type === 'susun') {
      const s = take(susun);
      if (s) return { type, level, zh: s.zh, words: s.words, tr: s.tr };
    }
    return arti.shift();
  });
}
