import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stamp, accept, adopt, bury, joinStreaks, mergeState, mergeDecks, toSyncFile, allLogs } from '../web/lib/merge.js';
import { mergeDeck, deckFromFile } from '../web/lib/sync.js';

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

// Two devices that start from the same synced decks; edit() changes one of them and saves.
function twoDevices(decks) {
  const make = () => { const d = clone(decks); return { decks: d, sigs: stamp(d) }; };
  const edit = (dev, now, fn) => { fn(dev.decks); dev.sigs = stamp(dev.decks, dev.sigs, now); };
  const sync = (dev, other) => { dev.decks = adopt(dev.decks, mergeDecks(dev.decks, clone(other.decks))); dev.sigs = stamp(dev.decks); };
  return { phone: make(), laptop: make(), edit, sync };
}
const hanzi = (dev, k = 0) => dev.decks[k].cards.map((c) => c.h).join('');

test('kartu yang ditambahkan di dua perangkat sebelum sinkron tidak hilang', () => {
  const { phone, laptop, edit, sync } = twoDevices([deck('d', [card('水')])]);
  edit(phone, 100, ([d]) => d.cards.push(card('狗')));
  edit(laptop, 200, ([d]) => d.cards.push(card('鸟')));
  sync(laptop, phone); sync(phone, laptop); sync(laptop, phone);
  assert.deepEqual([...hanzi(phone)].sort(), [...'水狗鸟'].sort());
  assert.deepEqual([...hanzi(laptop)].sort(), [...'水狗鸟'].sort());
});

test('kartu yang dihapus tidak muncul lagi, walau diulas di perangkat lain sesudahnya', () => {
  const { phone, laptop, edit, sync } = twoDevices([deck('d', [card('水'), card('茶')])]);
  edit(phone, 100, ([d]) => { d.cards = d.cards.filter((c) => c.h !== '茶'); });
  edit(laptop, 200, ([d]) => { d.cards[1].reps = 1; d.cards.push(card('米')); });
  sync(laptop, phone); sync(phone, laptop);
  assert.equal(hanzi(phone), '水米');
  assert.equal(hanzi(laptop), '水米');
  // Added again on purpose: it stays.
  edit(phone, 300, ([d]) => d.cards.push(card('茶2', { h: '茶' })));
  sync(laptop, phone);
  assert.equal(hanzi(laptop), '水米茶');
});

test('perbaikan teks dan ulasan di perangkat berbeda sama-sama tersimpan', () => {
  const { phone, laptop, edit, sync } = twoDevices([deck('d', [card('银行', { m: 'bnak' })])]);
  edit(phone, 100, ([d]) => { d.cards[0].m = 'bank'; });
  edit(laptop, 200, ([d]) => { d.cards[0].reps = 3; });
  sync(laptop, phone); sync(phone, laptop);
  for (const dev of [phone, laptop]) assert.deepEqual([dev.decks[0].cards[0].m, dev.decks[0].cards[0].reps], ['bank', 3]);
  // The other way round: a review before an edit made later elsewhere.
  edit(phone, 300, ([d]) => { d.cards[0].reps = 4; });
  edit(laptop, 400, ([d]) => { d.cards[0].m = 'bank (tempat)'; });
  sync(laptop, phone); sync(phone, laptop);
  for (const dev of [phone, laptop]) assert.deepEqual([dev.decks[0].cards[0].m, dev.decks[0].cards[0].reps], ['bank (tempat)', 4]);
});

test('judul baru tidak hilang karena kartu ditambahkan di perangkat lain', () => {
  const { phone, laptop, edit, sync } = twoDevices([deck('d', [card('水')])]);
  edit(phone, 100, ([d]) => { d.title = 'Minuman'; });
  edit(laptop, 200, ([d]) => d.cards.push(card('茶')));
  sync(laptop, phone); sync(phone, laptop);
  for (const dev of [phone, laptop]) assert.deepEqual([dev.decks[0].title, hanzi(dev)], ['Minuman', '水茶']);
});

