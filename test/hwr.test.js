import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseTemplates, recognize, resample, strokeCheck, ALPHABET, POINTS } from '../web/lib/hwr.js';

const text = readFileSync(new URL('../web/hwr.txt', import.meta.url), 'utf8');
const templates = parseTemplates(text);
const lines = new Map(text.split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('\t')));
/** The strokes of `ch` as in web/hwr.txt (y down), scaled to 1024. */
const neat = (ch) => lines.get(ch).split(' ').map((s) => Array.from({ length: POINTS }, (_, i) => [0, 1].map((k) => ALPHABET.indexOf(s[i * 2 + k]) * 16)));
const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** About normal, standard deviation 0.7. */
const normal = (rng) => { let u = 0; for (let i = 0; i < 6; i++) u += rng(); return u - 3; };

/** A learner-like drawing of `ch`: skewed, shaky, a stroke now and then out of order or reversed. */
function sloppy(ch, rng) {
  const g = () => normal(rng);
  const sx = 1 + g() * 0.15, sy = 1 + g() * 0.15, r = g() * 0.08;
  let strokes = neat(ch).map((m) => {
    const ox = g() * 30, oy = g() * 30;
    return m.map(([x, y]) => { const X = x - 512, Y = y - 512;
      return [512 + sx * (X * Math.cos(r) - Y * Math.sin(r)) + ox + g() * 22, 512 + sy * (X * Math.sin(r) + Y * Math.cos(r)) + oy + g() * 22]; });
  });
  for (let i = 0; i + 1 < strokes.length; i++) if (rng() < 0.4 / strokes.length) [strokes[i], strokes[i + 1]] = [strokes[i + 1], strokes[i]];
  strokes = strokes.map((s) => (rng() < 0.08 ? s.slice().reverse() : s));
  return strokes;
}
/** `strokes` moved and stretched to the box [x0, y0, x1, y1]. */
function into(strokes, [x0, y0, x1, y1]) {
  const xs = strokes.flat().map((p) => p[0]), ys = strokes.flat().map((p) => p[1]);
  const a = Math.min(...xs), b = Math.min(...ys), w = Math.max(...xs) - a || 1, h = Math.max(...ys) - b || 1;
  return strokes.map((s) => s.map(([x, y]) => [x0 + ((x - a) / w) * (x1 - x0), y0 + ((y - b) / h) * (y1 - y0)]));
}
/** How often `draw(ch)` is recognized: the share in first place, and among the first five. */
function score(chars, draw) {
  let top1 = 0, top5 = 0;
  const wrong = [];
  for (const ch of chars) {
    const got = recognize(templates, draw(ch));
    if (got[0] === ch) top1++; else wrong.push(`${ch}→${got[0]}`);
    if (got.slice(0, 5).includes(ch)) top5++;
  }
  return { top1: top1 / chars.length, top5: top5 / chars.length, wrong: wrong.join(' ') };
}
const pick = (rng, n, pool) => Array.from({ length: n }, () => pool[Math.floor(rng() * pool.length)].ch);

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

test('hwr: sloppy drawings of common hanzi are found', () => {
  const rng = random(99);
  const chars = pick(rng, 120, templates.slice(0, 2500));
  const { top1, top5, wrong } = score(chars, (ch) => sloppy(ch, rng));
  assert.ok(top5 >= 0.98, `top 5: ${top5} ${wrong}`);
  assert.ok(top1 >= 0.95, `top 1: ${top1} ${wrong}`);
});

test('hwr: a half-drawn hanzi already suggests the whole one; an empty pad suggests nothing', () => {
  const rng = random(5);
  for (const ch of ['谢', '朋', '题', '说']) {
    const strokes = sloppy(ch, rng);
    const got = recognize(templates, strokes.slice(0, Math.ceil(strokes.length * 0.7)));
    assert.ok(got.includes(ch), `${ch}: ${got.join('')}`);
  }
  assert.deepEqual(recognize(templates, []), []);
  assert.deepEqual(recognize(templates, [[]]), []);
  assert.equal(recognize(templates, [[[5, 5]]]).length, 12, 'a tap is a stroke too');
});

