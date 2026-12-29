// Belajar per bab: web/lessons-1.json … (built by scripts/bab.py from scripts/bab/hsk*.txt) and the logic of
// its steps in web/lib/lesson.js. The content is compared with the stories, grammar points and sets it
// was built from, so that it cannot go stale when one of those changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import {
  STEPS, buildable, carryOver, currentChapter, evenly, examplesOf, familiar, flowOf, hearable, known, linesOf, nextPart, noteStep, noted, partsOf, patternsOf, piecesOf,
  sentencePlan, stepAt, stepsDone, stopsOf, storyOrder, storyPart, storyParts, testPlan, textCards, wordChoices, wordPlan,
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
const CARD = new Map(SETS.flatMap((d) => read(`decks/${d.file}`).cards.map((c) => [`${d.id}:${c.id}`, c])));
const cardsOf = (ch) => Object.entries(ch.k).flatMap(([set, ns]) => ns.map((n) => CARD.get(`${set}:${n}`)));
/** The hanzi of every word taught up to and with a chapter: the levels before its own, its chapters so far, and the names in the story. */
const metBy = new Map(LESSONS.map((ch, k) => [ch.id, new Set([...LESSONS.slice(0, k + 1).flatMap(cardsOf).map((c) => c.h), ...Object.keys(STORY.get(ch.r).gl)])]));
const han = /\p{Script=Han}/u;
const rng = (s) => () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const text = (words) => words.map((w) => w[0]).join('');
const sentences = (ch) => STORY.get(ch.r).ps.flat();
const linesFor = (ch) => linesOf(STORY.get(ch.r));
const piecesFor = (ch) => piecesOf(linesFor(ch), ch.lv);
/** What the sentence step and the test choose from. */
const forStep = (ch) => ({ cards: cardsOf(ch), pieces: piecesFor(ch), examples: familiar(examplesOf(cardsOf(ch)), metBy.get(ch.id)) });

test('bab tiap tingkat berurutan, dengan cerita, judul topik, dan “Anda bisa …”', () => {
  for (const lv of LEVELS) {
    const list = LESSONS.filter((c) => c.lv === lv);
    assert.deepEqual(list.map((c) => c.n), list.map((_, k) => k + 1), `HSK ${lv}`);
    assert.equal(new Set(list.map((c) => c.t)).size, list.length, `HSK ${lv}: judul kembar`);
    // HSK 1 to 4 were written anew: their chapters go on after the old ones, whose numbers are in the progress of older versions.
    list.forEach((c) => assert.equal(c.id, `hsk${lv}-${String(c.n + ({ 1: 40, 2: 20, 3: 30, 4: 30 }[lv] || 0)).padStart(2, '0')}`));
  }
  for (const c of LESSONS) {
    const story = STORY.get(c.r);
    assert.deepEqual([story.bab, story.t, story.bt], [c.id, c.rt, `Bab ${c.n}: ${c.t}`]);
    assert.ok(c.sit && !han.test(c.sit + c.t), c.id);
    assert.match(c.can, /^\p{Ll}.{8,74}[^.]$/u, c.id);
  }
});

test('kata: setiap kata HSK diajarkan di tepat satu bab tingkatnya, dan muncul di cerita bab itu', () => {
  const at = new Map();
  for (const c of LESSONS) {
    const told = sentences(c).map((s) => s[0]).join('');
    for (const [set, ns] of Object.entries(c.k)) for (const n of ns) {
      const id = `${set}:${n}`;
      assert.ok(CARD.has(id) && set.startsWith(`hsk${c.lv}-`), `${c.id}: ${id}`);
      assert.ok(!at.has(id), `${id}: ${at.get(id)} dan ${c.id}`);
      at.set(id, c.id);
      assert.ok(told.includes(CARD.get(id).h), `${c.id}: ${CARD.get(id).h} tidak ada di ceritanya`);
    }
    assert.equal(c.w, cardsOf(c).length, c.id);
    assert.deepEqual(c.h.split(' ').sort(), cardsOf(c).map((x) => x.h).sort(), c.id);
    assert.ok(c.w >= 7 && c.w <= (c.tx ? 65 : 45), `${c.id}: ${c.w} kata`);
  }
  assert.equal(at.size, CARD.size);
});

