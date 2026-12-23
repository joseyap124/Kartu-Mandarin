import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBackup, restored, clean } from '../web/lib/backup.js';
import { makeCard, makeDeck } from '../web/lib/decks.js';
import { deckFromFile } from '../web/lib/sync.js';
import { stamp, mergeState, toSyncFile, allLogs, bury, adopt } from '../web/lib/merge.js';

const NOW = Date.parse('2026-12-22T05:00:00Z');
const clone = (v) => JSON.parse(JSON.stringify(v));
const base = (dev) => ({ dev, decks: [], set: { theme: 'auto', remind: false }, streak: { last: '', n: 0, best: 0 }, tomb: {}, removed: [], sync: { on: false }, library: [{ id: 'x' }] });
function used(dev = 'hp') {
  const S = base(dev);
  const own = makeDeck('Set saya', [{ ...makeCard({ h: '猫', p: 'mao1', m: 'kucing' }), reps: 4, due: NOW, mt: 500 }], { mt: 500 });
  const lib = deckFromFile({ id: 'hsk1-01', title: 'Bab 1', cards: [{ id: '1', h: '我', p: 'wǒ', m: 'saya' }] });
  return Object.assign(S, {
    decks: [own, lib], set: { theme: 'dark', goal: 40, script: 'trad', remind: true }, streak: { last: '2026-12-21', n: 7, best: 9 },
    log: { '2026-12-21': [30, 25] }, logsOther: { laptop: { '2026-12-20': [10, 9] } },
    reads: { 'h1-01': { at: 5, score: 3, n: 4 } }, listens: { 'h1-02': { at: 6, score: 0, n: 0 } }, exams: { 1: { best: 90, last: 80, at: 7 } },
    grams: { q1: { at: 8, last: 9, n: 10, best: 10 }, 'g1-01': { at: 9 } }, path: { 'hsk1-01': { w: 2, c: 1, t: 90, d: 11, at: 11 } }, mocks: { 2: [{ at: 10, total: 150, max: 200, pass: true, secs: { L: 80, R: 70 } }] },
    tonePairs: { 33: [2, 5] }, myReads: [{ id: 'u-1', t: 'Judul', text: '我是学生。', tr: '', at: 11 }], removed: ['lab-01'],
  });
}

test('cadangan memuat semua kemajuan, dan ponsel baru mendapatkannya kembali', () => {
  const S = used();
  const N = restored(base('hp-baru'), readBackup(makeBackup(S)), { now: NOW });
  for (const k of ['decks', 'streak', 'reads', 'listens', 'exams', 'grams', 'path', 'mocks', 'tonePairs', 'myReads', 'removed']) assert.deepEqual(N[k], S[k], k);
  assert.deepEqual([N.set.theme, N.set.goal, N.set.script, N.set.remind], ['dark', 40, 'trad', false], 'izin pengingat milik ponsel itu sendiri');
  assert.deepEqual([N.dev, N.library.length], ['hp-baru', 1]);
  // The old phone's answers stay under its own name: once it syncs too, no day counts twice.
  assert.deepEqual(allLogs(N), { '2026-12-21': [30, 25], '2026-12-20': [10, 9] });
  assert.deepEqual(allLogs(mergeState(N, toSyncFile(S, 'hp'), 'hp-baru', NOW)), allLogs(N));
});

test('cadangan lama (tanpa catatan harian, atau hanya daftar set) tetap bisa dibaca', () => {
  const S = used();
  const v1 = readBackup(JSON.stringify({ app: 'kartu-mandarin', version: 1, saved: '2026-01-01T00:00:00Z', decks: S.decks, streak: S.streak, exams: S.exams }));
  const N = restored(S, v1, { now: NOW });
  assert.deepEqual([N.log, N.mocks], [S.log, S.mocks], 'yang tidak ada di cadangan tetap seperti semula');
  assert.equal(readBackup(JSON.stringify(S.decks)).decks.length, 2);
  assert.throws(() => readBackup('nope'), /JSON/);
  assert.throws(() => readBackup('{"x":1}'), /set/);
  assert.throws(() => readBackup('null'), /set/);
  const [d] = readBackup(JSON.stringify({ decks: [{ id: 'd1', title: 'A', cards: [{ h: '我', p: 'wǒ', m: 'saya' }, { p: 'x' }] }] })).decks;
  assert.deepEqual([d.cards.length, d.cards[0].ease, typeof d.cards[0].id], [1, 2.5, 'string']);
});

