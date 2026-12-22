// Ujian HSK: a timed multiple-choice test of one HSK level, drawn from the dictionary words of
// that level (dict.json). Pure, tested in test/exam.test.js.

import { alike } from './answer.js';

export const EXAM_SIZE = 20;
export const EXAM_SECONDS = 600;
export const PASS = 60; // percent, as in the HSK

// hm: hanzi → arti, mh: arti → hanzi, hp: hanzi → pinyin, lh: dengar → hanzi
export const TYPES = ['hm', 'mh', 'hp', 'lh'];
const plain = (p) => String(p).normalize('NFD').replace(/[̀-ͯ\s'’-]/g, '').toLowerCase();
const field = { hm: 'm', mh: 'h', hp: 'p', lh: 'h' };

function pickN(list, n, rand) {
  const b = [...list];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b.slice(0, n);
}

/** Words of one level, one entry per hanzi. `words` are { h, p, m, deck } with deck like "hsk3-…". */
export function levelWords(words, lv) {
  const seen = new Map();
  for (const w of words) {
    if (w.own || Number(/^hsk(\d)/.exec(w.deck || '')?.[1]) !== lv || seen.has(w.h)) continue;
    seen.set(w.h, w);
  }
  return [...seen.values()];
}

/**
 * Builds the questions: { type, w, opts: [4 words], answer: index }. Choices differ in what is
 * shown (no two with the same meaning, hanzi, or toneless pinyin), and none shares a meaning with the
 * word asked, so every question has one answer.
 */
export function buildExam(words, lv, rand = Math.random, size = EXAM_SIZE) {
  const pool = levelWords(words, lv);
  const asked = pickN(pool, size, rand);
  return asked.map((w, k) => {
    const type = TYPES[k % TYPES.length];
    const f = field[type];
    const key = (x) => (f === 'p' ? plain(x.p) : f === 'm' ? String(x.m).toLowerCase() : x.h);
    const sound = (x) => plain(x.p);
    const used = new Set([key(w)]);
    const sounds = new Set([sound(w)]);
    const wrong = [];
    for (const x of pickN(pool, pool.length, rand)) {
      if (wrong.length === 3) break;
      if (used.has(key(x)) || (type === 'lh' && sounds.has(sound(x))) || alike(x, w)) continue;
      used.add(key(x)); sounds.add(sound(x)); wrong.push(x);
    }
    const opts = pickN([w, ...wrong], wrong.length + 1, rand);
    return { type, w, opts, answer: opts.indexOf(w) };
  }).filter((q) => q.opts.length >= 2);
}

/** Score in percent and whether it passes. */
export function grade(questions, picks) {
  const right = questions.filter((q, k) => picks[k] === q.answer).length;
  const pct = questions.length ? Math.round((right / questions.length) * 100) : 0;
  return { right, total: questions.length, pct, pass: pct >= PASS };
}
