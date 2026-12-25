// The full dictionary for the Cari screen: web/kamus.txt (built by scripts/cedict.js) holds about
// 124,000 words, most common first, with Indonesian meanings: from CC-CIDICT, translated for this
// app ("xk"), or a term ("xt") or phrase ("xf") written for it. A new word still in English would be marked "en"; the test keeps those at none. Pure,
// tested in test/cedict.test.js.

/**
 * The entries by simplified and traditional word, for the word page and for splitting sentences. They are kept by
 * their first hanzi: a key for each of the 200,000 words took three times as long to set up.
 */
class Index {
  constructor() { this.lists = new Map(); }
  add(e) {
    const a = e.h[0]; const b = e.t && e.t[0];
    this.put(a, e);
    if (b && b !== a) this.put(b, e);
  }
  put(k, e) { const l = this.lists.get(k); if (l) l.push(e); else this.lists.set(k, [e]); }
  /** The entries of a word, most common first, or undefined. */
  get(w) {
    const l = w ? this.lists.get(w[0])?.filter((e) => e.h === w || e.t === w) : null;
    return l?.length ? l : undefined;
  }
}

const PIECE = 1 << 18; // so many bytes are turned into text at a time
/** The text of the file, piece by piece, each ending with a whole line. */
function* pieces(data) {
  if (typeof data === 'string') { yield data; return; }
  const utf8 = new TextDecoder(); let rest = '';
  for (let at = 0; at < data.length; at += PIECE) {
    const text = rest + utf8.decode(data.subarray(at, at + PIECE), { stream: true });
    const end = text.lastIndexOf('\n') + 1;
    rest = text.slice(end);
    yield text.slice(0, end);
  }
  yield rest + utf8.decode();
}

/**
 * Reads kamus.txt (its bytes, or a text) a thousand words at a time: read in one go it held up the screen of a slow
 * phone for four seconds, so the app does it between other work (idleRun). Returns { list, index }.
 * list: [{ h, t, p, m, ced, en, xk, i }]: h simplified, t traditional ('' when the same), p pinyin with tone marks as
 * one word ("túshūguǎn"), m the meanings, en true when they are English, i the line's rank (0 = most common);
 * added: written for this app; phrase: more than one word (几点了).
 */
export function* readCedict(data) {
  const list = []; const index = new Index();
  for (const text of pieces(data)) {
    for (let from = 0, to; from < text.length; from = to + 1) {
      to = text.indexOf('\n', from);
      if (to < 0) to = text.length;
      if (to === from || text[from] === '#') continue;
      // The columns by their tabs (split would make a list for each line and takes three times as long).
      const tab = [from - 1, 0, 0, 0, to];
      for (let k = 1; k < 5; k++) { const x = text.indexOf('\t', tab[k - 1] + 1); tab[k] = x < 0 || x > to ? to : x; }
      const col = (k) => text.slice(tab[k] + 1, tab[k + 1]);
      const h = col(0); const m = col(3); const mark = text.slice(tab[4] + 1, to);
      if (!h || !m) continue;
      const e = { h, t: col(1), p: col(2), m, ced: true, en: mark === 'en', xk: mark === 'xk', i: list.length };
      if (mark === 'xt' || mark === 'xf') Object.assign(e, { added: true, phrase: mark === 'xf' });
      list.push(e);
      index.add(e);
      if (list.length % 1000 === 0) yield;
    }
    yield;
  }
  return { list, index };
}
/** Does such a piecemeal job in one go. */
export const atOnce = (job) => { let r; do r = job.next(); while (!r.done); return r.value; };
export const parseCedict = (text) => atOnce(readCedict(String(text))).list;
