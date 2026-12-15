// Sentence drills (Susun kalimat, Dikte) built from the graded readings in readings.json, where
// every sentence is [中文, [[word, pinyin], ...], terjemahan]. Pure, tested in test/sentence.test.js.

import { pinyinMatches } from './pinyin.js';

const HAN = /\p{Script=Han}/u;
/** A token that is a word, not punctuation. */
export const isWord = (t) => HAN.test(t[0]);

/** Sentences of one HSK level that are a good length for a drill (3 to 12 words, 16 from HSK 3). */
export function sentencesOf(readings, lv) {
  const out = [];
  const max = lv <= 2 ? 12 : 16;
  for (const p of readings) {
    if (p.lv !== lv) continue;
    p.ps.forEach((para) => para.forEach(([zh, words, tr], k) => {
      const n = words.filter(isWord).length;
      // A sentence cut from the middle of a longer quotation has an unpaired quote mark: skip it.
      const paired = (zh.match(/“/g) || []).length === (zh.match(/”/g) || []).length;
      if (n >= 3 && n <= max && paired) out.push({ id: `${p.id}:${out.length}:${k}`, zh, words, tr });
    }));
  }
  return out;
}

/** The words of a sentence in a shuffled order that differs from the sentence whenever it can. */
export function tilesFor(words, rand = Math.random) {
  const list = words.filter(isWord).map((t, k) => ({ k, w: t[0] }));
  const right = list.map((x) => x.w).join('');
  for (let tries = 0; tries < 8; tries++) {
    const b = [...list];
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    if (b.map((x) => x.w).join('') !== right || new Set(list.map((x) => x.w)).size < 2) return b;
  }
  return [...list].reverse();
}

/** Is the picked order right? Compared as text, so two identical words can swap places. */
export const orderOk = (picked, words) => picked.join('') === words.filter(isWord).map((t) => t[0]).join('');

/** The sentence's pinyin without punctuation, one word per space. */
export const sentencePinyin = (words) => words.filter(isWord).map((t) => t[1]).join(' ');

export const hanziOnly = (s) => [...String(s ?? '')].filter((ch) => HAN.test(ch)).join('');

/** Typed hanzi against the sentence: how many characters are right (longest common subsequence). */
export function dictationScore(typed, zh) {
  const a = [...hanziOnly(typed)];
  const b = [...hanziOnly(zh)];
  const row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = a[i - 1] === b[j - 1] ? diag + 1 : Math.max(row[j], row[j - 1]);
      diag = tmp;
    }
  }
  const right = row[b.length];
  return { ok: a.join('') === b.join(''), right, total: b.length };
}

/** Typed pinyin of a whole sentence; punctuation and capitals do not matter. */
export const pinyinSentenceOk = (typed, words, strictTones) =>
  pinyinMatches(String(typed ?? '').replace(/[,.!?;:，。！？；：、"“”'‘’()（）-]/g, ' ').toLowerCase(), sentencePinyin(words).toLowerCase(), { strictTones });
