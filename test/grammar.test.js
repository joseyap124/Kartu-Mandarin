// web/grammar.json (built by scripts/grammar.py from scripts/grammar/hsk*.txt) and the quiz in
// web/lib/grammar.js: examples spell their sentence, the answer is the blanked words, the wrong
// options are distinct, and every official item of a level that has points is covered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildQuiz, gapWords, isOrder, isShort, optionsFor } from '../web/lib/grammar.js';

const g = JSON.parse(readFileSync(new URL('../web/grammar.json', import.meta.url), 'utf8'));
const han = /\p{Script=Han}/u;
const levels = [...new Set(g.pts.map((p) => p.lv))];
const spell = (words) => words.map((w) => w[0]).join('');
// Every question of the grammar pages and of the chapters: [where, example].
const web = new URL('../web/', import.meta.url);
const lessons = readdirSync(web).filter((f) => /^lessons-\d\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(new URL(f, web), 'utf8')));
const all = [...g.pts.flatMap((p) => p.ex.map((ex) => [p.id, ex])), ...lessons.flatMap((c) => c.g.flatMap((x) => x.x.map((ex) => [c.id, ex])))];

test('id unik, judul, pola, penjelasan, dan minimal dua contoh', () => {
  assert.ok(g.pts.length > 0);
  assert.equal(new Set(g.pts.map((p) => p.id)).size, g.pts.length);
  for (const p of g.pts) {
    assert.match(p.id, new RegExp(`^g${p.lv}-\\d\\d$`), p.id);
    assert.ok(p.t && p.ti && p.pat.length && p.note.length, p.id);
    assert.ok(p.ex.length >= 2, p.id);
  }
});

test('urutan pola: menurut bab yang memakainya, yang di luar bab paling akhir', () => {
  const uses = (id) => { const n = {}; return lessons.flatMap((c) => { n[c.lv] = (n[c.lv] || 0) + 1; return c.g.some((x) => x.p === id) ? [[c.id, n[c.lv]]] : []; }); };
  for (const lv of levels) {
    const own = g.pts.filter((p) => p.lv === lv).map((p) => {
      assert.deepEqual(p.b, uses(p.id), `${p.id}: jalankan scripts/grammar.py`);
      return p.b.find(([ch]) => ch.startsWith(`hsk${lv}-`))?.[1] ?? Infinity;
    });
    assert.deepEqual(own, [...own].sort((a, b) => (a === b ? 0 : a - b)), `HSK ${lv}`);
  }
  assert.deepEqual(g.pts.map((p) => p.lv), g.pts.map((p) => p.lv).sort());
});

test('contoh: kata membentuk kalimat, kata kunci ada, jawaban = kata kunci', () => {
  for (const p of g.pts) {
    for (const ex of p.ex) {
      const [zh, words, tr, keys, ans] = ex;
      assert.equal(spell(words), zh, `${p.id}: ${zh}`);
      words.forEach(([w, py]) => { if (han.test(w)) assert.ok(py, `${p.id}: ${w} tanpa pinyin`); });
      assert.ok(tr && !han.test(tr), `${p.id}: terjemahan ${zh}`);
      assert.ok(keys.length && keys.every((k) => k >= 0 && k < words.length), `${p.id}: kunci ${zh}`);
      assert.equal(ans.split('…').length, gapWords(ex).filter((w) => w.gap).length, `${p.id}: ${zh}`);
    }
  }
});

test('pilihan: empat yang berbeda, yang pertama jawabannya, semuanya dengan pinyin dan sebentuk dengan celahnya', () => {
  for (const [id, ex] of all) {
    const [zh, , , , ans, opts] = ex;
    const at = `${id}: ${zh}`;
    assert.equal(opts.length, 4, at);
    assert.equal(new Set(opts.map(spell)).size, 4, `${at}: pilihan ganda`);
    assert.ok([ans, zh].includes(spell(opts[0])), `${at}: pilihan pertama ${spell(opts[0])}`);
    for (const o of opts) {
      o.forEach(([w, py]) => { if (han.test(w)) assert.ok(py && !han.test(py), `${at}: ${w} tanpa pinyin`); });
      assert.ok(!/[{}_[\]|]/.test(spell(o)), `${at}: tanda sumber di pilihan ${spell(o)}`);
      if (isOrder(ex)) assert.match(spell(o), /[。？！]$/, at);
      else assert.equal(spell(o).split('…').length, ans.split('…').length, `${at}: bentuk pilihan ${spell(o)}`);
    }
  }
});

