// web/grammar.json (built by scripts/grammar.py from scripts/grammar/hsk*.txt) and the quiz in
// web/lib/grammar.js: examples spell their sentence, the answer is the blanked words, the wrong
// options are distinct, and every official item of a level that has points is covered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { buildQuiz, gapWords, optionsFor } from '../web/lib/grammar.js';

const g = JSON.parse(readFileSync(new URL('../web/grammar.json', import.meta.url), 'utf8'));
const han = /\p{Script=Han}/u;
const levels = [...new Set(g.pts.map((p) => p.lv))];

test('id unik, judul, pola, penjelasan, dan minimal dua contoh', () => {
  assert.ok(g.pts.length > 0);
  assert.equal(new Set(g.pts.map((p) => p.id)).size, g.pts.length);
  for (const p of g.pts) {
    assert.match(p.id, new RegExp(`^g${p.lv}-\\d\\d$`), p.id);
    assert.ok(p.t && p.ti && p.pat.length && p.note.length, p.id);
    assert.ok(p.ex.length >= 2, p.id);
  }
});

test('contoh: kata membentuk kalimat, kata kunci ada, jawaban = kata kunci', () => {
  for (const p of g.pts) {
    for (const ex of p.ex) {
      const [zh, words, tr, keys, ans, wrong] = ex;
      assert.equal(words.map((w) => w[0]).join(''), zh, `${p.id}: ${zh}`);
      words.forEach(([w, py]) => { if (han.test(w)) assert.ok(py, `${p.id}: ${w} tanpa pinyin`); });
      assert.ok(tr && !han.test(tr), `${p.id}: terjemahan ${zh}`);
      assert.ok(keys.length && keys.every((k) => k >= 0 && k < words.length), `${p.id}: kunci ${zh}`);
      const runs = gapWords(ex).filter((w) => w.gap).length;
      const parts = ans.split('…');
      assert.equal(parts.length, runs, `${p.id}: ${zh}`);
      const opts = wrong || p.x;
      assert.ok(opts.length >= 3, `${p.id}: pilihan salah ${zh}`);
      assert.equal(new Set(opts).size, opts.length, `${p.id}: pilihan ganda ${zh}`);
      assert.ok(!opts.includes(ans), `${p.id}: jawaban di antara pilihan salah ${zh}`);
      opts.forEach((o) => assert.equal(o.split('…').length, runs, `${p.id}: bentuk pilihan ${o} untuk ${zh}`));
      opts.forEach((o) => assert.ok(!/[{}_\[\]]/.test(o), `${p.id}: tanda sumber di pilihan ${o}`));
    }
  }
});

test('pilihan salah: kata sungguhan, bukan hanzi jawabannya yang diacak (kecuali soal urutan kata)', () => {
  for (const p of g.pts) for (const ex of p.ex) {
    if (ex[3].some((k) => ex[3].includes(k + 1))) continue; // several words in one gap: their order is the question
    const same = (ex[5] || p.x).filter((o) => [...o].every((ch) => ex[4].includes(ch)));
    assert.ok(same.length <= 1, `${p.id}: ${ex[0]} ${same.join(' / ')}`);
  }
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
    assert.equal(new Set(x.opts).size, 4);
    assert.ok(x.opts.includes(x.ex[4]));
  }
  const again = buildQuiz(g.pts, 1, 10, rnd, q.slice(0, 3));
  assert.deepEqual(again.map((x) => x.ex), q.slice(0, 3).map((x) => x.ex));
  assert.deepEqual(buildQuiz(g.pts, 9, 10, rnd), []);
});

test('celah: kata kunci berurutan menjadi satu celah', () => {
  const ex = ['你去不去？', [['你', 'nǐ'], ['去', 'qù'], ['不', 'bu'], ['去', 'qù'], ['？', '?']], 'x', [1, 2, 3], '去不去'];
  assert.deepEqual(gapWords(ex), [['你', 'nǐ'], { gap: true }, ['？', '?']]);
  const o = optionsFor([...ex, ['a', 'b', 'c', '去不去']], { x: [] }, () => 0.5);
  assert.equal(o.length, 4); assert.ok(o.includes('去不去'));
});

test('celah: sebanyak bagian jawabannya (太…了 mengisi dua), juga di soal per bab', () => {
  const web = new URL('../web/', import.meta.url);
  const lessons = readdirSync(web).filter((f) => /^lessons-\d\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(new URL(f, web), 'utf8')));
  const all = [...g.pts.flatMap((p) => p.ex), ...lessons.flatMap((c) => c.g.flatMap((x) => x.x))];
  let two = 0;
  for (const ex of all) {
    const parts = ex[4].split('…');
    const gaps = gapWords(ex).filter((w) => w.gap).length;
    assert.equal(gaps, parts.length, `${ex[0]}: ${ex[4]}`);
    // Filled in, the gaps spell the sentence again.
    let n = 0;
    assert.equal(gapWords(ex).map((w) => (w.gap ? parts[n++] : w[0])).join(''), ex[0]);
    if (gaps > 1) two++;
  }
  assert.ok(two > 100, `examples with more than one gap: ${two}`);
});
