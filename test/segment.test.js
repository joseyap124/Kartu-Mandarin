import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { segment } from '../web/lib/segment.js';
import { dictText, buildDict } from '../scripts/dict.js';

const words = new Set(['我们', '我', '们', '学习', '中文', '学', '中国', '国人']);
const has = (w) => words.has(w);

test('segment: longest match first, punctuation kept', () => {
  assert.deepEqual(segment('我们学习中文。', has), [
    { text: '我们', word: true }, { text: '学习', word: true }, { text: '中文', word: true }, { text: '。', word: false },
  ]);
});

test('segment: unknown hanzi stay single and untappable', () => {
  assert.deepEqual(segment('我去杭州', has).map((x) => [x.text, x.word]), [['我', true], ['去', false], ['杭', false], ['州', false]]);
});

test('segment: quotes and Latin pass through', () => {
  assert.equal(segment('“我”AB我们', has).map((x) => x.text).join('|'), '“|我|”AB|我们');
});

test('dict.json is up to date with web/decks (run npm run dict)', () => {
  assert.equal(fs.readFileSync(new URL('../web/dict.json', import.meta.url), 'utf8'), dictText());
});

test('every example sentence splits mostly into dictionary words', () => {
  const dict = buildDict();
  const has2 = (w) => Object.hasOwn(dict, w);
  let han = 0; let covered = 0;
  for (const f of fs.readdirSync(new URL('../web/decks/hsk/', import.meta.url))) {
    if (!f.endsWith('.json')) continue;
    for (const c of JSON.parse(fs.readFileSync(new URL(`../web/decks/hsk/${f}`, import.meta.url), 'utf8')).cards) {
      if (!c.ex) continue;
      const hzPart = c.ex.match(/^([\p{Script=Han}\p{P}\s]+?)\s+/u)?.[1] || '';
      for (const x of segment(hzPart, has2)) {
        const n = [...x.text].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
        han += n; if (x.word) covered += n;
      }
    }
  }
  console.log(`hanzi in examples covered by dictionary: ${(covered / han * 100).toFixed(1)}%`);
  assert.ok(covered / han > 0.9);
});
