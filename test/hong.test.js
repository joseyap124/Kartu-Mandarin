// Hong Hong's drawing and words (lib/hong.js), and the counting of numbers (lib/motion.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hong, greeting, moodOf, MOODS } from '../web/lib/hong.js';
import { countAt } from '../web/lib/motion.js';

const css = readFileSync(new URL('../web/style.css', import.meta.url), 'utf8');

test('Hong Hong: a drawing of its own for each place, silent for a screen reader', () => {
  const a = hong(); const b = hong('senang', 'x');
  for (const svg of [a, b]) {
    assert.match(svg, /^<svg class="hong[^>]* aria-hidden="true" focusable="false">/);
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length);
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.includes(ref), `${ref} is drawn`);
    const open = [...svg.matchAll(/<([a-zA-Z]+)(?=[\s>])(?:[^>]*[^/])?>/g)].map((m) => m[1]).sort(); const shut = [...svg.matchAll(/<\/([a-zA-Z]+)>/g)].map((m) => m[1]).sort();
    assert.deepEqual(open, shut, 'every element is closed');
  }
  const ids = (svg) => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(ids(a).filter((x) => ids(b).includes(x)).length, 0, 'two on one page do not share a gradient');
  assert.match(a, /data-s="diam"/); assert.match(b, /class="hong x" data-s="senang"/);
  assert.match(hong('marah'), /data-s="diam"/, 'an unknown mood stands still');
  assert.match(hong('sapa'), /data-s="sapa" data-k="hai"/, 'who greets waves at once'); assert.doesNotMatch(a, /data-k/);
});

test('Hong Hong: every mood has a face, and every movement comes to an end', () => {
  for (const mood of MOODS.filter((m) => m !== 'diam')) assert.ok(css.includes(`.hong[data-s=${mood}]`), `${mood} is in style.css`);
  const names = new Set([...css.matchAll(/@keyframes (hh-[a-z-]+)/g)].map((m) => m[1]));
  const used = new Set([...css.replace(/@keyframes hh-[a-z-]+/g, '').matchAll(/\b(hh-[a-z-]+)/g)].map((m) => m[1]));
  assert.deepEqual([...used].filter((n) => !names.has(n)), [], 'every movement is defined');
  assert.deepEqual([...names].filter((n) => !used.has(n)), [], 'every movement is used');
  for (const [line] of css.matchAll(/^.*animation:[^}]*hh-.*$/gm)) assert.doesNotMatch(line, /infinite/, 'nothing moves without end');
});

test('Hong Hong greets by the time of day and by what was learned today', () => {
  const at = (h, g) => greeting(h, g).zh;
  assert.deepEqual([3, 4, 10, 11, 12, 13, 17, 18, 23].map((h) => at(h)), ['晚上好！', '早上好！', '早上好！', '中午好！', '中午好！', '下午好！', '下午好！', '晚上好！', '晚上好！']);
  assert.equal(greeting(14).id, 'Selamat siang!'); assert.equal(greeting(15).id, 'Selamat sore!');
  assert.equal(at(8, { goal: 20, done: 0 }), '早上好！');
  assert.equal(at(8, { goal: 20, done: 5 }), '加油！');
  assert.equal(at(8, { goal: 20, done: 20 }), '太棒了！');
  assert.equal(at(8, { goal: 0, done: 50 }), '早上好！', 'without a goal there is nothing to reach');
  for (let h = 0; h < 24; h++) for (const g of [{}, { goal: 5, done: 1 }, { goal: 5, done: 5 }]) assert.match(greeting(h, g).py, /^[a-zāáǎàōóǒòēéěèīíǐìūúǔùǖǘǚǜ ]+$/);
  assert.deepEqual([0, 19, 20, 49, 50, 79, 80, 100].map(moodOf), ['salah', 'salah', 'bicara', 'bicara', 'senang', 'senang', 'selesai', 'selesai']);
});

test('a counting number starts and ends where it should and never goes past', () => {
  assert.equal(countAt(0, 85, 0), 0); assert.equal(countAt(0, 85, 1), 85);
  assert.equal(countAt(12, 9, 0), 12); assert.equal(countAt(12, 9, 1), 9);
  assert.equal(countAt(0, 85, -1), 0); assert.equal(countAt(0, 85, 7), 85);
  let last = 0;
  for (let p = 0; p <= 1; p += 0.01) { const n = countAt(0, 85, p); assert.ok(n >= last && n <= 85 && Number.isInteger(n)); last = n; }
});
