// Word search for the Cari screen: by hanzi, by pinyin (with or without tones, tone numbers
// allowed), or by Indonesian meaning. Pure, so it is tested in test/search.test.js.
import { numToMark } from './pinyin.js';

const strip = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
/** Pinyin without tones, spaces or apostrophes: "Nǐ hǎo" -> "nihao"; ü counts as u or v. */
export const plainPy = (s) => strip(String(s).toLowerCase().replace(/[ǖǘǚǜü]/g, 'v')).replace(/[\s'’\-·.,!?0-5]/g, '');
const tonedPy = (s) => numToMark(String(s).toLowerCase()).normalize('NFC').replace(/[\s'’\-·.,!?]/g, '');
// Words that only look as if they had an affix: "masalah" has nothing to do with "masa", "berangkat" (to
// leave) is not said of lifting (angkat).
const WHOLE = new Set(`masalah makalah majalah sekolah setelah sebelah langkah kuliah jumlah tetapi seperti sekali bagai berikan melalui bukan ikan akan makan mereka sekarang
ketika selalu kepada kemudian sedang kalian terlalu sering penting kepala sedikit tangan perempuan keluar belakang menang segala selesai polisi nilai
senang selatan menteri terbang perangkat berangkat kursi belanda santai ringan sebentar mandiri perlahan seksi kering perdana menara kendali abadi
bukankah kasihan lengan dimensi seragam serang ketimbang divisi ramai serangga memori permisi misteri pengantin perkara senyawa andai sekadar ekspresi
tunai balai seberang kuningan perwira perawan permata persegi sekutu lebaran selaku semata tingkah durian wangi beruang kemeja penjuru melayu berlian
kalori kenyang percuma perkasa keponakan bagasi kerang keranjang mentega selang alangkah bangkai sekarat kebaya mentari seraya jerami selai lalai
petisi bikini kelabu serasi kenang selaras komedian safari belalang empati arisan perdata rambutan patungan serakah risalah mendung beringin selokan
setapak penghulu selada analogi beranda selebaran gulai belantara mentimun merica sembah terasi selancar permadani gadai kerangka
masakan pening keburu cukai merana kecapi`.split(/\s/));
/**
 * The possible root words of an Indonesian word, the word itself included: "menunggu" gives
 * tunggu, "pertemuan" gives temu, "makanan" gives makan. Prefixes with a nasal (meN-, peN-) are
 * ambiguous ("mengirim" is kirim, "mengambil" is ambil), so every likely root is given; a search
 * matches when the query and a word in the meaning share one of at least four letters.
 */
export function idRoots(word) {
  const out = new Set([word]);
  if (WHOLE.has(word)) return out;
  const add = (x) => { if (x.length >= 3) out.add(x); };
  const unfix = (w) => {
    const m = /^(me|pe)(ny|ng|m|n)?(.*)$/.exec(w);
    if (m && w.length > 4) {
      const [, , nas, r] = m;
      const v = /^[aeiou]/.test(r);
      // The first letter melted away (memilih: pilih, menunggu: tunggu, menyapu: sapu) or was there all along (memasak: masak).
      if (nas && nas !== 'ng' && v) add(nas + r);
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
  const base = word.replace(/(lah|kah|nya|pun)$/, '');
  if (base !== word && base.length >= 4) add(base);
  // -kan or -an: dengarkan is dengar, gerakan is gerak, so both are tried.
  const unsuf = (w) => { for (const suf of w.endsWith('kan') ? ['kan', 'an'] : w.endsWith('an') ? ['an'] : w.endsWith('i') ? ['i'] : []) if (w.length - suf.length >= 4) add(w.slice(0, -suf.length)); };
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
const LETTER = /\p{L}/u;
/** Marks the entries whose text holds `needle`; from = only at the start of a word, to = only at its end. */
function mark(text, off, needle, seen, from = false, to = false) {
  // A needle that starts with the separator (a pinyin prefix) is found just before its entry.
  const lead = needle[0] === SEP ? 1 : 0;
  const n = off.length; let k = 0;
  for (let i = text.indexOf(needle); i !== -1;) {
    if ((from && LETTER.test(text[i - 1])) || (to && LETTER.test(text[i + needle.length] || ''))) { i = text.indexOf(needle, i + 1); continue; }
    // The entry this place belongs to: hits come in order, so step on from the last one, faster and faster.
    let step = 1;
    while (k + step < n && off[k + step] <= i + lead) { k += step; step *= 2; }
    for (; step; step >>= 1) if (k + step < n && off[k + step] <= i + lead) k += step;
    seen[k] = 1;
    i = k + 1 < n ? text.indexOf(needle, off[k + 1] - 1) : -1;
  }
}
const knownIndex = new WeakMap();
const knownOf = (words) => {
  let m = knownIndex.get(words);
  if (!m) knownIndex.set(words, m = new Map(words.flatMap((w) => String(w.p).split('/').map((p) => [`${w.h}|${plainPy(p)}`, w])))); // 谁 shéi/shuí: both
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
 * web/utama.txt, one line per Indonesian word that the meanings alone do not answer well:
 *   longgar \t 松 宽松 松动      the main words for it, best first (hanzi, or hanzi|pinyin)
 *   nggak, gak \t = tidak       another spelling: searched as that word too
 */
export function parseLead(text) {
  const main = new Map(); const same = new Map();
  for (const line of String(text).split('\n')) {
    if (!line || line[0] === '#') continue;
    const [left, to = ''] = line.split('\t');
    const keys = left.split(',').map((x) => x.trim()).filter(Boolean);
    for (const k of keys) if (to.startsWith('=')) same.set(k, to.slice(1).trim()); else main.set(k, { ids: to.trim().split(/\s+/), keys });
  }
  return { main, same };
}

/**
 * What to search for: [text, what it costs]. The query itself, "hati hati" and "hati2" as hati-hati, everyday
 * spellings in their usual form, and last a listed word without its ending (emangnya: emang, so memang).
 */
export function spellings(q, lead) {
  const out = new Map([[q, 0]]);
  const add = (x, cost) => { if (!out.has(x)) out.set(x, cost); };
  add(q.replace(/(^|\s)(\p{L}{2,})(?:2| \2)(?!\p{L})/gu, '$1$2-$2'), 0.01);
  if (lead) {
    const usual = (x) => lead.same.get(x) || x;
    for (const x of [...out.keys()]) {
      add(usual(x), 0.02);
      if (x.includes(' ')) add(x.split(' ').map(usual).join(' '), 0.03);
    }
    const base = q.replace(/(lah|kah|nya|pun)$/, '');
    if (base !== q && base.length > 2 && !lead.main.has(q) && (lead.main.has(base) || lead.same.has(base))) add(usual(base), ENDING);
  }
  return [...out];
}

/* What a match costs: the smallest sum comes first. The sense counts most (the whole sense, before the
   same verb, before a sense that only begins with or holds the word), then its place among the senses,
   then how common the word is. */
const levelCost = (w) => { const l = level(w); return l <= 6 ? 0.04 * (l - 1) : l === 7 ? 0.18 : 0.24; };
const rareCost = (i) => 0.26 + Math.min(0.3, 0.05 * Math.log2(1 + i / 1500));
const PLACE = 0.22; // a name: Medan the city comes before "medan" as the second meaning of a word, but Batu after 石头 "batu"
const ENDING = 0.6; // a word typed with -nya, -lah, -kah, -pun: after what means just that (biasanya before biasa)
const UNSEEN = 0.5; // an HSK word found by a meaning that only the large dictionary has
// Words in brackets only qualify a meaning: "(computer) disk" is not "computer".
const splitSenses = (m) => m.replace(/\([^)]*\)/g, ' ').split(/\s*[,;/]\s*/).map((x) => x.trim()).filter(Boolean);
const sensesOf = (w) => w._mp ?? (w._mp = splitSenses(w._ml).map((x) => x.replace(/^to /, '')));
/** The form of a word made from `root`: "root" itself, "me" (menunggu, ditunggu, tunggukan), "ber", or "noun" (penunggu). */
const formOf = (x, root) => {
  const w = x.replace(/(lah|nya|pun)$/, '');
  if (x === root || w === root) return 'root';
  if (/an$/.test(w.replace(/kan$/, ''))) return 'noun';
  if (/^(me|di|ku|kau)/.test(w) || (w.startsWith(root) && /^(kan|i)$/.test(w.slice(root.length)))) return 'me';
  return /^(ber|bekerja)/.test(w) ? 'ber' : 'noun';
};
// What it costs to find one form by another. A bare root stands for its verb (tunggu: menunggu), but not
// always the other way round: membangun is to build, bangun to get up.
const FORMS = { 'root root': 0.02, 'root me': 0.05, 'root ber': 0.07, 'me me': 0.05, 'ber ber': 0.05, 'ber root': 0.1, 'me root': 0.2, 'me ber': 0.25, 'ber me': 0.2 };
// A meaning holds the root itself, or with its first letter melted into meN-/peN- (tunggu → nunggu).
const NASAL = { k: 'ng', p: 'm', t: 'n', s: 'ny' };

/** What a query asks for, worked out once for all entries. */
function reader(q) {
  const ql = strip(q.toLowerCase());
  const qp = plainPy(q);
  const qt = hasTone(q) ? tonedPy(q) : '';
  const pyOk = /^[a-zü:\s'’0-5āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+$/i.test(q) && qp.length > 0;
  // One Indonesian word: also words with the same root (menunggu ↔ tunggu), after exact matches.
  const roots = /^\p{L}{3,}$/u.test(ql) ? [...idRoots(ql)].filter((x) => x.length >= 4) : [];
  // What holds "kerjaan" also holds "kerja": the shortest keys find everything.
  const rootKeys = roots.flatMap((x) => (NASAL[x[0]] ? [x, NASAL[x[0]] + x.slice(1)] : [x])).filter((x, i, all) => !all.some((y, j) => (x !== y ? x.includes(y) : j < i)));
  const rootRe = rootKeys.length ? new RegExp(rootKeys.join('|')) : null;
  const plain = ql.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const whole = new RegExp(`(?:^|[^\\p{L}])${plain}(?![\\p{L}])`, 'u');
  const begin = ql.length > 2 ? new RegExp(`(?:^|[^\\p{L}])${plain}`, 'u') : null;
  const memo = new Map();
  /** What another word of the same root costs (FORMS; 0.5 for a noun made from it), else Infinity. */
  const kin = (y) => {
    let d = memo.get(y);
    if (d === undefined) {
      d = Infinity;
      if (rootRe.test(y)) { const has = idRoots(y); for (const r of roots) if (has.has(r)) d = Math.min(d, FORMS[`${formOf(ql, r)} ${formOf(y, r)}`] ?? 0.5); }
      memo.set(y, d);
    }
    return d;
  };
  /** How far a sense is from the query: 0 the query itself, then the same verb, then parts of longer senses. */
  const near = (x) => {
    if (x === ql) return 0;
    const holds = x.includes(ql); const root = rootRe !== null && rootRe.test(x);
    if (!holds && !root) return Infinity;
    let d = Infinity;
    const long = 0.15 * Math.min(6, x.split(' ').length);
    if (root) {
      if (/^\p{L}+$/u.test(x)) d = kin(x);
      else for (const y of x.match(/\p{L}{4,}/gu) || []) d = Math.min(d, 0.8 + long + kin(y));
    }
    if (!holds) return d;
    if (whole.test(x)) return Math.min(d, (x.startsWith(ql) ? 0.45 : 0.6) + long);
    if (begin?.test(x)) return Math.min(d, (x.startsWith(ql) ? 1.1 : 1.8) + 0.02 * Math.min(10, x.length - ql.length));
    return d;
  };
  return {
    ql, qp, pyOk, rootKeys,
    only: new RegExp(`(?:^|[,;/)]\\s*)${plain}\\s*(?:$|[,;/(])`),
    han: (w) => (w.h === q || w.t === q ? 0 : w.h.startsWith(q) || w.t?.startsWith(q) ? 1 : w.h.includes(q) || w.t?.includes(q) ? 2 : Infinity),
    pinyin: (w) => {
      if (!pyOk) return Infinity;
      const wp = w._pp ?? (w._pp = plainPy(w.p));
      if (!wp.startsWith(qp)) return Infinity;
      const wt = qt ? (w._tp ?? (w._tp = tonedPy(w.p))) : '';
      return qt && !wt.startsWith(qt) ? Infinity : wp !== qp ? 2 : qt && wt === qt ? 0 : 0.15;
    },
    /** [cost, number of the sense] of a word's meaning, or null. */
    meaning: (w) => {
      const m = w._ml ?? (w._ml = strip(String(w.m).toLowerCase()));
      if (!m.includes(ql) && !rootRe?.test(m)) return null;
      const senses = sensesOf(w);
      let best = Infinity; let at = -1;
      senses.forEach((x, k) => { const d = near(x) + Math.min(0.2, 0.07 * k); if (d < best) { best = d; at = k; } });
      if (best === Infinity) return begin?.test(m) ? [3, -1] : null; // only in the brackets
      return [best + Math.min(0.1, 0.012 * (senses.length - 1)), at];
    },
    // A name the query spells out ("Medan, kota di …"); one in Indonesia first: Bali the island before Bali (Pali) in
    // Taiwan. Only words with capital pinyin are names: "Saya (sebutan diri seorang janda)" is not one.
    name: (w) => {
      const names = w._np ?? (w._np = !/^\p{Lu}/u.test(w.p) ? [] : splitSenses(String(w.m)).filter((x) => /^\p{Lu}/u.test(x)).map((x) => strip(x.toLowerCase())));
      return names.includes(ql) ? PLACE + (/Indonesia/.test(w.m) ? 0 : 0.01) : Infinity;
    },
  };
}
/** Does the meaning on its card show this word (untung also in "keuntungan"), near enough to the front to be read in a list? */
const says = (w, word) => (word.length > 3 ? String(w.m).slice(0, 90).toLowerCase().includes(word) : new RegExp(`(?:^|[^\\p{L}])${word}(?!\\p{L})`, 'iu').test(String(w.m).slice(0, 90)));
/** Sense number k of a dictionary entry, or '' when its row already shows it. */
const behind = (w, k) => {
  const x = k < 0 || w.m.length < 90 ? '' : splitSenses(w.m)[k] || '';
  return x && !w.m.slice(0, 90).includes(x.slice(0, 30)) ? x : '';
};
/** The entry for "松" or "得|děi" in these lists: the app's own word first, else the most common one. */
function entryOf(id, words, extra) {
  const [h, p] = id.split('|');
  const fits = (w) => w.h === h && (!p || (w._tp ?? (w._tp = tonedPy(w.p))) === tonedPy(p));
  const of = (list) => (byChar(list).get([...h][0]) || []).filter(fits);
  return of(words).sort((a, b) => level(a) - level(b))[0] || (extra && of(extra)[0]) || null;
}

/**
 * words: [{ h, p, m, deck }]. Returns the best matches first: for hanzi and pinyin exact before prefix
 * before "contains", for a meaning the words whose main meaning it is, lower HSK levels first among
 * equals. extra: more entries (CC-CEDICT, see cedict.js), ranked after the HSK words among equals, most
 * common first; a word already in words with the same reading is left out. A word found by a meaning
 * that its row does not show (its entry in `words` lacks it, or it stands far back) is given as a copy
 * with that meaning in `also`.
 * lead: the main words of common Indonesian words, and everyday spellings (parseLead).
 */
export function searchWords(words, query, limit = 60, extra = null, lead = null) {
  const q = String(query || '').trim().replace(/\s+/g, ' ');
  if (!q) return [];
  const han = /\p{Script=Han}/u.test(q);
  const hits = [];
  const add = (sc, w, also) => { if (sc < Infinity) hits.push([sc, w.ced ? 10 : level(w), w.ced ? w.i : [...w.h].length, w, also]); };
  for (const [x, less] of han ? [[q, 0]] : spellings(q.toLowerCase(), lead)) {
    const r = reader(x);
    const main = lead?.main.get(r.ql);
    for (const [k, id] of (main?.ids || []).entries()) {
      const w = entryOf(id, words, extra);
      if (w) add(k * 0.01 + less - (less < ENDING ? 1 : 0), w, [r.ql, q.toLowerCase(), ...main.keys].some((y) => says(w, y)) ? '' : r.ql);
    }
    const pool = (list) => {
      if (han) return byChar(list).get([...q][0]) || [];
      const ix = textIndex.get(list);
      if (!ix || r.ql.length < 2 || /[^\u0000-\u00ff]/.test(r.ql + r.qp)) return list;
      const seen = new Uint8Array(list.length);
      if (!r.rootKeys.some((key) => r.ql.includes(key))) mark(ix.ml, ix.mlOff, r.ql, seen, true, r.ql.length < 3);
      for (const key of r.rootKeys) mark(ix.ml, ix.mlOff, key, seen);
      if (r.pyOk) mark(ix.pp, ix.ppOff, SEP + r.qp, seen);
      const out = [];
      // "orang" is in thousands of meanings: of the rarer words only those that mean just that count.
      for (let i = 0; i < list.length; i++) if (seen[i] && (out.length < 2500 || r.only.test(list[i]._ml))) out.push(list[i]);
      return out;
    };
    for (const w of pool(words)) add(han ? r.han(w) : Math.min(r.pinyin(w), r.meaning(w)?.[0] ?? Infinity) + levelCost(w) + less, w);
    if (!extra) continue;
    // A CEDICT entry for a word the app already has stands for that word: an English search
    // ("library") then finds 图书馆 with its Indonesian meaning.
    const known = knownOf(words);
    for (const w of pool(extra)) {
      const same = known.get(`${w.h}|${w._pp ?? (w._pp = plainPy(w.p))}`);
      const word = han ? r.han(w) : r.pinyin(w);
      const [m = Infinity, at = -1] = (han ? null : r.meaning(w)) || [];
      if (!same) add(han ? word : Math.min(Math.min(word, m) + rareCost(w.i), r.name(w)) + less, w, !han && m < word ? behind(w, at) : '');
      else {
        add(word + (han ? 0 : levelCost(same) + less), same);
        add(m + UNSEEN + levelCost(same) + less, same, at < 0 ? '' : splitSenses(String(w.m))[at]);
      }
    }
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  // One row per word and reading: the same word in an HSK chapter, a topic set and the user's own
  // set (or in two sets) is shown once, from the source ranked first.
  const seen = new Set(); const out = [];
  for (const [, , , w, also] of hits) {
    const key = `${w.h}|${w._tp ?? (w._tp = tonedPy(w.p))}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (out.push(also ? { ...w, also } : w) >= limit) break;
  }
  return out;
}

// The words of the meanings that a query may be a slip of, each with how often it is used in them.
const slipIndex = new WeakMap();
const slipWords = (words, lead) => {
  let m = slipIndex.get(words);
  if (!m) {
    m = new Map();
    const put = (x, n) => { if (x.length > 3) m.set(x, (m.get(x) || 0) + n); };
    for (const w of words) for (const x of strip(String(w.m).toLowerCase()).match(/\p{L}+/gu) || []) put(x, 1);
    slipIndex.set(words, m);
    for (const k of lead?.main.keys() || []) if (/^\p{L}+$/u.test(k)) put(k, 5);
  }
  return m;
};
/** Is `a` one slip away from `b`: a letter left out, added or changed, or two swapped? */
function oneSlip(a, b) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x, k) => x.slice(k);
  if (a.length === b.length) return rest(a, i + 1) === rest(b, i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, i + 2) === rest(b, i + 2));
  return a.length < b.length ? rest(a, i) === rest(b, i + 1) : rest(a, i + 1) === rest(b, i);
}
/** Words that a mistyped Indonesian word may stand for ("longar": longgar), the most used first. */
export function slips(words, query, lead = null, limit = 3) {
  const q = strip(String(query || '').trim().toLowerCase());
  if (!/^\p{L}{4,}$/u.test(q)) return [];
  return [...slipWords(words, lead)].filter(([x]) => oneSlip(q, x)).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([x]) => x);
}

/**
 * For a query that finds nothing: the results of the same query with its slips put right ({ query, hits }, and in
 * `others` what else a single word may stand for), or the main word of each word of a longer one ({ each }).
 */
export function searchNear(words, query, limit = 60, extra = null, lead = null) {
  const parts = String(query || '').trim().toLowerCase().split(/[\s,.!?]+/).filter((x) => /^[\p{L}'’-]{2,}$/u.test(x)).slice(0, 8);
  const find = (x, n) => searchWords(words, x, n, extra, lead);
  if (parts.length < 2) {
    const [first, ...others] = slips(words, parts[0], lead);
    return first ? { query: first, hits: find(first, limit), others } : {};
  }
  const top = parts.map((x) => find(x, 1)[0]);
  // A word that its best result does not say (makn: 意义 "makna") is taken for a slip, when it may be one.
  const fits = (w, x) => w && (w.also || (String(w.m).toLowerCase().match(/[\p{L}-]+/gu) || []).some((y) => y === x || sharesRoot(idRoots(x), idRoots(y))));
  const fixed = parts.map((x, i) => ((lead?.main.has(x) || lead?.same.has(x) || fits(top[i], x)) ? x : slips(words, x, lead, 1)[0] || x));
  if (fixed.some((x, i) => x !== parts[i])) {
    const hits = find(fixed.join(' '), limit);
    if (hits.length) return { query: fixed.join(' '), hits, others: [] };
  }
  const each = fixed.map((x, i) => (x === parts[i] ? top[i] : find(x, 1)[0])).filter((w, i, all) => w && all.findIndex((y) => y?.h === w.h) === i);
  return each.length ? { each } : {};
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
