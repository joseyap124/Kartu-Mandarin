// Sync between devices: what goes in the sync file, and how two copies are merged. Pure, so
// it is tested in test/merge.test.js. Rules:
// - a card's text and its progress are kept apart: `tt` is when its text last changed, `mt` when its
//   progress did (both set by stamp()). The later text and the later progress win, so a review on
//   one device does not undo a correction made on another;
// - the cards of both copies stay. A deleted card leaves its key and the time in the deck's `gone`,
//   a deleted deck or own reading in `tomb`, so what was deleted stays deleted;
// - sets from the library are matched by their source (`src`), the built-in sets by `seed` (their
//   original title), the set of dictionary words by `dict`. Card ids of the last two differ on every
//   device, so those cards are matched by hanzi and pinyin;
// - the answer log is kept per device and summed, so a day is never counted twice; the streak
//   follows from the days studied on any device.

import { PROGRESS } from './sync.js';

const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const progressSig = (c) => PROGRESS.map((k) => c[k]).join('|');
// The text of a library card comes from the set file on every device; the editor marks the ones a
// person changed (tt), so here only an own card's text counts.
const textSig = (c) => (c.src ? '' : [c.h, c.p, c.m, c.ex, c.img].join('\n'));
const untouched = (c) => !c.reps && !c.lv && !c.star && !c.due;
const deckSig = (d) => JSON.stringify({ ...omit(d, ['mt', 'tt', 'gone', 'cards']), ids: d.cards.map((c) => c.id) });
const nameSig = (d) => (d.src ? '' : `${d.title}\n${d.desc || ''}`);

/** The key two devices agree on for a deck. */
export const deckKey = (d) => (d.src ? `src:${d.src}` : d.seed || d.starter ? `seed:${d.seed || d.title}` : d.dict ? 'dict' : `id:${d.id}`);
const textKey = (c) => `${c.h}|${c.p}`;
const byText = (d) => Boolean(d.seed || d.starter || d.dict);
const cardKey = (d, c) => (byText(d) ? textKey(c) : c.id);
const keysOf = (d) => new Set(d.cards.map((c) => cardKey(d, c)));

/** Marks a deck as deleted in `tomb` (under its id too: app versions before 1.0.178 look there). */
export function bury(tomb, d, now = Date.now()) {
  const at = Math.max(now, (d.mt || 0) + 1);
  tomb[deckKey(d)] = at;
  if (!d.src && !d.seed && !d.starter) tomb[`id:${d.id}`] = at;
}

/**
 * Compares the decks with `prev` (a Map from an earlier call), writes down what changed since (`mt`
 * and `tt` on cards and decks, `gone` for cards that were deleted), and returns the new Map. Without
 * `prev` it only records the current state.
 */
export function stamp(decks, prev, now = Date.now()) {
  const sigs = new Map();
  // Always later than the time before, also when that came from a device whose clock is ahead.
  const after = (t) => Math.max(now, (t || 0) + 1);
  for (const d of decks) {
    const ds = deckSig(d);
    const ns = nameSig(d);
    const same = prev?.get(`d:${d.id}`) === ds;
    if (prev && !same) d.mt = after(d.mt);
    if (prev?.has(`n:${d.id}`) && prev.get(`n:${d.id}`) !== ns) d.tt = after(d.tt);
    sigs.set(`d:${d.id}`, ds).set(`n:${d.id}`, ns);
    for (const c of d.cards) {
      const k = `c:${d.id}:${c.id}`;
      const was = prev?.get(k);
      const cs = [progressSig(c), textSig(c)];
      // A library card that just arrived with no progress is not news: it must not beat the
      // progress another device has for it.
      if (prev && !(was ? was[0] === cs[0] : c.src && untouched(c))) c.mt = after(c.mt);
      if (prev && !c.src && was?.[1] !== cs[1]) c.tt = after(c.tt);
      sigs.set(k, cs);
    }
    const had = prev?.get(`k:${d.id}`);
    // The deck's signature holds the card ids, so most keys need no second look.
    const keys = same && had && !byText(d) ? had : keysOf(d);
    if (had && had !== keys) for (const key of had) if (!keys.has(key)) (d.gone ||= {})[key] = now;
    sigs.set(`k:${d.id}`, keys);
  }
  return sigs;
}
/**
 * Notes decks as they are now without counting it as a change by the person: after a newer set file
 * from the library. Otherwise the update would bring back a set deleted on another device, and cards
 * the file no longer has would count as deleted by hand.
 */
