// Tone-pair and tone-sandhi drills, built from the HSK word list. Pure, tested in test/nada.test.js.
//
// Pairs: a two-syllable word is heard (hanzi hidden) and its tone pair is picked from four.
// Sandhi: a word is shown with its hanzi and the learner picks how it is said:
//   - two 3rd tones in a row: the first is said as a 2nd (你好 nǐ hǎo → ní hǎo; pinyin keeps 3);
//   - 不 is bú before a 4th tone, bù otherwise, and light (bu) inside 对不起 or 看不起;
//   - 一 is yí before a 4th tone, yì before a 1st, 2nd or 3rd, yī at the end of a word.
// The HSK sets already write 不 and 一 with the tone they are said with (bú kèqi, yíyàng), so
// that reading is the answer; a word whose reading does not follow the rule (一流 yīliú) is left out.

import { syllables, toneOf, baseOf, numToMark } from './pinyin.js';

const sylOf = (p) => syllables(String(p ?? '').replace(/['’]/g, ' '));
const hanOnly = (h) => /^\p{Script=Han}+$/u.test(String(h ?? ''));

/** Pinyin `p` with syllable `i` said in `tone` (5 = light), the rest written as it was. */
export function retone(p, i, tone) {
  const s = sylOf(p)[i];
  if (!s) return p;
  const said = numToMark(`${baseOf(s.text)}${tone}`);
  return p.slice(0, s.index) + said + p.slice(s.index + s.text.length);
}

/** "24" for xuéxiào, or null when the word is not two hanzi with two syllables. */
export function pairOf(w) {
  const chars = [...String(w.h ?? '')];
  const syl = sylOf(w.p);
  if (chars.length !== 2 || !hanOnly(w.h) || syl.length !== 2) return null;
  const t = syl.map((s) => toneOf(s.text));
  if (t[0] === 5) return null;
  return `${t[0]}${t[1]}`;
}

export const pairLabel = (pair) => [...pair].map((t) => (t === '5' ? 'ringan' : t)).join(' + ');

/** Every two-syllable word of `words`, once per hanzi, with its tone pair. */
export function pairItems(words) {
  const seen = new Set();
  const out = [];
  for (const w of words) {
    const pair = pairOf(w);
    if (!pair || seen.has(w.h)) continue;
    seen.add(w.h);
    out.push({ w, pair });
  }
  return out;
}

// 3 + 3 is said as 2 + 3, so the two sound the same and are never offered together.
const CLASH = { 33: '23', 23: '33' };
const ALL_PAIRS = [];
for (let a = 1; a <= 4; a++) for (let b = 1; b <= 5; b++) ALL_PAIRS.push(`${a}${b}`);

/** Four choices for `pair`: the answer and three that share one tone with it, in random order. */
export function pairChoices(pair, rand = Math.random) {
  const near = ALL_PAIRS.filter((x) => x !== pair && x !== CLASH[pair] && (x[0] === pair[0] || x[1] === pair[1]));
  const pick = [];
  const pool = [...near];
  while (pick.length < 3 && pool.length) pick.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  const opts = [pair, ...pick];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { opts, a: opts.indexOf(pair) };
}

/** Says how 不 (at syllable i, tones `t`) should sound, or null when the reading breaks the rule. */
function buRule(t, i) {
  const next = t[i + 1];
  if (t[i] === 5) return i > 0 && next ? { why: '不 di tengah ungkapan seperti ini (对不起, 看不起, 来不及) diucapkan ringan: bu.' } : null;
  const want = next === 4 ? 2 : 4;
  if (t[i] !== want) return null;
  return { why: want === 2 ? '不 diucapkan bú karena suku kata sesudahnya bernada 4.' : next ? '不 tetap bù karena suku kata sesudahnya bukan nada 4.' : '不 di akhir kata tetap bù.' };
}
function yiRule(t, i) {
  const next = t[i + 1];
  if (t[i] === 5) return i > 0 && next ? { why: '一 di antara kata kerja yang diulang (看一看) diucapkan ringan: yi.' } : null;
  const want = !next ? 1 : next === 4 ? 2 : next === 5 ? 0 : 4;
  if (t[i] !== want) return null;
  return { why: want === 1 ? '一 di akhir kata tetap yī.' : want === 2 ? '一 diucapkan yí karena suku kata sesudahnya bernada 4.' : '一 diucapkan yì karena suku kata sesudahnya bernada 1, 2, atau 3.' };
}

/**
 * One sandhi question for word `w`, or null: { w, kind: 't3' | 'bu' | 'yi', i, opts, a, why }.
 * `opts` are full pinyin readings of the word; `a` is the index of the one that is said.
 */
export function sandhiItem(w) {
  const chars = [...String(w.h ?? '')];
  const syl = sylOf(w.p);
  if (!hanOnly(w.h) || chars.length !== syl.length || chars.length < 2) return null;
  const t = syl.map((s) => toneOf(s.text));
  const uniq = (list) => [...new Set(list)];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '不' || ch === '一') {
      const rule = ch === '不' ? buRule(t, i) : yiRule(t, i);
      if (!rule) return null; // an exception such as 一流 yīliú or 一一 yīyī: not a drill for the rule
      const tones = ch === '不' ? [4, 2] : [1, 4, 2];
      if (t[i] === 5) tones.push(5);
      const opts = uniq(tones.map((x) => retone(w.p, i, x)));
      return { w, kind: ch === '不' ? 'bu' : 'yi', i, opts, a: opts.indexOf(retone(w.p, i, t[i])), why: rule.why };
    }
  }
  // Two 3rd tones in a row (but not three: how a run of three is said depends on the grouping).
  for (let i = 0; i < t.length - 1; i++) {
    if (t[i] !== 3 || t[i + 1] !== 3) continue;
    if (t[i + 2] === 3 || t[i - 1] === 3) return null;
    const said = retone(w.p, i, 2);
    const opts = [said, w.p, retone(said, i + 1, 2)];
    return { w, kind: 't3', i, opts, a: 0, written: w.p, why: `Dua nada 3 berurutan: yang pertama diucapkan seperti nada 2. Pinyin tetap ditulis ${w.p}.` };
  }
  return null;
}

/** Choices of a question in random order: { opts, a }. */
export function shuffled(q, rand = Math.random) {
  const opts = [...q.opts];
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { opts, a: opts.indexOf(q.opts[q.a]) };
}

/** All sandhi questions of `words`, once per hanzi. */
export function sandhiItems(words) {
  const seen = new Set();
  const out = [];
  for (const w of words) {
    if (seen.has(w.h)) continue;
    const q = sandhiItem(w);
    if (!q) continue;
    seen.add(w.h);
    out.push(q);
  }
  return out;
}

/** A round of `n` sandhi questions mixing the three kinds as evenly as the pool allows. */
export function sandhiRound(items, n, rand = Math.random) {
  const by = { t3: [], bu: [], yi: [] };
  for (const q of items) by[q.kind].push(q);
  for (const list of Object.values(by)) for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  const out = [];
  while (out.length < n && Object.values(by).some((l) => l.length)) for (const k of ['t3', 'bu', 'yi']) if (out.length < n && by[k].length) out.push(by[k].pop());
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