// The levels whose new words come in the same chapter as in the owner's textbook (BOOK in scripts/bab.py), with the number per chapter.
const BOOK = {
  1: [12, 15, 20, 35, 22, 20, 24, 17, 19, 21, 22, 21, 15, 25, 12],
  2: [11, 16, 15, 16, 20, 12, 15, 16, 13, 13, 13, 10, 10, 10, 10],
  3: [31, 30, 28, 28, 27, 31, 29, 29, 27, 32, 28, 27, 28, 28, 27, 19, 25, 26],
  4: [55, 56, 50, 56, 50, 56, 54, 54, 46, 49, 59, 49, 48, 49, 42, 49, 50, 40, 48, 40],
};

test('kata baru tiap bab tetap sama banyak dengan pelajaran yang sama di buku pemilik', () => {
  // A word that slips into another chapter when a dialogue is edited changes two of these numbers.
  for (const [lv, n] of Object.entries(BOOK)) assert.deepEqual(LESSONS.filter((c) => c.lv === +lv).map((c) => c.w), n, `HSK ${lv}`);
});

test('di tingkat yang mengikuti buku, cerita hanya memakai kata yang sudah diajarkan sampai bab itu', () => {
  for (const c of LESSONS.filter((x) => BOOK[x.lv])) for (const [zh] of sentences(c)) {
    assert.equal(familiar([{ zh }], metBy.get(c.id)).length, 1, `${c.id}: ${zh}`);
  }
});

test('kalimat contoh yang memuat kata bab berikutnya tidak dipakai', () => {
  const s = ['我是学生。', '我是大学生。', '我是老师。'].map((zh) => ({ zh }));
  const got = (...words) => familiar(s, new Set(words)).map((x) => x.zh);
  assert.deepEqual(got('我', '是', '学生', '大', '老师'), s.map((x) => x.zh));
  assert.deepEqual(got('我', '是', '学生'), ['我是学生。']);
  assert.deepEqual(got('我', '是', '大学生', '大'), ['我是大学生。'], 'the longer word, after a shorter one that leads nowhere');
  assert.deepEqual(got(), []);
});

test('set HSK: judul tanpa nomor bab, sebab bab punya susunan sendiri', () => {
  for (const d of SETS) assert.match(d.title, /^HSK \d · (?!Bab)\S/, d.id);
});

test('aplikasi memakai semua tingkat yang ada, juga tanpa internet', () => {
  assert.deepEqual(LEVELS, LEVELS.map((_, k) => k + 1));
  const [app, sw] = ['app.js', 'sw.js'].map((f) => readFileSync(new URL(f, WEB), 'utf8'));
  assert.equal(Number(app.match(/const PATH_TOP = (\d);/)[1]), LEVELS.length);
  for (const f of FILES) assert.ok(sw.includes(`'${f}'`), `${f} belum ada di FILES sw.js`);
});

test('tata bahasa HSK 1–4: pola tiap bab tepat pokok tata bahasa pelajaran yang sama di buku pemilik', () => {
  // scripts/bab/pola.json names the points of each lesson; the third column of a + line says which one the pattern shows.
  const points = JSON.parse(readFileSync(new URL('../scripts/bab/pola.json', import.meta.url), 'utf8'));
  const taught = LESSONS.filter((c) => BOOK[c.lv]);
  assert.deepEqual(Object.keys(points).sort(), taught.map((c) => c.id).sort());
  for (const lv of Object.keys(BOOK)) {
    const src = readFileSync(new URL(`../scripts/bab/hsk${lv}.txt`, import.meta.url), 'utf8');
    for (const block of src.split(/^@ /m).slice(1)) {
      const id = block.split('|')[0].trim(); const rows = [...block.matchAll(/^\+ (.*)$/gm)].map((m) => m[1].split('|').map((x) => x.trim()));
      assert.deepEqual([...new Set(rows.map((r) => r[2]))].sort(), [...points[id]].sort(), id);
      assert.deepEqual(rows.map((r) => r[0]), LESSONS.find((c) => c.id === id).g.map((g) => g.p), `${id}: jalankan scripts/bab.py`);
    }
  }
});

