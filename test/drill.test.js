import test from 'node:test';
import assert from 'node:assert/strict';
import { toneTargets, gradeTones, listenChoices, soundKey, writableChars } from '../web/lib/drill.js';

test('tone targets: letters without marks and the written tone', () => {
  const t = toneTargets('lǜsè', '绿色');
  assert.deepEqual(t.map((x) => [x.plain, x.tone, x.char]), [['lü', 4, '绿'], ['se', 4, '色']]);
  assert.deepEqual(toneTargets('bàba', '爸爸').map((x) => x.tone), [4, 5]);
  assert.deepEqual(toneTargets('shéi/shuí', '谁').map((x) => x.plain), ['shei']);
});

test('tone targets: spoken changes are accepted too', () => {
  const nh = toneTargets('nǐ hǎo', '你好');
  assert.deepEqual(nh[0].accept, [2, 3]);
  assert.deepEqual(nh[1].accept, [3]);
  assert.deepEqual(toneTargets('bú kèqi', '不客气')[0].accept, [2, 4]);
  assert.deepEqual(toneTargets('yíxià', '一下')[0].accept, [1, 2, 4]);
  // Only 不 and 一 change: 步 bù and 以 yǐ keep their own tone.
  assert.deepEqual(toneTargets('bù', '步')[0].accept, [4]);
  assert.deepEqual(toneTargets('yǐhòu', '以后')[0].accept, [3]);
});

test('tone targets: erhua 儿 belongs to the syllable before it', () => {
  const t = toneTargets('yìdiǎnr', '一点儿');
  assert.equal(t.length, 2);
  assert.deepEqual(t.map((x) => x.char), ['一', '点']);
});

test('grading tones', () => {
  const t = toneTargets('nǐ hǎo', '你好');
  assert.deepEqual(gradeTones(t, [2, 3]), [true, true]);
  assert.deepEqual(gradeTones(t, [3, 2]), [true, false]);
});

test('listening choices never sound alike', () => {
  const cards = [
    { id: '1', h: '他', p: 'tā' }, { id: '2', h: '她', p: 'tā' }, { id: '3', h: '它', p: 'tā' },
    { id: '4', h: '大', p: 'dà' }, { id: '5', h: '茶', p: 'chá' }, { id: '6', h: '八', p: 'bā' },
  ];
  for (let k = 0; k < 30; k++) {
    const o = listenChoices(cards[0], cards);
    assert.equal(o.length, 4);
    assert.ok(o.includes(cards[0]));
    assert.equal(new Set(o.map((x) => soundKey(x.p))).size, 4);
  }
  assert.equal(listenChoices(cards[0], cards.slice(0, 3)).length, 1);
});

test('writable hanzi skip punctuation and latin', () => {
  assert.deepEqual(writableChars('卡拉OK，好'), ['卡', '拉', '好']);
});

test('every hanzi in web/decks has bundled stroke data', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = new URL('../web/', import.meta.url).pathname;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const missing = new Set();
  for (const f of walk(path.join(root, 'decks')).filter((f) => f.endsWith('.json'))) {
    for (const c of JSON.parse(fs.readFileSync(f, 'utf8')).cards || []) {
      for (const ch of writableChars(c.h)) if (!fs.existsSync(path.join(root, 'hanzi', `${ch.codePointAt(0).toString(16)}.json`))) missing.add(ch);
    }
  }
  assert.deepEqual([...missing], [], 'run: node scripts/hanzi-data.js');
});