test('hwr: strokes written without lifting the pen (joined) are still recognized', () => {
  const rng = random(31);
  const chars = pick(rng, 80, templates.slice(0, 2000).filter((t) => t.n >= 4));
  const { top1, top5, wrong } = score(chars, (ch) => {
    const s = sloppy(ch, rng);
    // join the two pairs of strokes whose end and next start are closest, as fast writers do
    for (let j = 0; j < 2; j++) {
      let best = -1, bd = Infinity;
      for (let i = 0; i + 1 < s.length; i++) { const a = s[i].at(-1), b = s[i + 1][0]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < bd) { bd = d; best = i; } }
      if (bd > 250) break;
      s.splice(best, 2, s[best].concat(s[best + 1]));
    }
    return s;
  });
  assert.ok(top5 >= 0.95, `top 5: ${top5} ${wrong}`);
  assert.ok(top1 >= 0.92, `top 1: ${top1} ${wrong}`);
});

test('hwr: a box drawn with its left side and top in one go is recognized, and a small 口 all in one go', () => {
  const rng = random(8);
  const drawn = (ch) => neat(ch).map((m) => m.map(([x, y]) => [x + normal(rng) * 12, y + normal(rng) * 12]));
  for (const ch of ['日', '目', '用', '同']) { // down, back up, across
    const s = drawn(ch);
    s.splice(0, 2, s[0].concat(s[1]));
    assert.equal(recognize(templates, s)[0], ch, ch);
  }
  for (const [ch, at] of [['吃', 0], ['和', 5], ['名', 3], ['问', 3], ['只', 0]]) { // the three strokes of 口 as one
    const s = drawn(ch);
    s.splice(at, 3, s[at].concat(s[at + 1], s[at + 2]));
    assert.equal(recognize(templates, s)[0], ch, `${ch}, 口 in one go`);
  }
});

test('hwr: a stroke with a sharp turn written as two strokes (横折 as 一 then 丨) is recognized', () => {
  const rng = random(12);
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
    let s = neat(ch);
    // split the first stroke that turns sharply
    const k = s.findIndex((st) => turn(st) >= 0), c = turn(s[k]);
    s.splice(k, 1, s[k].slice(0, c + 1), s[k].slice(c));
    s = s.map((st) => st.map(([x, y]) => [x + normal(rng) * 10, y + normal(rng) * 10]));
    assert.ok(s.length > templates.find((t) => t.ch === ch).n, `${ch} has a stroke to split`);
    assert.equal(recognize(templates, s)[0], ch, ch);
  }
});

test('hwr: a box drawn as four separate lines, in any order, is recognized; the wrong order is noticed', () => {
  const rng = random(15);
  // [hanzi, index of its 丨]; the 横折 after it is split at its corner into the top and the right side
  for (const [ch, at] of [['口', 0], ['日', 0], ['田', 0], ['国', 0], ['唱', 0], ['和', 5], ['中', 0]]) {
    const s = neat(ch).map((m) => m.map(([x, y]) => [x + normal(rng) * 8, y + normal(rng) * 8]));
    const left = s[at], turn = s[at + 1], k = turn.reduce((b, p, i) => (p[0] - p[1] > turn[b][0] - turn[b][1] ? i : b), 0);
    const top = turn.slice(0, k + 1), right = turn.slice(k);
    for (const [name, sides, wrong] of [['丨 一 丨', [left, top, right], 0], ['一 丨 丨', [top, left, right], 1], ['丨 丨 一', [left, right, top], 1], ['right before left', [top, right, left], 1]]) {
      const drawn = [...s.slice(0, at), ...sides, ...s.slice(at + 2)];
      const got = recognize(templates, drawn);
      assert.ok(got.slice(0, 2).includes(ch), `${ch}, ${name}: ${got.join('')}`);
      assert.equal(strokeCheck(templates, drawn, ch).order > 0, Boolean(wrong), `${ch}, ${name}: order`);
    }
  }
});

test('hwr: a finished short hanzi is not taken for the beginning of a longer one', () => {
  const rng = random(21);
  const chars = pick(rng, 100, templates.slice(0, 2500).filter((t) => t.n <= 5));
  const { top1, top5, wrong } = score(chars, (ch) => sloppy(ch, rng));
  assert.ok(top1 >= 0.9, `top 1: ${top1} ${wrong}`);
  assert.ok(top5 >= 0.98, `top 5: ${top5} ${wrong}`);
});