test('tata bahasa: semua pola HSK 5 dan 6 dipakai, dan contohnya memang ada di cerita babnya', () => {
  // HSK 1–4 follow the owner's textbook, so a few items of the official list are only in the Tata bahasa menu there.
  for (const lv of LEVELS.filter((x) => !BOOK[x])) {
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
      const [zh, words, tr, keys] = ex;
      assert.equal(text(words), zh);
      assert.ok(tr && keys.length, zh);
      const same = POINT.get(g.p).ex.find((e) => e[0] === zh);
      if (same) assert.deepEqual(ex, same, `${zh}: jalankan scripts/bab.py`);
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
  // The stories of the chapters until 2.0, readings of their own now: no chapter says who speaks in them.
  const lines = linesOf(STORY.get('b2-01'));
  const said = lines.filter((l) => l.said);
  assert.ok(said.length >= 5);
  for (const l of said) {
    assert.ok(l.zh.includes(`“${l.said.zh}`), l.zh);
    assert.equal(text(l.said.words), l.said.zh);
    assert.doesNotMatch(l.said.zh + l.said.tr, /[“”"]/, l.zh);
  }
  assert.ok(lines.some((l) => !l.said && l.zh));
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
  assert.deepEqual(piecesOf(linesOf(story(['我去。你来。好吗？', 'Aku pergi. Bagaimana kalau kamu datang?'])), 1).map((s) => s.zh), ['我去。你来。好吗？'], 'three sentences, two in the translation');
});

test('potongan kalimat: dipisah hanya bila terjemahannya terpisah sama', () => {
  const p = piecesFor(LESSONS[1]);
  assert.deepEqual(p.filter((s) => /^我叫|你叫什么？/.test(s.zh)).map((s) => [s.zh, s.tr, s.quote]), [['我叫安妮。', 'Namaku Ani.', true], ['你叫什么？', 'Namamu siapa?', true], ['我叫大文。', 'Namaku Da Wen.', true]]);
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
      if (buildable(from.examples).length) assert.ok(build.some((s) => from.examples.includes(s)), `${c.id}: kata bab ini ikut dilatih`);
      for (const s of build) {
        assert.ok(tileCount(s.words) >= 3 && tileCount(s.words) <= 9 && !s.zh.includes('、'), s.zh);
        assert.ok(answersOf(s.words).includes(text(s.words.filter((w) => han.test(w[0])))), s.zh);
        const [a, comma] = s.words.map((w) => w[0]);
        assert.ok(!(comma === '，' && isPerson(a)), `${s.zh}: nama yang dipanggil bisa di depan atau di belakang`);
      }
      for (const s of say) assert.ok(text(s.words).replace(/[^\p{Script=Han}]/gu, '').length <= (c.lv > 3 ? 14 : 10), s.zh);
      for (const s of say) assert.ok(s.words.filter((w) => han.test(w[0])).length > 1, `${c.id}: ${s.zh} hanya satu kata`);
    }
  }
  const called = { zh: '明天见，大文！', words: [['明天', 'Míngtiān'], ['见', 'jiàn'], ['，', ','], ['大文', 'Dàwén'], ['！', '!']] };
  assert.deepEqual(buildable([called]), []);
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
        if (q.t === 'isi') assert.ok(q.opts.length === 4 && q.opts[q.a] === q.ex[5][0], q.ex[0]);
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
    const pool = cards; // each chapter has enough of them
    for (const c of cards) for (let seed = 1; seed <= 5; seed++) for (const t of ['arti', 'hanzi', 'suara']) {
      const opts = wordChoices(t, c, pool, rng(seed));
      assert.ok(opts.includes(c) && opts.length >= 3, `${ch.id} ${c.h} ${t}: ${opts.length}`);
      assert.equal(new Set(opts.map((o) => (t === 'arti' ? shortMeaning(o.m) : o.h))).size, opts.length, `${ch.id} ${c.h}`);
    }
  }
});

