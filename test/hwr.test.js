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

test('hwr: a box drawn with its left side and top in one go (down, back up, across) is recognized', () => {
  let seed = 8;
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += (seed = (seed * 16807) % 2147483647) / 2147483647; return u - 3; };
  for (const ch of ['日', '目', '用', '同']) {
    const s = medians(ch).map((m) => m.map(([x, y]) => [x + g() * 12, 900 - y + g() * 12]));
    s.splice(0, 2, s[0].concat(s[1]));
    assert.equal(recognize(templates, s)[0], ch, ch);
  }
});

test('hwr: a stroke with a sharp turn written as two strokes (横折 as 一 then 丨) is recognized', () => {
  let seed = 12;
  const g = () => { let u = 0; for (let i = 0; i < 6; i++) u += (seed = (seed * 16807) % 2147483647) / 2147483647; return u - 3; };
  const turn = (st) => { // the sharpest inner corner, if over 60 degrees
    let at = -1, most = Math.PI / 3;
    for (let i = 1; i + 1 < st.length; i++) {
      const a = Math.atan2(st[i][1] - st[i - 1][1], st[i][0] - st[i - 1][0]), b = Math.atan2(st[i + 1][1] - st[i][1], st[i + 1][0] - st[i][0]);
      const d = Math.min(Math.abs(a - b), 2 * Math.PI - Math.abs(a - b));
      if (d > most) { most = d; at = i; }
    }
    return at;
  };
  for (const ch of ['口', '马', '门', '五', '吗', '国']) {
    let s = medians(ch).map((m) => m.map(([x, y]) => [x, 900 - y]));
    // split the first stroke that turns sharply
    const k = s.findIndex((st) => turn(st) >= 0), c = turn(s[k]);
    s.splice(k, 1, s[k].slice(0, c + 1), s[k].slice(c));
    s = s.map((st) => st.map(([x, y]) => [x + g() * 10, y + g() * 10]));
    assert.ok(s.length > templates.find((t) => t.ch === ch).n, `${ch} has a stroke to split`);
    assert.equal(recognize(templates, s)[0], ch, ch);
  }
});

test('hwr: parts drawn out of proportion (a wide radical, a squeezed right side) are still recognized', () => {
  let seed = 77;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pool = templates.slice(0, 2500);
  // Bend each axis smoothly: u -> u + c u (1 - u) moves the middle of the character by c/4.
  const bendAxis = (v, c) => 1024 * (v / 1024 + c * (v / 1024) * (1 - v / 1024));
  let top1 = 0;
  const N = 120;
  for (let k = 0; k < N; k++) {
    const ch = pool[Math.floor(rng() * pool.length)].ch;
    const cx = (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.3), cy = (rng() - 0.5) * 0.6;
    const s = sloppy(ch, rng).map((st) => st.map(([x, y]) => [bendAxis(x, cx), bendAxis(y, cy)]));
    if (recognize(templates, s)[0] === ch) top1++;
  }
  // measured: 119/120 now, 116/120 before shape and place were weighed apart, 101/120 without bending
  assert.ok(top1 / N >= 0.92, `top 1: ${top1}/${N}`);
});

test('hwr: a real drawing of 锐 (wide 钅, 口 partly written in one go) comes first', () => {
  // Traced from a phone screenshot of a user's drawing (pad pixels, y down). The user wrote a very
  // wide 钅 with a long second stroke, which left 兑 squeezed into the right third of the pad.
  const strokes = [
    [[240, 145], [222, 175], [200, 210], [170, 260], [135, 322]],
    [[155, 275], [200, 245], [250, 225], [300, 212], [350, 200], [400, 190], [450, 182], [500, 176], [550, 172], [590, 173], [605, 185]],
    [[225, 362], [260, 358], [300, 350], [350, 340], [400, 328], [450, 312], [495, 296]],
    [[225, 478], [260, 473], [300, 462], [350, 445], [400, 425], [450, 400], [490, 383]],
    [[362, 352], [355, 400], [347, 450], [335, 500], [322, 550], [312, 600], [315, 640], [335, 660], [370, 662], [395, 650], [430, 610], [470, 568], [510, 527]],
    [[570, 235], [610, 255], [650, 275], [700, 298]],
    [[790, 158], [765, 190], [735, 240], [705, 295]],
    [[578, 370], [574, 410], [576, 450], [580, 470]],
    [[565, 355], [590, 325], [630, 305], [680, 305], [730, 325], [780, 355], [805, 385], [808, 415], [790, 432], [765, 437]],
    [[580, 490], [620, 482], [670, 468], [718, 452]],
    [[712, 455], [655, 462], [620, 490], [580, 525], [530, 570], [480, 620], [432, 672]],
    [[655, 480], [658, 530], [660, 580], [663, 630], [680, 658], [720, 660], [770, 648], [805, 620], [830, 585], [840, 540], [840, 515]],
  ];
  assert.equal(recognize(templates, strokes)[0], '锐', 'twelve strokes');
  // The screenshot's candidates were all 11-stroke characters: 口's first two strokes in one go.
  const joined = [...strokes.slice(0, 7), [...strokes[7], [575, 400], [566, 360], ...strokes[8]], ...strokes.slice(9)];
  assert.equal(recognize(templates, joined)[0], '锐', 'eleven strokes');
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
