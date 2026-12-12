// Logic for the listening and tone drills: which tones count as right for each syllable, and
// which other cards make fair choices when the question is "which word did you hear?".
import { syllables, toneOf, baseOf } from './pinyin.js';

const HAN = /\p{Script=Han}/u;

/**
 * The syllables of a card for the tone drill. Each has its letters without tone marks, the tone
 * as written, and every tone accepted: the written one, plus the spoken changes a learner hears
 * (不 bù → bú, 一 yī → yí/yì, and a 3rd tone before another 3rd tone said as a 2nd).
 */
export function toneTargets(p, h = '') {
  const syl = syllables(String(p ?? '').split('/')[0]).map((x) => {
    const base = baseOf(x.text);
    return { text: x.text, plain: base.replace(/v/g, 'ü'), tone: toneOf(x.text), rhotic: base.length > 2 && base.endsWith('r') };
  });
  // Line the hanzi up with the syllables (儿 after an -r syllable belongs to it).
  const chars = [];
  for (const c of String(h ?? '')) {
    if (!HAN.test(c)) continue;
    if (c === '儿' && chars.length && syl[chars.length - 1]?.rhotic) continue;
    chars.push(c);
  }
  const aligned = chars.length === syl.length;
  return syl.map((s, i) => {
    const ch = aligned ? chars[i] : '';
    const accept = new Set([s.tone]);
    if (ch === '不' && s.tone !== 5) [2, 4].forEach((t) => accept.add(t));
    if (ch === '一' && s.tone !== 5) [1, 2, 4].forEach((t) => accept.add(t));
    if (s.tone === 3 && syl[i + 1]?.tone === 3) accept.add(2);
    return { text: s.text, plain: s.plain, tone: s.tone, char: ch, accept: [...accept].sort() };
  });
}

/** True for each syllable whose picked tone is accepted. */
export function gradeTones(targets, picks) {
  return targets.map((t, i) => t.accept.includes(Number(picks[i])));
}

/** How a word sounds, ignoring spacing and case: cards that sound alike are not fair choices. */
export function soundKey(p) {
  return String(p ?? '').split('/')[0].toLowerCase().replace(/[^\p{L}]/gu, '');
}

/** Up to `n - 1` other cards that neither look nor sound like `c`, mixed in with `c`. */
export function listenChoices(c, cards, n = 4, rand = Math.random) {
  const seen = new Set([soundKey(c.p)]);
  const seenH = new Set([c.h]);
  const pool = cards.filter((x) => x.id !== c.id).map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const picks = [];
  for (const o of pool) {
    if (picks.length === n - 1) break;
    const k = soundKey(o.p);
    if (seen.has(k) || seenH.has(o.h)) continue;
    seen.add(k); seenH.add(o.h); picks.push(o);
  }
  return [c, ...picks].map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

/** The hanzi of a card that stroke practice can draw, in order. */
export function writableChars(h) {
  return [...String(h ?? '')].filter((c) => HAN.test(c));
}
