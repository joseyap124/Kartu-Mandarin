import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retone, pairOf, pairItems, pairChoices, sandhiItem, sandhiItems, sandhiRound, shuffled } from '../web/lib/nada.js';

const seq = (xs) => { let i = 0; return () => xs[i++ % xs.length]; };

test('retone changes one syllable and keeps the rest as written', () => {
  assert.equal(retone('nǐ hǎo', 0, 2), 'ní hǎo');
  assert.equal(retone('bú kèqi', 0, 4), 'bù kèqi');
  assert.equal(retone('duìbuqǐ', 1, 4), 'duìbùqǐ');
  assert.equal(retone('yìdiǎnr', 1, 2), 'yìdiánr');
  assert.equal(retone('lǚxíng', 0, 2), 'lǘxíng');
});

test('a tone pair needs two hanzi and two syllables', () => {
  assert.equal(pairOf({ h: '学校', p: 'xuéxiào' }), '24');
  assert.equal(pairOf({ h: '谢谢', p: 'xièxie' }), '45');
  assert.equal(pairOf({ h: '一点儿', p: 'yìdiǎnr' }), null);
  assert.equal(pairOf({ h: '电脑', p: 'diàn nǎo diàn' }), null);
  assert.equal(pairOf({ h: 'T恤', p: 'T xù' }), null);
  assert.equal(pairItems([{ h: '学校', p: 'xuéxiào' }, { h: '学校', p: 'xuéxiào' }, { h: '我', p: 'wǒ' }]).length, 1);
});

test('pair choices: the answer and three pairs that share a tone, never 2+3 beside 3+3', () => {
  for (const pair of ['11', '24', '33', '23', '45', '15']) {
    for (let r = 0; r < 20; r++) {
      const { opts, a } = pairChoices(pair);
      assert.equal(opts.length, 4);
      assert.equal(opts[a], pair);
      assert.equal(new Set(opts).size, 4);
      for (const o of opts) if (o !== pair) assert.ok(o[0] === pair[0] || o[1] === pair[1], `${o} near ${pair}`);
      if (pair === '33') assert.ok(!opts.includes('23'));
      if (pair === '23') assert.ok(!opts.includes('33'));
    }
  }
});

test('3 + 3: the first is said as a 2nd tone; a run of three is left out', () => {
  const q = sandhiItem({ h: '你好', p: 'nǐ hǎo' });
  assert.equal(q.kind, 't3');
  assert.equal(q.opts[q.a], 'ní hǎo');
  assert.ok(q.opts.includes('nǐ hǎo'));
  assert.equal(sandhiItem({ h: '洗手间', p: 'xǐshǒujiān' }).opts[0], 'xíshǒujiān');
  assert.equal(sandhiItem({ h: '展览馆', p: 'zhǎnlǎnguǎn' }), null);
  assert.equal(sandhiItem({ h: '学校', p: 'xuéxiào' }), null);
});

test('不 and 一: the reading of the set is the answer when it follows the rule', () => {
  const bu = sandhiItem({ h: '不客气', p: 'bú kèqi' });
  assert.equal(bu.kind, 'bu');
  assert.deepEqual([...bu.opts].sort(), ['bú kèqi', 'bù kèqi'].sort());
  assert.equal(bu.opts[bu.a], 'bú kèqi');
  assert.equal(sandhiItem({ h: '不同', p: 'bù tóng' }).opts[sandhiItem({ h: '不同', p: 'bù tóng' }).a], 'bù tóng');
  const light = sandhiItem({ h: '对不起', p: 'duìbuqǐ' });
  assert.equal(light.opts.length, 3);
  assert.equal(light.opts[light.a], 'duìbuqǐ');
  const yi = sandhiItem({ h: '一起', p: 'yìqǐ' });
  assert.deepEqual([...yi.opts].sort(), ['yìqǐ', 'yíqǐ', 'yīqǐ'].sort());
  assert.equal(yi.opts[yi.a], 'yìqǐ');
  assert.equal(sandhiItem({ h: '一样', p: 'yíyàng' }).why.includes('nada 4'), true);
  assert.equal(sandhiItem({ h: '统一', p: 'tǒngyī' }).opts[sandhiItem({ h: '统一', p: 'tǒngyī' }).a], 'tǒngyī');
  // Exceptions to the rule are not drilled.
  assert.equal(sandhiItem({ h: '一流', p: 'yīliú' }), null);
  assert.equal(sandhiItem({ h: '一一', p: 'yīyī' }), null);
  // Erhua: more hanzi than syllables.
  assert.equal(sandhiItem({ h: '一点儿', p: 'yìdiǎnr' }), null);
});

test('a sandhi round mixes the kinds and shuffling keeps the answer', () => {
  const items = sandhiItems([
    { h: '你好', p: 'nǐ hǎo' }, { h: '可以', p: 'kěyǐ' }, { h: '水果', p: 'shuǐguǒ' },
    { h: '不是', p: 'bú shì' }, { h: '不对', p: 'bú duì' }, { h: '一起', p: 'yìqǐ' }, { h: '你好', p: 'nǐ hǎo' },
  ]);
  assert.equal(items.length, 6);
  const round = sandhiRound(items, 3, seq([0.1, 0.5, 0.9]));
  assert.deepEqual(new Set(round.map((q) => q.kind)), new Set(['t3', 'bu', 'yi']));
  for (const q of items) {
    const s = shuffled(q, seq([0.7, 0.2]));
    assert.equal(s.opts[s.a], q.opts[q.a]);
  }
});