test('cadangan buatan orang lain tidak dapat membawa kode ke layar mana pun', () => {
  const x = '"><img src=x onerror=alert(1)>';
  const evil = clean({
    app: 'kartu-mandarin', saved: x,
    decks: [{ id: x, title: x, src: x, seed: x, rev: x, best: x, starter: x, mt: x, gone: { a: x }, cards: [
      { id: x, h: '我', p: x, m: { toString: x }, ease: x, due: x, lv: x, miss: x, img: x, star: x, src: x }, { id: 'a', h: '你' }, { id: 'a', h: '他' }, null, { h: '' }] },
    { id: 'a', cards: [] }, { id: 'a', cards: [] }, 5, { title: 'tanpa kartu' }],
    streak: { last: x, n: x, best: x }, reads: { [x]: {}, 'h1-01': { score: x, n: [1], at: x } }, listens: { 'h1-01': x }, exams: { 1: { best: x, last: x } },
    grams: { q1: { best: x, n: x } }, path: { 'hsk1-01': { w: x, [x]: 1 }, [x]: { w: 1 }, 'hsk1-02': x }, mocks: { 1: [{ at: x, total: x, max: x, secs: { L: x, [x]: 1 } }], [x]: [] }, logs: { [x]: {}, hp: { [x]: [1, 1], '2026-01-01': [x, x] } },
    tonePairs: { [x]: [1, 1], 33: [x, x] }, myReads: [{ id: x, t: 'T', text: '我', at: x }, { id: 'u' }], removed: [x, 'hsk1-01', 7], tomb: { a: x }, set: { theme: x, rate: 0.8, [x]: 1 },
  });
  // Free text (title, meaning, reading) is escaped wherever it is shown. Nothing else may hold markup.
  const free = new Set(['title', 'desc', 'h', 'p', 'm', 'ex', 't', 'text', 'tr', 'saved']);
  const walk = (v, path) => {
    if (v && typeof v === 'object') { for (const [k, w] of Object.entries(v)) { assert.doesNotMatch(k, /[<>"']/, `${path}.${k}`); if (!free.has(k)) walk(w, `${path}.${k}`); } }
    else assert.doesNotMatch(String(v), /[<>"']/, path);
  };
  walk(evil, 'data');
  assert.equal(evil.decks.length, 3);
  assert.equal(new Set(evil.decks.map((d) => d.id)).size, 3, 'id set tidak kembar');
  const [d] = evil.decks;
  assert.deepEqual([d.cards.length, new Set(d.cards.map((c) => c.id)).size], [3, 3]);
  assert.deepEqual([d.cards[0].ease, d.cards[0].due, d.cards[0].star, d.cards[0].m, 'img' in d.cards[0], 'src' in d], [1.3, 0, false, '', false, false]);
  assert.deepEqual([evil.streak, evil.reads['h1-01'], evil.removed, evil.set], [{ last: '', n: 0, best: 0 }, { score: 0, n: 0, at: 0 }, ['hsk1-01'], { rate: 0.8 }]);
  assert.equal(evil.myReads.length, 1);
});

test('data yang benar tidak berubah saat diperiksa, dan bidang yang belum dikenal ikut tersimpan', () => {
  const file = { ...toSyncFile(used(), 'hp'), baru: { a: [1] } };
  file.decks[0].warna = 'merah'; file.decks[0].cards[0].catatan = 'x';
  assert.deepEqual(clean(clone(file)), clone(file));
});

test('memulihkan cadangan lama di ponsel baru tidak menimpa kemajuan yang lebih baru di Google Drive', () => {
  const S = used();
  const old = readBackup(makeBackup(S));
  // Afterwards the old phone went on studying and synced.
  S.decks[0].cards[0].reps = 9; S.decks[0].cards[0].mt = 900; S.decks[0].mt = 900;
  const N = restored(base('hp-baru'), old, { win: false, now: NOW });
  assert.equal(mergeState(N, clone(toSyncFile(S, 'hp')), 'hp-baru', NOW).decks[0].cards[0].reps, 9);
});

test('memulihkan saat sinkronisasi aktif: yang dipulihkan menang, juga atas set dan kartu yang sudah dihapus', () => {
  const S = used();
  const b = readBackup(makeBackup(S));
  let sigs = stamp(S.decks);
  // Then a set and a card are deleted, another card is changed, and all of it synced.
  S.decks[1].cards.push({ ...makeCard({ h: '他' }), id: 'hsk1-01:2', src: true });
  bury(S.tomb, S.decks[0], NOW - 5000); S.decks.shift();
  S.decks[0].cards.shift(); sigs = stamp(S.decks, sigs, NOW - 5000);
  const drive = clone(toSyncFile(S, 'hp'));
  assert.ok(drive.decks[0].gone['hsk1-01:1']);
  const R = restored(S, b, { win: true, now: NOW });
  const M = mergeState(R, drive, 'hp', NOW);
  assert.deepEqual(M.decks.map((d) => [d.title, d.cards.some((c) => /[猫我]/.test(c.h))]), [['Set saya', true], ['Bab 1', true]]);
  assert.equal(M.decks[0].cards[0].reps, 4);
  // And it stays so on the next device that syncs.
  assert.equal(mergeState({ ...base('laptop'), decks: adopt([], clone(drive.decks)) }, clone(toSyncFile(M, 'hp')), 'laptop', NOW).decks.length, 2);
});
