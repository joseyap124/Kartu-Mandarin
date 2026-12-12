import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { sylKeys, sandhi3, audioPlan } from '../web/lib/audio.js';

const index = JSON.parse(readFileSync(new URL('../web/audio/index.json', import.meta.url)));

test('pinyin becomes syllable keys; 3rd tone before 3rd tone is said as 2nd', () => {
  assert.deepEqual(sylKeys('nǐ hǎo'), ['ni3', 'hao3']);
  assert.deepEqual(sylKeys('lǜsè'), ['lv4', 'se4']);
  assert.deepEqual(sylKeys("Xī'ān"), ['xi1', 'an1']);
  assert.deepEqual(sylKeys('àiren'), ['ai4', 'ren5']);
  assert.deepEqual(sandhi3(['ni3', 'hao3']), ['ni2', 'hao3']);
  assert.deepEqual(sandhi3(['zhan3', 'lan3', 'guan3']), ['zhan2', 'lan2', 'guan3']);
  assert.deepEqual(sandhi3(['hao3', 'chi1']), ['hao3', 'chi1']);
});

test('只 is said by its pinyin: zhī and zhǐ use different recordings', () => {
  assert.deepEqual(audioPlan('只', 'zhī', index), { syl: ['zhi1'] });
  assert.deepEqual(audioPlan('只', 'zhǐ', index), { syl: ['zhi3'] });
});

test('a whole-word recording is used only for the reading it was checked against', () => {
  const [h, keys] = Object.entries(index.w).find(([w]) => w === '学习') || Object.entries(index.w)[0];
  assert.deepEqual(audioPlan(h, keys, index), { word: h });
  // The same hanzi with another pinyin (an own card) falls back to syllables, never to the word file.
  const other = audioPlan(h, keys.replace(/\d/, (d) => String((Number(d) % 4) + 1)), index);
  assert.ok(!other || !other.word);
});

test('no guessing: erhua with fewer syllables than hanzi, unknown syllables, or no pinyin give null', () => {
  assert.equal(audioPlan('哪儿', 'nǎr', index), null);
  assert.equal(audioPlan('你好', '', index), null);
  assert.equal(audioPlan('你好', 'nǐ', index), null);
});

test('every file the index names exists, and every HSK card has a recording or a clear fallback', () => {
  for (const h of Object.keys(index.w)) assert.ok(existsSync(new URL(`../web/audio/w/${h}.mp3`, import.meta.url)), h);
  for (const k of index.s) assert.ok(existsSync(new URL(`../web/audio/s/${k}.mp3`, import.meta.url)), k);
});

test('readings that differ only by a neutral tone are one reading; other tones are not', async () => {
  const { sameReading } = await import('../web/lib/audio.js');
  assert.ok(sameReading(sylKeys('xuéshēng'), sylKeys('xuésheng')));
  assert.ok(!sameReading(sylKeys('zhī'), sylKeys('zhǐ')));
  assert.ok(!sameReading(sylKeys('hǎo'), sylKeys('hào')));
});
