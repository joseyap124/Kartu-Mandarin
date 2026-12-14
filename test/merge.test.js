import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stamp, mergeState, mergeDecks, toSyncFile, allLogs } from '../web/lib/merge.js';

const card = (id, extra = {}) => ({ id, h: id, p: '', m: '', reps: 0, ...extra });
const deck = (id, cards, extra = {}) => ({ id, title: id, cards, ...extra });
const clone = (x) => JSON.parse(JSON.stringify(x));

test('stamp menandai kartu dan set yang berubah saja', () => {
  const decks = [deck('a', [card('1'), card('2')])];
  const sigs = stamp(decks);
  assert.equal(decks[0].mt, undefined);
  decks[0].cards[1].reps = 3;
  stamp(decks, sigs, 50);
  assert.equal(decks[0].cards[1].mt, 50);
  assert.equal(decks[0].cards[0].mt, undefined);
  assert.equal(decks[0].mt, undefined, 'mengulas kartu tidak mengubah set');
  decks[0].cards.push(card('3'));
  stamp(decks, stamp(decks.map((d) => ({ ...d, cards: d.cards.slice(0, 2) }))), 60);
  assert.equal(decks[0].mt, 60);
});

test('kartu yang paling baru diubah yang dipakai, dari perangkat mana pun', () => {
  const a = [deck('A', [card('1', { reps: 5, mt: 100 }), card('2', { reps: 1, mt: 10 })], { mt: 1 })];
  const b = [deck('B', [card('1', { reps: 2, mt: 90 }), card('2', { reps: 4, mt: 20 })], { mt: 1, id: 'B' })];
  b[0].id = 'A'; // same deck
  const m = mergeDecks(a, b);
  assert.deepEqual(m[0].cards.map((c) => c.reps), [5, 4]);
});

test('set HSK dicocokkan lewat sumbernya walau id-nya berbeda', () => {
  const a = [deck('x1', [card('hsk1-01:1', { reps: 1, mt: 5 })], { src: 'hsk1-01' })];
  const b = [deck('y9', [card('hsk1-01:1', { reps: 7, mt: 9 })], { src: 'hsk1-01' })];
  const m = mergeDecks(a, b);
  assert.equal(m.length, 1);
  assert.equal(m[0].id, 'x1');
  assert.equal(m[0].cards[0].reps, 7);
});

test('set yang dihapus tetap terhapus, set baru dari perangkat lain masuk', () => {
  const S = { decks: [deck('keep', [])], tomb: { 'id:gone': 200 } };
  const remote = { app: 'kartu-mandarin', decks: [deck('gone', [], { mt: 100 }), deck('new', [], { mt: 300 })] };
  const m = mergeState(S, remote, 'dev1');
  assert.deepEqual(m.decks.map((d) => d.id), ['keep', 'new']);
});

test('kartu yang dihapus di perangkat yang lebih baru tidak muncul lagi', () => {
  const a = [deck('d', [card('1', { mt: 1 })], { mt: 50 })];
  const b = [deck('d', [card('1', { mt: 1 }), card('2', { mt: 10 }), card('3', { mt: 80 })], { mt: 20 })];
  assert.deepEqual(mergeDecks(a, b)[0].cards.map((c) => c.id), ['1', '3']);
});

test('set contoh yang belum disentuh tidak menjadi ganda', () => {
  const a = [deck('s1', [card('a')], { title: 'Angka dasar', starter: true })];
  const b = [deck('s2', [card('b', { reps: 3 })], { title: 'Angka dasar', starter: false })];
  const m = mergeDecks(a, b);
  assert.deepEqual(m.map((d) => d.id), ['s2']);
});

test('riwayat jawaban dijumlahkan per perangkat tanpa dihitung dua kali', () => {
  const A = { decks: [], log: { '2026-12-01': [10, 8] }, streak: { last: '2026-12-01', n: 3, best: 3 } };
  const B = { decks: [], log: { '2026-12-01': [5, 5] }, streak: { last: '2026-12-02', n: 4, best: 4 } };
  const fileB = toSyncFile(B, 'devB');
  const A2 = mergeState(A, fileB, 'devA');
  assert.deepEqual(allLogs(A2)['2026-12-01'], [15, 13]);
  assert.equal(A2.streak.n, 4);
  // Syncing the same file again changes nothing.
  assert.deepEqual(allLogs(mergeState(A2, fileB, 'devA'))['2026-12-01'], [15, 13]);
  // B gets A's file back: its own log is not duplicated.
  const B2 = mergeState(B, toSyncFile(A2, 'devA'), 'devB');
  assert.deepEqual(allLogs(B2)['2026-12-01'], [15, 13]);
});

test('bacaan: hasil terbaru dipakai, bacaan sendiri yang dihapus tidak kembali', () => {
  const S = { decks: [], reads: { h1: { at: 5, score: 1 } }, myReads: [{ id: 'u1', at: 1 }], tomb: { 'read:u2': 9 } };
  const remote = { app: 'kartu-mandarin', decks: [], reads: { h1: { at: 9, score: 3 } }, myReads: [{ id: 'u2', at: 2 }, { id: 'u3', at: 3 }] };
  const m = mergeState(clone(S), remote, 'd');
  assert.equal(m.reads.h1.score, 3);
  assert.deepEqual(m.myReads.map((o) => o.id), ['u3', 'u1']);
});

