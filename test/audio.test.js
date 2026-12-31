import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { sylKeys, sandhi3, audioPlan, sentencePlan } from '../web/lib/audio.js';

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

test('two readings of the same hanzi each have their own file; a card with two readings is said with the first that has one', () => {
  const index = { w: { 地方: 'di4 fang5', 地方2: 'di4 fang1' }, s: ['shui2', 'shu2'] };
  assert.deepEqual(audioPlan('地方', 'dìfang', index), { word: '地方' });
  assert.deepEqual(audioPlan('地方', 'dìfāng', index), { word: '地方2' });
  assert.equal(audioPlan('地方', 'dìfáng', index), null);
  assert.deepEqual(audioPlan('谁', 'shéi/shuí', index), { syl: ['shui2'] });
  assert.deepEqual(audioPlan('熟', 'shú/shóu', index), { syl: ['shu2'] });
  assert.equal(audioPlan('谁', 'shéi/shuǐ', index), null);
});

test('no guessing: erhua with fewer syllables than hanzi, unknown syllables, or no pinyin give null', () => {
  assert.equal(audioPlan('鸟儿', 'niǎor', index), null);
  assert.deepEqual(audioPlan('哪儿', 'nǎr', index), { word: '哪儿' });
  assert.equal(audioPlan('你好', '', index), null);
  assert.equal(audioPlan('你好', 'nǐ', index), null);
});

test('words come as scripts/audio-pieces.json says: checked recordings and words put together from pieces, none of the wrong ones', () => {
  const { skip, whole, made } = JSON.parse(readFileSync(new URL('../scripts/audio-pieces.json', import.meta.url)));
  const heard = JSON.parse(readFileSync(new URL('../scripts/audio-heard.json', import.meta.url)));
  const said = (h, r) => [h, `${h}2`].some((n) => index.w[n] === r);
  for (const [h, r] of Object.entries(whole)) assert.ok(said(h, r), `${h} ${r}`);
  for (const [k, parts] of [...Object.entries(made), ...Object.entries(heard.made)]) {
    const [h, ...r] = k.split(' ');
    assert.ok(said(h, r.join(' ')), k);
    // Each part: [word it is cut from, from, to, gain, overlap with the part before, voice goes on?]
    for (const [i, [, from, to, gain, overlap]] of parts.entries()) assert.ok(from >= 0 && to - from > overlap && gain > 0 && (i ? overlap >= 0 : overlap === 0), k);
  }
  for (const h of Object.keys(skip)) assert.ok(!whole[h] && (!index.w[h] || made[`${h} ${index.w[h]}`]), `${h}: its recording says something else`);
  // 任何 was heard as "shénhé" in its own recording: such a word is in one list only, and never cut from its own recording.
  for (const [h, r] of Object.entries(heard.spoken)) assert.ok(said(h, r) && !heard.made[`${h} ${r}`], h);
  for (const [k, parts] of Object.entries(heard.made)) assert.ok(parts.every(([from]) => from !== k.split(' ')[0]), k);
  assert.ok(heard.made['任何 ren4 he2']);
  assert.deepEqual(audioPlan('你好', 'nǐ hǎo', index), { word: '你好' });
});

test('every file the index names exists, and every HSK card has a recording or a clear fallback', () => {
  for (const h of Object.keys(index.w)) assert.ok(existsSync(new URL(`../web/audio/w/${h}.mp3`, import.meta.url)), h);
  for (const k of index.s) assert.ok(existsSync(new URL(`../web/audio/s/${k}.mp3`, import.meta.url)), k);
  assert.equal(readdirSync(new URL('../web/audio/w/', import.meta.url)).length, Object.keys(index.w).length, 'no file is left over');
  assert.equal(readdirSync(new URL('../web/audio/s/', import.meta.url)).length, index.s.length, 'no file is left over');
  const cards = readdirSync(new URL('../web/decks/', import.meta.url), { recursive: true }).filter((f) => f.endsWith('.json') && !f.endsWith('index.json'))
    .flatMap((f) => JSON.parse(readFileSync(new URL(`../web/decks/${f}`, import.meta.url))).cards || []);
  const none = new Set(cards.filter((c) => !audioPlan(c.h, c.p, index)).map((c) => c.h));
  assert.ok(none.size <= 10, `left to the device voice: ${[...none].join(' ')}`);
});

