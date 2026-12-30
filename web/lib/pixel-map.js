// The map of Belajar in the pixel look: the way through the chapters of a level, drawn dot by dot. A level can be 3,500 dots
// high, so it is drawn in pieces, those on the screen first and the others just before they come. All drawings are made here
// for Xiaoka; no tiles or figures of any game are used.

import { HOUSES, INK, blank, disc, house, houseAt, lantern, rgb, roof, sight, thing, win } from './pixel-houses.js';

/** The size of a dot on the screen, in CSS pixels. */
export const DOT = 3;
const STEP = 72; const TOP = 108; const GAP = 46; // dots from one chapter to the next, above the first one, and more where the way crosses a river or the wall
const PLATE = 41; // a plate of two lines, and the flag
const FOOT = 100; // below the last one, for the card to go on with
const PIECE = 160; // the height of a piece
/** The seasons change after these chapters (counted from 0: the first one of the new season). */
const turns = (n) => [1, 2, 3].map((k) => Math.round((n * k) / 4));
/** How many dots cover `w` pixels: an even number. */
const dotsOf = (w) => Math.ceil(w / DOT / 2) * 2;
/** Where the chapters stand on a map `w` dots wide: the foot of each house, in dots from the middle and from the top. The plate of a house is 56 dots wide; a tall house right below one gets more room, so that neither the plate nor the flag "Lanjut di sini" hides the other. */
const spots = (n, lv, w) => {
  const season = turns(n); let y = TOP;
  const xs = Array.from({ length: n }, (_, i) => Math.round(Math.sin(i * 1.9 + 0.9 + lv) * Math.min(32, Math.floor(w / 2) - 29)));
  return xs.map((x, i) => { if (i) y += Math.max(STEP, Math.abs(x - xs[i - 1]) < 52 ? HOUSES[houseAt(lv, i)][0] + PLATE : 0) + (season.includes(i) ? GAP : 0); return { x, y }; });
};
/** The same in CSS pixels, on a map `w` pixels wide: { points, height, line } (`line(n)`: the way to the first `n` chapters, as a path). */
export function pixelWay(n, w, lv = 1) {
  const at = spots(n, lv, dotsOf(w)); const points = at.map((p) => [w / 2 + p.x * DOT, p.y * DOT]);
  // It goes behind the landmark it comes to: the line leaves out what lies there.
  const line = (k = n) => points.slice(1, k).map(([x, y], i) => {
    const [a, b] = points[i]; const top = y - HOUSES[houseAt(lv, i + 1)][0] * DOT; let d = '';
    for (let t = 0; t <= 1; t += 1 / 32) {
      const u = 1 - t; const px = u * u * (u + 3 * t) * a + t * t * (t + 3 * u) * x; const py = u * u * u * b + 3 * u * u * t * (b + 34 * DOT) + 3 * u * t * t * (y - 34 * DOT) + t * t * t * y;
      if (py > top && Math.abs(px - x) < 24 * DOT) break;
      d += `${d ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`;
    }
    return d;
  }).join('');
  return { points, height: (at[n - 1].y + FOOT) * DOT, line };
}

/** The same scattered numbers every time, 0 … 1. */
const rnd = (x, y, s = 0) => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const mix = (a, b, t) => a + (b - a) * t;
/** Smooth noise, for patches in the grass. */
function soft(x, y, size, s) {
  const gx = Math.floor(x / size); const gy = Math.floor(y / size); const fx = x / size - gx; const fy = y / size - gy;
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy);
  return mix(mix(rnd(gx, gy, s), rnd(gx + 1, gy, s), u), mix(rnd(gx, gy + 1, s), rnd(gx + 1, gy + 1, s), u), v);
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Spring, summer, autumn, winter: three greens of the ground, tufts, the way (light, dark, edge), water (light, middle, dark, foam).
const S = [
  { g: ['#a8d86e', '#93cb5c', '#7fba4e'], tuft: '#67a340', dot: ['#ffd7e6', '#fff3b8'], way: ['#ecd2a0', '#dfbf87', '#a97f4d'], w: ['#7fd0e8', '#58b6dc', '#3f97c4', '#e4f8ff'] },
  { g: ['#74c25a', '#5fb04c', '#4d9c42'], tuft: '#3a8236', dot: ['#ffe45e', '#ff8f6b'], way: ['#e8cb94', '#d9b67a', '#9c7344'], w: ['#6fcbe6', '#45aad6', '#2f87ba', '#dcf6ff'] },
  { g: ['#e9bd5a', '#dca746', '#c8903a'], tuft: '#a8702c', dot: ['#d9532c', '#f7d774'], way: ['#ecd6ac', '#d8ba88', '#94683f'], w: ['#78bfd6', '#4f9ec2', '#397fa6', '#e6f4f8'] },
  { g: ['#f7fbff', '#e6eff8', '#d3e0ee'], tuft: '#b4c6da', dot: ['#ffffff', '#c9d9ea'], way: ['#d9cbb6', '#c5b49b', '#8d7c69'], w: ['#cfeaf6', '#aed7ec', '#8fc0dc', '#ffffff'] },
].map((s) => ({ ...s, n: { g: s.g.map(rgb), tuft: rgb(s.tuft), dot: s.dot.map(rgb), way: s.way.map(rgb), w: s.w.map(rgb) } }));

