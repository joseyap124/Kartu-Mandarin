import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildLevelQuiz, afterLevel, levelStep, levelPool, EXTRA_LEVEL } from '../web/lib/placement.js';

const dict = JSON.parse(readFileSync(new URL('../web/dict.json', import.meta.url), 'utf8'));
const words = Object.entries(dict).flatMap(([h, list]) => list.map(([p, m, deck]) => ({ h, p, m, deck })));

test('placement: every level gives twelve questions with four different meanings, one right', () => {
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let lv = 1; lv <= 6; lv++) {
    assert.ok(levelPool(words, lv).length >= 150, `HSK ${lv} pool`);
    for (let round = 0; round < 20; round++) {
      const quiz = buildLevelQuiz(words, lv, EXTRA_LEVEL, rng);
      assert.equal(quiz.length, EXTRA_LEVEL);
      assert.equal(new Set(quiz.map((q) => q.h)).size, EXTRA_LEVEL, 'no word twice');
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

test('placement: no option stands out by its length', () => {
  let odd = 0; let n = 0;
  for (let lv = 1; lv <= 6; lv++) for (let r = 0; r < 30; r++) for (const q of buildLevelQuiz(words, lv)) {
    n++;
    const L = q.opts.map((o) => o.length);
    if (L.some((x, k) => { const o = L.filter((_, j) => j !== k); return x > 1.5 * Math.max(...o) && x - Math.max(...o) > 6; })) odd++;
  }
  assert.ok(odd / n < 0.02, `${odd} of ${n}`);
});

test('placement: 7 of 8 passes, 4 or fewer fails, 5-6 asks four more and 9 of 12 passes', () => {
  assert.equal(levelStep(1, 1), 'more');
  assert.equal(levelStep(7, 7), 'pass', 'sure before the eighth');
  assert.equal(levelStep(0, 4), 'fail', 'cannot reach 5 of 8');
  assert.equal(levelStep(1, 4), 'more');
  assert.equal(levelStep(7, 8), 'pass');
  assert.equal(levelStep(4, 8), 'fail');
  assert.equal(levelStep(5, 8), 'more');
  assert.equal(levelStep(6, 8), 'more');
  assert.equal(levelStep(9, 10), 'pass', 'sure before the last');
  assert.equal(levelStep(5, 10), 'fail', 'cannot reach 9 of 12');
  assert.equal(levelStep(8, 11), 'more');
  assert.equal(levelStep(8, 12), 'fail');
  assert.equal(levelStep(9, 12), 'pass');
});

test('placement: the suggestion is the first level not passed', () => {
  assert.deepEqual(afterLevel(1, true), { next: 2 });
  assert.deepEqual(afterLevel(1, false), { result: 1 });
  assert.deepEqual(afterLevel(4, false), { result: 4 });
  assert.deepEqual(afterLevel(6, true), { result: 6 });
});

test('placement: each level mixes word meaning, listening and word order, with sentences of the level', async () => {
  const { buildLevelMix, levelPool: pool, TYPES } = await import('../web/lib/placement.js');
  const { sentencesOf, chunksOf, orderOk } = await import('../web/lib/sentence.js');
  const readings = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url), 'utf8'));
  for (let lv = 1; lv <= 6; lv++) {
    const mine = new Set(pool(words, lv).map((w) => w.h));
    for (let r = 0; r < 10; r++) {
      const qs = buildLevelMix(words, sentencesOf(readings, lv), lv);
      assert.deepEqual(qs.map((q) => q.type), TYPES, `HSK ${lv}`);
      assert.equal(new Set(qs.filter((q) => q.zh).map((q) => q.zh)).size, 8, 'no sentence twice');
      for (const q of qs.filter((x) => x.zh)) assert.ok(q.words.some(([w]) => mine.has(w)), `${q.zh} uses a word of HSK ${lv}`);
      for (const q of qs.filter((x) => x.type === 'dengar')) { assert.equal(new Set(q.opts).size, 4); assert.ok(q.opts.includes(q.answer)); }
      for (const q of qs.filter((x) => x.type === 'susun')) {
        const n = chunksOf(q.words).length;
        assert.ok(n >= 4 && n <= 8, q.zh);
        assert.ok(orderOk(chunksOf(q.words).map((c) => c.w), q.words));
      }
    }
  }
  // Without sentences (readings not loaded) every question is a word.
  assert.ok(buildLevelMix(words, [], 2).every((q) => q.type === 'arti'));
});
