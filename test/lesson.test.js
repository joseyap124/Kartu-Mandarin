// Belajar per bab: web/lessons.json (built by scripts/bab.py from scripts/bab/hsk*.txt) and the logic of
// its steps in web/lib/lesson.js. The content is compared with the stories, grammar points and sets it
// was built from, so that it cannot go stale when one of those changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  STEPS, buildable, clausesOf, currentChapter, evenly, known, linesOf, nextPart, noteStep, partsOf, piecesOf,
  sentencePlan, stepsDone, storyOrder, testPlan, wordChoices, wordPlan,
} from '../web/lib/lesson.js';
import { answersOf, isPerson, tileCount } from '../web/lib/sentence.js';
import { shortMeaning } from '../web/lib/placement.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8'));
const LESSONS = read('lessons.json');
const STORY = new Map(read('readings.json').map((r) => [r.id, r]));
const POINT = new Map(read('grammar.json').pts.map((p) => [p.id, p]));
const SETS = read('decks/index.json').decks.filter((d) => /^hsk1-/.test(d.id));
const cardsOf = (ch) => read(`decks/hsk/${ch.id}.json`).cards;
const han = /\p{Script=Han}/u;
const rng = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const text = (words) => words.map((w) => w[0]).join('');
const sentences = (ch) => STORY.get(ch.r).ps.flat();
const piecesFor = (ch) => piecesOf(linesOf(STORY.get(ch.r), ch.who));

test('semua bab HSK 1 ada, dengan cerita, judul, dan jumlah kata yang sama dengan setnya', () => {
  assert.deepEqual(LESSONS.map((c) => c.id), SETS.map((d) => d.id).sort());
  for (const c of LESSONS) {
    const d = SETS.find((x) => x.id === c.id);
    assert.equal(STORY.get(c.r).bab, c.id);
    assert.equal(c.rt, STORY.get(c.r).t);
    assert.equal(c.w, cardsOf(c).length, c.id);
    assert.ok(d.title.endsWith(`Bab ${c.n}: ${c.t}`), `${d.title} / ${c.t}`);
    assert.ok(c.sit && !han.test(c.sit), c.id);
  }
});

test('tata bahasa: semua pola HSK 1 dipakai, dan contohnya memang ada di cerita babnya', () => {
  const used = new Set(LESSONS.flatMap((c) => c.g.map((g) => g.p)));
  assert.deepEqual([...POINT.values()].filter((p) => p.lv === 1 && !used.has(p.id)).map((p) => p.id), []);
  for (const c of LESSONS) {
    assert.ok(c.g.length >= 2 && c.g.length <= 4, c.id);
    for (const g of c.g) {
      const [zh, words, tr, keys] = g.ex;
      const from = sentences(c)[g.s];
      assert.ok(from[0].includes(zh.replace(/[。！？]$/, '')), `${c.id}: ${zh}`);
      const cut = words.filter((w) => han.test(w[0])).map((w) => `${w[0]} ${w[1].toLowerCase()}`).join(',');
      assert.ok(from[1].filter((w) => han.test(w[0])).map((w) => `${w[0]} ${w[1].toLowerCase()}`).join(',').includes(cut), `${c.id}: ${cut}`);
      assert.equal(text(words), zh);
      assert.ok(tr && keys.length && keys.every((k) => k < words.length), zh);
      assert.ok(g.w && g.t && g.pat && g.n.length, zh);
    }
  }
});

test('soal tata bahasa: pilihan berbeda-beda, tanpa tanda dari sumbernya, dan sama dengan contoh polanya', () => {
  for (const c of LESSONS) for (const g of c.g) {
    const [ask, opts] = g.q;
    assert.ok(ask && opts.length === 3 && new Set(opts.map((o) => o[0])).size === 3, `${c.id} ${g.w}`);
    for (const [zh, words] of opts) { assert.equal(text(words), zh); assert.doesNotMatch(zh, /[{}[\]_]/); }
    assert.ok(g.x.length >= 1, `${c.id} ${g.w}`);
    for (const ex of g.x) {
      const [zh, words, tr, keys, ans, wrong] = ex;
      assert.equal(text(words), zh);
      assert.ok(tr && keys.length, zh);
      assert.equal(new Set([ans, ...wrong]).size, 4, `${zh}: ${ans} / ${wrong}`);
      const p = POINT.get(g.p);
      const same = p.ex.find((e) => e[0] === zh);
      if (same) assert.deepEqual(ex, [...same.slice(0, 5), same[5] || p.x], `${zh}: jalankan scripts/bab.py`);
    }
  }
});

