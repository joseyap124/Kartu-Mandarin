// Word search for the Cari screen: by hanzi, by pinyin (with or without tones, tone numbers
// allowed), or by Indonesian meaning. Pure, so it is tested in test/search.test.js.
import { numToMark } from './pinyin.js';

const strip = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
/** Pinyin without tones, spaces or apostrophes: "Nǐ hǎo" -> "nihao"; ü counts as u or v. */
export const plainPy = (s) => strip(String(s).toLowerCase().replace(/[ǖǘǚǜü]/g, 'v')).replace(/[\s'’\-·.,!?0-5]/g, '');
const tonedPy = (s) => numToMark(String(s).toLowerCase()).normalize('NFC').replace(/[\s'’\-·.,!?]/g, '');
/**
 * The possible root words of an Indonesian word, the word itself included: "menunggu" gives
 * tunggu, "pertemuan" gives temu, "makanan" gives makan. Prefixes with a nasal (meN-, peN-) are
 * ambiguous ("mengirim" is kirim, "mengambil" is ambil), so every likely root is given; a search
 * matches when the query and a word in the meaning share one of at least four letters.
 */
export function idRoots(word) {
  const out = new Set([word]);
  const add = (x) => { if (x.length >= 3) out.add(x); };
  const unfix = (w) => {
    const m = /^(me|pe)(ny|ng|m|n)?(.*)$/.exec(w);
    if (m && w.length > 4) {
      const [, , nas, r] = m;
      const v = /^[aeiou]/.test(r);
      if (nas === 'ny' && v) add(`s${r}`);
      else if (nas === 'ng') { add(r); if (v) add(`k${r}`); }
      else if (nas === 'm') { if (v) add(`p${r}`); else if (/^[bfp]/.test(r)) add(r); }
      else if (nas === 'n') { if (v) add(`t${r}`); else if (/^[dcjtsz]/.test(r)) add(r); }
      else if (!nas && w.startsWith('me') && /^[lrwy]/.test(r)) add(r);
    }
    // be-/pe- before r-less roots: bekerja, pekerja → kerja; belajar, pelajar → ajar.
    if (/^(be|pe)la/.test(w)) add(w.slice(3));
    else if (/^(be|pe)ker/.test(w)) add(w.slice(2));
    for (const pre of ['ber', 'per', 'ter', 'di', 'ke', 'se']) if (w.startsWith(pre) && w.length - pre.length >= 4) add(w.slice(pre.length));
  };
  const base = word.replace(/(lah|kah|nya)$/, '');
  if (base !== word && base.length >= 4) add(base);
  // One suffix, the longest that fits: "dengarkan" loses -kan, not -an.
  const unsuf = (w) => { const suf = ['kan', 'an', 'i'].find((x) => w.endsWith(x)); if (suf && w.length - suf.length >= 4) add(w.slice(0, -suf.length)); };
  for (const w of [...out]) unsuf(w);
  for (const w of [...out]) unfix(w);
  // Prefix and suffix together: "pertemuan" → temuan → temu.
  for (const w of [...out]) if (w !== word) unsuf(w);
  return out;
}
export const sharesRoot = (a, b) => { for (const x of a) if (x.length >= 4 && b.has(x)) return true; return false; };
const hasTone = (s) => /[0-5]|[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(s);
// HSK levels first, then the topic sets (Laboratorium, Permesinan, Chengyu), then the user's own sets.
const level = (w) => Number(/^hsk(\d)/.exec(w.deck || '')?.[1] || (/^(lab|mesin|cy)-/.test(w.deck || '') ? 7 : 9));

// A hanzi query only matches entries that hold its first character, so each list is indexed by
// character once (simplified and traditional forms): a search then reads a few hundred entries
// instead of all 120,000. Lists are never changed in place (the app makes a new one), so the
// index is kept per list.
const charIndex = new WeakMap();
const addChars = (m, w) => {
  for (const ch of w.t ? w.h + w.t : w.h) {
    const a = m.get(ch);
    if (!a) m.set(ch, [w]);
    else if (a[a.length - 1] !== w) a.push(w); // a word with the same hanzi twice (谢谢) once
  }
};
function byChar(list) {
  let m = charIndex.get(list);
  if (m) return m;
  m = new Map();
  for (const w of list) addChars(m, w);
  charIndex.set(list, m);
  return m;
}
// For a pinyin or meaning query, the large list (CC-CEDICT) is searched as one long text: every
// entry's plain pinyin, and every entry's lower-case meaning, joined with a separator. Finding the
// query in that text (native indexOf) gives the few entries worth scoring, instead of scoring all
// 120,000 one by one. Built by prepareSearch; until then a search reads the whole list.
const SEP = '\u0001';
const textIndex = new WeakMap();
function buildText(list) {
  const pp = []; const ml = [];
  const ppOff = new Int32Array(list.length); const mlOff = new Int32Array(list.length);
  let a = 0; let b = 0;
  list.forEach((w, i) => {
    ppOff[i] = a + 1; mlOff[i] = b + 1;
    a += w._pp.length + 1; b += w._ml.length + 1;
    pp.push(w._pp); ml.push(w._ml);
  });
  // Characters past Latin-1 (a few meanings quote hanzi) become a stand-in of the same length, so
  // the text is stored one byte per character and searched about twice as fast; a query with such
  // a character reads the whole list instead.
  const narrow = (t) => t.replace(/[^\u0000-\u00ff]/g, '\u0002');
  textIndex.set(list, { pp: narrow(SEP + pp.join(SEP)), ppOff, ml: narrow(SEP + ml.join(SEP)), mlOff });
}
/** The entry whose text starts at or before position i. */
const entryAt = (off, i) => {
  let lo = 0; let hi = off.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (off[mid] <= i) lo = mid; else hi = mid - 1; }
  return lo;
};
/** Marks the entries whose text holds `needle` (or a match of the global regex `re`). */
function mark(text, off, needle, seen) {
  if (typeof needle === 'string') {
    // A needle that starts with the separator (a pinyin prefix) is found just before its entry.
    const lead = needle[0] === SEP ? 1 : 0;
    for (let i = text.indexOf(needle); i !== -1;) {
      const k = entryAt(off, i + lead);
      seen[k] = 1;
      i = k + 1 < off.length ? text.indexOf(needle, off[k + 1] - lead) : -1;
    }
    return;
  }
  needle.lastIndex = 0;
  for (let m = needle.exec(text); m;) {
    const k = entryAt(off, m.index);
    seen[k] = 1;
    if (k + 1 >= off.length) break;
    needle.lastIndex = off[k + 1];
    m = needle.exec(text);
  }
}
const knownIndex = new WeakMap();
const knownOf = (words) => {
  let m = knownIndex.get(words);
  if (!m) knownIndex.set(words, m = new Map(words.map((w) => [`${w.h}|${w._pp ?? (w._pp = plainPy(w.p))}`, w])));
  return m;
};
/**
 * Prepares the lists for searching ahead of time: the hanzi index, and each entry's plain pinyin
 * and lower-case meaning, which a search would otherwise work out on its first run (about 0.2 s
 * for 120,000 entries). A generator that yields every few thousand entries, so the app can do it
 * in idle moments without holding up a tap.
 */
export function* prepareSearch(words, extra) {
  knownOf(words);
  for (const list of [words, extra]) {
    if (!list || charIndex.has(list)) continue;
    const m = new Map();
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      addChars(m, w);
      w._pp ??= plainPy(w.p);
      w._ml ??= strip(String(w.m).toLowerCase());
      if (i % 1000 === 999) yield;
    }
    if (!charIndex.has(list)) charIndex.set(list, m);
    if (list === extra && !textIndex.has(list)) { yield; buildText(list); }
  }
}

/**
 * words: [{ h, p, m, deck }]. Returns the best matches first: exact before prefix before
 * "contains", lower HSK levels first among equals. extra: more entries (CC-CEDICT, see cedict.js),
 * ranked after the HSK words among equals, most common first; a word already in words with the
 * same reading is left out.
 */
export function searchWords(words, query, limit = 60, extra = null) {
  const q = String(query || '').trim();
  if (!q) return [];
  const han = /\p{Script=Han}/u.test(q);
  const ql = strip(q.toLowerCase());
  const qp = plainPy(q);
  const qt = hasTone(q) ? tonedPy(q) : '';
  const pyOk = /^[a-zü:\s'’0-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/i.test(q) && qp.length > 0;
  // One Indonesian word: also words with the same root (menunggu ↔ tunggu), after exact matches.
  const roots = /^\p{L}{3,}$/u.test(ql) ? idRoots(ql) : null;
  // A meaning holds the root itself, or with its first letter melted into meN-/peN- (tunggu → nunggu).
  const NASAL = { k: 'ng', p: 'm', t: 'n', s: 'ny' };
  const rootKeys = roots ? [...roots].filter((x) => x.length >= 4).flatMap((x) => (NASAL[x[0]] ? [x, NASAL[x[0]] + x.slice(1)] : [x])) : [];
  const rootRe = rootKeys.length ? new RegExp(rootKeys.join('|')) : null;
  const word = ql.length > 2 ? new RegExp(`\\b${ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) : null;
  const score = (w, own) => {
    let sc = Infinity;
    if (han) {
      if (w.h === q || w.t === q) sc = 0;
      else if (w.h.startsWith(q) || w.t?.startsWith(q)) sc = 1;
      else if (w.h.includes(q) || w.t?.includes(q)) sc = 2;
      return sc;
    }
    if (pyOk) {
      const wp = w._pp ?? (w._pp = plainPy(w.p));
      if (wp === qp || (wp.startsWith(qp) && wp.length > qp.length)) {
        const wt = qt ? (w._tp ?? (w._tp = tonedPy(w.p))) : '';
        if (!qt || wt.startsWith(qt)) sc = wp === qp ? (qt && wt === qt ? 0 : 0.5) : 2;
      }
    }
    const m = w._ml ?? (w._ml = strip(String(w.m).toLowerCase()));
    if (!m.includes(ql)) return rootRe && rootRe.test(m) ? Math.min(sc, rootScore(w, m)) : sc;
    // Words in brackets only qualify a meaning: "(computer) disk" is not "computer".
    const parts = w._mp ?? (w._mp = m.replace(/\([^)]*\)/g, ' ').split(/\s*[,;/]\s*/).map((x) => x.trim().replace(/^to /, '')).filter(Boolean));
    // A name ("Medan, kota di …", "Bali, provinsi …") the query spells out comes before a common
    // word with that meaning (medan "terrain") and before a pinyin match (巴黎 bālí). Only words with
    // capital pinyin are names: "Saya (sebutan diri seorang janda)" is not one.
    const names = w._np ?? (w._np = !/^\p{Lu}/u.test(w.p) ? [] : String(w.m).replace(/\([^)]*\)/g, ' ').split(/\s*[,;/]\s*/).filter((x) => /^\p{Lu}/u.test(x.trim())).map((x) => strip(x.trim().toLowerCase())));
    // The word's only meaning, but not for a dictionary entry: a rare word that means just "besar"
    // would come before 大 "besar; agung".
    if (own && m === ql) sc = Math.min(sc, 0.25);
    // A place in Indonesia before a namesake elsewhere: Bali the island before Bali (Pali) in Taiwan.
    else if (names.includes(ql)) sc = Math.min(sc, /Indonesia/.test(w.m) ? 0.35 : 0.4);
    else if (parts.includes(ql)) sc = Math.min(sc, 0.5);
    else if (parts.some((x) => x.startsWith(ql))) sc = Math.min(sc, 1.5);
    else if (word && word.test(m)) sc = Math.min(sc, 3);
    return sc;
  };
  // Same root: 1 when a whole meaning is that word ("menunggu" for tunggu), 3.5 when it is one word
  // of a longer meaning.
  const rootScore = (w, m) => {
    const parts = w._mp ?? (w._mp = m.replace(/\([^)]*\)/g, ' ').split(/\s*[,;/]\s*/).map((x) => x.trim().replace(/^to /, '')).filter(Boolean));
    if (parts.some((x) => /^\p{L}+$/u.test(x) && sharesRoot(roots, idRoots(x)))) return 1;
    return (m.match(/\p{L}{4,}/gu) || []).some((x) => sharesRoot(roots, idRoots(x))) ? 3.5 : Infinity;
  };
  const hits = [];
  const first = han ? [...q][0] : '';
  const pool = (list) => {
    if (han) return byChar(list).get(first) || [];
    const ix = textIndex.get(list);
    if (!ix || ql.length < 2 || /[^\u0000-\u00ff]/.test(ql + qp)) return list;
    const seen = new Uint8Array(list.length);
    mark(ix.ml, ix.mlOff, ql, seen);
    for (const key of rootKeys) mark(ix.ml, ix.mlOff, key, seen); // what rootRe matches, one word at a time
    if (pyOk) mark(ix.pp, ix.ppOff, SEP + qp, seen);
    const out = [];
    for (let i = 0; i < list.length; i++) if (seen[i]) out.push(list[i]);
    return out;
  };
  for (const w of pool(words)) {
    const sc = score(w, true);
    if (sc < Infinity) hits.push([sc, level(w), [...w.h].length, w]);
  }
  if (extra) {
    // A CEDICT entry for a word the app already has stands for that word: an English search
    // ("library") then finds 图书馆 with its Indonesian meaning.
    const known = knownOf(words);
    for (const w of pool(extra)) {
      const sc = score(w, false);
      if (sc === Infinity) continue;
      const same = known.get(`${w.h}|${w._pp ?? (w._pp = plainPy(w.p))}`);
      if (same) hits.push([sc, level(same), [...same.h].length, same]);
      else hits.push([sc, 10, w.i, w]);
    }
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  // One row per word and reading: the same word in an HSK chapter, a topic set and the user's own
  // set (or in two sets) is shown once, from the source ranked first.
  const seen = new Set();
  const key = (w) => `${w.h}|${w._tp ?? (w._tp = tonedPy(w.p))}`;
  return hits.filter((x) => !seen.has(key(x[3])) && seen.add(key(x[3]))).slice(0, limit).map((x) => x[3]);
}

/** Words (other than the word itself) that contain this hanzi, easiest level first. */
export function wordsWithChar(words, ch, self = '', limit = 24) {
  const seen = new Set();
  return words
    .filter((w) => w.h !== self && w.h.includes(ch) && !seen.has(w.h) && seen.add(w.h))
    .sort((a, b) => level(a) - level(b) || [...a.h].length - [...b.h].length)
    .slice(0, limit);
}

/** HSK level label from a set id like "hsk3-05", or ''. */
export const levelOf = (deck) => (/^hsk(\d)/.exec(deck || '') ? `HSK ${/^hsk(\d)/.exec(deck)[1]}` : '');

/**
 * Words that contain the word h (not h itself): the app's words first, easiest level first, then
 * CC-CEDICT entries (extra), most common first. One row per word.
 */
export function wordsContaining(words, extra, h, limit = 60) {
  if (!h) return [];
  const seen = new Set([h]);
  const own = words.filter((w) => w.h.includes(h) && !seen.has(w.h) && seen.add(w.h))
    .sort((a, b) => level(a) - level(b) || [...a.h].length - [...b.h].length);
  const more = [];
  for (const w of extra || []) {
    if (own.length + more.length >= limit) break;
    if (w.h.includes(h) && !seen.has(w.h) && seen.add(w.h)) more.push(w);
  }
  return [...own, ...more].slice(0, limit);
}

/**
 * Example sentences that use the word h, from the graded readers (readings.json): a sentence
 * counts when one of its words is h, or, for longer words, when its text contains h. Easiest
 * level first. Returns [{ zh, words, tr, id, t, lv }].
 */
export function sentencesWith(readings, h, limit = 40) {
  if (!h) return [];
  const out = [];
  const seen = new Set();
  for (const r of [...(readings || [])].sort((a, b) => (a.lv || 9) - (b.lv || 9))) {
    for (const para of r.ps || []) {
      for (const [zh, words, tr] of para) {
        if (seen.has(zh)) continue;
        if (!(words || []).some(([w]) => w === h) && !([...h].length > 1 && zh.includes(h))) continue;
        seen.add(zh);
        out.push({ zh, words, tr, id: r.id, t: r.t, lv: r.lv });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}
