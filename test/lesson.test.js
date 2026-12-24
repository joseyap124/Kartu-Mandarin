// Belajar per bab: web/lessons-1.json … (built by scripts/bab.py from scripts/bab/hsk*.txt) and the logic of
// its steps in web/lib/lesson.js. The content is compared with the stories, grammar points and sets it
// was built from, so that it cannot go stale when one of those changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  STEPS, buildable, currentChapter, evenly, examplesOf, hearable, known, linesOf, nextPart, noteStep, partsOf, piecesOf,
  sentencePlan, stepsDone, storyOrder, storyPart, storyParts, testPlan, wordChoices, wordPlan,
} from '../web/lib/lesson.js';
import { answersOf, isPerson, tileCount } from '../web/lib/sentence.js';
import { shortMeaning } from '../web/lib/placement.js';

const WEB = new URL('../web/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, WEB), 'utf8'));
const FILES = readdirSync(WEB).filter((f) => /^lessons-\d\.json$/.test(f)).sort();
const LEVELS = FILES.map((f) => Number(f[8]));
const LESSONS = FILES.flatMap(read); // the first ones are those of HSK 1
const STORY = new Map(read('readings.json').map((r) => [r.id, r]));
const POINT = new Map(read('grammar.json').pts.map((p) => [p.id, p]));
const SETS = read('decks/index.json').decks.filter((d) => LEVELS.some((lv) => d.id.startsWith(`hsk${lv}-`)));
const CARDS = new Map(LESSONS.map((ch) => [ch.id, read(`decks/hsk/${ch.id}.json`).cards]));
const cardsOf = (ch) => CARDS.get(ch.id);
const han = /\p{Script=Han}/u;
const rng = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const text = (words) => words.map((w) => w[0]).join('');
const sentences = (ch) => STORY.get(ch.r).ps.flat();
const linesFor = (ch) => linesOf(STORY.get(ch.r), ch.who);
const piecesFor = (ch) => piecesOf(linesFor(ch), ch.lv);
/** What the sentence step and the test choose from. */
const forStep = (ch) => ({ cards: cardsOf(ch), pieces: piecesFor(ch), examples: examplesOf(cardsOf(ch)) });

test('semua bab tiap tingkat ada, dengan cerita, judul, dan jumlah kata yang sama dengan setnya', () => {
  assert.deepEqual(LESSONS.map((c) => c.id), SETS.map((d) => d.id).sort());
  for (const c of LESSONS) {
    const d = SETS.find((x) => x.id === c.id);
    assert.equal(c.id, `hsk${c.lv}-${String(c.n).padStart(2, '0')}`);
    assert.equal(STORY.get(c.r).bab, c.id);
    assert.equal(c.rt, STORY.get(c.r).t);
    assert.equal(c.w, cardsOf(c).length, c.id);
    assert.ok(d.title.endsWith(`Bab ${c.n}: ${c.t}`), `${d.title} / ${c.t}`);
    assert.ok(c.sit && !han.test(c.sit), c.id);
  }
});

test('aplikasi memakai semua tingkat yang ada, juga tanpa internet', () => {
  assert.deepEqual(LEVELS, LEVELS.map((_, k) => k + 1));
  const [app, sw] = ['app.js', 'sw.js'].map((f) => readFileSync(new URL(f, WEB), 'utf8'));
  assert.equal(Number(app.match(/const PATH_TOP = (\d);/)[1]), LEVELS.length);
  for (const f of FILES) assert.ok(sw.includes(`'${f}'`), `${f} belum ada di FILES sw.js`);
});

test('tata bahasa: semua pola setiap tingkat dipakai, dan contohnya memang ada di cerita babnya', () => {
  for (const lv of LEVELS) {
    const used = new Set(LESSONS.filter((c) => c.lv === lv).flatMap((c) => c.g.map((g) => g.p)));
    assert.deepEqual([...POINT.values()].filter((p) => p.lv === lv && !used.has(p.id)).map((p) => p.id), []);
  }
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
      assert.ok(POINT.get(g.p).lv <= c.lv, `${c.id}: ${g.p}`);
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

test('cerita pendek (HSK 1–3): setiap kutipan punya pembicara, dan hanya kutipan', () => {
  for (const c of LESSONS.filter((x) => x.lv < 4)) {
    assert.equal(storyParts(c), 1, c.id);
    sentences(c).forEach(([zh], k) => assert.equal(Boolean(c.who[k]), zh.includes('“'), `${c.id} ${k + 1}: ${zh}`));
    for (const l of linesFor(c)) {
      assert.equal(text(l.words), l.zh);
      assert.doesNotMatch(l.zh + l.tr, /[“”"]/, l.zh);
      if (l.lead) { assert.equal(text(l.lead.words), l.lead.zh); assert.match(l.lead.tr, /[^,]:$/); }
    }
  }
});

test('cerita panjang: dibagi menurut paragraf, dan setiap bagian punya soal yang dijawab di bagian itu', () => {
  for (const c of LESSONS.filter((x) => x.c)) {
    const story = STORY.get(c.r);
    const lines = linesFor(c);
    const starts = new Set(story.ps.reduce((a, p) => [...a, a[a.length - 1] + p.length], [0]));
    let from = 0; const asked = [];
    for (let k = 0; k < storyParts(c); k++) {
      const part = storyPart(c, story, lines, k);
      assert.ok(starts.has(from), `${c.id}: bagian ${k + 1} mulai di tengah paragraf`);
      assert.deepEqual(part.lines, lines.slice(from, from + c.c[k]));
      assert.ok(part.qs.length >= 1, `${c.id}: bagian ${k + 1} tanpa soal`);
      for (const q of part.qs) {
        assert.ok(q.q && q.o.length >= 3 && new Set(q.o).size === q.o.length && q.o[q.a], `${c.id}: ${q.q}`);
        assert.ok(part.lines.includes(q.at), `${c.id}: ${q.q}`);
        asked.push(q.q);
      }
      assert.ok(hearable(piecesOf(part.lines, c.lv)).length >= 1, `${c.id}: bagian ${k + 1} tanpa kalimat untuk disimak`);
      from += c.c[k];
    }
    assert.equal(from, lines.length, c.id);
    assert.equal(new Set(asked).size, asked.length, `${c.id}: soal kembar`);
    for (const q of story.q) assert.ok(asked.includes(q.q), `${c.id}: ${q.q}`);
  }
});

test('baris cerita: kutipan dipisah dari “dia berkata”, keterangan lain tetap ditampilkan', () => {
  const lines = linesOf(STORY.get('b1-03'), LESSONS[2].who);
  assert.deepEqual([lines[1].who, lines[1].zh, lines[1].tr, lines[1].lead], [{ name: 'Guru Wang', hz: '王老师' }, '你怎么了？', 'Kamu kenapa?', undefined]);
  assert.equal(lines[1].words[0][1], 'Nǐ');
  assert.deepEqual([lines[4].lead.zh, lines[4].lead.tr, lines[4].who.name], ['在医院，医生说：', 'Di rumah sakit, dokter berkata:', 'dokter']);
  assert.equal(lines[0].who, undefined);
  // Without speakers every line is told; what is said in one is known all the same.
  const told = linesOf(STORY.get('b1-03'));
  assert.deepEqual([told.length, told[1].zh, told[1].said.zh, told[1].said.tr], [lines.length, '王老师问：“你怎么了？”', '你怎么了？', 'Kamu kenapa?']);
});

test('kutipan: hanya bila satu, di akhir baris; yang lain tidak dijadikan kalimat latihan', () => {
  const w = (zh) => [...zh].map((c) => [c, han.test(c) ? 'x' : c]);
  const story = (...rows) => ({ ps: [rows.map(([zh, tr]) => [zh, w(zh), tr])] });
  const got = (...rows) => piecesOf(linesOf(story(...rows)), 5).map((s) => [s.zh, s.tr, s.quote]);
  assert.deepEqual(got(['他说：“我去。”', 'Dia berkata, "Aku pergi."']), [['我去。', 'Aku pergi.', true]]);
  assert.deepEqual(got(['“我去。”', '"Aku pergi."']), [['我去。', 'Aku pergi.', true]]);
  assert.deepEqual(got(['“我去。”他说。', '"Aku pergi," katanya.']), [], 'words after the quote');
  assert.deepEqual(got(['他说：“我去。', 'Dia berkata, "Aku pergi.'], ['你来。”', 'Kamu datang."']), [], 'a quote over two lines');
  assert.deepEqual(got(['他叫“小王”。', 'Dia dipanggil "Xiao Wang".']), [], 'a word in quotes');
  assert.deepEqual(got(['他吃了一口，说：', 'Dia makan sesuap, lalu berkata:']), [], 'a line that only leads to the next one');
  assert.deepEqual(got(['我去。你来。', 'Aku pergi. Kamu datang.']), [], 'long stories: only one sentence is sure to fit its translation');
  assert.deepEqual(piecesOf(linesOf(story(['我去。你来。', 'Aku pergi. Kamu datang.'])), 1).map((s) => s.zh), ['我去。', '你来。']);
});

test('potongan kalimat: dipisah hanya bila terjemahannya terpisah sama', () => {
  const p = piecesFor(LESSONS[13]);
  assert.deepEqual(p.filter((s) => /你呢|我是中国人/.test(s.zh)).map((s) => [s.zh, s.tr, s.quote]), [['我是中国人。', 'Saya orang Tiongkok.', true], ['你呢？', 'Kamu?', true]]);
  assert.ok(piecesFor(LESSONS[17]).some((s) => s.zh.startsWith('谢谢你们！你们怎么样？'))); // three sentences, two in the translation
  for (const c of LESSONS) {
    for (const s of piecesFor(c)) {
      assert.equal(text(s.words), s.zh);
      assert.match(s.words[0][1], /^\p{Lu}/u, s.zh);
      assert.ok(s.tr && /[.!?]$/.test(s.tr), `${s.zh}: ${s.tr}`);
      assert.doesNotMatch(s.zh + s.tr, /[“”"]/, s.zh);
    }
  }
});

test('kalimat contoh kartu: semuanya terpotong menjadi kata menurut pinyinnya, dan memuat kata kartunya', () => {
  for (const c of LESSONS) {
    const list = examplesOf(cardsOf(c));
    const shown = new Set(cardsOf(c).map((x) => x.ex.split(' ')[0]));
    assert.equal(list.length, shown.size, c.id);
    for (const s of list) {
      assert.equal(text(s.words), s.zh);
      assert.ok(shown.has(s.zh) && s.tr, s.zh);
      for (const [w, p] of s.words) assert.equal(han.test(w), p !== '', `${s.zh}: ${w} ${p}`);
    }
  }
  const [s] = examplesOf([{ ex: '他在这儿等女儿。 Tā zài zhèr děng nǚ\'ér. — Dia menunggu putrinya di sini.' }]);
  assert.deepEqual(s.words.map((w) => w[0]), ['他', '在', '这儿', '等', '女儿', '。']);
  assert.deepEqual(examplesOf([{ ex: 'contoh saya' }, { ex: '他很高。 Tā gāo. — Dia tinggi.' }, {}]), [], 'examples in another shape');
});

test('langkah kalimat: lima untuk disusun dan tiga untuk diucapkan, tidak kembar, urutannya tidak menebak', () => {
  for (const c of LESSONS) {
    const from = forStep(c);
    for (let seed = 1; seed <= 20; seed++) {
      const { build, say } = sentencePlan(c, from, rng(seed));
      assert.deepEqual([build.length, say.length], [5, 3], c.id);
      assert.equal(new Set([...build, ...say].map((s) => s.zh)).size, 8, c.id);
      assert.ok(build.some((s) => from.examples.includes(s)), `${c.id}: kata bab ini ikut dilatih`);
      for (const s of build) {
        assert.ok(tileCount(s.words) >= 3 && tileCount(s.words) <= 9 && !s.zh.includes('、'), s.zh);
        assert.ok(answersOf(s.words).includes(text(s.words.filter((w) => han.test(w[0])))), s.zh);
        const [a, comma] = s.words.map((w) => w[0]);
        assert.ok(!(comma === '，' && isPerson(a)), `${s.zh}: nama yang dipanggil bisa di depan atau di belakang`);
      }
      for (const s of say) assert.ok(text(s.words).replace(/[^\p{Script=Han}]/gu, '').length <= (c.lv > 3 ? 14 : 10), s.zh);
    }
  }
  assert.ok(!buildable(piecesFor(LESSONS[14])).some((s) => s.zh === '明天见，大文！'));
});

test('tes bab: 10 sampai 15 soal, empat pilihan dengan jawabannya, tidak ada kalimat dua kali', () => {
  for (const c of LESSONS) {
    const from = forStep(c);
    for (let seed = 1; seed <= 20; seed++) {
      const t = testPlan(c, from, rng(seed));
      assert.ok(t.length >= 10 && t.length <= 15, `${c.id}: ${t.length}`);
      const used = t.filter((q) => q.s).map((q) => q.s.zh);
      assert.equal(new Set(used).size, 4, c.id);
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
    const pool = cards.length >= 8 ? cards : [...cards, ...LESSONS.filter((c) => c.id < ch.id).flatMap(cardsOf)]; // as openLesson() does
    for (const c of cards) for (let seed = 1; seed <= 5; seed++) for (const t of ['arti', 'hanzi', 'suara']) {
      const opts = wordChoices(t, c, pool, rng(seed));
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
  const long = { ...ch, c: [11, 9, 12] };
  assert.deepEqual([stepsDone(long, { c: 2 })[1], stepsDone(long, { c: 3 })[1], stepsDone(long, {}, [], true)[1]], [false, true, true], 'a story in three parts');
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
