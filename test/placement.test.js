import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLevelQuiz, afterLevel, levelPool, PER_LEVEL } from '../web/lib/placement.js';

const dict = JSON.parse(readFileSync(new URL('../web/dict.json', import.meta.url), 'utf8'));
const words = Object.entries(dict).flatMap(([h, list]) => list.map(([p, m, deck]) => ({ h, p, m, deck })));

test('placement: every level gives five questions with four different meanings, one right', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let lv = 1; lv <= 6; lv++) {
    assert.ok(levelPool(words, lv).length >= 150, `HSK ${lv} pool`);
    for (let round = 0; round < 20; round++) {
      const quiz = buildLevelQuiz(words, lv, PER_LEVEL, rng);
      assert.equal(quiz.length, PER_LEVEL);
      assert.equal(new Set(quiz.map((q) => q.h)).size, PER_LEVEL, 'no word twice');
      for (const q of quiz) {
        assert.equal(q.opts.length, 4);
        assert.equal(new Set(q.opts).size, 4, `${q.h}: ${q.opts}`);
        assert.equal(q.opts.filter((o) => o === q.answer).length, 1);
        const mine = new Set(q.answer.toLowerCase().split(/\s*,\s*/));
        q.opts.filter((o) => o !== q.answer).forEach((o) => assert.ok(!o.toLowerCase().split(/\s*,\s*/).some((x) => mine.has(x)), `${q.h}: ${o} vs ${q.answer}`));
      }
    }
  }
});

test('placement: go on at 4 of 5, suggest the first level not passed', () => {
  assert.deepEqual(afterLevel(1, 5), { next: 2 });
  assert.deepEqual(afterLevel(1, 4), { next: 2 });
  assert.deepEqual(afterLevel(1, 3), { result: 1 });
  assert.deepEqual(afterLevel(4, 2), { result: 4 });
  assert.deepEqual(afterLevel(6, 5), { result: 6 });
  assert.deepEqual(afterLevel(6, 1), { result: 6 });
});
