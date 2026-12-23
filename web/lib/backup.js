// Backups: everything a person would miss on a new phone, in one JSON file. And the check of all data
// that comes from outside: a backup may have been made by somebody else, and the sync file comes over
// the network. Each known field is brought to the type it should have, so a damaged or hostile file
// can neither break a screen nor put code on it. Fields this version does not know are kept (a newer
// version may have written them) and never shown. Pure; tested in test/backup.test.js.
import { uid, makeCard, makeDeck } from './decks.js';
import { toSyncFile, deckKey } from './merge.js';

const FAR = 4e12; // in the year 2096: a later time is nonsense
const ID = /^[\w:.-]{1,100}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const num = (v, hi = 1e6, lo = 0) => { const n = typeof v === 'object' ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const str = (v, max = 5000) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
const copy = (v) => JSON.parse(JSON.stringify(v));
/** The entries of a map whose key fits; `fix` gives the value to keep, undefined drops the entry. */
const mapOf = (v, key, fix) => (isObj(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => key.test(k)).map(([k, x]) => [k, fix(x)]).filter(([, x]) => x !== undefined)) : {});
/** Changes the fields of `o` that are there: numbers up to `hi`; true or gone; text that fits `re` or gone. */
const numbers = (o, hi) => { for (const [k, max] of Object.entries(hi)) if (k in o) o[k] = num(o[k], ...[max].flat()); };
const flags = (o, keys) => { for (const k of keys) if (k in o && o[k] !== true) delete o[k]; };
const texts = (o, re) => { for (const [k, r] of Object.entries(re)) if (k in o && !(typeof o[k] === 'string' && r.test(o[k]))) delete o[k]; };