test('hwr: the order of the strokes may be anything', () => {
  const rng = random(63);
  const chars = pick(rng, 80, templates.slice(0, 2500));
  const { top1, top5, wrong } = score(chars, (ch) => sloppy(ch, rng).map((s) => [rng(), s]).sort((a, b) => a[0] - b[0]).map((e) => e[1]));
  assert.ok(top1 >= 0.9, `top 1: ${top1} ${wrong}`);
  assert.ok(top5 >= 0.95, `top 5: ${top5} ${wrong}`);
});

test('hwr: a hanzi drawn too wide on one side is still recognized', () => {
  const rng = random(77);
  // Bend each axis smoothly: u -> u + c u (1 - u) moves the middle of the character by c/4.
  const bend = (v, c) => 1024 * (v / 1024 + c * (v / 1024) * (1 - v / 1024));
  const { top1, wrong } = score(pick(rng, 100, templates.slice(0, 2500)), (ch) => {
    const cx = (rng() < 0.5 ? -1 : 1) * (0.4 + rng() * 0.3), cy = (rng() - 0.5) * 0.6;
    return sloppy(ch, rng).map((st) => st.map(([x, y]) => [bend(x, cx), bend(y, cy)]));
  });
  assert.ok(top1 >= 0.95, `top 1: ${top1} ${wrong}`);
});

// Hanzi made of a left part of that many strokes and a right part.
const LEFT = { 2: '说话语谢认识你他们作住冷次', 3: '没海洋打把她妈吃叫结给快慢狗院饭', 4: '杯校现明晚朋脱炒轻特', 5: '锐铁钱错钟眼睛秋种', 6: '粉粮蛇聪', 7: '跑路跟' };

test('hwr: parts of their own size and place (a wide radical, the rest small and pushed aside) are recognized', () => {
  const rng = random(41);
  const chars = Object.entries(LEFT).flatMap(([k, s]) => [...s].map((ch) => [ch, Number(k)]));
  const left = new Map(chars);
  for (const [name, at] of [['wide left part', [0.52, 0.64]], ['narrow left part', [0.16, 0.24]]]) {
    const { top1, top5, wrong } = score(chars.map((c) => c[0]), (ch) => {
      const s = sloppy(ch, rng), edge = 1024 * (at[0] + rng() * (at[1] - at[0]));
      const y = () => rng() * 200, k = left.get(ch);
      return [...into(s.slice(0, k), [0, y(), edge, 1024 - y()]), ...into(s.slice(k), [edge + 30, y(), 1024, 1024 - y()])];
    });
    assert.ok(top1 >= 0.9, `${name}, top 1: ${top1} ${wrong}`);
    assert.ok(top5 >= 0.95, `${name}, top 5: ${top5} ${wrong}`);
  }
});

// Two drawings of 锐 traced from a user's phone screenshots (pad pixels, y down). Both have a very
// wide 钅, which leaves 兑 squeezed into the right third of the pad; the second has a long 提 too.
const RUI = [[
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
], [
  [[328, 107], [295, 140], [262, 178], [235, 215], [215, 250], [190, 295], [162, 342]],
  [[240, 235], [290, 229], [340, 226], [430, 225], [500, 224], [535, 221], [580, 212], [622, 205]],
  [[262, 495], [295, 490], [340, 478], [390, 462], [450, 447], [510, 431], [550, 422], [573, 420]],
  [[219, 650], [240, 650], [275, 645], [330, 633], [400, 618], [470, 606], [550, 595], [625, 588], [650, 583]],
  [[391, 465], [391, 540], [388, 620], [387, 700], [385, 780], [386, 850], [392, 900], [405, 940], [420, 962], [437, 970], [455, 968], [475, 940], [500, 900], [530, 850], [560, 805], [588, 772]],
  [[713, 299], [735, 302], [790, 317], [840, 331], [870, 335], [886, 336]],
  [[975, 215], [955, 245], [935, 283], [922, 325], [915, 360], [911, 381]],
  [[747, 473], [745, 500], [740, 550], [735, 600], [731, 660], [728, 725]],
  [[698, 490], [730, 490], [765, 488], [795, 475], [825, 462], [860, 457], [890, 462], [915, 478], [930, 486], [955, 480], [945, 500], [932, 525], [928, 560], [928, 620], [928, 692]],
  [[692, 728], [740, 727], [800, 722], [850, 710], [905, 692], [942, 682]],
  [[798, 720], [770, 750], [730, 790], [685, 835], [650, 875], [615, 910], [585, 935], [564, 943]],
  [[787, 715], [792, 760], [797, 810], [803, 860], [815, 895], [835, 918], [865, 925], [895, 920], [925, 905], [942, 892], [946, 878], [935, 855], [934, 838]],
]];