export function accept(sigs, decks) {
  for (const [k, v] of stamp(decks)) sigs.set(k, v);
}

// Later progress wins; with no times (data from before sync existed) the copy with more of it wins.
function laterProgress(x, y) {
  const p = [x.mt || 0, x.reps || 0, x.lv || 0, x.due || 0];
  const q = [y.mt || 0, y.reps || 0, y.lv || 0, y.due || 0];
  const i = p.findIndex((v, k) => v !== q[k]);
  return i < 0 || p[i] > q[i] ? x : y;
}
/** One card out of two copies. `x` is this device's (its id stays); `file`: the copy with the newer set file. */
function joinCards(x, y, file) {
  const prog = laterProgress(x, y);
  const tx = x.tt || 0;
  const ty = y.tt || 0;
  // Without an edit on either side, a library card reads as in the newer file, and an own card
  // follows its progress: before `tt` existed, `mt` covered both.
  const text = tx !== ty ? (tx > ty ? x : y) : x.src || tx ? file || x : prog;
  const card = { ...omit(text, [...PROGRESS, 'mt', 'tt']), id: x.id };
  for (const k of PROGRESS) if (k in prog) card[k] = prog[k];
  const mt = Math.max(x.mt || 0, y.mt || 0);
  if (mt) card.mt = mt;
  if (tx || ty) card.tt = Math.max(tx, ty);
  return card;
}

/** a and b describe the same deck; a is this device's. */
function mergeDecksPair(a, b) {
  // The order of the cards and the deck's own fields come from the copy that changed last.
  const [base, other] = (b.mt || 0) > (a.mt || 0) ? [b, a] : [a, b];
  const text = byText(a) || byText(b);
  const [ra, rb] = [a.rev || 1, b.rev || 1];
  const newerFile = a.src && ra !== rb ? (ra > rb ? a : b) : null;
  const gone = maxMap(a.gone, b.gone);
  const back = Math.max(a.back || 0, b.back || 0); // a restored backup: earlier deletions are void
  // Pairs: by id, then (built-in and dictionary sets) by text.
  const mate = new Map();
  const pairUp = (key) => {
    const rest = new Map(b.cards.filter((c) => !mate.has(c)).map((c) => [key(c), c]));
    for (const c of a.cards) {
      const o = mate.has(c) ? null : rest.get(key(c));
      if (o && !mate.has(o)) mate.set(c, o).set(o, c);
    }
  };
  pairUp((c) => c.id);
  if (text) pairUp(textKey);
  const cards = [];
  const done = new Set();
  for (const [from, c] of [...base.cards.map((x) => [base, x]), ...other.cards.map((x) => [other, x])]) {
    if (done.has(c)) continue;
    const o = mate.get(c);
    done.add(c).add(o);
    // A library card that only the older edition of the set has was taken out of the set file.
    if (!o && newerFile && c.src && from !== newerFile && !c.tt) continue;
    const [x, y] = from === a ? [c, o] : [o, c];
    const card = o ? joinCards(x, y, newerFile && (newerFile === a ? x : y)) : c;
    const dead = gone[text ? textKey(card) : card.id];
    if (!(dead && dead >= Math.max(card.tt || 0, back))) cards.push(card);
  }
  const [ta, tb] = [a.tt || 0, b.tt || 0];
  const named = ta !== tb ? (ta > tb ? a : b) : newerFile || base;
  const deck = { ...base, id: a.id, title: named.title, desc: named.desc, cards };
  if (a.src) deck.rev = Math.max(ra, rb);
  if (ta || tb) deck.tt = Math.max(ta, tb);
  if (back) deck.back = back;
  if (Object.keys(gone).length) deck.gone = gone;
  const times = [a.best, b.best].filter((x) => x > 0); // Cocokkan: the best time
  if (times.length) deck.best = Math.min(...times);
  return deck;
}

