import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildExam, grade, levelWords, EXAM_SIZE } from '../web/lib/exam.js';

const dict = JSON.parse(readFileSync(new URL('../web/dict.json', import.meta.url)));
const WORDS = Object.entries(dict).flatMap(([h, list]) => list.map(([p, m, deck]) => ({ h, p, m, deck })));
let seed = 7;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

test('every HSK level gives a full exam with one right answer per question', () => {
  for (let lv = 1; lv <= 6; lv++) {
    const level = new Set(levelWords(WORDS, lv).map((w) => w.h));
    const qs = buildExam(WORDS, lv, rand);
    assert.equal(qs.length, EXAM_SIZE, `HSK ${lv}`);
    assert.equal(new Set(qs.map((q) => q.w.h)).size, EXAM_SIZE, 'no word asked twice');
    for (const q of qs) {
      assert.equal(q.opts.length, 4);
      assert.equal(q.opts[q.answer], q.w);
      assert.ok(q.opts.every((o) => level.has(o.h)), 'choices come from the same level');
      const shown = q.opts.map((o) => (q.type === 'hm' ? o.m : q.type === 'hp' ? o.p.normalize('NFD').replace(/[̀-ͯ\s]/g, '') : o.h));
      assert.equal(new Set(shown).size, 4, `${q.type} ${q.w.h}: two choices look the same`);
    }
  }
});

test('grade: 60% passes', () => {
  const qs = Array.from({ length: 10 }, () => ({ answer: 0 }));
  assert.deepEqual(grade(qs, [0, 0, 0, 0, 0, 0, 1, 1, 1, 1]), { right: 6, total: 10, pct: 60, pass: true });
  assert.equal(grade(qs, [0, 0, 0, 0, 0, 1]).pass, false);
});
