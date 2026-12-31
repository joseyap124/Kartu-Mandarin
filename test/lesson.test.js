// Belajar per bab: web/lessons-1.json … (built by scripts/bab.py from scripts/bab/hsk*.txt) and the logic of
// its steps in web/lib/lesson.js. The content is compared with the stories, grammar points and sets it
// was built from, so that it cannot go stale when one of those changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import {
  CHAPTERS, buildable, byEar, carryOver, currentChapter, evenly, examplesOf, familiar, flowOf, goalsOf, hearable, inParts, known, linesOf, meantBy, nextPart, nextStep, noteStep, noted, roleOf,
  partCount, partsOf, passedIn, starsIn, patternsOf, piecesOf, rolePlan, sentencePlan, stagesLeft, stagesOf, starsFor, starsOf, stepAt, stepsDone, storyOrder, storyPart, testPlan, textCards, textDone,
  wordChoices, wordPlan,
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
    assert.ok(c.w >= 7 && c.w <= (inParts(c) ? 45 : 65), `${c.id}: ${c.w} kata`);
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
  for (const c of LESSONS) {
    const story = STORY.get(c.r);
    const lines = linesFor(c);
    const starts = new Set(story.ps.reduce((a, p) => [...a, a[a.length - 1] + p.length], [0]));
    let from = 0; const asked = [];
    for (let k = 0; k < c.c.length; k++) {
      const part = storyPart(c, story, lines, k);
      assert.ok(starts.has(from) || !inParts(c), `${c.id}: bagian ${k + 1} mulai di tengah paragraf`);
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

test('kata: setiap kata baru diperkenalkan sebelum ditanyakan, lalu dijodohkan dengan artinya', () => {
  const cards = cardsOf(LESSONS[1]).slice(0, 8).map((x) => ({ ...x }));
  const pictured = (c) => c === cards[0];
  const plan = wordPlan(cards, rng(3), pictured);
  assert.deepEqual(plan.map((x) => x.t).filter((t) => ['kartu', 'jodoh'].includes(t)), ['kartu', 'kartu', 'jodoh', 'jodoh']);
  for (const c of cards) {
    const stack = plan.findIndex((x) => x.t === 'kartu' && x.list.includes(c)); const ask = plan.findIndex((x) => x.c === c);
    assert.ok(stack >= 0 && ask > stack, c.h);
    assert.equal(plan.filter((x) => x.c === c).length, 1);
    assert.equal(plan[ask].t === 'gambar', pictured(c), c.h);
  }
  cards[0].reps = 2;
  const later = wordPlan(cards, rng(3));
  assert.ok(!later.some((x) => x.t === 'kartu' && x.list.includes(cards[0])) && later.some((x) => x.c === cards[0]), 'a known word is only asked');
  for (const c of cards) c.lv = 1;
  assert.ok(wordPlan(cards, rng(3)).every((x) => x.t !== 'kartu')); // again: questions only
  for (const ch of LESSONS) for (const { list } of wordPlan(cardsOf(ch), rng(7)).filter((x) => x.t === 'jodoh')) {
    assert.ok(list.length >= 3 && list.length <= 7, ch.id);
    assert.equal(new Set(list.map((c) => shortMeaning(c.m))).size, list.length, `${ch.id}: two words with one meaning`);
    assert.equal(new Set(list.map((c) => c.h)).size, list.length, `${ch.id}: one word twice`);
  }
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

test('teks yang selesai: adegan, bagian kata, kata yang sudah dikenal, dan pola', () => {
  const ch = LESSONS.find((c) => c.lv === 4); const n = ch.tx[0].w;
  const ids = Object.entries(ch.k).flatMap(([set, ns]) => ns.map((k) => `${set}:${k}`));
  const cards = cardsOf(ch).map((x, k) => ({ id: ids[k], lv: 0, reps: 0, h: x.h }));
  const mine = textCards(ch, 0, cards); const parts = partsOf(mine);
  assert.equal(parts.length, partCount(n));
  assert.deepEqual(textDone(ch, 0, {}, cards), { kata: false, dengar: false, cerita: false, tata: false });
  assert.deepEqual(textDone(ch, 0, { va: parts.length, ga: 1 }, cards), { kata: true, dengar: false, cerita: false, tata: true });
  assert.deepEqual(textDone(ch, 0, { la: 1 }, cards), { kata: false, dengar: true, cerita: false, tata: false });
  assert.equal(textDone(ch, 0, { ca: 1 }, cards).dengar, true, 'read in a version before there was Dengar');
  // What is left, in the order it is learned; the role last, also when everything else came from an older version.
  const all = stagesOf(ch, 0);
  assert.deepEqual(all, ['kata', 'dengar', 'cerita', 'tata', 'peran']);
  assert.deepEqual(stagesLeft(ch, 0, {}, cards), all);
  assert.deepEqual(stagesLeft(ch, 0, { va: parts.length, la: 2 }, cards), all.slice(2));
  assert.deepEqual(stagesLeft(ch, 0, { ca: 1 }, cards), ['kata', 'tata', 'peran']);
  assert.deepEqual(stagesLeft(ch, 0, { va: parts.length, ca: 1, ga: 1 }, cards), ['peran']);
  assert.deepEqual(stagesLeft(ch, 0, { va: parts.length, ca: 1, ga: 1, pa: 1 }, cards), []);
  assert.equal(textDone(ch, 0, { va: parts.length - 1, ca: 1 }, cards).kata, false);
  assert.equal(textDone(ch, 0, { va: parts.length }, []).kata, true, 'finished, then a set was deleted');
  assert.equal(textDone(ch, 0, {}, cards, true).cerita, true, 'the questions were answered in Bacaan');
  const list = Array.from({ length: 20 }, () => ({ lv: 0, reps: 0 })); const three = partsOf(list); // 7, 7, 6
  assert.deepEqual([nextPart(three), nextPart(three, 1), nextPart(three, 3)], [0, 1, 0]);
  const learn = (from, to) => list.slice(from, to).forEach((c, k) => { if (k % 2) c.lv = 1; else c.reps = 1; });
  learn(7, 14);
  assert.deepEqual([nextPart(three), nextPart(three, 1)], [0, 2], 'the second part is known from the flashcards');
  learn(14, 20);
  assert.ok(list.slice(7).every(known));
  assert.equal(nextPart(three, 1), 0, 'the first part was reset in the set');
  learn(0, 7);
  assert.equal(nextPart(three), -1, 'every word known');
  mine.forEach((c) => { c.lv = 1; });
  assert.equal(textDone(ch, 0, {}, cards).kata, true, 'known from the flashcards');
});

test('cerita panjang (HSK 5–6): progres versi sampai 2.0.14 tetap terhitung', () => {
  const ch = LESSONS.find((c) => c.lv === 5 && c.tx.length === 3);
  const all = (p, read) => ch.tx.map((_, k) => textDone(ch, k, p, [], read));
  assert.ok(all({}).every((x) => !x.cerita && !x.kata), 'nothing yet');
  assert.deepEqual(all({ c: 2 }).map((x) => x.cerita), [true, true, false], 'the story was read in parts');
  assert.ok(all({ v: partCount(ch.w) }).every((x) => x.kata) && all({ v: partCount(ch.w) - 1 }).some((x) => !x.kata));
  assert.ok(all({ g: 1 }).every((x) => x.tata) && all({}, true).every((x) => x.cerita));
  // The Hanzi lesson (2.0.18) is new to a chapter begun before; the conversation to play does not open a finished part again.
  assert.deepEqual(stepsDone(ch, { v: 9, c: 3, g: 1, k: 1 }), [true, true, true, false, true, false]);
  assert.equal(nextStep(ch, stepsDone(ch, { v: 9, c: 3, g: 1, k: 1 })), 'tes', 'on from the last one done');
  assert.equal(nextStep(ch, stepsDone(ch, { v: 9, c: 3, g: 1, k: 1, t: 90, d: 1 })), 'hanzi');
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
  const list = LESSONS.filter((c) => !inParts(c));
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

test('bab: urutan pelajaran, yang selesai, dan yang berikutnya', () => {
  assert.deepEqual(flowOf(LESSONS[0]), ['teks-1', 'pinyin', 'teks-2', 'teks-3', 'kalimat', 'tes']);
  for (const c of LESSONS) {
    assert.deepEqual([Boolean(c.py), Boolean(c.hz)], [c.lv === 1, c.lv > 1 || c.n > 6], c.id);
    const flow = flowOf(c);
    assert.equal(flow.length, c.tx.length + 2 + Boolean(c.py) + Boolean(c.hz));
    assert.equal(flow.indexOf('hanzi') < 0, !c.hz);
    assert.deepEqual([flow[0], stagesOf(c, 0)[0]], ['teks-1', 'kata'], 'every chapter begins with words');
    c.tx.forEach((x, k) => assert.deepEqual(stagesOf(c, k), [...(x.w ? ['kata'] : []), 'dengar', 'cerita', ...(patternsOf(c, k).length ? ['tata'] : []), ...(x.d || x.rp ? ['peran'] : [])], c.id));
  }
  const ch = LESSONS.find((c) => c.lv === 4); const flow = flowOf(ch); const went = (p) => nextStep(ch, stepsDone(ch, p));
  assert.deepEqual(flow, ['teks-1', 'teks-2', 'teks-3', 'teks-4', 'hanzi', 'kalimat', 'tes']);
  assert.deepEqual([stepAt('teks-2'), stepAt('tes')], [['teks', 1], ['tes', undefined]]);
  assert.deepEqual([noted('v', 0), noted('r', 3)], ['va', 'rd']);
  assert.deepEqual([went({}), went({ sa: 2 }), went({ sa: 3, sb: 3, sc: 3, sd: 3 }), went({ z: 3 }), went({ d: 1, t: 90 })], ['teks-1', 'teks-2', 'hanzi', 'kalimat', 'teks-1']);
  assert.equal(went({ sa: 1, sb: 1, sc: 1, sd: 1, z: 1, k: 1, d: 1 }), undefined);
  // Pinyin came first until 2.0.19: whoever did only that is sent to the first text, not past it.
  const one = LESSONS[0]; const from = (p) => nextStep(one, stepsDone(one, p));
  assert.deepEqual([from({}), from({ y: 3 }), from({ sa: 3 }), from({ sa: 3, y: 3 }), from({ sa: 3, sb: 3 }), from({ sa: 3, sb: 3, sc: 3, k: 1, d: 1 })], ['teks-1', 'teks-1', 'pinyin', 'teks-2', 'teks-3', 'pinyin']);
  assert.equal(stepsDone(ch, { va: 9, ca: 1, ga: 1 })[0], true, 'all stages finished in an older version, which had no stars');
  // The names under which this is saved are letters only: versions before 2.0.8 keep nothing else.
  for (const k of [0, 1, 2, 3]) for (const x of 'vlcgprs') assert.match(noted(x, k), /^[a-z]{1,8}$/);
});

test('bintang: dari jawaban yang langsung benar, dan nol untuk yang selesai di versi lama', () => {
  assert.deepEqual([[10, 10], [9, 10], [8, 10], [7, 10], [6, 10], [0, 4], [0, 0]].map(([a, b]) => starsFor(a, b)), [3, 3, 2, 2, 1, 1, 3]);
  const p = { sa: 2, sk: 3, y: 1, z: 2, t: 90, d: 5 };
  assert.deepEqual(['teks-1', 'teks-2', 'kalimat', 'pinyin', 'hanzi', 'tes'].map((x) => starsOf(x, p)), [2, 0, 3, 1, 2, 2]);
  assert.deepEqual([[95, 1], [88, 1], [80, 1], [79, 0], [0, 1]].map(([t, d]) => starsOf('tes', { t, d })), [3, 2, 1, 0, 0]);
  // Statistik: all of a level together; chapters of an earlier edition (hsk1-21) are not there any more.
  const path = { 'hsk1-41': { ...p, va: 2, ca: 1, ra: 9, at: 7 }, 'hsk1-42': { sb: 3 }, 'hsk1-21': { t: 100, d: 5 }, 'hsk2-21': { sa: 1 } };
  assert.deepEqual([1, 2, 3].map((lv) => starsIn(lv, path)), [2 + 3 + 1 + 2 + 2 + 3, 1, 0]);
  // Every lesson that gives stars is counted.
  for (const ch of LESSONS) {
    const all = Object.fromEntries([['t', 100], ['d', 1], ['y', ch.py ? 3 : 0], ['z', ch.hz ? 3 : 0], ['sk', 3], ...ch.tx.map((_, k) => [noted('s', k), 3])]);
    assert.equal(starsIn(ch.lv, { [ch.id]: all }), flowOf(ch).length * 3);
  }
});

test('Dengar: satu pertanyaan dijawab dengan telinga hanya bila teksnya punya lebih dari satu', () => {
  const a = { q: 'a' }; const b = { q: 'b' };
  assert.deepEqual([byEar([]), byEar([a]), byEar([a, b])], [null, null, a]);
});

test('peta: jumlah dan nomor bab tiap tingkat sama dengan datanya', () => {
  for (const lv of LEVELS) {
    const ids = LESSONS.filter((c) => c.lv === lv).map((c) => c.id);
    const [from, n] = CHAPTERS[lv];
    assert.deepEqual([ids[0], ids.length], [`hsk${lv}-${String(from).padStart(2, '0')}`, n]);
    assert.equal(passedIn(lv, Object.fromEntries(ids.map((id) => [id, { d: 1 }]))), n);
    assert.equal(passedIn(lv, { [ids[0]]: { d: 1 }, [ids[1]]: { t: 60 } }), 1);
  }
});

test('main peran: satu tokoh di setiap percakapan, jawabannya ada di antara tiga pilihan yang berbeda', () => {
  for (const c of LESSONS.filter((x) => !inParts(x))) {
    const story = STORY.get(c.r); const lines = linesFor(c);
    c.tx.forEach((x, k) => {
      if (!x.d) return;
      const { lines: part } = storyPart(c, story, lines, k);
      for (let seed = 1; seed <= 5; seed++) {
        const { me, turns } = rolePlan(part, lines, rng(seed));
        assert.ok(turns.length >= 1 && turns.length <= 3, `${c.id} ${k + 1}: ${turns.length}`);
        if (turns.length && part.some((l) => l.who.hz === '安妮') && me !== '安妮') assert.ok(!part.some((l, i) => l.who.hz === '安妮' && !l.more && i > 0 && part[i - 1].who.hz !== '安妮' && /^.{2,22}$/.test(text(l.words).replace(/[^\p{Script=Han}]/gu, ''))), `${c.id} ${k + 1}: ${me}`);
        for (const t of turns) {
          assert.ok(t.line.who.hz === me && part.includes(t.line) && !t.before.some((l) => l.who.hz === me && part.indexOf(l) > part.indexOf(t.line)), c.id);
          assert.ok(t.opts.length === 3 && t.opts.includes(t.line) && new Set(t.opts.map((o) => o.zh)).size === 3 && new Set(t.opts.map((o) => o.tr)).size === 3, `${c.id}: ${t.line.zh}`);
        }
      }
    });
  }
});

test('main peran HSK 5–6: satu percakapan di akhir setiap cerita, setiap giliran punya satu jawaban yang benar', () => {
  const roles = read('roles.json');
  const list = LESSONS.filter((c) => c.tx.some((x) => x.rp));
  assert.deepEqual(list.map((c) => c.id), LESSONS.filter(inParts).map((c) => c.id));
  assert.deepEqual(Object.keys(roles).sort(), list.map((c) => c.id).sort());
  for (const c of list) {
    assert.deepEqual(c.tx.map((x) => Boolean(x.rp)), c.tx.map((_, k) => k === c.tx.length - 1), `${c.id}: sesudah bagian terakhir`);
    const role = roles[c.id]; const { me, turns, part } = roleOf(role, c.r, rng(3));
    assert.ok(turns.length >= 3 && turns.length <= 5 && role.s && role.by[me], c.id);
    assert.equal(turns.reduce((n, t) => n + t.before.length + 1, 0), part.length, `${c.id}: setiap baris muncul sekali`);
    assert.ok(part.every((l) => l.who.name && /^[lkpqna]$/.test(l.voice) && l.tr && l.rec === `${c.r}|${l.who.hz}`), c.id);
    for (const t of turns) {
      assert.ok(t.line.who.hz === me && t.before.every((l) => l.who.hz !== me), c.id);
      assert.ok(t.opts.length === 3 && t.opts.includes(t.line) && new Set(t.opts.map((o) => o.zh)).size === 3, `${c.id}: ${t.line.zh}`);
    }
  }
});

test('rangkai kalimat: setiap pola di bab HSK 1–6 punya tabelnya, dan setiap arti hanya cocok dengan satu susunan', () => {
  const swap = read('swap.json');
  const want = LESSONS.flatMap((c) => c.g.map((_, k) => `${c.id}-${k + 1}`));
  assert.deepEqual(Object.keys(swap).sort(), want.sort());
  for (const [id, list] of Object.entries(swap)) for (const x of list) {
    assert.ok(x.o.length >= 1 && x.o.length <= 3 && x.o.every((o) => o.length >= 2 && o.length <= 4) && x.w.length === x.o.length, id);
    const all = x.o.reduce((sum, o) => sum.flatMap((a) => o.map((_, k) => [...a, k])), [[]]);
    assert.equal(new Set(all.map((goal) => meantBy(x, goal))).size, all.length, `${id}: two sentences with the same meaning`);
    assert.ok(all.every((goal) => !/[{}]/.test(meantBy(x, goal))), id);
    const goals = goalsOf(x, 2, rng(5));
    assert.ok(goals.length === 2 && goals[0].every((k, i) => k !== goals[1][i]), `${id}: the second sentence changes every part`);
  }
});

test('Pinyin dan Hanzi: setiap bab yang menyebutnya punya pelajarannya, dengan goresan dan rekaman', () => {
  const data = read('writing.json'); const { s: sounds } = read('audio/index.json'); const heard = new Set(Array.isArray(sounds) ? sounds : typeof sounds === 'string' ? sounds.split(' ') : Object.keys(sounds));
  assert.deepEqual(Object.keys(data).sort(), LESSONS.filter((c) => c.py || c.hz).map((c) => c.id).sort());
  for (const c of LESSONS) for (const k of ['py', 'hz']) {
    assert.equal(Boolean(c[k]), Boolean(data[c.id]?.[k]), `${c.id} ${k}`);
    if (!c[k]) continue;
    const { q, c: glyphs = '' } = data[c.id][k];
    assert.ok(q.length >= 7 && q.length <= 16, `${c.id} ${k}: ${q.length} layar`);
    for (const ch of glyphs) assert.ok(existsSync(new URL(`hanzi/${ch.codePointAt(0).toString(16)}.json`, WEB)), `${c.id}: ${ch}`);
    for (const x of q) if (Array.isArray(x.o) && typeof x.a === 'number') {
      assert.ok(x.o[x.a] !== undefined && new Set(x.o.map((o) => JSON.stringify(o))).size === x.o.length, `${c.id} ${x.t}`);
    }
    for (const [, key] of JSON.stringify(q).matchAll(/"([a-z]+[1-4])"/g)) assert.ok(heard.has(key), `${c.id}: ${key} tanpa rekaman`);
  }
});
