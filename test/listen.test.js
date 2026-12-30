import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { storySentences, meaningChoices } from '../web/lib/listen.js';
import { sentencesOf } from '../web/lib/sentence.js';

const READ = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url)));

test('a story keeps every sentence in order with its paragraph', () => {
  const p = READ.find((x) => x.id === 'b1-01');
  const list = storySentences(p);
  assert.equal(list.length, p.ps.flat().length);
  assert.equal(list[0].zh, p.ps[0][0][0]);
  assert.equal(list.at(-1).para, p.ps.length - 1);
  assert.ok(list.every((s) => s.tr && s.words.length));
});

test('meaning choices: four different options, one right', () => {
  for (let lv = 1; lv <= 6; lv++) {
    const pool = sentencesOf(READ, lv);
    for (const s of pool.slice(0, 40)) {
      const { opts, a } = meaningChoices(s, pool);
      assert.equal(opts.length, 4, `HSK ${lv}`);
      assert.equal(opts[a], s.tr);
      assert.equal(new Set(opts.map((o) => o.toLowerCase())).size, 4);
    }
  }
});

test('the right answer can be in any place', () => {
  const pool = sentencesOf(READ, 2);
  const at = new Set();
  let r = 0;
  const rand = () => { r = (r + 0.37) % 1; return r; };
  for (let i = 0; i < 20; i++) at.add(meaningChoices(pool[i], pool, 4, rand).a);
  assert.ok(at.size >= 3);
});

test('a tiny pool gives fewer options rather than repeats', () => {
  const pool = [{ zh: '甲', tr: 'Satu.' }, { zh: '乙', tr: 'Dua.' }, { zh: '丙', tr: 'satu' }];
  const { opts } = meaningChoices(pool[0], pool);
  assert.deepEqual(opts.sort(), ['Dua.', 'Satu.']);
});

test('two meanings that differ only in saya/aku or dia/ia are never offered together', () => {
  const pool = [{ zh: '甲', tr: 'Halo, namaku David.' }, { zh: '乙', tr: 'Maaf, saya terlambat.' }, { zh: '丙', tr: 'Maaf, aku terlambat.' }, { zh: '丁', tr: 'Dia guru.' }, { zh: '戊', tr: 'Ia guru.' }];
  for (let k = 0; k < 20; k++) {
    assert.equal(meaningChoices(pool[0], pool).opts.length, 3);
    assert.equal(meaningChoices(pool[1], pool).opts.length, 3, 'nor beside the right answer');
  }
});

test('two sentences that sound the same are never offered together: both would be right', () => {
  const pool = [['他是我哥哥！', 'Dia kakakku!'], ['他是我哥哥。', 'Dia kakak laki-lakiku.'], ['他是我弟弟。', 'Dia adikku.'], ['你好！', 'Halo!'], ['谢谢！', 'Terima kasih!'], ['再见！', 'Sampai jumpa!']]
    .map(([zh, tr]) => ({ zh, tr, words: [] }));
  for (const s of pool.slice(0, 2)) for (let i = 0; i < 40; i++) assert.ok(!meaningChoices(s, pool).opts.includes(s === pool[0] ? pool[1].tr : pool[0].tr));
});

test('a story of several texts: every sentence knows its text, and in a dialogue its speaker and voice', () => {
  const p = READ.find((x) => x.id === 'b4-31');
  const list = storySentences(p);
  assert.equal(list.length, p.ps.flat().length);
  assert.deepEqual([...new Set(list.map((s) => s.text))], [0, 1, 2, 3]);
  assert.deepEqual([list[0].by, list[0].voice, list[1].by, list[1].voice], ['安妮', 'p', '美子', 'q']);
  assert.ok(list.filter((s) => s.text > 1).every((s) => !s.by && !s.voice));
});
