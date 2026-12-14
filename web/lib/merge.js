// Sync between devices: what goes in the sync file, and how two copies are merged. Pure, so
// it is tested in test/merge.test.js. Rules:
// - every card and deck carries `mt`, the time it last changed (set by stamp()); the newer wins;
// - a deleted deck or own reading leaves a tombstone (tomb[key] = time) so it stays deleted;
// - sets from the library are matched by their source (`src`), the built-in sets by `seed` (their
//   original title), and their cards, whose ids differ on every device, by hanzi and pinyin;
// - the answer log is kept per device and summed, so a day is never counted twice.

import { PROGRESS } from './sync.js';

const omit = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
// A library card's text comes from the set file on every device, so only its progress counts as
// a change; an own card changes with any field.
const cardSig = (c) => JSON.stringify(c.src ? PROGRESS.map((k) => c[k]) : omit(c, ['mt']));
const untouched = (c) => !c.reps && !c.lv && !c.star && !c.due;
const deckSig = (d) => JSON.stringify({ ...omit(d, ['mt', 'cards']), ids: d.cards.map((c) => c.id) });

/** The key two devices agree on for a deck. */
export const deckKey = (d) => (d.src ? `src:${d.src}` : d.seed || d.starter ? `seed:${d.seed || d.title}` : `id:${d.id}`);
const textKey = (c) => `${c.h}|${c.p}`;

/**
 * Sets `mt = now` on every deck and card that changed since `prev` (a Map from an earlier call),
 * and returns the new Map. Without `prev` it only records the current state.
 */
export function stamp(decks, prev, now = Date.now()) {
  const sigs = new Map();
  for (const d of decks) {
    const ds = deckSig(d);
    if (prev && prev.get(`d:${d.id}`) !== ds) d.mt = now;
    sigs.set(`d:${d.id}`, ds);
    for (const c of d.cards) {
      const cs = cardSig(c);
      const k = `c:${d.id}:${c.id}`;
      // A library card that just arrived with no progress is not news: it must not beat the
      // progress another device has for it.
      if (prev && prev.get(k) !== cs && !(c.src && !prev.has(k) && untouched(c))) c.mt = now;
      sigs.set(k, cs);
    }
  }
  return sigs;
}

function mergeDecksPair(a, b) {
  // a and b describe the same deck; `base` is the one whose list of cards is newer.
  const [base, other] = (b.mt || 0) > (a.mt || 0) ? [b, a] : [a, b];
  const otherById = new Map(other.cards.map((c) => [c.id, c]));
  // Built-in sets were created separately on each device, so their cards are matched by text.
  const seeded = Boolean(a.seed || a.starter || b.seed || b.starter);
  const otherByText = seeded ? new Map(other.cards.map((c) => [textKey(c), c])) : new Map();
  const used = new Set();
  // Newer wins; with no times (data from before sync existed) the copy with more progress wins.
  const score = (c) => [c.mt || 0, c.reps || 0, c.lv || 0, c.due || 0];
  const newer = (x, y) => { const p = score(x); const q = score(y); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] > q[i]; return false; };
  const pick = (c) => {
    const o = otherById.get(c.id) || otherByText.get(textKey(c));
    if (!o) return c;
    used.add(o);
    return newer(o, c) ? { ...o, id: c.id } : c;
  };
  const cards = base.cards.map(pick);
  // Cards the other copy added after the base last changed its list.
  for (const c of other.cards) if (!used.has(c) && (c.mt || 0) > (base.mt || 0)) cards.push(c);
  return { ...base, id: a.id, cards };
}

/** Merges two lists of decks. `a` is this device (its order and deck ids win). */
export function mergeDecks(a, b, tomb = {}) {
  const bByKey = new Map(b.map((d) => [deckKey(d), d]));
  const aKeys = new Set(a.map(deckKey));
  const out = [];
  for (const d of a) {
    const o = bByKey.get(deckKey(d));
    out.push(o ? mergeDecksPair(d, o) : d);
  }
  for (const d of b) if (!aKeys.has(deckKey(d))) out.push(d);
  const titles = new Map();
  for (const d of out) titles.set(d.title, (titles.get(d.title) || 0) + 1);
  return out.filter((d) => {
    const dead = tomb[deckKey(d)];
    if (dead && dead >= (d.mt || 0)) return false;
    // An untouched starter set is dropped when the other device already has a set of that name.
    return !(d.starter && titles.get(d.title) > 1 && out.some((x) => x !== d && x.title === d.title && !x.starter));
  });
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
    reads: S.reads || {}, listens: S.listens || {}, myReads: S.myReads || [], exams: S.exams || {}, mocks: S.mocks || {}, grams: S.grams || {},
  };
}

/**
 * Merges the sync file `remote` into the local state `S` (returns a new state; `S` is untouched).
 * `device` is this device's id: its own log stays in `S.log`, the others go to `S.logsOther`.
 */
export function mergeState(S, remote, device) {
  if (!remote || remote.app !== 'kartu-mandarin' || !Array.isArray(remote.decks)) throw new Error('File sinkronisasi tidak dikenali.');
  const tomb = maxMap(S.tomb, remote.tomb);
  const decks = mergeDecks(S.decks, remote.decks, tomb);
  const srcs = new Set(decks.filter((d) => d.src).map((d) => d.src));
  const removed = [...new Set([...(S.removed || []), ...(remote.removed || [])])].filter((x) => !srcs.has(x));
  const ls = S.streak || { last: '', n: 0, best: 0 };
  const rs = remote.streak || { last: '', n: 0, best: 0 };
  const newer = (rs.last || '') > (ls.last || '') ? rs : (ls.last || '') > (rs.last || '') ? ls : (rs.n > ls.n ? rs : ls);
  const streak = { ...newer, best: Math.max(ls.best || 0, rs.best || 0, newer.n || 0) };
  const logsOther = { ...(S.logsOther || {}) };
  for (const [dev, log] of Object.entries(remote.logs || {})) if (dev !== device) logsOther[dev] = log;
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
  return { ...S, decks, tomb, removed, streak, logsOther, reads, listens, myReads, exams, mocks, grams };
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
