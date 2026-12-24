// Pinyin helpers: tone numbers to tone marks, splitting into syllables, reading the tone of
// each syllable, and comparing a typed answer with the stored pinyin.

const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
const PLAIN = {};
for (const [base, row] of Object.entries(MARKS)) [...row].forEach((ch, i) => { PLAIN[ch] = [base, i + 1]; });
// The interjections 嗯 ńg/ňg/ǹg carry the tone on the n.
Object.assign(PLAIN, { 'ń': ['n', 2], 'ň': ['n', 3], 'ǹ': ['n', 4] });

const VOWELS = 'aeiouüv' + Object.values(MARKS).join('');
const V = `[${VOWELS}]`;
// One syllable: optional initial, a run of vowels, an optional final that is not the start
// of the next syllable, and an optional tone digit (0 or 5 = neutral).
export const SYLLABLE = new RegExp(`(?:zh|ch|sh|[bpmfdtnlgkhjqxzcsryw])?${V}+(?:ng(?!${V})|n(?!${V}))?(?:r(?!${V}))?[0-5]?|[ńňǹ]g?|\\bng?[0-5](?![a-z])`, 'giu');

export function syllables(text) {
  return [...String(text ?? '').matchAll(SYLLABLE)].map((m) => ({ text: m[0], index: m.index }));
}

/** Tone 1-4 of a syllable, or 5 for the neutral tone. */
export function toneOf(syl) {
  const s = syl.toLowerCase();
  for (const ch of s) if (PLAIN[ch]) return PLAIN[ch][1];
  const d = s.match(/[0-5]$/);
  if (d && d[0] !== '0') return Number(d[0]);
  return 5;
}

/** Letters only: no tone marks or digits, ü written as v. */
export function baseOf(syl) {
  let out = '';
  for (const ch of syl.toLowerCase()) {
    if (PLAIN[ch]) out += PLAIN[ch][0];
    else if (/[0-9]/.test(ch)) continue;
    else out += ch;
  }
  return out.replace(/ü/g, 'v').replace(/u:/g, 'v');
}

function markSyllable(body, tone) {
  if (tone < 1 || tone > 4) return body;
  const low = body.toLowerCase();
  if (low === 'n' || low === 'ng') return 'ńňǹ'[tone - 2] ? 'ńňǹ'[tone - 2] + body.slice(1) : body;
  let i = low.indexOf('a');
  if (i < 0) i = low.indexOf('e');
  if (i < 0 && low.includes('ou')) i = low.indexOf('o');
  if (i < 0) for (let k = low.length - 1; k >= 0; k--) if ('iouü'.includes(low[k])) { i = k; break; }
  if (i < 0) return body;
  const ch = body[i];
  const marked = MARKS[ch.toLowerCase()][tone - 1];
  return body.slice(0, i) + (ch === ch.toLowerCase() ? marked : marked.toUpperCase()) + body.slice(i + 1);
}

/** "ni3 hao3" -> "nǐ hǎo", "lv4" -> "lǜ". Text without tone digits is returned as is. */
export function numToMark(text) {
  const s = String(text ?? '');
  if (!/[0-5]/.test(s)) return s;
  return s.replace(/u:/gi, (m) => (m[0] === 'U' ? 'Ü' : 'ü')).replace(/v/g, 'ü').replace(/V/g, 'Ü')
    .replace(SYLLABLE, (syl) => {
      const d = syl.match(/[0-5]$/);
      return d ? markSyllable(syl.slice(0, -1), Number(d[0])) : syl;
    });
}

function keys(text) {
  // "dian3r" (tone digit typed before the erhua r) reads the same as "dianr3".
  return syllables(String(text ?? '').replace(/([0-5])r(?![a-zü])/gi, 'r$1')).map((s) => ({ base: baseOf(s.text), tone: toneOf(s.text) }));
}

// 不 (bu) and 一 (yi) change tone with the next syllable, so either written tone is accepted.
const SANDHI = { bu: [2, 4, 5], yi: [1, 2, 4, 5] };

/**
 * Does a typed answer match the stored pinyin? Accepts tone marks, tone numbers, spaces or
 * no spaces, and a missing neutral-tone digit. With strictTones false only letters count.
 */
export function pinyinMatches(typed, answer, { strictTones = true } = {}) {
  // "shéi/shuí": two accepted readings; any one of them counts.
  const alts = String(answer ?? '').split('/').filter((x) => x.trim());
  if (alts.length > 1) return alts.some((x) => pinyinMatches(typed, x, { strictTones }));
  const a = keys(answer);
  const t = keys(typed);
  if (!a.length || a.length !== t.length) return false;
  return a.every((x, i) => {
    const y = t[i];
    // Erhua: "yìdiǎn" for "yìdiǎnr" is accepted too.
    if (x.base !== y.base && !(x.base.length > 2 && x.base === `${y.base}r`)) return false;
    if (!strictTones || x.tone === y.tone) return true;
    const ok = SANDHI[x.base];
    return Boolean(ok && ok.includes(x.tone) && ok.includes(y.tone));
  });
}

const HAN = /\p{Script=Han}/u;

/**
 * Splits text into pieces tagged with a tone so the page can colour them. For hanzi the tones
 * come from the pinyin, but only when the syllable count matches the character count.
 */
export function tonePieces(text, kind, pinyin = '') {
  const s = String(text ?? '');
  if (kind === 'pinyin') {
    const out = [];
    let at = 0;
    for (const syl of syllables(s)) {
      if (syl.index > at) out.push({ text: s.slice(at, syl.index), tone: 0 });
      out.push({ text: syl.text, tone: toneOf(syl.text) });
      at = syl.index + syl.text.length;
    }
    if (at < s.length) out.push({ text: s.slice(at), tone: 0 });
    return out;
  }
  const chars = [...s];
  // Letters in the text (T形槽 "T xíngcáo") are not syllables.
  let py = String(pinyin ?? '').split('/')[0];
  for (const run of s.match(/[A-Za-z]+/g) || []) py = py.replace(new RegExp(`(^|\\s)${run}(?=\\s|$)`), '$1');
  const syls = syllables(py).map((x) => {
    const base = baseOf(x.text);
    return { tone: toneOf(x.text), rhotic: base.length > 2 && base.endsWith('r') };
  });
  // 儿 after a syllable written with -r (一点儿 yìdiǎnr) is part of that syllable.
  const out = [];
  let k = 0;
  for (const c of chars) {
    if (!HAN.test(c)) { out.push({ text: c, tone: 0 }); continue; }
    if ((c === '儿' || c === '兒') && k > 0 && syls[k - 1].rhotic && !syls[k - 1].er) { syls[k - 1].er = true; out.push({ text: c, tone: syls[k - 1].tone }); continue; }
    if (k >= syls.length) return [{ text: s, tone: 0 }];
    out.push({ text: c, tone: syls[k++].tone });
  }
  return k === syls.length ? out : [{ text: s, tone: 0 }];
}

export function hanCount(text) {
  return [...String(text ?? '')].filter((c) => HAN.test(c)).length;
}
