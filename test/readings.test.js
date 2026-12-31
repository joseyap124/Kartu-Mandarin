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

test('cerita bab: satu per bab Belajar per bab, dengan judul bab itu', () => { // its words: test/lesson.test.js
  const babs = all.filter((p) => p.bab);
  assert.ok(babs.length >= 19);
  for (const p of babs) {
    assert.equal(p.bab, `hsk${p.id.slice(1)}`, p.id);
    assert.equal(p.lv, Number(p.id[1]), p.id);
    assert.match(p.bt, /^Bab \d+: \S/, p.id);
    // HSK 4–6: kira-kira sepanjang teks bacaan buku pelajaran (target ±700/1000/1500 hanzi).
    const floor = { 4: 580, 5: 900, 6: 1350 }[p.lv] || 0;
    assert.ok(p.n >= floor, `${p.id}: ${p.n} hanzi < ${floor}`);
  }
  // Sorted by id, as Bacaan and Simak cerita show them, the chapters are in order and none is missing.
  for (const lv of new Set(babs.map((p) => p.lv))) {
    const list = babs.filter((p) => p.lv === lv).sort((a, b) => a.id.localeCompare(b.id));
    assert.deepEqual(list.map((p) => Number(p.bt.match(/\d+/)[0])), list.map((_, k) => k + 1), `HSK ${lv}`);
    assert.deepEqual(JSON.parse(readFileSync(new URL(`../web/lessons-${lv}.json`, import.meta.url), 'utf8')).map((c) => c.r), list.map((p) => p.id));
  }
});

// The right option must not give itself away by length: in every level it is the single longest
// option in at most 40% of the questions, and the single shortest in at most 40% (25% would be chance).
test('reading questions: option length does not give the answer away', () => {
  for (const lv of [1, 2, 3, 4, 5, 6]) {
    const qs = all.filter((p) => p.lv === lv).flatMap((p) => p.q);
    const only = (cmp) => qs.filter((q) => q.o.every((o, k) => k === q.a || cmp(o.length, q.o[q.a].length))).length;
    const longest = only((a, b) => a < b);
    const shortest = only((a, b) => a > b);
    assert.ok(longest / qs.length <= 0.4, `HSK ${lv}: answer longest in ${longest}/${qs.length}`);
    assert.ok(shortest / qs.length <= 0.4, `HSK ${lv}: answer shortest in ${shortest}/${qs.length}`);
  }
});

// One character with two common readings, alone between other words: no dictionary can tell which one is meant, so the
// sources mark each of them (scripts/readings.py, MARKED). These are the places where the neighbour settles it.
test('hanzi berbacaan dua dibaca benar di tempat yang pasti', () => {
  const rules = [
    // [the word before, the character, the word after, its only right reading there]
    ['不', '着', null, 'zháo'], // 睡不着
    [null, '长', /^[大高出得满]$/, 'zhǎng'], // 长大
    [/^[很多]$/, '长', /^[的了。，]?$/, 'cháng'],
    [/^[一两三四五六七八九十几这那每半]$/, '只', null, 'zhī'], // 两只猫
    [/^[这那几各两哪]$/, '种', null, 'zhǒng'], // 这种
    [/^(?:都|也|就|想|要|会|能|别)$/, '干', /^[什活]/, 'gàn'],
    [/^(?:很|不|太|更)$/, '干', /^[，。了]?$/, 'gān'],
    ['睡', '着', '了', 'zháo'],
  ];
  const fits = (rule, w) => rule === null || (rule instanceof RegExp ? rule.test(w || '') : rule === w);
  const wrong = []; let seen = 0;
  for (const p of all) {
    for (const [, words] of p.ps.flat()) {
      words.forEach(([w, pin], i) => {
        for (const [before, ch, after, want] of rules) {
          if (w !== ch || !fits(before, words[i - 1]?.[0]) || !fits(after, words[i + 1]?.[0])) continue;
          seen++;
          if (pin.toLowerCase() !== want) wrong.push(`${p.id}: ${words.slice(Math.max(0, i - 2), i + 3).map((x) => x[0]).join('')} ${pin} ≠ ${want}`);
        }
      });
    }
  }
  assert.ok(seen > 100, `hanya ${seen} tempat`);
  assert.deepEqual(wrong, []);
});

// 还 is hái (still, also); huán is only "to give back". A glossary that teaches 还 huán once gave every 还 of its chapter
// and of the role plays after it that reading (还可以退税 huán kěyǐ).
test('还 dibaca huán hanya bila berarti mengembalikan, 行 háng hanya untuk baris', () => {
  const files = ['readings', 'roles', 'grammar', 'swap', 'writing', ...[1, 2, 3, 4, 5, 6].map((n) => `lessons-${n}`)];
  const back = /^还(?:$|[。，]|伞|完|盘子|给|我的书|你|书|钱|了钱|房贷|一万多|回来)/; // what may follow huán
  const wrong = []; let seen = 0;
  const check = (words) => {
    const zh = words.map((w) => w[0]).join(''); let at = 0;
    for (const [w, pin] of words) {
      const near = zh.slice(Math.max(0, at - 6), at + 5), p = pin.toLowerCase();
      if (w === '还') { seen++; if (p !== 'hái' && !(p === 'huán' && back.test(zh.slice(at)))) wrong.push(`${near} ${pin}`); }
      if (w === '还' && p === 'hái' && /^还(?:书|钱|伞|完|房贷|贷款|你|我的)|^还(?:了|给)(?:钱|他。|您。|我。)/.test(zh.slice(at))) wrong.push(`${near} ${pin}`);
      if (w === '行' && (p === 'háng') !== /(?:[一二三几那]|第.)行(?:$|一行|字|竞争|地|“|。)/.test(zh.slice(Math.max(0, at - 1), at + 4))) wrong.push(`${near} ${pin}`);
      at += w.length;
    }
  };
  const walk = (x) => {
    if (Array.isArray(x)) {
      if (x.length && x.every((w) => Array.isArray(w) && w.length >= 2 && typeof w[0] === 'string' && typeof w[1] === 'string')) check(x);
      x.forEach(walk);
    } else if (x && typeof x === 'object') Object.values(x).forEach(walk);
  };
  for (const f of files) walk(JSON.parse(readFileSync(new URL(`../web/${f}.json`, import.meta.url), 'utf8')));
  assert.ok(seen > 900, `hanya ${seen} tempat`);
  assert.deepEqual([...new Set(wrong)], []);
});

test('yang ditampilkan tidak berisi tanda dari berkas sumbernya', () => {
  const shown = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.values(x).flatMap(shown) : []);
  for (const f of ['readings', 'grammar', ...[1, 2, 3, 4, 5, 6].map((lv) => `lessons-${lv}`)]) {
    const data = JSON.parse(readFileSync(new URL(`../web/${f}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(shown(data).filter((s) => /[_{}[\]]/.test(s)), [], f);
  }
});
