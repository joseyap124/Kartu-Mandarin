// Which words on the screen are being said (lib/follow.js), and what Hong Hong says to a run of right answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bare, placesOf, wordsAt } from '../web/lib/follow.js';
import { praise } from '../web/lib/hong.js';

test('a sentence is found among the words on the screen, with whole words at both ends', () => {
  const page = ['我', '是', '学生', '。', '你', '也', '是', '学生', '吗'];
  assert.deepEqual(placesOf(page, '我是学生。'), [[0, [[0, 1], [1, 2], [2, 4]]]], 'punctuation does not count');
  assert.deepEqual(placesOf(page, '是学生').map(([first]) => first), [1, 6], 'every place where it stands');
  assert.deepEqual(placesOf(page, '学生吗？'), [[7, [[0, 2], [2, 3]]]]);
  assert.deepEqual(placesOf(page, '生。你也'), [], 'not from the middle of a word');
  assert.deepEqual(placesOf(page, '你也是学'), [], 'nor to the middle of one');
  assert.deepEqual(placesOf(page, '他'), []); assert.deepEqual(placesOf([], '我'), []); assert.deepEqual(placesOf(page, '。'), []);
  assert.deepEqual(placesOf(['HSK', '3', '级'], 'HSK3级'), [[0, [[0, 3], [3, 4], [4, 5]]]]);
  assert.equal(bare('“你好！” Ani 3'), '你好Ani3');
});

test('the words at the characters the voice is at', () => {
  const said = '你好，我叫安妮。';
  const [[, spans]] = placesOf(['你好', '我', '叫', '安妮'], said);
  const at = (from, to) => wordsAt(spans, said, from, to);
  assert.deepEqual([at(0, 2), at(3, 4), at(4, 5), at(5, 7)], [[0], [1], [2], [3]]);
  assert.deepEqual(at(0, 1), [0], 'a voice that goes character by character'); assert.deepEqual(at(6, 7), [3]);
  assert.deepEqual(at(3, 7), [1, 2, 3], 'or over several words at once');
  assert.deepEqual(at(3, 3), [1], 'a place without a length is one character');
  assert.deepEqual(at(8, 9), [], 'after the end there is nothing');
});

test('Hong Hong has a word for three, five and ten right answers in a row, then for every five', () => {
  const runs = Array.from({ length: 31 }, (_, n) => n).filter((n) => praise(n));
  assert.deepEqual(runs, [3, 5, 10, 15, 20, 25, 30]);
  for (const n of runs) { assert.match(praise(n).zh, /^\p{Script=Han}{2,4}！$/u); assert.match(praise(n).py, /^[a-zāáǎàōóǒòēéěèīíǐìūúǔù ]+$/); }
});
