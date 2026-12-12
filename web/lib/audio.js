// Recorded pronunciation, chosen from the card's pinyin so a word is never read with the wrong
// reading (只 zhī and 只 zhǐ sound different). Order of trust:
//   1. a recording of the whole word, kept by scripts/audio.js only when CC-CEDICT gives the
//      word exactly one reading and it is the card's pinyin (index.w[h] holds that pinyin);
//   2. one recording per syllable of the card's pinyin, with the 3rd-tone sandhi applied;
//   3. otherwise nothing: the caller falls back to the device voice.
// Pure, tested in test/audio.test.js.

import { syllables, toneOf, baseOf } from './pinyin.js';

const HAN = /\p{Script=Han}/gu;

/** "nǐ hǎo" → ["ni3", "hao3"]; neutral tone is 5. */
export const sylKeys = (p) => syllables(String(p ?? '').replace(/['’]/g, ' ')).map((s) => `${baseOf(s.text)}${toneOf(s.text)}`);

/** Two readings are the same word when only a neutral tone differs: xuéshēng / xuésheng, not zhī / zhǐ. */
export const sameReading = (a, b) => a.length === b.length && a.every((k, i) => {
  const x = k.slice(0, -1); const y = b[i].slice(0, -1);
  return x === y && (k === b[i] || k.endsWith('5') || b[i].endsWith('5'));
});

/** Card pinyin in the form the index stores: "ni3 hao3". */
export const pyKey = (p) => sylKeys(p).join(' ');

/** 3rd tone before a 3rd tone is said as a 2nd: 你好 ni3 hao3 → ni2 hao3; in a run all but the last. */
export function sandhi3(keys) {
  const out = [...keys];
  for (let i = 0; i < out.length - 1; i++) if (out[i].endsWith('3') && out[i + 1].endsWith('3')) out[i] = `${out[i].slice(0, -1)}2`;
  return out;
}

/**
 * How to say hanzi `h` with pinyin `p`: { word: h } for a whole-word recording, { syl: [keys] }
 * for syllable recordings in order, or null when no recording fits.
 */
export function audioPlan(h, p, index) {
  if (!index || !h || !p) return null;
  const word = String(h).trim();
  const keys = sylKeys(p);
  if (!keys.length) return null;
  if (index.w?.[word] && index.w[word] === keys.join(' ')) return { word };
  // Every hanzi needs its own syllable (erhua 一点儿 yìdiǎnr has fewer syllables than hanzi),
  // and nothing but hanzi may be in the word.
  const han = word.match(HAN) || [];
  if (han.length !== [...word].length || han.length !== keys.length) return null;
  const syl = sandhi3(keys);
  const have = index.sset || (index.sset = new Set(index.s || []));
  return syl.every((k) => have.has(k)) ? { syl } : null;
}