test('hwr: real drawings of 锐 come first, and so do other hanzi with the same handwriting', () => {
  for (const [i, strokes] of RUI.entries()) {
    assert.equal(recognize(templates, strokes)[0], '锐', `drawing ${i + 1}`);
    assert.deepEqual(strokeCheck(templates, strokes, '锐'), { order: 0, reversed: 0 }, `drawing ${i + 1}`);
    const box = (s) => { const p = s.flat(); return [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]; };
    const metal = strokes.slice(0, 5), dui = strokes.slice(5);
    for (const ch of '铁错钟银铜镜钥销锅锁') assert.equal(recognize(templates, [...metal, ...into(neat(ch).slice(5), box(dui))])[0], ch, `drawing ${i + 1}, 钅 of ${ch}`);
    for (const ch of '说脱税悦') { const s = neat(ch); assert.equal(recognize(templates, [...into(s.slice(0, s.length - 7), box(metal)), ...dui])[0], ch, `drawing ${i + 1}, 兑 of ${ch}`); }
  }
  // 口's first two strokes in one go, as in the app's first screenshot: eleven strokes
  const s = RUI[0];
  assert.equal(recognize(templates, [...s.slice(0, 7), [...s[7], [575, 400], [566, 360], ...s[8]], ...s.slice(9)])[0], '锐', 'eleven strokes');
});

test('hwr: strokeCheck notices strokes out of order or backwards, not tidy or merely shaky writing', () => {
  const rng = random(4);
  const shaky = (ch) => neat(ch).map((m) => m.map(([x, y]) => [x + (rng() - 0.5) * 30, y + (rng() - 0.5) * 30]));
  for (const ch of '我你学国谢三川日') {
    assert.deepEqual(strokeCheck(templates, neat(ch), ch), { order: 0, reversed: 0 }, ch);
    assert.deepEqual(strokeCheck(templates, shaky(ch), ch), { order: 0, reversed: 0 }, `${ch} shaky`);
  }
  // 十 drawn vertical first; 人 with its right stroke first.
  const shi = neat('十');
  assert.equal(strokeCheck(templates, [shi[1], shi[0]], '十').order, 1);
  const ren = neat('人');
  assert.equal(strokeCheck(templates, [ren[1], ren[0]], '人').order, 1);
  // 一 drawn right to left.
  assert.deepEqual(strokeCheck(templates, [neat('一')[0].slice().reverse()], '一'), { order: 0, reversed: 1 });
  // 三's three lines are told apart by place, so drawing the bottom one first is noticed.
  const san = neat('三');
  assert.equal(strokeCheck(templates, [san[2], san[0], san[1]], '三').order > 0, true);
  // the right part of 说 before its left part; strokes left out or added are not an order mistake
  const shuo = neat('说');
  assert.ok(strokeCheck(templates, [...shuo.slice(2), ...shuo.slice(0, 2)], '说').order > 0);
  assert.deepEqual(strokeCheck(templates, shuo.slice(0, 6), '说'), { order: 0, reversed: 0 });
  assert.equal(strokeCheck(templates, [...shuo, shuo[0], shuo[1], shuo[2], shuo[3]], '说').reversed, 0);
  assert.equal(strokeCheck(templates, neat('我'), '没有这个字'), null);
  assert.equal(strokeCheck(templates, [], '我'), null);
});