test('langkah yang selesai: bagian kata, kata yang sudah dikenal, dan cerita yang soalnya sudah dijawab', () => {
  const ch = { id: 'hsk1-24', w: 20 };
  const cards = Array.from({ length: 20 }, () => ({ lv: 0, reps: 0 }));
  const parts = partsOf(cards); // 7, 7, 6
  assert.equal(STEPS.length, 5);
  assert.deepEqual(stepsDone(ch), [false, false, false, false, false]);
  assert.deepEqual(stepsDone(ch, { v: 2, c: 1 }, cards), [false, true, false, false, false]);
  assert.deepEqual(stepsDone(ch, { v: 3, g: 1, k: 1, t: 60 }, cards, true), [true, true, true, true, false]);
  assert.equal(stepsDone(ch, { v: 3 }, [])[0], true, 'finished, then a set was deleted');
  assert.equal(stepsDone(ch, { w: 3 }, cards)[0], false, 'counted before 2.0.6, when the chapter had other words');
  const long = { ...ch, c: [11, 9, 12] };
  assert.deepEqual([stepsDone(long, { c: 2 })[1], stepsDone(long, { c: 3 })[1], stepsDone(long, {}, [], true)[1]], [false, true, true], 'a story in three parts');
  assert.deepEqual([nextPart(parts), nextPart(parts, 1), nextPart(parts, 3)], [0, 1, 0]);
  const learn = (from, to) => cards.slice(from, to).forEach((c, k) => { if (k % 2) c.lv = 1; else c.reps = 1; });
  learn(7, 14);
  assert.deepEqual([nextPart(parts), nextPart(parts, 1)], [0, 2], 'the second part is known from the flashcards');
  learn(14, 20);
  assert.ok(cards.slice(7).every(known));
  assert.deepEqual([nextPart(parts, 1), stepsDone(ch, { v: 1 }, cards)[0]], [0, false], 'the first part was reset in the set');
  learn(0, 7);
  assert.deepEqual([nextPart(parts), stepsDone(ch, {}, cards)[0]], [-1, true], 'every word known');
});

test('bab berikutnya: yang terakhir dipelajari, lalu yang belum selesai sesudahnya', () => {
  const list = LESSONS.slice(0, 5);
  const now = (path) => (currentChapter(list, path) || {}).id;
  assert.equal(now({}), 'hsk1-41');
  assert.equal(now({ 'hsk1-41': { d: 5, at: 5 } }), 'hsk1-42');
  assert.equal(now({ 'hsk1-41': { d: 5, at: 5 }, 'hsk1-44': { v: 1, at: 9 } }), 'hsk1-44');
  assert.equal(now({ 'hsk1-45': { d: 9, at: 9 } }), 'hsk1-41');
  assert.equal(now(Object.fromEntries(list.map((c) => [c.id, { d: 1, at: 1 }]))), undefined);
});

test('progres bab hanya bertambah', () => {
  const path = {};
  noteStep(path, 'hsk1-21', { v: 2, t: 90 }, 100);
  noteStep(path, 'hsk1-21', { v: 1, t: 70, c: 1 }, 200);
  assert.deepEqual(path, { 'hsk1-21': { v: 2, t: 90, c: 1, at: 200 } });
});

test('HSK 1: bab baru dianggap selesai bila semua bab lama yang memuat katanya sudah selesai', () => {
  const list = LESSONS.filter((c) => c.lv === 1);
  const old = [...new Set(list.flatMap((c) => Object.keys(c.k)))];
  assert.equal(old.length, 19);
  const path = Object.fromEntries(old.map((id, k) => [id, { d: 100 + k, at: 100 + k }]));
  assert.equal(carryOver(list, path), true);
  assert.ok(list.every((c) => path[c.id].d >= 100 && !path[c.id].at));
  assert.equal(currentChapter(list, path), null, 'who had finished HSK 1 goes on with HSK 2');
  assert.equal(carryOver(list, path), false, 'only once');
  const [first] = list; const some = Object.keys(first.k);
  const part = { ...Object.fromEntries(some.map((id) => [id, { d: 7, at: 7 }])), [first.id]: { v: 1, at: 9 } };
  carryOver(list, part);
  assert.deepEqual(part[first.id], { v: 1, at: 9, d: 7 });
  assert.equal(list.filter((c) => part[c.id]?.d).length, list.filter((c) => Object.keys(c.k).every((id) => some.includes(id))).length);
  assert.equal(carryOver(list, { [some[0]]: { d: 7, at: 7 } }), false, 'one of several is not enough');
  assert.equal(carryOver(list, {}), false);
});

