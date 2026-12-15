import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CL_INFO, measureItems, measureQuestion, wrongFor, yiWith } from '../web/lib/measure.js';

const DATA = JSON.parse(readFileSync(new URL('../web/measure.json', import.meta.url), 'utf8'));

test('measure.json: every noun has known measure words with pinyin, and each level has some', () => {
  assert.ok(DATA.nouns.length > 400);
  for (const [h, p, lv, cls] of DATA.nouns) {
    assert.ok(/^\p{Script=Han}+$/u.test(h) && p && lv >= 1 && lv <= 6, h);
    assert.ok(cls.length && cls.every((c) => CL_INFO[c] && DATA.py[c]), h);
  }
  for (let lv = 1; lv <= 6; lv++) assert.ok(DATA.nouns.some((n) => n[2] === lv), `HSK ${lv}`);
  const row = (h) => DATA.nouns.find((n) => n[0] === h);
  assert.equal(row('书')[3][0], '本');
  assert.equal(row('车')[3][0], '辆');
  assert.equal(row('裤子')[3][0], '条');
});

test('the answer is the usual measure word; no wrong choice is one CC-CEDICT pairs with it', () => {
  for (const item of measureItems(DATA, 6)) {
    for (let r = 0; r < 3; r++) {
      const q = measureQuestion(item, DATA);
      assert.equal(q.cl, item.cls[0]);
      assert.equal(q.opts.length, 4);
      assert.equal(new Set(q.opts).size, 4);
      assert.equal(q.opts[q.a], q.cl);
      for (const o of q.opts) {
        if (o === q.cl) continue;
        assert.ok(!item.cls.includes(o), `${item.h}: ${o} is right`);
        for (const c of item.cls) assert.ok(!(DATA.co[c] || []).includes(o), `${item.h}: ${o} goes with ${c}`);
      }
    }
  }
});

test('wrong choices: containers never stand in for each other, 个 is never asked, close family is left out', () => {
  const tea = { h: '茶', cls: ['杯'] };
  for (const c of ['杯', '瓶', '碗', '盘', '个']) assert.ok(!wrongFor(tea, DATA).includes(c), c);
  const items = measureItems(DATA, 6);
  assert.ok(!items.some((x) => x.h === '弟弟' || x.h === '妈妈'));
  assert.ok(!Object.keys(CL_INFO).includes('个'));
});

test('一 before the measure word: yí before a 4th tone, otherwise yì; 个 is listed as also right', () => {
  assert.equal(yiWith('wèi'), 'yí');
  assert.equal(yiWith('běn'), 'yì');
  assert.equal(yiWith('zhāng'), 'yì');
  assert.equal(yiWith('tiáo'), 'yì');
  const data = { nouns: [['老师', 'lǎoshī', 1, ['位'], 1]], py: DATA.py, co: {} };
  const q = measureQuestion(measureItems(data, 1)[0], data);
  assert.deepEqual(q.also, ['个']);
});