/** Merges two lists of decks. `a` is this device (its order and deck ids win). */
export function mergeDecks(a, b, tomb = {}) {
  // One entry per key; two decks of one list with the same key (the dictionary set, once made on
  // two devices before they were matched) become one.
  const fold = (list) => {
    const m = new Map();
    for (const d of list) m.set(deckKey(d), m.has(deckKey(d)) ? mergeDecksPair(m.get(deckKey(d)), d) : d);
    return m;
  };
  const mine = fold(a);
  for (const [k, d] of fold(b)) mine.set(k, mine.has(k) ? mergeDecksPair(mine.get(k), d) : d);
  const out = [...mine.values()];
  const titles = new Map();
  for (const d of out) titles.set(d.title, (titles.get(d.title) || 0) + 1);
  return out.filter((d) => {
    const dead = Math.max(tomb[deckKey(d)] || 0, d.src || d.seed || d.starter ? 0 : tomb[`id:${d.id}`] || 0);
    if (dead && dead >= (d.mt || 0)) return false;
    // An untouched starter set is dropped when the other device already has a set of that name.
    return !(d.starter && titles.get(d.title) > 1 && out.some((x) => x !== d && x.title === d.title && !x.starter));
  });
}

const refill = (to, from) => {
  if (to === from) return to;
  for (const k of Object.keys(to)) if (!(k in from)) delete to[k];
  return Object.assign(to, from);
};
/**
 * Puts merged decks into the deck and card objects already in use (`old`), so a study screen that is
 * open during a sync keeps saving into the live data. Returns the list to use.
 */
export function adopt(old, merged) {
  const decks = new Map(old.map((d) => [d.id, d]));
  return merged.map((d) => {
    const o = decks.get(d.id);
    if (!o || o === d) return d;
    const cards = new Map(o.cards.map((c) => [c.id, c]));
    return refill(o, { ...d, cards: d.cards.map((c) => (cards.has(c.id) ? refill(cards.get(c.id), c) : c)) });
  });
}

const DAY = 86_400_000;
const dayNo = (s) => { const t = Date.parse(`${s}T00:00:00Z`); return Number.isNaN(t) ? null : t / DAY; };
/**
 * The streak after joining two devices: every day either of them studied counts, taken from the
 * answer logs and from both streaks (`n` days up to `last`). Days after tomorrow (a wrong clock)
 * are left out.
 */
export function joinStreaks(a, b, logDays = [], now = Date.now()) {
  const limit = Math.floor(now / DAY) + 1;
  const days = new Set(logDays.map(dayNo));
  for (const s of [a, b]) {
    const last = dayNo(s?.last);
    if (last !== null) for (let k = 0; k < Math.min(Number(s.n) || 0, 5000); k++) days.add(last - k);
  }
  const sorted = [...days].filter((d) => d !== null && d <= limit).sort((x, y) => x - y);
  let n = 0;
  let best = Math.max(Number(a?.best) || 0, Number(b?.best) || 0);
  sorted.forEach((d, i) => { n = i && d - sorted[i - 1] === 1 ? n + 1 : 1; best = Math.max(best, n); });
  return { last: sorted.length ? new Date(sorted[sorted.length - 1] * DAY).toISOString().slice(0, 10) : '', n, best };
}

const maxMap = (a = {}, b = {}) => {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] || 0, v || 0);
  return out;
};

/** What this device writes to the sync file. */
export function toSyncFile(S, device, now = Date.now()) {
  return {
    app: 'kartu-mandarin', v: 1, saved: now,
    decks: S.decks, tomb: S.tomb || {}, removed: S.removed || [],
    streak: S.streak, logs: { ...(S.logsOther || {}), [device]: S.log || {} },
    reads: S.reads || {}, listens: S.listens || {}, myReads: S.myReads || [], exams: S.exams || {}, mocks: S.mocks || {}, grams: S.grams || {}, path: S.path || {},
  };
}