test('"Kata dari kamus" yang dibuat di dua perangkat menjadi satu set tanpa kata ganda', () => {
  const kd = (id, ...words) => deck(id, words.map(([cid, h, reps = 0]) => card(cid, { h, p: 'x', reps })), { title: 'Kata dari kamus', dict: true });
  const a = [kd('A', ['a1', '锐'], ['a2', '铳'])];
  const b = [kd('B', ['b1', '铳', 5], ['b2', '学'])];
  const [one, ...rest] = mergeDecks(a, b);
  assert.equal(rest.length, 0);
  assert.equal(one.id, 'A');
  assert.deepEqual(one.cards.map((c) => [c.h, c.reps]), [['锐', 0], ['铳', 5], ['学', 0]]);
  // A file that already holds both (from before) is folded into one as well.
  assert.equal(mergeDecks(a, [...clone(a), ...b]).length, 1);
  // Deleting a word there works across devices although the ids differ.
  const sigs = stamp(a); a[0].cards.splice(1, 1); stamp(a, sigs, 50);
  assert.deepEqual(mergeDecks(a, b)[0].cards.map((c) => c.h), ['锐', '学']);
  // A deleted dictionary set stays deleted, also when only its id was noted (older app versions).
  const tomb = {}; bury(tomb, one, 900);
  assert.deepEqual(Object.keys(tomb), ['dict', 'id:A']);
  assert.equal(mergeDecks([], [kd('A', ['a1', '锐'])], { 'id:A': 900 }).length, 0);
});

test('hari beruntun dihitung dari hari belajar di semua perangkat', () => {
  const now = Date.parse('2026-12-22T05:00:00Z');
  const s = (last, n, best = n) => ({ last, n, best });
  assert.deepEqual(joinStreaks(s('2026-12-20', 5), s('2026-12-21', 1), [], now), s('2026-12-21', 6));
  assert.deepEqual(joinStreaks(s('2026-12-10', 3, 9), s('2026-12-21', 2), [], now), s('2026-12-21', 2, 9));
  assert.deepEqual(joinStreaks(s('2026-12-21', 1), s('2026-12-19', 1), ['2026-12-20'], now), s('2026-12-21', 3));
  assert.deepEqual(joinStreaks(s('', 0), undefined, [], now), s('', 0));
  // A day far ahead (a wrong clock) must not freeze the streak.
  assert.deepEqual(joinStreaks(s('2026-12-21', 4), s('2031-01-01', 1), ['2031-01-01'], now), s('2026-12-21', 4));
});

test('adopt: data gabungan masuk ke objek yang sedang dipakai layar belajar', () => {
  const decks = [deck('d', [card('1', { extra: 1 }), card('2')])];
  const live = decks[0].cards[0];
  const out = adopt(decks, mergeDecks(decks, [deck('d', [card('1', { reps: 9, mt: 5 }), card('3')], { mt: 9 }), deck('e', [card('4')])]));
  assert.equal(out[0], decks[0]);
  assert.equal(out[0].cards.find((c) => c.id === '1'), live);
  assert.equal(live.reps, 9);
  assert.equal('extra' in live, false);
  assert.deepEqual(out.map((d) => d.cards.length), [3, 1]);
});