// ---------- plants and stones ----------

/** A crown of leaves: dark below, light above, with a few single dots. */
const crown = (r, cx, cy, R, [dark, mid, light, hi]) => { disc(r, cx, cy, R, dark); disc(r, cx - 1, cy - 1, R - 1, mid); disc(r, cx - 2, cy - 2, R - 3, light); for (let k = 0; k < R; k++) { const a = rnd(k, R, 7) * 6.3; const q = rnd(k, R, 8) * (R - 1); r(cx + Math.cos(a) * q, cy + Math.sin(a) * q, 1, 1, k % 2 ? hi : dark); } };
const trunk = (r, x, y, h, c = '#7a4d33') => { r(x, y, 3, h, c); r(x + 2, y, 1, h, '#5c3826'); };
const LEAF = [['#d9709c', '#f093b6', '#ffb9d2', '#ffe2ec'], ['#2f7a3d', '#3f9448', '#5cb356', '#93d46c'], ['#b5431f', '#d8622a', '#f0873a', '#ffc45c'], ['#7f9fb8', '#c3d5e6', '#eef5fb', '#ffffff']];
const tree = (s, big) => thing(big ? 25 : 19, big ? 28 : 21, (r) => { const c = big ? 12 : 9; trunk(r, c - 1, big ? 18 : 13, big ? 9 : 7); crown(r, c, big ? 11 : 8, big ? 10 : 7, LEAF[s]); if (big) crown(r, c - 5, 14, 5, LEAF[s]); });
const pine = (s) => thing(17, 26, (r) => { trunk(r, 7, 20, 5); const [a, b, c] = s === 3 ? ['#3f6b62', '#548278', '#ffffff'] : ['#24624a', '#327a57', '#4c9a68']; for (const [y, w] of [[2, 4], [8, 6], [14, 7]]) for (let k = 0; k < 7; k++) { const h = Math.round((w * (k + 1)) / 7); r(8 - h, y + k, h * 2 + 1, 1, k > 4 ? a : b); r(8 - h, y + k, Math.max(1, s === 3 ? h + 1 : 2), 1, c); } });
const bush = (s) => thing(15, 11, (r) => { crown(r, 5, 6, 3, LEAF[s]); crown(r, 9, 5, 4, LEAF[s]); });
const rock = (s) => thing(12, 9, (r) => { r(2, 3, 8, 5, '#8f8a97'); r(3, 2, 5, 1, '#8f8a97'); r(3, 3, 4, 2, '#c1bcc8'); r(7, 6, 3, 2, '#6d6878'); if (s === 3) r(3, 1, 6, 2, '#fff'); });
const bamboo = (s) => thing(19, 29, (r) => { const [d, m, l] = s === 2 ? ['#8a7a2c', '#b3a046', '#dccb6a'] : ['#2f7a45', '#4f9f4f', '#93d46c']; for (const [x, y] of [[5, 8], [9, 3], [13, 9]]) { r(x, y, 2, 27 - y, m); r(x + 1, y, 1, 27 - y, d); for (let k = y + 5; k < 27; k += 5) r(x, k, 2, 1, l); } for (const [x, y] of [[2, 8], [6, 3], [10, 5], [13, 10], [3, 13], [11, 14]]) { r(x, y, 5, 1, l); r(x + 1, y + 1, 4, 1, m); r(x + 3, y + 2, 2, 1, d); } });
const mountain = (w, h, snow) => thing(w, h, (r) => { for (let y = 1; y < h - 1; y++) { const k = y / h; const a = Math.round((w / 2 - 1) * k + rnd(y, w, 3) * 2); const cx = w / 2; r(cx - a, y, a * 2, 1, '#7b6f8a'); r(cx - a, y, a, 1, '#a498b3'); r(cx + a * 0.35, y, a * 0.65, 1, '#5f5570'); if (k < snow) { r(cx - a, y, a * 2, 1, '#e3ebf5'); r(cx - a, y, a, 1, '#fff'); } else if (k < snow + 0.14 && rnd(y, 1, 5) > 0.4) r(cx - a * 0.6, y, a * 0.7, 1, '#fff'); } });

