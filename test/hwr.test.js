import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTemplates, recognize, resample, strokeCheck, POINTS } from '../web/lib/hwr.js';

const templates = parseTemplates(readFileSync(new URL('../web/hwr.txt', import.meta.url), 'utf8'));
// The templates' own points (64 x 64 grid, y down) scaled to 1024, in the medians' y-up layout:
// the test needs no node_modules, so it also runs in the Pages workflow.
const medians = (ch) => {
  const t = templates.find((x) => x.ch === ch);
  return Array.from({ length: t.n }, (_, k) => Array.from({ length: POINTS }, (__, i) => [t.raw[(k * POINTS + i) * 2] * 16, 900 - t.raw[(k * POINTS + i) * 2 + 1] * 16]));
};

/** A learner-like drawing of `ch` from the full-precision medians: skewed, shaky, a stroke now and then out of order or reversed. */
function sloppy(ch, rng) {
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += rng(); return u - 3; };
  const sx = 1 + g() * 0.15, sy = 1 + g() * 0.15, r = g() * 0.08;
  let strokes = medians(ch).map((m) => {
    const ox = g() * 30, oy = g() * 30;
    return m.map(([x, y0]) => { const X = x - 512, Y = 900 - y0 - 512;
      return [512 + sx * (X * Math.cos(r) - Y * Math.sin(r)) + ox + g() * 22, 512 + sy * (X * Math.sin(r) + Y * Math.cos(r)) + oy + g() * 22]; });
  });
  for (let i = 0; i + 1 < strokes.length; i++) if (rng() < 0.4 / strokes.length) [strokes[i], strokes[i + 1]] = [strokes[i + 1], strokes[i]];
  strokes = strokes.map((s) => (rng() < 0.08 ? s.slice().reverse() : s));
  return strokes;
}

test('hwr: resample spaces points evenly along a stroke', () => {
  const pts = resample([[0, 0], [10, 0], [10, 10]]);
  assert.equal(pts.length, POINTS);
  assert.deepEqual(pts[0], [0, 0]);
  assert.deepEqual(pts[POINTS - 1], [10, 10]);
  assert.deepEqual(resample([[3, 4]]).length, POINTS);
});

test('hwr: templates cover the common hanzi, most common first', () => {
  assert.ok(templates.length > 9000);
  const chars = templates.map((t) => t.ch);
  for (const ch of '我你他的是不了人学中国爱谢') assert.ok(chars.indexOf(ch) < 1500, ch);
  assert.equal(templates.find((t) => t.ch === '学').n, 8);
});

test('hwr: sloppy drawings of common hanzi are found (top 5 in at least 95%)', () => {
  let seed = 99;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = templates.slice(0, 2500);
  let top1 = 0, top5 = 0;
  const N = 150;
  for (let k = 0; k < N; k++) {
    const ch = pool[Math.floor(rng() * pool.length)].ch;
    const got = recognize(templates, sloppy(ch, rng));
    if (got[0] === ch) top1++;
    if (got.slice(0, 5).includes(ch)) top5++;
  }
  assert.ok(top5 / N >= 0.95, `top 5: ${top5}/${N}`);
  assert.ok(top1 / N >= 0.85, `top 1: ${top1}/${N}`);
});

test('hwr: a half-drawn hanzi already suggests the whole one; an empty pad suggests nothing', () => {
  let seed = 5;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const ch of ['谢', '朋', '题', '说']) {
    const strokes = sloppy(ch, rng);
    const got = recognize(templates, strokes.slice(0, Math.ceil(strokes.length * 0.7)));
    assert.ok(got.includes(ch), `${ch}: ${got.join('')}`);
  }
  assert.deepEqual(recognize(templates, []), []);
  assert.deepEqual(recognize(templates, [[]]), []);
});

test('hwr: strokes written without lifting the pen (joined) are still recognized', () => {
  let seed = 31;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = templates.slice(0, 2000).filter((t) => t.n >= 4);
  let top5 = 0;
  const N = 80;
  for (let k = 0; k < N; k++) {
    const ch = pool[Math.floor(rng() * pool.length)].ch;
    const s = sloppy(ch, rng);
    // join the two pairs of strokes whose end and next start are closest, as fast writers do
    for (let j = 0; j < 2; j++) {
      let best = -1, bd = Infinity;
      for (let i = 0; i + 1 < s.length; i++) { const a = s[i].at(-1), b = s[i + 1][0]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < bd) { bd = d; best = i; } }
      if (bd > 250) break;
      s.splice(best, 2, s[best].concat(s[best + 1]));
    }
    if (recognize(templates, s).slice(0, 5).includes(ch)) top5++;
  }
  assert.ok(top5 / N >= 0.9, `top 5: ${top5}/${N}`);
});

test('hwr: strokeCheck notices strokes out of order or backwards, not tidy or merely shaky writing', () => {
  // y down, as drawn on screen
  const asDrawn = (ch) => medians(ch).map((m) => m.map(([x, y]) => [x, 900 - y]));
  let seed = 4; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const shaky = (ch) => asDrawn(ch).map((m) => m.map(([x, y]) => [x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 30]));
  for (const ch of '我你学国谢三川日') {
    assert.deepEqual(strokeCheck(templates, asDrawn(ch), ch), { order: 0, reversed: 0 }, ch);
    assert.deepEqual(strokeCheck(templates, shaky(ch), ch), { order: 0, reversed: 0 }, `${ch} shaky`);
  }
  // 十 drawn vertical first; 人 with its right stroke first.
  const shi = asDrawn('十');
  assert.equal(strokeCheck(templates, [shi[1], shi[0]], '十').order, 1);
  const ren = asDrawn('人');
  assert.equal(strokeCheck(templates, [ren[1], ren[0]], '人').order, 1);
  // 一 drawn right to left.
  assert.deepEqual(strokeCheck(templates, [asDrawn('一')[0].slice().reverse()], '一'), { order: 0, reversed: 1 });
  // 三's three lines are told apart by place, so drawing the bottom one first is noticed.
  const san = asDrawn('三');
  assert.equal(strokeCheck(templates, [san[2], san[0], san[1]], '三').order > 0, true);
  assert.equal(strokeCheck(templates, asDrawn('我'), '没有这个字'), null);
});
