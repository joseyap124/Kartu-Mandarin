// Listening practice: a story played sentence by sentence, and "what does this sentence mean".

import { recOf, toldOf } from './spoken.js';

/**
 * The sentences of a reading in order, each with its paragraph number. In a story made of several texts also with
 * the number of its text, and in a dialogue with who says it (hanzi) and the voice (lib/voice.js). `rec`: its recording (lib/spoken.js).
 */
export function storySentences(p) {
  const from = (p.tx || []).flatMap((x, text) => Array.from({ length: x.p }, (_, k) => ({ text, ...(x.by ? { by: x.by[k], voice: p.by[x.by[k]][1], rec: recOf(p.id, x.by[k]) } : {}) })));
  // A text of one's own has no recordings.
  return p.ps.flatMap((para, k) => para.map(([zh, words, tr]) => ({ zh, words, tr, para: k, ...(p.own ? {} : { rec: toldOf(p.id, k) }), ...from[k] })));
}

// 我 is "saya" in one translation and "aku" in another, 他 "dia" or "ia": two choices that differ only there are the same.
const ONE = { aku: 'saya', anda: 'kamu', ia: 'dia', beliau: 'dia' };
const norm = (t) => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map((w) => ONE[w] || w).join(' ');

// 他是我哥哥！ and 他是我哥哥。 sound the same: what one means is not a wrong answer to the other.
const heard = (zh) => String(zh || '').replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Four meanings for sentence `s`: its own translation and three from `pool` (sentences of the
 * same level). Wrong options differ from the right one and from each other, and are picked from
 * those closest in length, so the right answer does not stand out by its size alone.
 * Returns { opts, a } with `a` the index of the right translation.
 */
export function meaningChoices(s, pool, n = 4, rand = Math.random) {
  const right = norm(s.tr);
  const seen = new Set([right]);
  const others = [];
  for (const x of pool) {
    const k = norm(x.tr);
    if (!k || seen.has(k) || heard(x.zh) === heard(s.zh)) continue;
    seen.add(k);
    others.push(x.tr);
  }
  // Closest in length first; random among near ties so rounds differ.
  const len = String(s.tr).length;
  others.sort((x, y) => Math.abs(x.length - len) - Math.abs(y.length - len) + (rand() - 0.5) * 12);
  const wrong = others.slice(0, n - 1);
  const opts = [...wrong];
  const a = Math.floor(rand() * (wrong.length + 1));
  opts.splice(a, 0, s.tr);
  return { opts, a };
}