/** How high the building of chapter `i` (0 …) of level `lv` stands on the map, in CSS pixels. */
export const houseHigh = (lv, i) => HOUSES[houseAt(lv, i)][0] * DOT;

/** A piece of the Great Wall with a gate for the way, as wide as the map. */
const wall = (w, gate) => { const L = []; return { h: 46, lights: L, c: thing(w + 2, 46, (r) => {
  r(0, 22, w + 2, 20, '#b3a493'); r(0, 22, w + 2, 2, '#ddd0bd'); r(0, 39, w + 2, 3, '#8c7d6e'); for (let x = 0; x < w + 2; x += 7) r(x, 17, 4, 5, '#c9bba8'); for (let y = 26; y < 39; y += 4) for (let x = (y % 8 ? 0 : 4) - 2; x < w + 2; x += 8) r(x, y, 7, 1, '#9b8c7c');
  const x = gate - 21; r(x, 14, 42, 28, '#c0b19f'); r(x, 14, 3, 28, '#d9ccba'); r(x + 39, 14, 3, 28, '#988978'); for (let y = 18; y < 40; y += 4) for (let k = x + (y % 8 ? 1 : 4); k < x + 38; k += 8) r(k, y, 6, 1, '#a59685'); r(x + 14, 24, 14, 18, '#3a2f38'); r(x + 16, 22, 10, 2, '#3a2f38'); r(x + 17, 26, 8, 16, '#58474c'); roof(r, gate, 4, 23, 8); win(r, L, x + 6, 19, 3, 5); win(r, L, x + 33, 19, 3, 5); lantern(r, L, x + 9, 27); lantern(r, L, x + 30, 27);
}) }; };
/** A bridge over the river. */
const bridge = () => thing(24, 34, (r) => { r(3, 2, 18, 30, '#c98f58'); for (let y = 2; y < 32; y += 4) { r(3, y, 18, 1, '#e3b27c'); r(3, y + 3, 18, 1, '#8f5a34'); } for (const x of [1, 20]) { r(x, 0, 3, 33, '#c8283c'); r(x, 0, 1, 33, '#ef6b6b'); for (let y = 1; y < 34; y += 10) { r(x - (x > 5 ? 0 : 1), y, 4, 3, '#8d1626'); r(x, y - 1, 2, 1, '#f2b53c'); } } });

/**
 * The land of a level: `n` chapters, `w` dots wide (an even number), its way in the middle.
 * { height in dots, pieces, piece(k): draws piece k: { map, glints } }. `glints` holds the sparkle on the water, or null.
 * `night`: the evening, with lit windows.
 */
