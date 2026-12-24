// Recorded pronunciation, chosen from the card's pinyin so a word is never read with the wrong
// reading (只 zhī and 只 zhǐ sound different). Order of trust:
//   1. a file for the whole word: a recording of it, or one that scripts/audio.js put together from
//      the same speaker's other words. index.w holds the pinyin it says; a second reading of the same
//      hanzi is named with a 2: { 地方: "di4 fang5", 地方2: "di4 fang1" };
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
 * How to say hanzi `h` with pinyin `p`: { word: name } for a whole-word file, { syl: [keys] }
 * for syllable recordings in order, or null when no recording fits. A card with two readings
 * (谁 shéi/shuí) is said with the first one that has a recording.
 */
export function audioPlan(h, p, index) {
  if (!index || !h || !p) return null;
  const [first, ...more] = String(p).split('/');
  if (more.length) return audioPlan(h, first, index) || audioPlan(h, more.join('/'), index);
  const word = String(h).trim();
  const keys = sylKeys(p);
  if (!keys.length) return null;
  const name = [word, `${word}2`].find((n) => index.w?.[n] === keys.join(' '));
  if (name) return { word: name };
  // Every hanzi needs its own syllable (erhua 一点儿 yìdiǎnr has fewer syllables than hanzi),
  // and nothing but hanzi may be in the word.
  const han = word.match(HAN) || [];
  if (han.length !== [...word].length || han.length !== keys.length) return null;
  const syl = sandhi3(keys);
  const have = index.sset || (index.sset = new Set(index.s || []));
  return syl.every((k) => have.has(k)) ? { syl } : null;
}

/**
 * How to say a sentence from recordings, given its words as [[hanzi, pinyin], ...] (the form the
 * graded readings store). Returns a list of { word } / { syl } plans and { pause: ms } for
 * punctuation, or null when any word has no recording (the caller then uses the device voice).
 * The readings already write 不 and 一 with their changed tones (bú shì, yí ge); the 3rd-tone
 * sandhi is applied here across word boundaries too (我很好 wǒ hěn hǎo → wó hén hǎo), which is
 * the textbook rule; real speech groups words more loosely, so this is an approximation.
 */
export function sentencePlan(words, index) {
  if (!index || !Array.isArray(words) || !words.length) return null;
  const have = index.sset || (index.sset = new Set(index.s || []));
  const toks = [];
  for (const w of words) {
    const h = String(w?.[0] ?? '').trim();
    if (!h) continue;
    if (!/\p{Script=Han}/u.test(h)) {
      if (!/^[\p{P}\s]+$/u.test(h)) return null; // digits or Latin letters: leave to the device voice
      const ms = /[。！？!?；;…]/u.test(h) ? 450 : 250;
      if (toks.length && !toks[toks.length - 1].pause) toks.push({ pause: ms });
      continue;
    }
    const keys = sylKeys(w[1]);
    if (!keys.length) return null;
    // The second half of a repeated verb is toneless (看看 kàn kan). Hardly any such syllable is recorded, so it is said in full.
    const last = toks[toks.length - 1];
    if (last?.h === h && keys.length === 1 && keys[0].endsWith('5') && !have.has(keys[0])) toks.push({ ...last });
    else toks.push({ h, p: w[1], keys });
  }
  while (toks.length && toks[toks.length - 1].pause) toks.pop();
  if (!toks.length) return null;
  const out = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.pause) { out.push(t); continue; }
    const next = toks[i + 1];
    const before3 = t.keys[t.keys.length - 1].endsWith('3') && next && !next.pause && next.keys[0].endsWith('3');
    if (!before3) {
      const plan = audioPlan(t.h, t.p, index);
      if (!plan) return null;
      out.push(plan);
      continue;
    }
    const han = t.h.match(HAN) || [];
    if (han.length !== [...t.h].length || han.length !== t.keys.length) return null;
    const syl = sandhi3(t.keys);
    syl[syl.length - 1] = `${syl[syl.length - 1].slice(0, -1)}2`;
    if (!syl.every((k) => have.has(k))) return null;
    out.push({ syl });
  }
  return out;
}