test('setiap kutipan di cerita punya pembicara, dan hanya kutipan', () => {
  for (const c of LESSONS) {
    sentences(c).forEach(([zh], k) => assert.equal(Boolean(c.who[k]), zh.includes('“'), `${c.id} ${k + 1}: ${zh}`));
    for (const l of linesOf(STORY.get(c.r), c.who)) {
      assert.equal(text(l.words), l.zh);
      assert.doesNotMatch(l.zh + l.tr, /[“”"]/, l.zh);
      if (l.lead) { assert.equal(text(l.lead.words), l.lead.zh); assert.match(l.lead.tr, /[^,]:$/); }
    }
  }
});

test('baris cerita: kutipan dipisah dari “dia berkata”, keterangan lain tetap ditampilkan', () => {
  const lines = linesOf(STORY.get('b1-03'), LESSONS[2].who);
  assert.deepEqual([lines[1].who, lines[1].zh, lines[1].tr, lines[1].lead], [{ name: 'Guru Wang', hz: '王老师' }, '你怎么了？', 'Kamu kenapa?', undefined]);
  assert.equal(lines[1].words[0][1], 'Nǐ');
  assert.deepEqual([lines[4].lead.zh, lines[4].lead.tr, lines[4].who.name], ['在医院，医生说：', 'Di rumah sakit, dokter berkata:', 'dokter']);
  assert.equal(lines[0].who, undefined);
  assert.equal(linesOf(STORY.get('b1-03')).length, lines.length); // without speakers everything is told
});

test('potongan kalimat: dipisah hanya bila terjemahannya terpisah sama', () => {
  const p = piecesFor(LESSONS[13]);
  assert.deepEqual(p.filter((s) => /你呢|我是中国人/.test(s.zh)).map((s) => [s.zh, s.tr, s.quote]), [['我是中国人。', 'Saya orang Tiongkok.', true], ['你呢？', 'Kamu?', true]]);
  assert.ok(piecesFor(LESSONS[17]).some((s) => s.zh.startsWith('谢谢你们！你们怎么样？'))); // three sentences, two in the translation
  for (const c of LESSONS) {
    for (const s of [...piecesFor(c), ...clausesOf(piecesFor(c))]) {
      assert.equal(text(s.words), s.zh);
      assert.match(s.words[0][1], /^\p{Lu}/u, s.zh);
      assert.ok(s.tr && /[.!?]$/.test(s.tr), `${s.zh}: ${s.tr}`);
    }
  }
});

test('langkah kalimat: cukup banyak, tidak kembar, dan urutannya tidak menebak', () => {
  for (const c of LESSONS) {
    const pieces = piecesFor(c);
    for (let seed = 1; seed <= 20; seed++) {
      const { build, say } = sentencePlan(pieces, rng(seed));
      assert.ok(build.length >= 4 && build.length <= 5 && say.length === 3, `${c.id}: ${build.length} + ${say.length}`);
      assert.equal(new Set(build.map((s) => s.n)).size, build.length, c.id);
      for (const s of build) {
        assert.ok(tileCount(s.words) >= 3 && tileCount(s.words) <= 9 && !s.zh.includes('、'), s.zh);
        assert.ok(answersOf(s.words).includes(text(s.words.filter((w) => han.test(w[0])))), s.zh);
        const [a, comma] = s.words.map((w) => w[0]);
        assert.ok(!(comma === '，' && isPerson(a)), `${s.zh}: nama yang dipanggil bisa di depan atau di belakang`);
      }
      for (const s of say) assert.ok(text(s.words).replace(/[^\p{Script=Han}]/gu, '').length <= 10, s.zh);
    }
  }
  assert.ok(!buildable(piecesFor(LESSONS[14])).some((s) => s.zh === '明天见，大文！'));
});

test('tes bab: 10 sampai 13 soal, empat pilihan dengan jawabannya, tidak ada kalimat dua kali', () => {
  for (const c of LESSONS) {
    const cards = cardsOf(c).map((x) => ({ ...x }));
    const pieces = piecesFor(c);
    for (let seed = 1; seed <= 20; seed++) {
      const t = testPlan(c, { cards, pieces }, rng(seed));
      assert.ok(t.length >= 10 && t.length <= 13, `${c.id}: ${t.length}`);
      const used = t.filter((q) => q.s).map((q) => q.s.n);
      assert.equal(new Set(used).size, used.length, c.id);
      for (const q of t) {
        if (q.c) assert.ok(q.opts.length >= 3 && q.opts.includes(q.c), `${c.id} ${q.t} ${q.c.h}`);
        if (q.t === 'isi') assert.ok(q.opts.length === 4 && q.opts.includes(q.ex[4]), q.ex[0]);
        if (q.t === 'simak') assert.ok(q.opts.length === 4 && q.opts[q.a] === q.s.tr && new Set(q.opts).size === 4, q.s.zh);
      }
      assert.deepEqual([...new Set(t.map((q) => q.t))].filter((x) => ['isi', 'simak', 'susun'].includes(x)), ['isi', 'simak', 'susun']);
    }
  }
});

test('kata: dibagi serata mungkin, menurut urutan di cerita', () => {
  const sizes = (n) => evenly(Array.from({ length: n }, (_, k) => k), 8).map((p) => p.length);
  assert.deepEqual([33, 29, 20, 12, 9, 5].map(sizes), [[9, 8, 8, 8], [8, 7, 7, 7], [7, 7, 6], [6, 6], [9], [5]]);
  assert.deepEqual(partsOf([]), []);
  for (const c of LESSONS) {
    const cards = cardsOf(c);
    const order = storyOrder(cards, STORY.get(c.r));
    assert.equal(new Set(order).size, cards.length);
    const told = sentences(c).map((s) => s[0]).join('');
    const inside = order.map((x) => told.includes(x.h));
    assert.ok(!inside.slice(inside.indexOf(false) < 0 ? inside.length : inside.indexOf(false)).includes(true), c.id);
  }
});

test('kata: setiap kata baru diperkenalkan sebelum ditanyakan, lalu ditanyakan lagi di akhir', () => {
  const cards = cardsOf(LESSONS[1]).slice(0, 8).map((x) => ({ ...x }));
  const plan = wordPlan(cards, rng(3));
  assert.equal(plan.length, 24);
  for (const c of cards) {
    const mine = plan.filter((x) => x.c === c).map((x) => x.t);
    assert.equal(mine[0], 'baru'); assert.ok(['arti', 'suara'].includes(mine[1])); assert.equal(mine[2], 'hanzi');
  }
  assert.ok(plan.slice(-8).every((x) => x.t === 'hanzi'));
  cards[0].reps = 2;
  assert.deepEqual(wordPlan(cards, rng(3)).filter((x) => x.c === cards[0]).map((x) => x.t), ['hanzi']);
  for (const c of cards) c.lv = 1;
  assert.ok(wordPlan(cards, rng(3)).every((x) => x.t !== 'baru')); // again: questions only
});

test('kata: pilihan arti yang disingkat tidak ada yang kembar, dan jawabannya selalu ada', () => {
  for (const ch of LESSONS) {
    const cards = cardsOf(ch);
    for (const c of cards) for (let seed = 1; seed <= 10; seed++) for (const t of ['arti', 'hanzi', 'suara']) {
      const opts = wordChoices(t, c, cards, rng(seed));
      assert.ok(opts.includes(c) && opts.length >= 3, `${ch.id} ${c.h} ${t}: ${opts.length}`);
      assert.equal(new Set(opts.map((o) => (t === 'arti' ? shortMeaning(o.m) : o.h))).size, opts.length, `${ch.id} ${c.h}`);
    }
  }
});

test('langkah yang selesai: bagian kata, kata yang sudah dikenal, dan cerita yang soalnya sudah dijawab', () => {
  const ch = { id: 'hsk1-04', w: 20 };
  const cards = Array.from({ length: 20 }, () => ({ lv: 0, reps: 0 }));
  const parts = partsOf(cards); // 7, 7, 6
  assert.equal(STEPS.length, 5);
  assert.deepEqual(stepsDone(ch), [false, false, false, false, false]);
  assert.deepEqual(stepsDone(ch, { w: 2, c: 1 }, cards), [false, true, false, false, false]);
  assert.deepEqual(stepsDone(ch, { w: 3, g: 1, k: 1, t: 60 }, cards, true), [true, true, true, true, false]);
  assert.equal(stepsDone(ch, { w: 3 }, [])[0], true, 'finished, then the set was deleted');
  assert.deepEqual([nextPart(parts), nextPart(parts, 1), nextPart(parts, 3)], [0, 1, 0]);
  const learn = (from, to) => cards.slice(from, to).forEach((c, k) => { if (k % 2) c.lv = 1; else c.reps = 1; });
  learn(7, 14);
  assert.deepEqual([nextPart(parts), nextPart(parts, 1)], [0, 2], 'the second part is known from the flashcards');
  learn(14, 20);
  assert.ok(cards.slice(7).every(known));
  assert.deepEqual([nextPart(parts, 1), stepsDone(ch, { w: 1 }, cards)[0]], [0, false], 'the first part was reset in the set');
  learn(0, 7);
  assert.deepEqual([nextPart(parts), stepsDone(ch, {}, cards)[0]], [-1, true], 'every word known');
});

test('bab berikutnya: yang terakhir dipelajari, lalu yang belum selesai sesudahnya', () => {
  const list = LESSONS.slice(0, 5);
  const now = (path) => (currentChapter(list, path) || {}).id;
  assert.equal(now({}), 'hsk1-01');
  assert.equal(now({ 'hsk1-01': { d: 5, at: 5 } }), 'hsk1-02');
  assert.equal(now({ 'hsk1-01': { d: 5, at: 5 }, 'hsk1-04': { w: 1, at: 9 } }), 'hsk1-04');
  assert.equal(now({ 'hsk1-05': { d: 9, at: 9 } }), 'hsk1-01');
  assert.equal(now(Object.fromEntries(list.map((c) => [c.id, { d: 1, at: 1 }]))), undefined);
});

test('progres bab hanya bertambah', () => {
  const path = {};
  noteStep(path, 'hsk1-01', { w: 2, t: 90 }, 100);
  noteStep(path, 'hsk1-01', { w: 1, t: 70, c: 1 }, 200);
  assert.deepEqual(path, { 'hsk1-01': { w: 2, t: 90, c: 1, at: 200 } });
});