test('bab yang ditulis ulang: yang sudah lulus sebagian bab lama lanjut di tempat yang sama', () => {
  for (const [lv, from, had] of [[1, 21, 20], [2, 1, 15], [3, 1, 21], [4, 1, 29]]) {
    const list = LESSONS.filter((c) => c.lv === lv);
    const old = Array.from({ length: had }, (_, k) => `hsk${lv}-${String(from + k).padStart(2, '0')}`);
    assert.ok(list.every((c) => !old.includes(c.id)), `HSK ${lv}: nomor lama tidak dipakai lagi`);
    const passed = (n) => { const path = Object.fromEntries(old.slice(0, n).map((id, k) => [id, { d: 100 + k, at: 100 + k }])); return [carryOver(list, path), path]; };
    const [news, all] = passed(had);
    assert.ok(news && list.every((c) => all[c.id].d && !all[c.id].at), `HSK ${lv}`);
    assert.equal(all[list[list.length - 1].id].d, 99 + had);
    assert.equal(currentChapter(list, all), null);
    assert.equal(carryOver(list, all), false, 'only once');
    for (let n = 0; n < had; n++) {
      const count = list.filter((c) => passed(n)[1][c.id]).length;
      assert.equal(count, Math.floor(n * list.length / had), `HSK ${lv}: ${n} dari ${had} bab lama`);
      assert.ok(list.slice(0, count).every((c) => passed(n)[1][c.id]), 'the first ones');
    }
    const gap = Object.fromEntries(old.slice(1).map((id) => [id, { d: 7, at: 7 }]));
    assert.equal(carryOver(list, gap), false, 'the first of the old ones is missing');
    assert.equal(currentChapter(list, gap).id, list[0].id);
  }
  assert.equal(carryOver(LESSONS.filter((c) => c.lv === 5), { 'hsk5-01': { d: 1, at: 1 } }), false);
});

test('bab berisi beberapa teks: setiap teks punya kata, percakapan atau bacaan, soal, dan satu atau dua pola', () => {
  const list = LESSONS.filter((c) => c.tx);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((lv) => list.filter((c) => c.lv === lv).length), [15, 15, 18, 20, 0, 0]);
  // How many texts a chapter has, which of them are dialogues, and how many new words a text brings.
  const SHAPE = { 1: [[1, 1, 1], 2], 2: [[1, 1, 1, 0], 1], 3: [[1, 1, 1, 0], 4], 4: [[1, 1, 0, 0], 6] };
  for (const c of list) {
    const [kinds, least] = SHAPE[c.lv]; const n = kinds.length;
    const story = STORY.get(c.r); const cards = cardsOf(c).map((x, k) => ({ ...x, id: Object.entries(c.k).flatMap(([set, ns]) => ns.map((n) => `${set}:${n}`))[k] }));
    assert.deepEqual([c.tx.length, c.c.length, story.tx.length], [n, n, n], c.id);
    assert.deepEqual(kinds.flatMap((_, k) => patternsOf(c, k)), c.g, `${c.id}: pola berurutan menurut teksnya`);
    assert.deepEqual(c.tx.map((x) => x.d), kinds, `${c.id}: percakapan, lalu bacaan`);
    let from = 0; const seen = [];
    c.tx.forEach((x, k) => {
      assert.deepEqual([x.t, x.ti], [story.tx[k].t, story.tx[k].ti]);
      const mine = textCards(c, k, cards); seen.push(...mine);
      assert.ok(mine.length === x.w && x.w >= least && x.w <= 20, `${c.id} teks ${k + 1}: ${x.w} kata`);
      const told = sentences(c).slice(from, from + c.c[k]).map((s) => s[0]).join('');
      for (const w of mine) assert.ok(told.includes(w.h), `${c.id} teks ${k + 1}: ${w.h}`);
      assert.ok([1, 2].includes(patternsOf(c, k).length), `${c.id} teks ${k + 1}: ${patternsOf(c, k).length} pola`);
      assert.ok(c.cq[k].length === 2 || (c.lv === 1 && c.cq[k].length === 1), `${c.id} teks ${k + 1}: ${c.cq[k].length} soal`);
      from += c.c[k];
    });
    assert.equal(new Set(seen).size, cards.length, `${c.id}: setiap kata di tepat satu teks`);
    // A dialogue tells who speaks and with which voice, also in a line that goes on after another one of the same speaker.
    const lines = linesFor(c);
    const spoken = c.c.reduce((sum, x, k) => sum + (kinds[k] ? x : 0), 0);
    lines.slice(0, spoken).forEach((l) => assert.ok(l.who.name && /^[lkpqna]$/.test(l.voice), `${c.id}: ${l.zh}`));
    lines.slice(spoken).forEach((l) => assert.equal(l.who, undefined, l.zh));
  }
  const lines = linesFor(list.find((c) => c.lv === 4));
  assert.deepEqual(lines.slice(1, 4).map((l) => [l.who.hz, l.voice, Boolean(l.more)]), [['美子', 'q', false], ['美子', 'q', true], ['安妮', 'p', false]]);
});