test('readings that differ only by a neutral tone are one reading; other tones are not', async () => {
  const { sameReading } = await import('../web/lib/audio.js');
  assert.ok(sameReading(sylKeys('xuéshēng'), sylKeys('xuésheng')));
  assert.ok(!sameReading(sylKeys('zhī'), sylKeys('zhǐ')));
  assert.ok(!sameReading(sylKeys('hǎo'), sylKeys('hào')));
});

test('sentencePlan: words in order, pauses at punctuation, 3rd tone changed across words', () => {
  const index = { w: { 你好: 'ni3 hao3', 学生: 'xue2 sheng5' }, s: ['wo2', 'wo3', 'hen2', 'hen3', 'hao3', 'shi4', 'ni3', 'mai2', 'mai3', 'shu1'] };
  assert.deepEqual(sentencePlan([['我', 'Wǒ'], ['是', 'shì'], ['学生', 'xuésheng'], ['。', '.']], index),
    [{ syl: ['wo3'] }, { syl: ['shi4'] }, { word: '学生' }]);
  // 我很好: wǒ hěn hǎo is said wó hén hǎo
  assert.deepEqual(sentencePlan([['我', 'wǒ'], ['很', 'hěn'], ['好', 'hǎo']], index), [{ syl: ['wo2'] }, { syl: ['hen2'] }, { syl: ['hao3'] }]);
  // a word recording cannot be changed, so 你好 before a 3rd tone is said from syllables
  assert.equal(sentencePlan([['你好', 'nǐ hǎo'], ['我', 'wǒ']], { w: index.w, s: [...index.s, 'ni2', 'hao2'] })[0].syl.join(' '), 'ni2 hao2');
  // no change across punctuation
  assert.deepEqual(sentencePlan([['你好', 'nǐ hǎo'], ['，', ','], ['我', 'wǒ'], ['是', 'shì']], index),
    [{ word: '你好' }, { pause: 250 }, { syl: ['wo3'] }, { syl: ['shi4'] }]);
  // the toneless half of a repeated verb is said in full when it has no recording of its own
  assert.deepEqual(sentencePlan([['买', 'mǎi'], ['买', 'mai']], index), [{ syl: ['mai2'] }, { syl: ['mai3'] }]);
  assert.deepEqual(sentencePlan([['买', 'mǎi'], ['买', 'mai']], { w: {}, s: [...index.s, 'mai5'] }), [{ syl: ['mai3'] }, { syl: ['mai5'] }]);
});

test('nearly every sentence of the readings can be said from recordings', () => {
  const all = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url))).flatMap((r) => r.ps.flat()).map((s) => s[1]);
  const share = all.filter((s) => sentencePlan(s, index)).length / all.length;
  assert.ok(share > 0.96, `${(100 * share).toFixed(1)}%`); // the rest mostly has 哪儿, 这儿, 点儿, which were not recorded
});

test('sentencePlan: null when any word has no recording, or for digits and Latin letters', () => {
  const index = { w: {}, s: ['wo3', 'shi4', 'mai3'] };
  assert.equal(sentencePlan([['我', 'wǒ'], ['买', 'mǎi']], index), null); // needs wo2
  assert.equal(sentencePlan([['我', 'wǒ'], ['书', 'shū']], index), null);
  assert.equal(sentencePlan([['我', 'wǒ'], ['2024', '2024']], index), null);
  assert.equal(sentencePlan([['那儿', 'nàr']], index), null);
  assert.equal(sentencePlan([], index), null);
  assert.equal(sentencePlan([['我', 'wǒ']], null), null);
});