/** Gives every item an id of its own: a missing, odd or repeated one is replaced. */
function ownIds(items) {
  const seen = new Set();
  for (const x of items) {
    if (typeof x.id !== 'string' || !ID.test(x.id) || seen.has(x.id)) x.id = uid();
    seen.add(x.id);
  }
  return items;
}
function cleanCard(c) {
  const card = { ...makeCard(), ...c, star: c.star === true };
  for (const k of ['h', 'p', 'm', 'ex']) card[k] = str(c[k]);
  numbers(card, { lv: 2, reps: 1e6, ivl: 36500, ease: [3, 1.3], due: FAR, lapses: 1e6, miss: 1e6, okrun: 1e6, mt: FAR, tt: FAR });
  flags(card, ['src']);
  texts(card, { img: /^[\w/.-]{1,200}$/ });
  return card;
}
function cleanDeck(d) {
  const deck = { ...makeDeck(str(d.title, 300)), ...d };
  Object.assign(deck, { title: str(d.title, 300).trim() || 'Set tanpa judul', desc: str(d.desc) });
  numbers(deck, { rev: 1e6, created: FAR, best: 1e9, mt: FAR, tt: FAR, back: FAR });
  flags(deck, ['starter', 'dict', 'onlyStar']);
  texts(deck, { src: /^[a-z0-9-]{1,80}$/, seed: /^[^<>"']{1,100}$/ });
  if ('gone' in deck) deck.gone = mapOf(d.gone, /[^]/, (t) => num(t, FAR));
  deck.cards = ownIds(d.cards.filter((c) => isObj(c) && str(c.h).trim()).map(cleanCard));
  return deck;
}
const cleanLog = (log) => mapOf(log, DAY, (row) => (Array.isArray(row) ? [num(row[0]), num(row[1])] : undefined));
const cleanResult = (r) => { if (!isObj(r)) return undefined; const o = { ...r }; numbers(o, { at: FAR, score: 1e6, n: 1e6, last: 1e6, best: 1e6 }); return o; };
const cleanMock = (m) => ({ ...m, at: num(m.at, FAR), total: num(m.total), max: num(m.max), pass: m.pass === true, secs: mapOf(m.secs, /^[LRW]$/, (x) => num(x)) });
const cleanRead = (o) => ({ ...o, t: str(o.t, 300), text: str(o.text, 200_000), tr: str(o.tr, 200_000), at: num(o.at, FAR), ...('mt' in o ? { mt: num(o.mt, FAR) } : {}) });
const FIELDS = {
  decks: (v) => (Array.isArray(v) ? ownIds(v.filter((d) => isObj(d) && Array.isArray(d.cards)).map(cleanDeck)) : []),
  streak: (v) => ({ last: DAY.test(v?.last) ? v.last : '', n: Math.round(num(v?.n, 1e5)), best: Math.round(num(v?.best, 1e5)) }),
  reads: (v) => mapOf(v, ID, cleanResult),
  listens: (v) => mapOf(v, ID, cleanResult),
  exams: (v) => mapOf(v, ID, cleanResult),
  grams: (v) => mapOf(v, ID, cleanResult),
  path: (v) => mapOf(v, ID, (p) => (isObj(p) ? mapOf(p, /^[a-z]{1,8}$/, (x) => num(x, FAR)) : undefined)),
  mocks: (v) => mapOf(v, /^[1-6]$/, (l) => (Array.isArray(l) ? l.filter(isObj).map(cleanMock).slice(0, 10) : undefined)),
  myReads: (v) => (Array.isArray(v) ? ownIds(v.filter((o) => isObj(o) && str(o.text).trim()).map(cleanRead)) : []),
  logs: (v) => mapOf(v, ID, cleanLog),
  tonePairs: (v) => mapOf(v, /^\d\d$/, (x) => (Array.isArray(x) ? [num(x[0]), num(x[1])] : undefined)),
  removed: (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && ID.test(x)) : []),
  tomb: (v) => mapOf(v, /[^]/, (t) => num(t, FAR)),
  set: (v) => mapOf(v, /^[a-zA-Z]{1,30}$/, (x) => (typeof x === 'boolean' || Number.isFinite(x) || (typeof x === 'string' && /^[\w:.-]{0,20}$/.test(x)) ? x : undefined)),
};
/** The data of a backup or sync file with every known field in order. */
export function clean(data) {
  const out = { ...data };
  for (const [k, fix] of Object.entries(FIELDS)) if (k in data) out[k] = fix(data[k]);
  return out;
}

/** The text of a backup file. */
export const makeBackup = (S) => JSON.stringify({ ...toSyncFile(S, S.dev), version: 2, dev: S.dev, set: S.set, tonePairs: S.tonePairs || {} });

/** Reads a backup file, or throws with a readable message. Older files hold less, the oldest only a list of sets. */
export function readBackup(json) {
  let data;
  try { data = JSON.parse(json); } catch { throw new Error('File cadangan bukan JSON yang valid.'); }
  if (Array.isArray(data)) data = { decks: data };
  if (!Array.isArray(data?.decks)) throw new Error('Tidak ada set kartu di file ini.');
  return clean(data);
}

/**
 * The state after a backup was restored into `S`; `S` is untouched. `win` (syncing is on): what the
 * backup holds counts as changed just now, so the next sync does not undo it. Without syncing it keeps its
 * own times: signing in later then still finds the newer progress in Google Drive.
 */
export function restored(S, b, { win = false, now = Date.now() } = {}) {
  const decks = copy(b.decks);
  const tomb = { ...(S.tomb || {}), ...(b.tomb || {}) };
  for (const d of decks) {
    delete tomb[deckKey(d)]; delete tomb[`id:${d.id}`];
    if (!win) continue;
    Object.assign(d, { mt: now, back: now });
    if (d.tt || !d.src) d.tt = now;
    for (const k of Object.keys(d.gone || {})) d.gone[k] = now;
    for (const c of d.cards) {
      if (c.reps || c.lv || c.star || c.due) c.mt = now;
      if (c.tt || !c.src) c.tt = now;
    }
  }
  const myReads = copy(b.myReads || []);
  for (const o of myReads) { delete tomb[`read:${o.id}`]; if (win) o.mt = now; }
  const { [S.dev]: log = S.log || {}, ...logsOther } = b.logs || {};
  const out = { ...S, decks, tomb, myReads, removed: (b.removed || S.removed || []).filter((id) => !decks.some((d) => d.src === id)) };
  if (b.logs) Object.assign(out, { log, logsOther });
  for (const k of ['streak', 'reads', 'listens', 'exams', 'mocks', 'grams', 'path', 'tonePairs']) if (b[k]) out[k] = copy(b[k]);
  // The reminder needs this phone's own permission, so that switch stays as it is.
  if (b.set) out.set = { ...S.set, ...b.set, remind: S.set.remind };
  return out;
}