test('bab berisi beberapa teks: urutan langkah, yang selesai, dan perhentiannya', () => {
  assert.deepEqual(flowOf(LESSONS[0]).slice(-5), ['kata-3', 'cerita-3', 'tata-3', 'kalimat', 'tes']);
  const ch = LESSONS.find((c) => c.tx?.length === 4); const ids = Object.entries(ch.k).flatMap(([set, ns]) => ns.map((n) => `${set}:${n}`));
  const cards = cardsOf(ch).map((x, k) => ({ id: ids[k], lv: 0, reps: 0, h: x.h }));
  const flow = flowOf(ch);
  assert.deepEqual([flow.length, flow.slice(0, 4), flow.slice(-3)], [14, ['kata-1', 'cerita-1', 'tata-1', 'kata-2'], ['tata-4', 'kalimat', 'tes']]);
  assert.equal(flowOf({}), STEPS);
  assert.deepEqual([stepAt('kata-2'), stepAt('tes')], [['kata', 1], ['tes', undefined]]);
  assert.deepEqual([noted('v', 0), noted('r', 3)], ['va', 'rd']);
  assert.ok(stepsDone(ch, {}, cards).every((x) => !x));
  const parts = partsOf(textCards(ch, 0, cards)).length;
  const done = stepsDone(ch, { va: parts, ca: 1, ga: 1, cb: 1 }, cards);
  assert.deepEqual(done.map((x, k) => (x ? flow[k] : '')).filter(Boolean), ['kata-1', 'cerita-1', 'tata-1', 'cerita-2']);
  assert.deepEqual(stopsOf(ch, done).map((x) => [x.step, x.n, x.to, x.done]), [['teks', 1, 'kata-1', true], ['teks', 2, 'kata-2', false], ['teks', 3, 'kata-3', false], ['teks', 4, 'kata-4', false],
    ['kalimat', undefined, 'kalimat', false], ['tes', undefined, 'tes', false]]);
  assert.equal(stopsOf(ch, stepsDone(ch, { va: parts, ca: 1 }, cards))[0].to, 'tata-1', 'goes on where the text was left');
  textCards(ch, 2, cards).forEach((c) => { c.lv = 1; });
  assert.deepEqual(stepsDone(ch, {}, cards).map((x, k) => (x ? flow[k] : '')).filter(Boolean), ['kata-3'], 'known from the flashcards');
  assert.deepEqual(stopsOf(LESSONS.find((c) => !c.tx), [true, false, false, false, false]).map((x) => x.step), STEPS);
  // The names under which this is saved are letters only: versions before 2.0.8 keep nothing else.
  for (const k of [0, 1, 2, 3]) for (const x of 'vcgr') assert.match(noted(x, k), /^[a-z]{1,8}$/);
});