test('pilihan salah: kata sungguhan, bukan hanzi jawabannya yang diacak (kecuali soal urutan kata)', () => {
  const same = (a, b) => [...a].sort().join('') === [...b].sort().join('');
  let order = 0;
  for (const [id, ex] of all) {
    if (isOrder(ex)) { order++; continue; }
    for (const o of ex[5].slice(1)) assert.ok(!same(spell(o), ex[4]) || /[二三四五六七八九十]/.test(spell(o)), `${id}: ${ex[0]} ${spell(o)}`); // 三四十, 三十四: both numbers
  }
  assert.ok(order > 5 && order < 40, `soal urutan kata: ${order}`);
});

test('pilihan: panjangnya tidak membocorkan jawaban, dan yang pendek muat berdampingan', () => {
  const size = (o) => [...spell(o)].length;
  const alone = (test) => all.filter(([, ex]) => ex[5].slice(1).every((o) => test(size(ex[5][0]), size(o)))).length / all.length;
  assert.ok(alone((a, b) => a > b) < .4 && alone((a, b) => a < b) < .4);
  assert.equal(isShort([[['因为', 'yīnwèi'], ['…', ''], ['所以', 'suǒyǐ']]]), true);
  assert.equal(isShort([[['了', 'le']], [['一个', 'yí gè'], ['人', 'rén'], ['也', 'yě'], ['没有', 'méiyǒu']]]), false);
});

test('setiap butir resmi tingkat yang sudah ada dibahas', () => {
  for (const lv of levels) {
    const syl = g.syl[lv];
    assert.ok(syl?.length, `HSK ${lv}`);
    const refs = new Set(g.pts.filter((p) => p.lv === lv).flatMap((p) => p.ref));
    syl.forEach((_, i) => assert.ok(refs.has(i), `HSK ${lv} butir ${i}`));
    refs.forEach((i) => assert.ok(i >= 0 && i < syl.length, `HSK ${lv} butir ${i}`));
  }
});

test('kuis: 10 soal dari pola berbeda, empat pilihan, ulang memakai soal yang sama', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const q = buildQuiz(g.pts, 1, 10, rnd);
  assert.equal(q.length, 10);
  assert.equal(new Set(q.map((x) => x.p.id)).size, 10);
  for (const x of q) {
    assert.equal(x.opts.length, 4);
    assert.deepEqual(new Set(x.opts), new Set(x.ex[5]));
    assert.equal(x.opts[x.a], x.ex[5][0]);
  }
  const again = buildQuiz(g.pts, 1, 10, rnd, q.slice(0, 3));
  assert.deepEqual(again.map((x) => x.ex), q.slice(0, 3).map((x) => x.ex));
  again.forEach((x) => assert.equal(x.opts[x.a], x.ex[5][0]));
  assert.deepEqual(buildQuiz(g.pts, 9, 10, rnd), []);
});

test('celah: kata kunci berurutan menjadi satu celah', () => {
  const ex = ['你去不去？', [['你', 'nǐ'], ['去', 'qù'], ['不', 'bu'], ['去', 'qù'], ['？', '?']], 'x', [1, 2, 3], '去不去', [[['去不去', 'qù bu qù']], [['会', 'huì']], [['想', 'xiǎng']], [['是', 'shì']]]];
  assert.deepEqual(gapWords(ex), [['你', 'nǐ'], { gap: [['去', 'qù'], ['不', 'bu'], ['去', 'qù']] }, ['？', '?']]);
  const q = optionsFor(ex, () => 0.5);
  assert.equal(q.opts.length, 4); assert.equal(spell(q.opts[q.a]), '去不去');
  assert.equal(isOrder(ex), false);
});

test('celah: sebanyak bagian jawabannya (太…了 mengisi dua), juga di soal per bab', () => {
  let two = 0;
  for (const [id, ex] of all) {
    const words = gapWords(ex);
    const gaps = words.filter((w) => w.gap);
    assert.equal(gaps.map((w) => spell(w.gap)).join('…'), ex[4], `${id}: ${ex[0]}`);
    // Filled in, the gaps spell the sentence again.
    assert.equal(words.map((w) => (w.gap ? spell(w.gap) : w[0])).join(''), ex[0]);
    if (gaps.length > 1) two++;
  }
  assert.ok(two > 100, `examples with more than one gap: ${two}`);
});
