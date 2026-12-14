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
