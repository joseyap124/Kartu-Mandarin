// Word search for the Cari screen: by hanzi, by pinyin (with or without tones, tone numbers
// allowed), or by Indonesian meaning. Pure, so it is tested in test/search.test.js.
import { numToMark } from './pinyin.js';
import { readersOf } from './sentence.js';

const strip = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
const lower = (s) => strip(String(s).toLowerCase());
/** The meaning of an entry in lower case and without accents. */
const mlOf = (w) => w._ml ?? (w._ml = lower(w.m));
/** Pinyin without tones, spaces or apostrophes: "Nǐ hǎo" -> "nihao"; ü counts as u or v. */
export const plainPy = (s) => strip(String(s).toLowerCase().replace(/[ǖǘǚǜü]/g, 'v')).replace(/[\s'’\-·.,!?0-5]/g, '');
export const tonedPy = (s) => numToMark(String(s).toLowerCase()).normalize('NFC').replace(/[\s'’\-·.,!?]/g, '');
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
  if (/^(mem|di)?pelajari$/.test(base)) add('ajar'); // to study something: belajar, two prefixes deep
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
// The large list (CC-CEDICT) is searched as three long texts: every entry's hanzi, its plain pinyin and its
// lower-case meaning, joined with a separator. Finding the query in such a text (native indexOf) gives the
// few entries worth scoring, instead of scoring all 120,000 one by one. Built by prepareSearch; until then a
// search reads the whole list.
const SEP = '\u0001';
const STEP = 1000; // so many entries at a time
const textIndex = new WeakMap();
function* buildText(list) {
  // Characters past Latin-1 (a few meanings quote hanzi) become a stand-in of the same length, so
  // the text is stored one byte per character and searched about twice as fast; a query with such
  // a character reads the whole list instead.
  const narrow = (t) => t.replace(/[^\u0000-\u00ff]/g, '\u0002');
  const text = (of, plain) => ({ of, plain, parts: [''], off: new Int32Array(list.length), at: 1 });
  const hz = text((w) => (w.t ? `${w.h}\u0002${w.t}` : w.h), (t) => t);
  const pp = text((w) => w.p, (t) => narrow(plainPy(t)));
  const ml = text((w) => w.m, (t) => narrow(lower(t)));
  for (let i = 0; i < list.length; i += STEP) {
    const some = list.slice(i, i + STEP);
    // A thousand entries at once as one text: far quicker than one by one.
    for (const x of [hz, pp, ml]) {
      const t = x.plain(some.map(x.of).join(SEP));
      for (let k = 0, from = 0; k < some.length; k++) { x.off[i + k] = x.at + from; from = t.indexOf(SEP, from) + 1; }
      x.parts.push(t); x.at += t.length + 1;
    }
    yield;
  }
  textIndex.set(list, { hz: hz.parts.join(SEP), hzOff: hz.off, pp: pp.parts.join(SEP), ppOff: pp.off, ml: ml.parts.join(SEP), mlOff: ml.off });
}
/** Whether the large list can be searched at once; before prepareSearch a search in it takes seconds on a slow phone. */
export const isPrepared = (list) => textIndex.has(list);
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
 * Prepares the lists for searching ahead of time: the hanzi index, plain pinyin and lower-case
 * meanings, which a search would otherwise work out on its first run. A generator that yields every
 * thousand entries, so the app can do it in idle moments without holding up a tap.
 */
export function* prepareSearch(words, extra) {
  knownOf(words);
  for (const w of words) { w._pp ??= plainPy(w.p); mlOf(w); }
  byChar(words);
  yield;
  if (extra && !textIndex.has(extra)) yield* buildText(extra);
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
const sensesOf = (w) => w._mp ?? (w._mp = splitSenses(mlOf(w)).map((x) => x.replace(/^to /, '')));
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
    han: (w) => {
      const at = (h, t) => (h === q || t === q ? 0 : h.startsWith(q) || t?.startsWith(q) ? 1 : h.includes(q) || t?.includes(q) ? 2 : Infinity);
      const d = at(w.h, w.t);
      return d < Infinity || !w.h.includes('，') ? d : at(bare(w.h), bare(w.t || ''));
    },
    pinyin: (w) => {
      if (!pyOk) return Infinity;
      const wp = w._pp ?? (w._pp = plainPy(w.p));
      if (!wp.startsWith(qp)) return Infinity;
      const wt = qt ? (w._tp ?? (w._tp = tonedPy(w.p))) : '';
      return qt && !wt.startsWith(qt) ? Infinity : wp !== qp ? 2 : qt && wt === qt ? 0 : 0.15;
    },
    /** [cost, number of the sense] of a word's meaning, or null. */
    meaning: (w) => {
      const m = mlOf(w);
      if (!m.includes(ql) && !rootRe?.test(m)) return null;
      const senses = sensesOf(w);
      let best = Infinity; let at = -1;
      // From the third on, a sense of the large dictionary is a rare one: 攻 "menyerang / menuduh / belajar" is not what "belajar" asks for.
      const place = (k) => (w.ced ? Math.min(0.4, 0.07 * k + (k > 1 ? 0.1 : 0)) : Math.min(0.2, 0.07 * k));
      senses.forEach((x, k) => { const d = near(x) + place(k); if (d < best) { best = d; at = k; } });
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
/** Whether `q` is a word of this entry as it stands: a whole meaning of it (main: bermain), or its pinyin (sun: 孙). */
export const isJust = (w, q) => {
  const x = lower(q);
  if (sensesOf(w).includes(x) || plainPy(w.p).split('/').includes(plainPy(x))) return true;
  return /^[a-z]{3,}$/.test(x) && sensesOf(w).some((s) => s.length < x.length + 8 && s.includes(x) && new RegExp(`^(ber|be|me|mem|men|meng|di|ter)${x}(k?an)?$`).test(s));
};
/** Sense number k of a dictionary entry, or '' when its row already shows it. */
const behind = (w, k) => {
  const x = k < 0 || w.m.length < 90 ? '' : splitSenses(w.m)[k] || '';
  return x && !w.m.slice(0, 90).includes(x.slice(0, 30)) ? x : '';
};
/** Hanzi without commas and the like. */
const bare = (x) => x.replace(/[\p{P}\s]/gu, '');
/**
 * Proverbs with a comma in the middle, for a query of four hanzi or more: they are typed and pasted without it
 * (活到老学到老 for 活到老，学到老).
 */
const pausedIn = new WeakMap();
function paused(list, q) {
  if ([...q].length < 4 || bare(q) !== q) return [];
  if (!pausedIn.has(list)) pausedIn.set(list, list.filter((w) => w.h.includes('，')));
  return pausedIn.get(list).filter((w) => bare(w.h).includes(q) || bare(w.t || '').includes(q));
}
/** The entries that may hold these hanzi, simplified or traditional. */
function holding(list, h) {
  const ix = textIndex.get(list);
  if (!ix) return byChar(list).get([...h][0]) || [];
  const seen = new Uint8Array(list.length);
  mark(ix.hz, ix.hzOff, h, seen);
  const out = [];
  for (let i = seen.indexOf(1); i >= 0; i = seen.indexOf(1, i + 1)) out.push(list[i]);
  return out;
}
/** The entry for "松" or "得|děi" in these lists: the app's own word first, else the most common one. */
export function entryOf(id, words, extra) {
  const [h, p] = id.split('|');
  const fits = (w) => w.h === h && (!p || (w._tp ?? (w._tp = tonedPy(w.p))) === tonedPy(p));
  const of = (list) => holding(list, h).filter(fits);
  return of(words).sort((a, b) => level(a) - level(b))[0] || (extra && of(extra)[0]) || null;
}
/** How common a word is, for choosing among guesses: the smaller, the more common. HSK words by level, others by their place in the dictionary. */
export const rarity = (w) => (!w ? Infinity : w.ced ? 3000 + w.i : level(w) * 1000);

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
  for (const [x, less] of han ? [...new Set([q, bare(q)])].map((y) => [y, 0]) : spellings(q.toLowerCase(), lead)) {
    const r = reader(x);
    const main = lead?.main.get(r.ql);
    for (const [k, id] of (main?.ids || []).entries()) {
      const w = entryOf(id, words, extra);
      if (w) add(k * 0.01 + less - (less < ENDING ? 1 : 0), w, [r.ql, q.toLowerCase(), ...main.keys].some((y) => says(w, y)) ? '' : r.ql);
    }
    const pool = (list) => {
      if (han) return [...holding(list, x), ...paused(list, x)];
      // One letter is the start of everything: of the large dictionary only what is said so (a: 啊), or each first letter typed takes as long as ten words.
      if (list === extra && /^[a-z]$/.test(r.ql)) return list.filter((w) => (w._pp ?? (w._pp = plainPy(w.p))) === r.ql);
      const ix = textIndex.get(list);
      if (!ix || r.ql.length < 2 || /[^\u0000-\u00ff]/.test(r.ql + r.qp)) return list;
      const seen = new Uint8Array(list.length);
      if (!r.rootKeys.some((key) => r.ql.includes(key))) mark(ix.ml, ix.mlOff, r.ql, seen, true, r.ql.length < 3);
      for (const key of r.rootKeys) mark(ix.ml, ix.mlOff, key, seen);
      if (r.pyOk) mark(ix.pp, ix.ppOff, SEP + r.qp, seen);
      const out = [];
      // "orang" is in thousands of meanings: of the rarer words only those that mean just that count.
      for (let i = 0; i < list.length; i++) if (seen[i] && (out.length < 2500 || r.only.test(mlOf(list[i])))) out.push(list[i]);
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

/**
 * What in a result answers the query, so that a row can show why it is there: gives a function that cuts a text into
 * [[piece, found], …]. Found are the words asked for (belajar); where the text has none of them, what begins with
 * the query (while typing), and else words of the same root (mempelajari). Nothing for a query in hanzi.
 */
export function finder(query, lead = null) {
  const q = String(query || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const plain = (text) => [[text, false]];
  if (!q || /\p{Script=Han}/u.test(q)) return plain;
  const asked = spellings(q, lead).map(([x]) => strip(x));
  const one = asked.filter((x) => /^\p{L}+$/u.test(x)); const more = asked.filter((x) => /\p{L}/u.test(x) && /\P{L}/u.test(x));
  const roots = one.filter((x) => x.length > 2).map(idRoots);
  const fit = (y) => (one.includes(y) ? 1 : one.some((x) => x.length > 2 && y.startsWith(x)) ? 2 : y.length > 3 && roots.some((r) => sharesRoot(r, idRoots(y))) ? 3 : 0);
  return (text) => {
    const t = strip(text.toLowerCase());
    if (t.length !== text.length) return plain(text);
    const spots = [];
    // Several words ("terima kasih"), with what they are part of ("berterima kasih").
    for (const x of more) {
      for (let i = t.indexOf(x); i >= 0; i = t.indexOf(x, i + 1)) {
        let [a, b] = [i, i + x.length];
        while (a && LETTER.test(t[a - 1])) a--;
        while (b < t.length && LETTER.test(t[b])) b++;
        spots.push([a, b, b - a === x.length ? 1 : 2]);
      }
    }
    for (const m of t.matchAll(/\p{L}+/gu)) { const f = fit(m[0]); if (f) spots.push([m.index, m.index + m[0].length, f]); }
    const best = Math.min(...spots.map((x) => x[2]));
    const out = []; let at = 0;
    for (const [a, b] of spots.filter((x) => x[2] === best).sort((x, y) => x[0] - y[0] || y[1] - x[1])) {
      if (a < at) continue;
      const gap = text.slice(at, a);
      if (gap === '-' && out.length) out[out.length - 1][0] += gap + text.slice(a, b); // jalan-jalan
      else { if (gap) out.push([gap, false]); out.push([text.slice(a, b), true]); }
      at = b;
    }
    if (at < text.length) out.push([text.slice(at), false]);
    return out;
  };
}

// The words of the meanings that a query may be a slip of, each with how often it is used in them.
/**
 * What may be left of an Indonesian word without its owner or doer (rumahmu, mencintaiku, kuambil,
 * disampingku: rumah, mencintai, ambil, samping), the longest first.
 */
export function cores(x) {
  const ends = [x, x.replace(/(lah|kah|pun)$/, '')].flatMap((y) => [y, y.replace(/(ku|mu|nya)$/, '')]);
  const out = new Set(ends);
  for (const y of ends) out.add(y.replace(/^(ku|kau)/, ''));
  for (const y of ends) if (y !== x) out.add(y.replace(/^(di|ke)/, ''));
  out.delete(x);
  return [...out].filter((y) => y.length > 2);
}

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

/** A word that its best result does not say (makn: 意义 "makna") is taken for a slip, when it may be one. */
const fits = (w, x) => w && (w.also || (String(w.m).toLowerCase().match(/[\p{L}-]+/gu) || []).some((y) => y === x || sharesRoot(idRoots(x), idRoots(y))));
const baseOf = (words, x, extra, lead) => cores(x).find((y) => fits(searchWords(words, y, 1, extra, lead)[0], y));

/** The word itself for one typed with its owner, when only a sentence or two has it that way
 * (bantuanmu: 谢谢你的帮助, and then "bantuan"). hits: what searchWords gave. Returns { query, hits } or null. */
export function searchBase(words, query, hits, limit = 60, extra = null, lead = null) {
  const x = String(query || '').trim().toLowerCase();
  if (!/^[a-z-]{3,}(ku|mu)$/.test(x) || !hits.length || hits.some((w) => sensesOf(w).includes(x))) return null;
  const core = baseOf(words, x, extra, lead);
  if (!core) return null;
  const more = searchWords(words, core, limit, extra, lead).filter((w) => !hits.some((y) => y.h === w.h));
  return more.length ? { query: core, hits: more } : null;
}

/**
 * For a query that finds nothing: the results of the same query with its slips put right ({ query, hits }, and in
 * `others` what else a single word may stand for), or the main word of each word of a longer one ({ each }).
 */
export function searchNear(words, query, limit = 60, extra = null, lead = null) {
  const parts = String(query || '').trim().toLowerCase().split(/[\s,.!?]+/).filter((x) => /^[\p{L}'’-]{2,}$/u.test(x)).slice(0, 8);
  const find = (x, n) => searchWords(words, x, n, extra, lead);
  const plain = (x) => baseOf(words, x, extra, lead);
  if (parts.length < 2) {
    const core = plain(parts[0] || '');
    if (core) return { query: core, hits: find(core, limit), others: [] };
    const [first, ...others] = slips(words, parts[0], lead);
    return first ? { query: first, hits: find(first, limit), others } : {};
  }
  const top = parts.map((x) => find(x, 1)[0]);
  const fixed = parts.map((x, i) => ((lead?.main.has(x) || lead?.same.has(x) || fits(top[i], x)) ? x : plain(x) || slips(words, x, lead, 1)[0] || x));
  if (fixed.some((x, i) => x !== parts[i])) {
    const query = fixed.join(' '); const hits = find(query, limit);
    // "di mana rumah" somewhere in a long explanation is not what was asked.
    const told = (w) => [w.also || '', ...sensesOf(w)].some((s) => s.includes(query) && s.split(' ').length <= parts.length + 1);
    if (hits.length && told(hits[0])) return { query, hits, others: [] };
  }
  const each = [];
  for (let i = 0; i < fixed.length; i++) {
    const pair = `${fixed[i]} ${fixed[i + 1]}`; // two words that are one meaning: di mana 哪里
    const w = lead?.main.has(pair) ? find(pair, 1)[0] : fixed[i] === parts[i] ? top[i] : find(fixed[i], 1)[0];
    if (lead?.main.has(pair)) i++;
    if (w && !each.some((y) => y.h === w.h)) each.push(w);
  }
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
    const by = r.ps ? readersOf(r) : [];
    for (const [k, para] of (r.ps || []).entries()) {
      for (const [zh, words, tr] of para) {
        if (seen.has(zh)) continue;
        if (!(words || []).some(([w]) => w === h) && !([...h].length > 1 && zh.includes(h))) continue;
        seen.add(zh);
        out.push({ zh, words, tr, id: r.id, t: r.t, lv: r.lv, ...by[k] });
        if (out.length >= limit) return out;
      }
    }
  }
  return out;
}
