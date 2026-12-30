// The look "RPG pixel" (web/lib/pixel*.js), as far as it can be told without a screen: the landmarks and sights of the map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HOUSES, SIGHTS, houseAt } from '../web/lib/pixel-houses.js';
import { NAMES, pixelIcon } from '../web/lib/pixel-icons.js';
import { pixelWay } from '../web/lib/pixel-map.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8'));
const LESSONS = [1, 2, 3, 4, 5, 6].map((lv) => read(`lessons-${lv}.json`));
const COLOUR = /^(#[0-9a-f]{3}|#[0-9a-f]{6})$/;
/** Draws a thing w × h dots without a canvas and gives how many dots of it are filled; every colour must be one. */
function drawn(name, w, h, draw, ...more) {
  const full = new Set(); const lights = [];
  draw((x, y, a, b, c) => {
    assert.match(c, COLOUR, `${name}: ${c}`);
    for (const n of [x, y, a, b]) assert.ok(Number.isFinite(n), `${name}: ${[x, y, a, b]}`);
    for (let i = Math.max(0, Math.round(x)); i < Math.min(w, x + a); i++) for (let j = Math.max(0, Math.round(y)); j < Math.min(h, y + b); j++) full.add(j * w + i);
  }, lights, ...more);
  for (const [x, y, a, b] of lights) assert.ok(x >= 0 && y >= 0 && x + a <= w + 1 && y + b <= h, `${name}: a light outside: ${[x, y, a, b]}`);
  return full.size / (w * h);
}

test('peta pixel: setiap bab punya penanda, dan penanda yang sama tidak berdekatan', () => {
  LESSONS.forEach((all, i) => {
    const lv = i + 1; const names = all.map((_, k) => houseAt(lv, k));
    assert.equal(houseAt(lv, all.length), 'rumah', `HSK ${lv}: more landmarks than chapters`);
    for (const n of names) assert.ok(HOUSES[n], `HSK ${lv}: ${n}`);
    names.forEach((n, k) => { const next = names.indexOf(n, k + 1); assert.ok(next < 0 || next - k >= 5, `HSK ${lv}: ${n} at ${k + 1} and ${next + 1}`); });
    assert.ok(new Set(names).size >= all.length * 0.85, `HSK ${lv}: ${new Set(names).size} landmarks for ${all.length} chapters`);
  });
  const used = new Set(LESSONS.flatMap((all, i) => all.map((_, k) => houseAt(i + 1, k))));
  assert.deepEqual(Object.keys(HOUSES).filter((n) => !used.has(n)), [], 'landmarks nobody sees');
});

test('peta pixel: penanda dan pemandangan kecil dapat digambar', () => {
  for (const [name, [h, draw]] of Object.entries(HOUSES)) for (const v of [0, 1, 2]) { assert.ok(h >= 24 && h <= 60, `${name}: ${h}`); const part = drawn(name, 46, h, draw, v); assert.ok(part > 0.25, `${name}: ${part}`); }
  assert.equal(SIGHTS.length, 4);
  SIGHTS.forEach((list, season) => { assert.equal(list.length, 4); list.forEach(([w, h, draw], k) => assert.ok(drawn(`${season}-${k}`, w, h, draw) > 0.2, `${season}-${k}`)); });
});

test('peta pixel: jalan tidak keluar dari layar, dan setiap bab di bawah bab sebelumnya', () => {
  LESSONS.forEach((all, i) => { for (const width of [320, 360, 420, 760]) {
    const { points, height } = pixelWay(all.length, width, i + 1);
    assert.equal(points.length, all.length);
    assert.ok(points.every(([x, y], k) => x >= 84 && x <= width - 84 && y < height && (!k || y > points[k - 1][1])), `HSK ${i + 1}, ${width}`);
  } });
});

test('ikon pixel: setiap ikon aplikasi punya gambarnya', () => {
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const asked = new Set([...app.matchAll(/\bicon\('([a-z-]+)'/g)].map((m) => m[1]));
  assert.ok(asked.size > 20);
  assert.deepEqual([...asked].filter((n) => !NAMES.includes(n)), []);
  for (const n of NAMES) assert.match(pixelIcon(n), /^<svg[^]*<\/svg>$/, n);
});