test('file yang bukan milik aplikasi ditolak', () => {
  assert.throws(() => mergeState({ decks: [] }, { decks: [] }, 'd'), /tidak dikenali/);
});

test('kartu HSK yang baru masuk tanpa progres tidak menimpa progres perangkat lain', () => {
  const fresh = [deck('n', [], { src: 'hsk1-01' })];
  const sigs = stamp(fresh);
  fresh[0].cards.push({ id: 'hsk1-01:1', h: '你', src: true, reps: 0, lv: 0, star: false, due: 0 });
  stamp(fresh, sigs, 999);
  assert.equal(fresh[0].cards[0].mt, undefined);
  const other = [deck('o', [{ id: 'hsk1-01:1', h: '你', src: true, reps: 4, lv: 2, mt: 10 }], { src: 'hsk1-01' })];
  assert.equal(mergeDecks(fresh, other)[0].cards[0].reps, 4);
});

test('tanpa waktu perubahan, salinan dengan progres lebih banyak yang menang', () => {
  const a = [deck('d', [card('1', { reps: 0 })])];
  const b = [deck('d', [card('1', { reps: 6 })])];
  assert.equal(mergeDecks(a, b)[0].cards[0].reps, 6);
});

test('perubahan teks set dari pustaka tidak dihitung sebagai perubahan progres', () => {
  const d = [deck('d', [{ id: 's:1', h: '你', m: 'kamu', src: true, reps: 1 }], { src: 's' })];
  const sigs = stamp(d);
  d[0].cards[0].m = 'engkau';
  stamp(d, sigs, 5);
  assert.equal(d[0].cards[0].mt, undefined);
});

test('built-in sets made on two devices are one set, matched card by card through their text', () => {
  const mk = (id, star, reps) => ({ id, title: 'HSK 1: kata dasar', seed: 'HSK 1: kata dasar', starter: !star, cards: [{ id: `${id}-c`, h: '你好', p: 'nǐ hǎo', m: 'halo', star, reps }] });
  const out = mergeDecks([mk('b', false, 0)], [mk('a', true, 3)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].id, 'b');
  assert.equal(out[0].cards.length, 1);
  assert.equal(out[0].cards[0].id, 'b-c');
  assert.equal(out[0].cards[0].star, true);
  assert.equal(out[0].cards[0].reps, 3);
});

test('exam scores: the best of both devices stays, the newest result is the last one', () => {
  const S = { decks: [], exams: { 1: { best: 80, last: 70, at: 2 }, 2: { best: 50, last: 50, at: 1 } } };
  const remote = { app: 'kartu-mandarin', decks: [], exams: { 1: { best: 75, last: 75, at: 1 }, 3: { best: 90, last: 90, at: 1 } } };
  const out = mergeState(S, remote, 'dev').exams;
  assert.deepEqual(out[1], { best: 80, last: 70, at: 2 });
  assert.deepEqual(out[2], { best: 50, last: 50, at: 1 });
  assert.deepEqual(out[3], { best: 90, last: 90, at: 1 });
});

test('mock exam history from two devices is joined by time', () => {
  const S = { decks: [], mocks: { 2: [{ at: 3, total: 200 }, { at: 1, total: 150 }] } };
  const remote = { app: 'kartu-mandarin', decks: [], mocks: { 2: [{ at: 2, total: 180 }, { at: 1, total: 150 }], 4: [{ at: 5, total: 90 }] } };
  const out = mergeState(S, remote, 'dev').mocks;
  assert.deepEqual(out[2].map((m) => m.at), [3, 2, 1]);
  assert.deepEqual(out[4], [{ at: 5, total: 90 }]);
});

test('hasil simak cerita digabung per cerita, yang terbaru menang', () => {
  const S = { decks: [], listens: { a: { at: 10, score: 1, n: 3 }, b: { at: 50, score: 3, n: 3 } } };
  const remote = { app: 'kartu-mandarin', decks: [], listens: { a: { at: 20, score: 2, n: 3 }, b: { at: 40, score: 0, n: 3 }, c: { at: 5, score: 0, n: 0 } } };
  const m = mergeState(S, remote, 'dev1');
  assert.deepEqual(m.listens, { a: { at: 20, score: 2, n: 3 }, b: { at: 50, score: 3, n: 3 }, c: { at: 5, score: 0, n: 0 } });
  assert.deepEqual(toSyncFile(m, 'dev1').listens, m.listens);
});

test('tata bahasa: catatan terbaru menang, nilai terbaik disimpan', () => {
  const S = { decks: [], grams: { 'g1-01': { at: 10 }, q1: { at: 50, best: 6, last: 6 } } };
  const remote = { app: 'kartu-mandarin', decks: [], grams: { 'g1-02': { at: 5 }, q1: { at: 20, best: 9, last: 9 } } };
  const m = mergeState(S, remote, 'dev1');
  assert.deepEqual(m.grams, { 'g1-01': { at: 10 }, 'g1-02': { at: 5 }, q1: { at: 50, best: 9, last: 6 } });
  assert.deepEqual(toSyncFile(m, 'dev1').grams, m.grams);
});
