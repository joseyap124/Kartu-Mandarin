import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sentencesOf, tilesFor, orderOk, sentencePinyin, dictationScore, pinyinSentenceOk } from '../web/lib/sentence.js';

const READ = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url)));
const words = [['我', 'Wǒ'], ['叫', 'jiào'], ['小明', 'Xiǎo Míng'], ['，', ','], ['我', 'wǒ'], ['是', 'shì'], ['中学生', 'zhōngxuéshēng'], ['。', '.']];

test('every level has enough sentences for a round', () => {
  for (let lv = 1; lv <= 6; lv++) assert.ok(sentencesOf(READ, lv).length >= 15, `HSK ${lv}`);
});

test('tiles leave out punctuation and are shuffled', () => {
  const t = tilesFor(words, () => 0.1);
  assert.equal(t.length, 6);
  assert.notEqual(t.map((x) => x.w).join(''), '我叫小明我是中学生');
  assert.deepEqual(t.map((x) => x.w).sort(), ['中学生', '小明', '我', '我', '是', '叫'].sort());
});

test('order is checked as text, so equal words may swap', () => {
  assert.ok(orderOk(['我', '叫', '小明', '我', '是', '中学生'], words));
  assert.ok(!orderOk(['叫', '我', '小明', '我', '是', '中学生'], words));
});

test('pinyin dictation ignores punctuation and capitals, checks tones when asked', () => {
  assert.equal(sentencePinyin(words), 'Wǒ jiào Xiǎo Míng wǒ shì zhōngxuéshēng');
  assert.ok(pinyinSentenceOk('wo3 jiao4 xiao3ming2, wo3 shi4 zhong1xue2sheng1.', words, true));
  assert.ok(pinyinSentenceOk('wo jiao xiao ming wo shi zhong xue sheng', words, false));
  assert.ok(!pinyinSentenceOk('wo jiao xiao ming wo shi zhong xue sheng', words, true));
  assert.ok(!pinyinSentenceOk('wo3 jiao4 xiao3ming2', words, false));
});

test('hanzi dictation counts the characters in the right order', () => {
  assert.deepEqual(dictationScore('我叫小明，我是中学生。', '我叫小明，我是中学生。'), { ok: true, right: 9, total: 9 });
  assert.deepEqual(dictationScore('我叫小名我是学生', '我叫小明，我是中学生。'), { ok: false, right: 7, total: 9 });
  assert.equal(dictationScore('', '我是').right, 0);
});
