// English words in Cari Kata: web/inggris.txt (built by scripts/inggris.js) holds one line per English word or
// short phrase with the dictionary entries it stands for, in alphabetical order. Searched as text, not taken apart.

/** What is looked up: "To eat!" → "eat", "a Library" → "library", "T-shirt" → "t shirt". */
export const engKey = (s) => String(s).toLowerCase().replace(/[‘’`]/g, "'").replace(/[^a-z0-9' &+]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/^(to be|to|a|an|the) (?=.)/, '').replace(/^(a|an|the) (?=.)/, '');

/** The forms a word can come from, likeliest first: "studies" → study, "running" → run, "baked" → bake. */
export function stems(w) {
  const out = [];
  const cut = (n, add = '') => { const x = w.slice(0, -n) + add; if (x.length > 1) out.push(x); };
  const bare = (n) => { // without -ed, -ing, -er, -est: stopp → stop, bak → bake
    const x = w.slice(0, -n);
    if (x.length < 2 || !/[aeiouy]/.test(x)) return;
    if (/([^aeiouls])\1$/.test(x) || (/ll$/.test(x) && x.length > 4)) out.push(x.slice(0, -1));
    out.push(x, `${x}e`);
    if (/ss$/.test(x) && x.length > 4) out.push(x.slice(0, -1)); // focussed; but discussing is not from discus
  };
  if (/'s?$/.test(w)) return [w.replace(/'s?$/, '')];
  if (/ies$/.test(w)) cut(3, 'y');
  if (/(ch|sh|s|x|z|o)es$/.test(w)) cut(2);
  if (/ves$/.test(w)) { cut(3, 'f'); cut(3, 'fe'); }
  if (/[^s]s$/.test(w)) cut(1);
  if (/ied$/.test(w)) cut(3, 'y');
  if (/[^e]ed$/.test(w)) bare(2);
  if (/ing$/.test(w)) bare(3);
  if (/ier$/.test(w)) cut(3, 'y');
  if (/iest$/.test(w)) cut(4, 'y');
  return [...new Set(out)];
}

const BRITISH = new Map('aeroplane airplane, jewellery jewelry, tyre tire, cheque check, programme program, mould mold, pyjamas pajamas, plough plow, grey gray, kerb curb, aluminium aluminum, sceptical skeptical, cosy cozy, moustache mustache, doughnut donut, ageing aging, judgement judgment, fulfil fulfill, enrol enroll, enrolment enrollment, skilful skillful, instalment installment, maths math, mum mom, mummy mommy, manoeuvre maneuver, draught draft, whilst while, amongst among, learnt learned, burnt burned, dreamt dreamed, spelt spelled, storey story, disc disk, gaol jail, omelette omelet, marvellous marvelous, woollen woolen, counsellor counselor, jeweller jeweler, traveller traveler, chilli chili'.split(', ').map((x) => x.split(' ')));
/** The American spelling, which the dictionary has: favourite → favorite, realise → realize, metres → meters. */
export function american(w) {
  const one = BRITISH.get(w) || (BRITISH.has(w.replace(/s$/, '')) && `${BRITISH.get(w.replace(/s$/, ''))}s`);
  if (one) return one;
  return w.replace(/([^f])our(?=$|s$|ed$|ing$|ful|less|it|able|hood|ly$|al|er|ist)/, '$1or').replace(/([a-z]{2})is(e|es|ed|ing|er|ers|ation|ations|ational)$/, '$1iz$2').replace(/lys(e|es|ed|ing|er)$/, 'lyz$1')
    .replace(/([tb])re(s?)$/, '$1er$2').replace(/ogue(s?)$/, 'og$1').replace(/^(def|lic|off|pret)ence(s?)$/, '$1ense$2').replace(/^(an|encyclop|pal|arch)ae/, '$1e').replace(/paed/, 'ped');
}
/** What an adverb or a quality is made from, when the dictionary has only that: seriously → serious, weirdness → weird. */
function derived(w) {
  const out = [];
  if (/^.{4,}ly$/.test(w)) {
    if (/ily$/.test(w)) out.push(`${w.slice(0, -3)}y`);
    out.push(w.slice(0, -2));
    if (/ically$/.test(w)) out.push(w.slice(0, -4));
    if (/[bdgktpfz]ly$/.test(w)) out.push(`${w.slice(0, -1)}e`);
    if (/lly$/.test(w)) out.push(w.slice(0, -1), `${w.slice(0, -2)}e`);
    if (/uly$/.test(w)) out.push(`${w.slice(0, -2)}e`);
  }
  if (/^.{3,}ness$/.test(w)) out.push(w.slice(0, -4), ...(/iness$/.test(w) ? [`${w.slice(0, -5)}y`] : []));
  return out;
}

/** Where in `text` (lines in alphabetical order) the first line stands that is not before `k`. */
function seek(text, k) {
  let [lo, hi] = [text.indexOf('\n') + 1, text.length]; // the first line is the licence
  while (lo < hi) {
    const at = text.lastIndexOf('\n', ((lo + hi) >> 1) - 1) + 1; const from = Math.max(at, lo);
    const end = text.indexOf('\n', from);
    if (text.slice(from, end) < k) lo = end + 1; else hi = from;
  }
  return lo;
}
const line = (text, k) => {
  const at = seek(text, `${k}\t`);
  return text.startsWith(`${k}\t`, at) ? text.slice(at + k.length + 1, text.indexOf('\n', at)) : '';
};
/** The word itself, or what it is a form of, with its entries: [word, entries]. */
function known(text, k) {
  const words = k.split(' '); const last = words.pop(); const head = words.length ? `${words.join(' ')} ` : '';
  const us = k.split(' ').map(american).join(' '); const usLast = american(last); const usHead = us.slice(0, us.length - usLast.length);
  const tries = [k, us, ...stems(last).map((s) => head + s), ...stems(usLast).map((s) => usHead + s)];
  if (words.length === 1) tries.push(...stems(words[0]).map((s) => `${s} ${last}`)); // looked after → look after
  if (!words.length) for (const x of new Set([k, us])) for (const y of derived(x)) tries.push(y, ...stems(y));
  for (const x of tries) { const ids = line(text, x); if (ids) return [x, ids]; }
  return null;
}
/** The words this is the beginning of, but not phrases: [[word, entries], …]. */
function begun(text, k) {
  const out = [];
  for (let at = seek(text, k), n = 0; n < 60 && text.startsWith(k, at); n++) {
    const end = text.indexOf('\n', at); const [x, ids] = text.slice(at, end).split('\t');
    if (!x.slice(k.length).includes(' ')) out.push([x, ids]);
    at = end + 1;
  }
  return out;
}
/** The words that have one letter less, more or other, or two in the other order: beautifull, libary. */
function slips(text, k) {
  if (!/^[a-z]{4,}$/.test(k)) return [];
  const out = new Map();
  const look = (x) => { const ids = !out.has(x) && line(text, x); if (ids) out.set(x, ids); };
  for (let i = 1; i <= k.length; i++) { // the first letter is taken as right
    const [a, b] = [k.slice(0, i), k.slice(i)];
    if (b) look(a + b.slice(1));
    if (b.length > 1) look(a + b[1] + b[0] + b.slice(2));
    for (const c of 'abcdefghijklmnopqrstuvwxyz') { look(a + c + b); if (b) look(a + c + b.slice(1)); }
  }
  return [...out];
}

/**
 * The entries for an English word, best first, as entryOf() of search.js reads them ("图书馆", "长|cháng"), and the word
 * they are for: { word, ids }. `text` is inggris.txt. Unless `exact`, a word that is not there is taken as the
 * beginning of one ("librar") or as a slip of typing ("libary"): `guess` is then true. rank(id): how common an entry
 * is, less being more; it chooses among several guesses.
 */
export function english(text, query, { exact = false, limit = 12, rank = () => 0 } = {}) {
  const k = engKey(query);
  const none = { word: k, ids: [] };
  if (!text || !/^(i|..+)$/.test(k)) return none;
  const own = known(text, k);
  const guesses = own || exact || k.length < 4 ? [] : [() => begun(text, k), () => slips(text, k), () => slips(text, k.replace(/(.)\1/g, '$1'))].reduce((l, f) => (l.length ? l : f()), []); // tommorow: two slips, of which one a doubled letter
  const hit = own || guesses.map((g) => [rank(g[1].split(' ')[0]), g]).sort((a, b) => a[0] - b[0])[0]?.[1];
  return hit ? { word: hit[0], ids: hit[1].split(' ').slice(0, limit), guess: !own } : none;
}
