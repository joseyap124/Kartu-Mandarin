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
      for (const [w, pin] of words) if (han.test(w)) assert.match(pin, /\p{L}/u, `${p.id}: ${w}`); // è (饿) is pinyin too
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

test('cerita bab: satu per bab HSK, memakai sebagian besar kosakata babnya', () => {
  const index = JSON.parse(readFileSync(new URL('../web/decks/index.json', import.meta.url), 'utf8'));
  const babs = all.filter((p) => p.bab);
  assert.ok(babs.length >= 19);
  for (const p of babs) {
    assert.equal(p.bab, `hsk${p.id.slice(1)}`, p.id);
    assert.equal(p.lv, Number(p.id[1]), p.id);
    const deck = JSON.parse(readFileSync(new URL(`../web/decks/hsk/${p.bab}.json`, import.meta.url), 'utf8'));
    assert.match(p.bt, /^Bab \d+: /, p.id);
    const text = p.ps.flat().map((s) => s[0]).join('');
    const used = deck.cards.filter((c) => text.includes(c.h)).length;
    assert.ok(used / deck.cards.length >= 0.6, `${p.id}: ${used}/${deck.cards.length} kata bab`);
    // HSK 4–6: kira-kira sepanjang teks bacaan buku pelajaran (target ±700/1000/1500 hanzi).
    const floor = { 4: 580, 5: 900, 6: 1350 }[p.lv] || 0;
    assert.ok(p.n >= floor, `${p.id}: ${p.n} hanzi < ${floor}`);
  }
  // Tanpa celah: tingkat yang sudah punya cerita bab punya cerita untuk setiap babnya.
  for (const lv of new Set(babs.map((p) => p.lv))) {
    const want = index.decks.filter((d) => d.group === `HSK ${lv}`).map((d) => d.id).sort();
    assert.deepEqual(babs.filter((p) => p.lv === lv).map((p) => p.bab).sort(), want, `HSK ${lv}`);
  }
});

// The right option must not give itself away by length: in a level that has been checked, it is
// the single longest option in at most 40% of the questions (25% would be chance). HSK 1–5 still
// have the old options, where the right one is usually much longer; add a level here once its
// options are rewritten.
test('reading questions: the answer is not usually the longest option', () => {
  for (const lv of [3, 4, 5, 6]) {
    const qs = all.filter((p) => p.lv === lv).flatMap((p) => p.q);
    const longest = qs.filter((q) => q.o.every((o, k) => k === q.a || o.length < q.o[q.a].length)).length;
    assert.ok(longest / qs.length <= 0.4, `HSK ${lv}: answer longest in ${longest}/${qs.length}`);
  }
});
