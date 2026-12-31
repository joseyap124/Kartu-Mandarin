import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMock, gradeMock, isRight, FORMAT, LISTEN_MAX } from '../web/lib/mock.js';
import { isWord, textsOf } from '../web/lib/sentence.js';

const dict = JSON.parse(readFileSync(new URL('../web/dict.json', import.meta.url)));
const readings = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url)));
const words = Object.entries(dict).flatMap(([h, list]) => list.map(([p, m, deck]) => ({ h, p, m, deck })));
let seed = 11;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const plain = (p) => p.normalize('NFD').replace(/[̀-ͯ\s'’-]/g, '').toLowerCase();

for (let lv = 1; lv <= 6; lv++) {
  test(`HSK ${lv}: section sizes follow the HSK 3.0 format and every question is answerable`, () => {
    for (let run = 0; run < 5; run++) {
      const m = buildMock({ words, readings, lv, rand });
      const count = (sec) => m.qs.filter((q) => q.sec === sec).length;
      assert.deepEqual([count('L'), count('R'), count('W')], [FORMAT[lv].L, FORMAT[lv].R, FORMAT[lv].W]);
      const hz = (id) => readings.flatMap(textsOf).find((p) => p.id === id).ps.flat().reduce((n, x) => n + x[0].length, 0);
      for (const id of new Set(m.qs.filter((q) => q.type === 'lpq').map((q) => q.pid))) assert.ok(hz(id) <= LISTEN_MAX[lv], `listening text ${id} is short`);
      for (const q of m.qs.filter((x) => x.s)) assert.equal((q.s.zh.match(/“/g) || []).length, (q.s.zh.match(/”/g) || []).length, `quotes paired: ${q.s.zh}`);
      const sentences = m.qs.filter((q) => q.s).map((q) => q.s.zh);
      assert.equal(new Set(sentences).size, sentences.length, 'no sentence used twice');
      for (const q of m.qs) {
        if (q.opts) {
          assert.ok(q.opts.length >= 2 && q.answer >= 0 && q.answer < q.opts.length, `${q.type} has its answer among the choices`);
          if (q.type !== 'ltf') assert.equal(new Set(q.opts.map((o) => (q.type === 'lw' ? plain(o.p) : String(o).toLowerCase()))).size, q.opts.length, `${q.type}: two choices look or sound the same`);
          assert.ok(isRight(q, q.answer));
        }
        if (q.type === 'rblank') {
          const group = m.qs.filter((x) => x.type === 'rblank' && x.group === q.group);
          assert.equal(q.opts.length, group.length + 1, 'bank: the group answers plus one extra');
          assert.deepEqual(group.map((x) => x.answer).sort(), [...new Set(group.map((x) => x.answer))].sort(), 'each bank word answers one gap');
        }
        if (q.type === 'wo') assert.ok(isRight(q, q.s.words.filter(isWord).map((t) => t[0])));
        if (q.type === 'wh') { assert.ok(isRight(q, q.answer)); assert.ok(!isRight(q, '')); }
      }
    }
  });
}

test('a sentence that stands in two stories, also of two levels, comes up once', () => {
  // The texts of HSK 2 once more, as texts of HSK 1 and as other texts of HSK 2.
  const twin = readings.filter((p) => p.lv === 2).flatMap((p) => [p, { ...p, id: `${p.id}x` }, { ...p, id: `${p.id}y`, lv: 1 }]);
  for (let run = 0; run < 5; run++) {
    const zh = buildMock({ words, readings: twin, lv: 2, rand }).qs.filter((q) => q.s).map((q) => q.s.zh);
    assert.equal(new Set(zh).size, zh.length);
  }
});

test('grading: each section is worth 100, and 60% of the total passes', () => {
  const m = buildMock({ words, readings, lv: 2, rand });
  const all = m.qs.map((q) => (q.type === 'wo' ? q.s.words.filter(isWord).map((t) => t[0]) : q.type === 'wh' ? q.answer : q.answer));
  assert.deepEqual(gradeMock(m, all), { secs: { L: { right: 25, total: 25, score: 100 }, R: { right: 25, total: 25, score: 100 }, W: { right: 10, total: 10, score: 100 } }, total: 300, max: 300, pass: true });
  const none = gradeMock(m, []);
  assert.equal(none.total, 0); assert.equal(none.pass, false);
  const some = m.qs.map((q, k) => (k % 2 ? all[k] : undefined));
  const g = gradeMock(m, some);
  assert.equal(g.pass, g.total >= 180);
});

test('HSK 1-4: a text of a chapter is asked as a passage of its own, and a dialogue says who speaks', () => {
  const texts = readings.filter((p) => p.tx).flatMap(textsOf);
  assert.equal(texts.length, 15 * 3 + 15 * 4 + 18 * 4 + 20 * 4);
  for (const p of texts) {
    assert.ok(p.q.length === 2 || (p.id.startsWith('b1') && p.q.length === 1), p.id);
    if (p.says) { assert.equal(p.says.length, p.ps.length, p.id); assert.ok(p.says.every((hz) => p.by[hz]), p.id); }
  }
  const dialogues = {};
  for (const lv of [1, 2, 3, 4]) for (let run = 0; run < 10; run++) for (const q of buildMock({ words, readings, lv, rand }).qs.filter((x) => x.says)) {
    dialogues[lv] = (dialogues[lv] || 0) + 1;
    assert.deepEqual([q.by.length, q.text.split('\n').length], [q.ps.length, q.ps.length]);
    assert.ok(q.text.startsWith(`${q.says[0]}：`) && q.by.every((b, k) => /^[lkpqna]$/.test(b.voice) && b.rec === `${q.pid.replace(/\/.*/, '')}|${q.says[k]}`));
  }
  assert.deepEqual(Object.keys(dialogues), ['1', '2', '3', '4']);
  // What is told has a recording of its own, by its paragraph in the whole story.
  for (const p of texts.filter((x) => !x.says)) {
    const story = readings.find((r) => r.id === p.id.replace(/\/.*/, ''));
    p.ps.forEach((para, k) => assert.equal(story.ps[p.at + k], para, p.id));
  }
  for (const q of buildMock({ words, readings, lv: 2, rand }).qs.filter((x) => x.type.endsWith('pq') && !x.says)) {
    const [id, n] = q.pid.split('/'); const at = n ? texts.find((p) => p.id === q.pid).at : 0;
    assert.deepEqual(q.by, q.ps.map((_, k) => ({ rec: `${id}t|#${at + k}` })));
  }
});