function world(lv, w, n, night) {
  const R = (x, y, s) => rnd(x, y, s + lv * 97); const mid = w / 2;
  const at = spots(n, lv, w).map((p) => ({ x: mid + p.x, y: p.y })); const h = at[n - 1].y + FOOT;
  // The seasons change at a crossing: the first river, the wall, the second river.
  const between = (k) => { const i = turns(n)[k - 1]; return Math.round((at[i - 1].y + at[i].y) / 2) - 1; };
  const cross = [{ y: between(1), t: 'sungai' }, { y: between(2) + 5, t: 'tembok' }, { y: between(3), t: 'sungai' }];
  const rivers = cross.filter((c) => c.t === 'sungai');
  const season = (x, y) => { let s = 0; for (const c of cross) if (y + (Math.abs(y - c.y) < 12 ? soft(x, y, 12, 9) * 10 - 5 : 0) > c.y) s++; return s; };
  // The way: 1 its edge, 2 the way itself.
  const mask = new Uint8Array(w * h);
  const stamp = (cx, cy, q, v) => { for (let y = Math.max(0, Math.floor(cy - q)); y <= Math.min(h - 1, cy + q); y++) for (let x = Math.max(0, Math.floor(cx - q)); x <= Math.min(w - 1, cx + q); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= q * q && mask[y * w + x] < v) mask[y * w + x] = v; };
  const line = [];
  for (let i = 0; i < n - 1; i++) { const a = at[i]; const b = at[i + 1]; for (let k = 0; k <= 45; k++) { const t = k / 45; const u = 1 - t; const y1 = a.y + 34; const y2 = b.y - 34; line.push([u ** 3 * a.x + 3 * u * u * t * a.x + 3 * u * t * t * b.x + t ** 3 * b.x, u ** 3 * a.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * b.y]); } }
  for (const [q, v] of [[6.4, 1], [5.2, 2]]) { for (const [x, y] of line) stamp(x, y, q, v); for (const p of at) for (let k = -13; k <= 13; k += 2) stamp(p.x + k, p.y + 1, q, v); }
  const shore = (x, c) => c.y + Math.sin(x / 11 + c.y) * 3 + Math.sin(x / 5.3) * 1.2;
  const wayAt = (y) => { let best = line[0]; for (const p of line) if (Math.abs(p[1] - y) < Math.abs(best[1] - y)) best = p; return Math.round(best[0]); };
  cross.forEach((c) => { c.x = wayAt(c.y); });
  // Something to see beside the way to each chapter, where there is room: away from the plate above it, the house below it and the way.
  const sights = at.slice(0, -1).map((p, i) => {
    const q = at[i + 1]; const near = line.slice(i * 46, i * 46 + 46); let best = null;
    for (let y = p.y + 24; y <= p.y + 60; y += 6) for (let x = 15; x <= w - 15; x += 3) {
      if (cross.some((c) => Math.abs(y - 8 - c.y) < (c.t === 'tembok' ? 38 : 32))) continue;
      let gap = Math.min(y - 26 < p.y + 16 ? Math.abs(x - p.x) - 44 : 9, Math.abs(x - q.x) - 40);
      if (gap > (best?.gap ?? -1)) for (const [a, b] of near) if (b > y - 26 && b < y + 5) gap = Math.min(gap, Math.abs(x - a) - 24);
      if (gap >= 0 && (!best || gap > best.gap)) best = { x, y, gap };
    }
    return best && { ...best, k: i + lv, s: season(best.x, best.y) };
  }).filter(Boolean);
  const kinds = [];
  const kind = (s) => kinds[s] || (kinds[s] = { big: tree(s, true), small: tree(s, false), pine: pine(s), bush: bush(s), rock: rock(s), bamboo: bamboo(s) });

  function ground(g, gl, top, high) {
    const img = g.createImageData(w, high); const d = img.data; let wet = false;
    for (let j = 0; j < high; j++) {
      const y = top + j; const near = rivers.find((c) => Math.abs(y - c.y) < 19); const turn = cross.some((c) => Math.abs(y - c.y) < 12); const s0 = season(0, y);
      for (let x = 0; x < w; x++) {
        const s = S[turn ? season(x, y) : s0].n; const v = mask[y * w + x]; const b = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16; let c;
        const q0 = near ? y - shore(x, near) : 99;
        if (Math.abs(q0) < 13) {
          const e = 13 - Math.abs(q0);
          c = e < 1.4 ? s.w[3] : e < 3.2 ? s.w[0] : q0 < -4 + b * 4 ? s.w[2] : s.w[1];
          if (e > 4 && R(x >> 2, y, 4) > 0.93) c = s.w[0];
          if (e > 4 && R(x >> 2, y, 6) > 0.955 && Math.abs(x - near.x) > 13) { gl.fillStyle = '#fff'; gl.fillRect(x, j, 1, 1); wet = true; }
        } else if (v === 2) c = R(x, y, 1) > 0.93 ? s.way[2] : soft(x, y, 7, 2 + lv) + b * 0.3 > 0.72 ? s.way[1] : s.way[0];
        else if (v === 1) c = s.way[2];
        else {
          const k = soft(x, y, 15, 3 + lv) * 0.7 + soft(x, y, 6, 5 + lv) * 0.3 + (b - 0.5) * 0.16;
          c = k > 0.58 ? s.g[0] : k > 0.4 ? s.g[1] : s.g[2];
          const q = R(x >> 1, y >> 1, 11);
          if (q > 0.985 && !(x & 1)) c = s.tuft; else if (q < 0.006) c = s.dot[y & 1];
        }
        const i = (j * w + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return wet;
  }

  /** Everything that stands between the rows `from` and `to`, as [foot, draw]. */
  function things(g, lights, from, to) {
    const put = []; const on = (foot, tall) => foot + 4 >= from && foot - tall <= to;
    // A house with many windows shines no brighter than one with a few: `dim`.
    const lit = ({ c, lights: list }, left, top) => { const dim = Math.min(1, 5 / list.length); for (const [x, y, a, b, red] of list) lights.push([left + x, top + y, a, b, red, dim, c, x, y]); };
    for (const c of cross) {
      if (!on(c.y + 24, 60)) continue;
      if (c.t === 'sungai') { const t = bridge(); put.push([c.y + 12, () => g.drawImage(t, c.x - 12, c.y - 17)]); } else { const t = wall(w, c.x + 1); put.push([c.y + 18, () => { g.drawImage(t.c, -1, c.y - 24); lit(t, -1, c.y - 24); }]); }
    }
    at.forEach((p, i) => { if (!on(p.y, 60)) return; const t = house(houseAt(lv, i), (i + lv) % 3); const left = Math.round(p.x - t.c.width / 2); put.push([p.y, () => { g.drawImage(t.c, left, p.y - t.h); lit(t, left, p.y - t.h); }]); });
    for (const p of sights) { if (!on(p.y, 34)) continue; const t = sight(p.s, p.k); const left = p.x - (t.c.width >> 1); put.push([p.y, () => { g.fillStyle = 'rgba(30,20,50,.18)'; g.fillRect(left + 1, p.y - 1, t.c.width - 2, 2); g.drawImage(t.c, left, p.y - t.h); lit(t, left, p.y - t.h); }]); }
    // The range of mountains behind the first chapter.
    if (from < 60) for (let k = 0; k < Math.ceil(w / 15) + 1; k++) { const big = 26 + Math.round(R(k, 1, 21) * 16); const y = 34 + Math.round(R(k, 2, 21) * 9); put.push([y - 30, () => g.drawImage(mountain(big + 14, big, 0.4), k * 15 - 16, y - big)]); }
    for (let gy = Math.max(4, Math.floor((from - 8) / 11)); gy < Math.min(h, to + 34) / 11; gy++) for (let gx = -1; gx < w / 13 + 1; gx++) {
      const x = Math.round(gx * 13 + R(gx, gy, 31) * 9 + (gy % 2) * 6); const y = Math.round(gy * 11 + R(gx, gy, 32) * 6);
      const side = Math.min(1, Math.abs(x - mid) / 70);
      if (R(gx, gy, 33) > 0.34 + side * 0.5) continue;
      if (at.some((p) => Math.abs(p.x - x) < 33 && y > p.y - 44 && y < p.y + 24) || sights.some((p) => Math.abs(p.x - x) < 24 && y > p.y - 20 && y < p.y + 26) || cross.some((c) => Math.abs(y - c.y - (c.t === 'tembok' ? 2 : 6)) < (c.t === 'tembok' ? 27 : 24))) continue;
      let near = false; for (let dy = -12; dy <= 6 && !near; dy += 3) for (let dx = -12; dx <= 12; dx += 4) if (x + dx >= 0 && x + dx < w && y + dy < h && mask[(y + dy) * w + x + dx]) { near = true; break; }
      if (near) continue;
      const s = season(x, y); const K = kind(s); const v = R(gx, gy, 34);
      const t = v < 0.42 ? K.big : v < 0.6 ? K.small : v < 0.76 ? K.pine : v < 0.86 ? K.bush : v < 0.93 ? (s === 3 ? K.pine : K.bamboo) : K.rock; const a = t.width > 18 ? 8 : 5;
      put.push([y, () => { g.fillStyle = 'rgba(30,20,50,.22)'; g.fillRect(x - a, y - 1, a * 2, 2); g.fillRect(x - a + 2, y + 1, a * 2 - 4, 1); g.drawImage(t, x - (t.width >> 1), y - t.height + 2); }]);
    }
    return put.sort((a, b) => a[0] - b[0]);
  }

  function piece(k) {
    const top = k * PIECE; const high = Math.min(PIECE, h - top); const map = blank(w, high); const g = map.getContext('2d'); const glints = blank(w, high); const lights = [];
    const wet = ground(g, glints.getContext('2d'), top, high);
    g.translate(0, -top);
    things(g, lights, top, top + high).forEach(([, draw]) => draw());
    if (night) {
      g.globalCompositeOperation = 'multiply'; g.fillStyle = '#a297d6'; g.fillRect(0, top, w, high);
      g.globalCompositeOperation = 'lighter';
      for (const [x, y, a, b, red, dim] of lights) for (const [m, o] of [[8, 0.06], [5, 0.1], [2, 0.14]]) { g.fillStyle = red === 1 ? `rgba(255,120,70,${o * dim})` : `rgba(255,190,90,${o * dim})`; if (red === 2) { g.beginPath(); g.ellipse(x + a / 2, y + b / 2, a / 2 + m, b / 2 + m, 0, 0, 7); g.fill(); continue; } g.fillRect(x - m, y - m + 1, a + m * 2, b + m * 2 - 2); g.fillRect(x - m + 1, y - m, a + m * 2 - 2, b + m * 2); }
      g.globalCompositeOperation = 'source-over';
      for (const [x, y, a, b, red, , c, at0, at1] of lights) { if (red === 2) { g.drawImage(c, at0, at1, a, b, x, y, a, b); continue; } g.fillStyle = red ? '#ff6a4a' : '#ffd883'; g.fillRect(x, y, a, b); g.fillStyle = red ? '#ffc48a' : '#fff0bd'; g.fillRect(x, y, red ? 1 : a, red ? b : 1); }
    }
    return { map, glints: wet ? glints : null, top, high };
  }
  return { h, pieces: Math.ceil(h / PIECE), piece };
}

/* ---------- on the page ---------- */

let land = null; // the one that was shown last: { key, world, done: its pieces }
/**
 * Lays the land into `host` (the box .land at the top of the map) and returns see(top, bottom), in CSS pixels of the page: what
 * lies there is drawn at once, the rest around it soon. Its pieces are kept: coming back to the same map draws nothing.
 */
export function layLand(host, { lv, n, wide, night }) {
  const w = dotsOf(wide); const key = [lv, w, night, n].join('|');
  if (land?.key !== key) land = { key, world: world(lv, w, n, night), done: [] };
  const { world: all, done } = land;
  host.style.width = `${w * DOT}px`; host.style.marginLeft = `${-(w * DOT) / 2}px`; host.style.height = `${all.h * DOT}px`;
  const lay = (k) => {
    const p = done[k] || (done[k] = all.piece(k));
    for (const c of [p.map, p.glints]) { if (!c || c.parentNode === host) continue; c.className = c === p.glints ? 'kilau' : ''; c.style.cssText = `top:${p.top * DOT}px;width:${w * DOT}px;height:${p.high * DOT}px`; host.append(c); }
  };
  let next = 0;
  const see = (top, bottom) => {
    const size = PIECE * DOT; const a = Math.max(0, Math.floor(top / size)); const b = Math.min(all.pieces - 1, Math.floor(bottom / size));
    for (let k = a; k <= b; k++) lay(k);
    clearTimeout(next);
    const soon = [b + 1, b + 2, a - 1, a - 2].filter((k) => k >= 0 && k < all.pieces && done[k]?.map.parentNode !== host);
    if (soon.length) next = setTimeout(() => { if (host.isConnected) { lay(soon[0]); see(top, bottom); } }, 30);
  };
  return see;
}
