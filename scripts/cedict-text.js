// How the pinyin and the meanings of CC-CEDICT and CC-CIDICT are written in web/kamus.txt: as they are shown, so the
// app has nothing left to work out for 124,000 words when it reads the file. Tested in test/cedict.test.js.
import { numToMark } from '../web/lib/pinyin.js';

const VOWEL = /^[aeoāáǎàēéěèōóǒò]/i;
const LATIN = (s) => !/[1-5]$|^[,·|]$/.test(s);
const HUM = { m1: 'm̄', m2: 'ḿ', m3: 'm̌', m4: 'm̀' }; // 呣, a syllable without a vowel
/**
 * "tu2 shu1 guan3" → "túshūguǎn", "Xi1 an1" → "Xī'ān", "yi1 dian3 r5" → "yīdiǎnr", "Li3 Bai2" → "Lǐ Bái".
 * "|" stands for a space ("ji3 dian3 | le5" → "jǐdiǎn le"), and letters keep one ("D N A jian4 ding4" → "DNA jiàndìng").
 */
export function pinyinWord(num) {
  const syl = String(num || '').trim().split(/\s+/).filter(Boolean);
  let out = '';
  syl.forEach((s, k) => {
    if (/^r5$/i.test(s) && k) { out += 'r'; return; }
    if (/^[,·]$/.test(s)) { out += s === ',' ? ', ' : ' · '; return; }
    if (s === '|') { out += ' '; return; }
    if (k && syl[k - 1] !== '|' && LATIN(s) !== LATIN(syl[k - 1]) && !/^[,·]$/.test(syl[k - 1])) out += ' ';
    if (LATIN(s)) { out += s; return; }
    const m = HUM[s] || numToMark(s.replace(/5$/, ''));
    // Names keep a space between their parts: Zhōngguó Gòngchǎndǎng.
    if (k && /^[A-Z]/.test(s) && !/[\s]$/.test(out)) out += ' ';
    out += k && VOWEL.test(m) && !/[\s·,]$/.test(out) ? `'${m}` : m;
  });
  return out.replace(/\s+·\s+/g, ' · ');
}

const isHan = (c) => /\p{Script=Han}/u.test(c);
/** "副詞|副词" (traditional|simplified) is shown as 副词, "95後|95后" as 95后: what stands on both sides of "|" is the same word. */
const onlySimplified = (m) => m.replace(/([\p{L}\p{N}….。，、·∼～*-]+)\| ?([\p{L}\p{N}….。，、·∼～*-]+)/gu, (all, a, b) => {
  const [x, y] = [[...a], [...b]];
  for (let n = Math.min(x.length, y.length); n; n--) {
    const left = x.slice(-n);
    if (left.some(isHan) && left.every((c, i) => c === y[i] || (isHan(c) && isHan(y[i])))) return x.slice(0, -n).join('') + b;
  }
  return all;
});
/**
 * Cross references without their brackets: "CL:臺|台[tai2]" or "KP:臺|台[tai2]" → "kata penggolong: 台 tái",
 * "Taiwan dibaca [han4]" → "Taiwan dibaca hàn", "大S[Da4 S]" → "大S Dà S".
 */
export function plainDefs(m) {
  return onlySimplified(String(m))
    .replace(/(\p{Script=Han}+)\[([^\]]+)\]/gu, (_, s, p) => `${s} ${pinyinWord(p)}`)
    .replace(/(\S?)\[((?:[a-zA-Z:]+[1-5]? ?)+)\]/g, (all, b, p) => (/[1-5]/.test(p) ? `${b}${/[^\s(“"]/.test(b) ? ' ' : ''}${pinyinWord(p)}` : all))
    .replace(/\b(CL|KP):\s*/g, 'kata penggolong: ')
    .replace(/,(?=\p{Script=Han})/gu, ', ');
}