const setFile = (rev, cards) => ({ id: 'hsk1-01', title: 'Bab 1', rev, cards });
test('suntingan pada set Pustaka bertahan saat setnya diperbarui', () => {
  const f = setFile(1, [{ id: '1', h: '不客气', p: 'bú kèqi', m: 'sama-sama' }, { id: '2', h: '喂', p: 'wéi', m: 'halo' }, { id: '3', h: '您', p: 'nín', m: 'Anda' }]);
  const decks = [deckFromFile(f)];
  let sigs = stamp(decks);
  const [d] = decks;
  d.cards[0].m = 'kembali'; d.cards[0].tt = 10; // the editor marks what the person changed
  d.title = 'Bab saya'; d.tt = 10;
  d.cards.splice(1, 1);
  d.cards[1].reps = 2;
  sigs = stamp(decks, sigs, 10);
  const next = mergeDeck(d, setFile(2, [...f.cards.map((c) => ({ ...c, m: `${c.m}!` })), { id: '4', h: '早', p: 'zǎo', m: 'pagi' }]));
  assert.equal(next.title, 'Bab saya');
  assert.deepEqual(next.cards.map((c) => [c.h, c.m]), [['不客气', 'kembali'], ['您', 'Anda!'], ['早', 'pagi']]);
  assert.deepEqual([next.cards[1].reps, next.cards[1].mt], [2, 10], 'waktu kemajuan ikut tersimpan');
});

test('kartu yang dibuang dari berkas set tidak dianggap dihapus oleh pengguna', () => {
  const decks = [deckFromFile(setFile(1, [{ id: '1', h: '我', m: 'saya' }, { id: '2', h: '你', m: 'kamu' }]))];
  const sigs = stamp(decks);
  decks[0] = mergeDeck(decks[0], setFile(2, [{ id: '1', h: '我', m: 'saya' }]));
  accept(sigs, decks);
  stamp(decks, sigs, 20);
  assert.equal(decks[0].gone, undefined);
  // Nor does the update count as a change: the set, deleted on another device before it, stays deleted.
  assert.equal(decks[0].mt, undefined);
  assert.equal(mergeDeck(decks[0], setFile(3, [{ id: '1', h: '我', m: 'saya' }, { id: '2', h: '你', m: 'kamu' }])).cards.length, 2);
});

test('dua perangkat dengan edisi set yang berbeda: teks dan daftar kartu dari edisi baru, kemajuan terbaru', () => {
  const v1 = deckFromFile(setFile(1, [{ id: '1', h: '我', m: 'aku' }, { id: '2', h: '你', m: 'kamu' }]));
  const v2 = deckFromFile(setFile(2, [{ id: '1', h: '我', m: 'saya, aku' }, { id: '3', h: '他', m: 'dia' }]));
  Object.assign(v1.cards[0], { reps: 7, mt: 90 }); v1.mt = 90; // reviewed on the device with the older edition
  for (const m of [mergeDecks([v1], [v2])[0], mergeDecks([v2], [v1])[0]]) {
    assert.deepEqual(m.cards.map((c) => [c.h, c.m, c.reps]), [['我', 'saya, aku', 7], ['他', 'dia', 0]]);
    assert.equal(m.rev, 2);
  }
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

test('belajar per bab: what was finished on either device stays finished, in both directions', () => {
  const here = { decks: [], path: { 'hsk1-01': { w: 2, c: 1, t: 90, d: 50, at: 50 }, 'hsk1-02': { w: 1, at: 60 } } };
  const there = { decks: [], path: { 'hsk1-01': { w: 1, g: 1, t: 70, at: 40 }, 'hsk1-03': { c: 1, at: 70 } } };
  const both = { 'hsk1-01': { w: 2, c: 1, g: 1, t: 90, d: 50, at: 50 }, 'hsk1-02': { w: 1, at: 60 }, 'hsk1-03': { c: 1, at: 70 } };
  assert.deepEqual(mergeState(here, toSyncFile(there, 'b'), 'a').path, both);
  assert.deepEqual(mergeState(there, toSyncFile(here, 'a'), 'b').path, both);
  assert.deepEqual(mergeState({ decks: [] }, { app: 'kartu-mandarin', decks: [] }, 'a').path, {}); // files from before this mode
  assert.deepEqual(here.path['hsk1-01'], { w: 2, c: 1, t: 90, d: 50, at: 50 }, 'the own state is not changed');
});