/**
 * Merges the sync file `remote` into the local state `S` (returns a new state; `S` is untouched).
 * `device` is this device's id: its own log stays in `S.log`, the others go to `S.logsOther`.
 */
export function mergeState(S, remote, device, now = Date.now()) {
  if (!remote || remote.app !== 'kartu-mandarin' || !Array.isArray(remote.decks)) throw new Error('File sinkronisasi tidak dikenali.');
  const tomb = maxMap(S.tomb, remote.tomb);
  const decks = mergeDecks(S.decks, remote.decks, tomb);
  const srcs = new Set(decks.filter((d) => d.src).map((d) => d.src));
  const removed = [...new Set([...(S.removed || []), ...(remote.removed || [])])].filter((x) => !srcs.has(x));
  const logsOther = { ...(S.logsOther || {}) };
  for (const [dev, log] of Object.entries(remote.logs || {})) if (dev !== device) logsOther[dev] = log;
  const streak = joinStreaks(S.streak, remote.streak, Object.keys(allLogs({ log: S.log, logsOther })), now);
  const reads = { ...(remote.reads || {}) };
  for (const [id, r] of Object.entries(S.reads || {})) if (!reads[id] || (r.at || 0) >= (reads[id].at || 0)) reads[id] = r;
  const listens = { ...(remote.listens || {}) };
  for (const [id, r] of Object.entries(S.listens || {})) if (!listens[id] || (r.at || 0) >= (listens[id].at || 0)) listens[id] = r;
  const mine = new Map();
  for (const o of [...(remote.myReads || []), ...(S.myReads || [])]) {
    const have = mine.get(o.id);
    if (!have || (o.mt || o.at || 0) >= (have.mt || have.at || 0)) mine.set(o.id, o);
  }
  const myReads = [...mine.values()].filter((o) => !(tomb[`read:${o.id}`] >= (o.mt || o.at || 0))).sort((x, y) => (y.at || 0) - (x.at || 0));
  const exams = { ...(remote.exams || {}) };
  for (const [lv, e] of Object.entries(S.exams || {})) {
    const o = exams[lv];
    exams[lv] = !o ? e : { ...((e.at || 0) >= (o.at || 0) ? e : o), best: Math.max(e.best || 0, o.best || 0) };
  }
  // Mock exam history: both lists joined by time, newest first, at most 10 per level.
  const mocks = {};
  for (const lv of new Set([...Object.keys(S.mocks || {}), ...Object.keys(remote.mocks || {})])) {
    const byAt = new Map([...(remote.mocks?.[lv] || []), ...(S.mocks?.[lv] || [])].map((m) => [m.at, m]));
    mocks[lv] = [...byAt.values()].sort((x, y) => y.at - x.at).slice(0, 10);
  }
  // Grammar: points seen and quiz results per level; the newer entry wins, the best score is kept.
  const grams = { ...(remote.grams || {}) };
  for (const [k, g] of Object.entries(S.grams || {})) {
    const o = grams[k];
    grams[k] = !o ? g : { ...((g.at || 0) >= (o.at || 0) ? g : o), ...(g.best !== undefined || o.best !== undefined ? { best: Math.max(g.best || 0, o.best || 0) } : {}) };
  }
  // Belajar per bab: only numbers that grow (steps finished, best score, times), so the larger one wins.
  const path = {};
  for (const id of new Set([...Object.keys(S.path || {}), ...Object.keys(remote.path || {})])) path[id] = maxMap(S.path?.[id], remote.path?.[id]);
  return { ...S, decks, tomb, removed, streak, logsOther, reads, listens, myReads, exams, mocks, grams, path };
}

/** Answers per day from every device: { day: [total, right] }. */
export function allLogs(S) {
  const out = {};
  for (const log of [S.log || {}, ...Object.values(S.logsOther || {})]) {
    for (const [day, [t, r]] of Object.entries(log)) {
      const row = out[day] || (out[day] = [0, 0]);
      row[0] += t; row[1] += r;
    }
  }
  return out;
}
