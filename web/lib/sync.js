// Sets that live as files in the repository (web/decks/). The app adds and updates them by
// itself: Claude Code (or anyone) edits a file, pushes, and the next launch picks it up.
import { makeCard, makeDeck } from './decks.js';
import { numToMark } from './pinyin.js';

export const PROGRESS = ['lv', 'star', 'reps', 'ivl', 'ease', 'due', 'lapses', 'miss', 'okrun'];

/** Checks one set file; returns a list of problems (empty when it is fine). */
export function validateDeckFile(file) {
  const errs = [];
  if (!file || typeof file !== 'object') return ['bukan objek JSON'];
  if (!file.id || !/^[a-z0-9-]+$/.test(file.id)) errs.push('id harus huruf kecil, angka, atau -');
  if (!file.title) errs.push('title kosong');
  if (!Array.isArray(file.cards) || !file.cards.length) errs.push('cards kosong');
  const ids = new Set();
  (file.cards || []).forEach((c, i) => {
    const where = `kartu ${i + 1} (${c?.h ?? '?'})`;
    if (!c?.id) errs.push(`${where}: id kosong`);
    else if (ids.has(c.id)) errs.push(`${where}: id ${c.id} dipakai dua kali`);
    ids.add(c?.id);
    if (!c?.h) errs.push(`${where}: hanzi kosong`);
    if (!c?.m) errs.push(`${where}: arti kosong`);
    if (c?.p && /[0-5]/.test(c.p)) errs.push(`${where}: tulis pinyin dengan tanda nada, bukan angka`);
  });
  return errs;
}

function sourceCard(c) {
  return { h: String(c.h).trim(), p: numToMark(String(c.p ?? '').trim()), m: String(c.m).trim(), ex: String(c.ex ?? '').trim() };
}
/** A card of a set file as a local card; a picture (img, a path under web/img) is kept. */
function fileCard(c, id) {
  const card = { ...makeCard(sourceCard(c)), id, src: true };
  if (typeof c.img === 'string' && c.img) card.img = c.img;
  return card;
}

/** A new local deck from a set file. Card ids are kept so later updates find them. */
export function deckFromFile(file, meta = {}) {
  const cards = file.cards.map((c) => fileCard(c, `${file.id}:${c.id}`));
  return makeDeck(file.title, cards, { desc: file.desc || '', src: file.id, rev: file.rev || 1, ...meta });
}

/**
 * Brings a local deck in line with a newer set file. Text (hanzi, pinyin, arti, contoh) comes
 * from the file; progress stays. What the person did in the editor stays too: cards they added, text
 * they changed (`tt`), and cards they deleted (`gone`). Other cards the file no longer has are removed.
 */
export function mergeDeck(local, file) {
  const byId = new Map(local.cards.map((c) => [c.id, c]));
  const listed = new Set(file.cards.map((c) => `${file.id}:${c.id}`));
  const fromFile = [];
  for (const c of file.cards) {
    const id = `${file.id}:${c.id}`;
    const old = byId.get(id);
    if (!old && local.gone?.[id]) continue;
    if (old?.tt) { fromFile.push(old); continue; }
    const card = fileCard(c, id);
    for (const k of [...PROGRESS, 'mt']) if (old && k in old) card[k] = old[k];
    fromFile.push(card);
  }
  const own = local.cards.filter((c) => !c.src || (c.tt && !listed.has(c.id)));
  const named = local.tt ? {} : { title: file.title, desc: file.desc || local.desc };
  return { ...local, ...named, rev: file.rev || 1, cards: [...fromFile, ...own] };
}

/**
 * Plans what to do with the index: which auto sets to add, which added sets to update.
 * `removed` lists sets the person deleted, so they are not added back.
 */
export function plan(index, decks, removed = []) {
  const bySrc = new Map(decks.filter((d) => d.src).map((d) => [d.src, d]));
  const add = [];
  const update = [];
  for (const e of index?.decks || []) {
    const have = bySrc.get(e.id);
    if (have) { if ((e.rev || 1) !== (have.rev || 1)) update.push(e); }
    else if (e.auto && !removed.includes(e.id)) add.push(e);
  }
  return { add, update };
}
