// The full dictionary for the Cari screen: web/cedict.txt (built by scripts/cedict.js) holds about
// 124,000 words, most common first, with Indonesian meanings: from CC-CIDICT, translated for this
// app ("xk"), or a term ("xt") or phrase ("xf") written for it. A new word still in English would be marked "en"; the test keeps those at none. Pure,
// tested in test/cedict.test.js.
import { numToMark } from './pinyin.js';

/**
 * Parses cedict.txt into [{ h, t, p, m, ced, en, i }]: h simplified, t traditional ('' when the same),
 * p pinyin with tone marks as one word ("túshūguǎn"), m the meanings, en true when they are English,
 * i the line's rank (0 = most common); added: written for this app; phrase: more than one word (几点了).
 */
export function parseCedict(text) {
  const out = [];
  for (const line of String(text).split('\n')) {
    if (!line || line[0] === '#') continue;
    const [h, t, p, m, en] = line.split('\t');
    if (!h || !m) continue;
    out.push({ h, t: t || '', p: pinyinWord(p), m: plainDefs(m), ced: true, en: en === 'en', xk: en === 'xk', i: out.length });
    if (en === 'xt' || en === 'xf') Object.assign(out[out.length - 1], { added: true, phrase: en === 'xf' });
  }
  return out;
}

const VOWEL = /^[aeoāáǎàēéěèōóǒò]/i;
const LATIN = (s) => !/[1-5]$|^[,·|]$/.test(s);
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
    const m = numToMark(s.replace(/5$/, ''));
    // Names keep a space between their parts: Zhōngguó Gòngchǎndǎng.
    if (k && /^[A-Z]/.test(s) && !/[\s]$/.test(out)) out += ' ';
    out += k && VOWEL.test(m) && !/[\s·,]$/.test(out) ? `'${m}` : m;
  });
  return out.replace(/\s+·\s+/g, ' · ');
}

/** Cross references read better without the brackets: "CL:臺|台[tai2]" or "KP:臺|台[tai2]" → "kata penggolong: 台 tái",
 *  "Taiwan dibaca [han4]" → "Taiwan dibaca hàn". */
export function plainDefs(m) {
  return String(m)
    .replace(/(\p{Script=Han}+)\|(\p{Script=Han}+)\[([^\]]+)\]/gu, (_, t, s, p) => `${s} ${pinyinWord(p)}`)
    .replace(/(\p{Script=Han}+)\[([^\]]+)\]/gu, (_, s, p) => `${s} ${pinyinWord(p)}`)
    .replace(/\[((?:[a-zA-Z:]+[1-5] ?)+)\]/g, (_, p) => pinyinWord(p))
    .replace(/\b(CL|KP):\s*/g, 'kata penggolong: ')
    .replace(/,(?=\p{Script=Han})/gu, ', ');
}

/** Lookup by simplified or traditional word, for the word page and for splitting sentences. */
export function indexCedict(entries) {
  const map = new Map();
  const put = (k, e) => { const l = map.get(k); if (l) l.push(e); else map.set(k, [e]); };
  for (const e of entries) {
    put(e.h, e);
    if (e.t) put(e.t, e);
  }
  map.maxLen = 8;
  return map;
}
