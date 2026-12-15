import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markAnswer, isHard, hardCards } from '../web/lib/hard.js';

const run = (answers, c = {}) => answers.reduce((card, ok) => ({ ...card, ...markAnswer(card, ok) }), c);

test('a word joins the list on its second wrong answer', () => {
  assert.equal(isHard(run([false])), false);
  assert.equal(isHard(run([false, true, false])), true);
});

test('three right answers in a row take it off; a wrong one in between starts the count again', () => {
  assert.equal(isHard(run([false, false, true, true])), true);
  assert.deepEqual(run([false, false, true, true, true]), { miss: 0, okrun: 0 });
  assert.equal(isHard(run([false, false, true, true, false, true, true])), true);
});

test('right answers on a word never missed change nothing', () => {
  assert.deepEqual(run([true, true]), { miss: 0, okrun: 0 });
});

test('hardCards: most missed first, one per word', () => {
  const cs = [{ h: '再', p: 'zài', miss: 2 }, { h: '在', p: 'zài', miss: 5 }, { h: '再', p: 'zài', miss: 3 }, { h: '好', p: 'hǎo', miss: 1 }];
  assert.deepEqual(hardCards(cs).map((c) => [c.h, c.miss]), [['在', 5], ['再', 3]]);
});
