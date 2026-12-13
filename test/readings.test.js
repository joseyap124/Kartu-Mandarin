// web/readings.json (built by scripts/readings.py from scripts/readings/*.txt) must stay consistent:
// the words of a sentence spell the sentence, every hanzi word has pinyin, every question has
// a valid answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const all = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url), 'utf8'));
const han = /\p{Script=Han}/u;

test('ada bacaan untuk HSK 1–6 dengan id unik', () => {
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (let lv = 1; lv <= 6; lv++) assert.ok(all.filter((p) => p.lv === lv).length >= 3, `HSK ${lv}`);
});

test('kata-kata tiap kalimat membentuk kalimatnya dan semua hanzi berpinyin', () => {
  for (const p of all) {
    assert.ok(p.t && p.ti && p.ps.length, p.id);
    for (const s of p.ps.flat()) {
      const [zh, words, tr] = s;
      assert.equal(words.map((w) => w[0]).join(''), zh, `${p.id}: ${zh}`);
      for (const [w, pin] of words) if (han.test(w)) assert.match(pin, /[a-zü]/i, `${p.id}: ${w}`);
      assert.ok(tr && !han.test(tr), `${p.id}: terjemahan ${zh}`);
    }
  }
});

test('setiap soal punya jawaban yang sah dan pilihan yang berbeda', () => {
  for (const p of all) {
    assert.ok(p.q.length >= 2, p.id);
    for (const q of p.q) {
      assert.ok(q.o.length >= 3 && new Set(q.o).size === q.o.length, `${p.id}: ${q.q}`);
      assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < q.o.length, `${p.id}: ${q.q}`);
    }
  }
});

test('setiap bacaan punya tema yang dikenal, dan setiap tema punya bacaan', async () => {
  const { THEMES, byTheme } = await import('../web/lib/themes.js');
  const keys = new Set(THEMES.map(([k]) => k));
  for (const p of all) assert.ok(keys.has(p.tg), `${p.id}: tema ${p.tg}`);
  const groups = byTheme(all);
  assert.equal(groups.length, THEMES.length);
  assert.equal(groups.reduce((n, [, , l]) => n + l.length, 0), all.length);
  for (const [, , l] of groups) assert.deepEqual(l.map((p) => p.lv), [...l.map((p) => p.lv)].sort((a, b) => a - b));
});
