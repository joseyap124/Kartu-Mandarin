import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cleanShared, shareKind } from '../web/lib/share.js';
import { toSimplified } from '../web/lib/trad.js';

test('shared text loses links; a browser share uses the page title as the text', () => {
  assert.deepEqual(cleanShared('今天天气很好。\nhttps://example.com/a?b=1'), { text: '今天天气很好。', title: '' });
  assert.deepEqual(cleanShared('https://example.com/news/1', '中国的春节'), { text: '中国的春节', title: '' });
  assert.deepEqual(cleanShared('春节到了，大家都回家。', '春节'), { text: '春节到了，大家都回家。', title: '' }, 'subject is the start of the text');
  assert.deepEqual(cleanShared('大家都回家。', '春节'), { text: '大家都回家。', title: '春节' });
  assert.deepEqual(cleanShared('hello', 'world'), { text: 'hello', title: '' });
  assert.equal(cleanShared('一\n\n\n\n二').text, '一\n\n二');
});

test('a word goes to Cari Kata, longer text to a new reading, text without hanzi nowhere', () => {
  assert.equal(shareKind('学习'), 'word');
  assert.equal(shareKind(' 一点儿 '), 'word');
  assert.equal(shareKind('学习。'), 'read');
  assert.equal(shareKind('我们 学习'), 'read');
  assert.equal(shareKind('今天天气很好我们去公园'), 'read', 'more than 8 hanzi');
  assert.equal(shareKind('hello'), 'none');
  assert.equal(shareKind(''), 'none');
});

test('traditional text is made simplified, keeping hanzi that are simplified too', () => {
  const data = JSON.parse(readFileSync(new URL('../web/trad.json', import.meta.url), 'utf8'));
  const dict = JSON.parse(readFileSync(new URL('../web/dict.json', import.meta.url), 'utf8'));
  const chars = new Set(Object.keys(dict).join(''));
  const keep = (ch) => chars.has(ch);
  assert.equal(toSimplified(data, '他很著名，頭髮很長，我們學習中文。', keep), '他很著名，头发很长，我们学习中文。');
  assert.equal(toSimplified(data, '他很著名'), '他很着名', 'without keep: why keep is needed');
  assert.equal(toSimplified(data, '颱風、臺灣、幹活', keep), '台风、台湾、干活', 'forms of hanzi with several traditional forms');
  const simp = '这是我们的老师，她很著名。';
  assert.equal(toSimplified(data, simp, keep), simp, 'simplified text is left alone');
});
