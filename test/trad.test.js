import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tradOf, toSimplified } from '../web/lib/trad.js';
import { tonePieces } from '../web/lib/pinyin.js';

const DATA = JSON.parse(readFileSync(new URL('../web/trad.json', import.meta.url), 'utf8'));

test('words of the word list are looked up whole', () => {
  assert.equal(tradOf(DATA, '书', 'shū', true), '書');
  assert.equal(tradOf(DATA, '头发', 'tóufa', true), '頭髮');
  assert.equal(tradOf(DATA, '发', 'fā', true), '發');
  assert.equal(tradOf(DATA, '后来', 'hòulái', true), '後來');
  assert.equal(tradOf(DATA, '干净', 'gānjìng', true), '乾淨');
  assert.equal(tradOf(DATA, '电脑', 'diànnǎo', true), '電腦');
});

test('changed tones, erhua, two readings, proper nouns and Taiwan forms are matched', () => {
  assert.equal(tradOf(DATA, '一样', 'yíyàng', true), '一樣', 'yíyàng against yi1 yang4');
  assert.equal(tradOf(DATA, '一点儿', 'yìdiǎnr', true), '一點兒', 'erhua written apart in CC-CEDICT');
  assert.equal(tradOf(DATA, '谁', 'shéi/shuí', true), '誰');
  assert.equal(tradOf(DATA, '岁', 'suì', true), '歲', 'not the variant 嵗');
  assert.equal(tradOf(DATA, '当', 'dāng', true), '當', 'not the sound word 噹');
  assert.equal(tradOf(DATA, '那里', 'nàlǐ', true), '那裡', 'Taiwan 裡, not 裏');
  assert.equal(tradOf(DATA, '中国', 'Zhōngguó', true), '中國', 'a proper noun with no common entry');
});

test('a reading with several forms takes the one of the meaning on its card', () => {
  assert.equal(tradOf(DATA, '干', 'gàn', true), '幹');
  assert.equal(tradOf(DATA, '干', 'gān', true), '乾', '"kering", not 干 "concern"');
  assert.equal(tradOf(DATA, '后', 'hòu', true), '後', '"belakang", not 后 "empress"');
  assert.equal(tradOf(DATA, '里', 'lǐ', true), '裡');
  assert.equal(tradOf(DATA, '药', 'yào', true), '藥');
  assert.equal(tradOf(DATA, '只', 'zhī', true), '隻');
  assert.equal(tradOf(DATA, '只', 'zhǐ', true), '');
});

test('nothing is shown when the form is the same or the card has both meanings', () => {
  assert.equal(tradOf(DATA, '你好', 'nǐ hǎo', true), '');
  assert.equal(tradOf(DATA, '面', 'miàn', true), '', '面 "muka" or 麵 "mi"');
  assert.equal(tradOf(DATA, '松', 'sōng', true), '', '松 "pinus" or 鬆 "longgar"');
});

test('own words are converted hanzi by hanzi only when every hanzi is certain', () => {
  assert.equal(tradOf(DATA, '车床', 'chēchuáng'), '車床');
  assert.equal(tradOf(DATA, '发动机', 'fādòngjī'), DATA.w['发动机'] || '', 'in the list or left alone: 发 has two forms');
  assert.equal(tradOf(DATA, '面粉厂', 'miànfěnchǎng'), '', '面 is 面 or 麵');
  assert.equal(tradOf(null, '书', 'shū'), '');
});

test('a search in traditional hanzi is turned simplified', () => {
  assert.equal(toSimplified(DATA, '學習'), '学习');
  assert.equal(toSimplified(DATA, '頭髮 乾淨 電腦'), '头发 干净 电脑');
  assert.equal(toSimplified(DATA, 'xuexi 学习'), 'xuexi 学习');
});

test('trad.json: every word entry differs from the simplified and keeps its length', () => {
  for (const [s, v] of Object.entries(DATA.w)) {
    for (const t of typeof v === 'string' ? [v] : Object.values(v)) assert.equal([...t].length, [...s].length, s);
    if (typeof v === 'string') assert.notEqual(v, s);
  }
  assert.ok(Object.keys(DATA.w).length > 2000);
});

test('traditional erhua 兒 takes the tone of the syllable before it, like 儿', () => {
  assert.deepEqual(tonePieces('一點兒', 'hanzi', 'yìdiǎnr').map((x) => x.tone), [4, 3, 3]);
});
