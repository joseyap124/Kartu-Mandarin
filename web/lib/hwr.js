// Handwriting lookup: matches the strokes a user drew against the centre lines of the strokes of
// ~9,500 characters (web/hwr.txt, built by scripts/hwr-data.mjs). No network, no model.
//
// How a drawing is compared with a character:
// - Shape. Every stroke is resampled to POINTS points; two strokes are moved onto the same mean
//   point and the distances between their points averaged.
// - Place. People draw the strokes of one part (钅, 兑) where they belong next to each other, but
//   make a part too wide or push the next one aside. So a stroke's place is judged against the
//   strokes before it: what costs is how much its offset from the template differs from theirs.
//   A whole part in the wrong place then costs once, not once for every stroke in it.
// - Order. The strokes are paired in writing order, allowing for neighbours that were joined,
//   split or swapped, and once more in any order, because learners often get the order wrong.
//   The cheaper of the two counts.
// recognize() gives every character a rough score first and compares only the best ones like this.

export const POINTS = 6;
export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const IDX = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]));

/** Resamples a polyline [[x, y], ...] to `n` points evenly spaced along its length. */
export function resample(pts, n = POINTS) {
  if (!pts.length) return [];
  if (pts.length === 1) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const seg = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
  if (!total) return Array.from({ length: n }, () => [pts[0][0], pts[0][1]]);
  const out = [];
  let i = 0, acc = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (i < seg.length - 1 && acc + seg[i] < target) { acc += seg[i]; i++; }
    const t = seg[i] ? Math.min(1, (target - acc) / seg[i]) : 0;
    out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]);
  }
  return out;
}

// All costs are in units of the drawing's longer side. They were tuned together on synthetic
// handwriting and checked on other samples and on human drawings: see CLAUDE.md before changing one.
const REVERSED = 0.038; // a stroke drawn the wrong way round
const SHORT = 1.7; // the shape of a short stroke counts for more, because its distances are smaller
const NEAR = 0.29; // per unit of difference in offset with the strokes before ...
const NEAR_AT = 0.62; // ... levelling off around this difference: that is where another part begins
const FOLLOW = 0.84; // how far the running offset moves towards each new stroke's own
const FAR = 0.08; // per unit of distance from the stroke's place in the whole box
const EXTRA = 0.39; // a drawn stroke that belongs to nothing
const MISSING = 0.12; // a stroke of the character that was not drawn
const JOIN = 0.027; // two strokes of the character written in one go
const JOIN3 = 0.06; // three
const SPLIT = 0.12; // one stroke of the character written as two
const SWAP = 0.058; // a stroke written out of order
const PLACE = 0.34; // like FAR, for the first pairing in any order, when no offsets are known yet
const PREFIX = 0.16; // the drawing matches the first strokes of a longer character
const COMMON = 0.12; // towards common characters: the last one of the list pays all of it
// How far apart a stroke's end and the next one's start may be to be written in one go (1 = the
// character's size): enough for a box's left side and its top (down, back up, across: 日, 目, 用).
const JOIN_GAP = 1.1;
const SPLIT_GAP = 0.12; // the same for one stroke written as two: nearly touching
// Characters compared properly: this many of the best in writing order, and as many in any order.
const SHORTLIST = 60;

const P2 = POINTS * 2;
/** Writes stroke `k` of the points `src` (x, y pairs) as a shape around its mean point into `c`, and the mean point and size into `p`. */
function centre(src, at, c, p, k, cx = 0, cy = 0, iz = 1) {
  let sx = 0, sy = 0, sq = 0;
  const o = k * P2;
  for (let i = 0; i < P2; i += 2) { sx += c[o + i] = (src[at + i] - cx) * iz; sy += c[o + i + 1] = (src[at + i + 1] - cy) * iz; }
  sx /= POINTS; sy /= POINTS;
  for (let i = 0; i < P2; i += 2) { const x = c[o + i] -= sx, y = c[o + i + 1] -= sy; sq += x * x + y * y; }
  p[k * 3] = sx; p[k * 3 + 1] = sy; p[k * 3 + 2] = Math.sqrt(sq / POINTS);
}
const flat = (pts) => { const f = new Float64Array(P2); pts.forEach(([x, y], i) => { f[i * 2] = x; f[i * 2 + 1] = y; }); return f; };

/**
 * Parses web/hwr.txt into [{ ch, n }], most common characters first. The strokes of all characters
 * are kept together in `data`: shape and mean point of each (the character's longer side is 1), the
 * box of a character's strokes up to that one (so a half-drawn character can be compared with the
 * start of a longer one), and its class: strokes of about the same shape, for the rough score.
 */
export function parseTemplates(text) {
  const lines = text.split('\n').filter((l) => l && l[0] !== '#');
  const off = new Int32Array(lines.length + 1);
  lines.forEach((l, r) => { off[r + 1] = off[r] + (l.length - l.indexOf('\t')) / (P2 + 1); });
  const total = off[lines.length];
  const c = new Float32Array(total * P2), p = new Float32Array(total * 3), box = new Float32Array(total * 3), cls = new Uint16Array(total);
  const long = lines.reduce((m, _, r) => Math.max(m, off[r + 1] - off[r]), 0), raw = new Float64Array(long * P2);
  const out = lines.map((line, r) => {
    const tab = line.indexOf('\t'), m = off[r + 1] - off[r], o = off[r];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < m; k++) {
      for (let i = 0; i < P2; i += 2) {
        const x = IDX[line[tab + 1 + k * (P2 + 1) + i]], y = IDX[line[tab + 2 + k * (P2 + 1) + i]];
        raw[k * P2 + i] = x; raw[k * P2 + i + 1] = y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      box[(o + k) * 3] = (x0 + x1) / 2; box[(o + k) * 3 + 1] = (y0 + y1) / 2; box[(o + k) * 3 + 2] = Math.max(x1 - x0, y1 - y0) || 1;
    }
    const e = (o + m - 1) * 3, cx = box[e], cy = box[e + 1], iz = 1 / box[e + 2];
    for (let k = o; k < o + m; k++) {
      centre(raw, (k - o) * P2, c, p, k, cx, cy, iz);
      box[k * 3] = (box[k * 3] - cx) * iz; box[k * 3 + 1] = (box[k * 3 + 1] - cy) * iz; box[k * 3 + 2] *= iz;
    }
    return { ch: line.slice(0, tab), n: m };
  });
  out.data = { off, c, p, box, cls, long, rep: classes(c, cls, total) };
  return out;
}
/** Groups strokes whose start, middle and end lie in the same cells of a coarse grid. Returns the mean shape of every class. */
function classes(c, cls, total) {
  const CELL = 0.11;
  const ids = new Map(), sums = [], counts = [];
  const g = (v) => Math.round(v / CELL) + 16;
  for (let k = 0; k < total; k++) {
    const o = k * P2, mid = P2 / 2 - 2;
    let key = 0;
    for (const v of [c[o], c[o + 1], (c[o + mid] + c[o + mid + 2]) / 2, (c[o + mid + 1] + c[o + mid + 3]) / 2, c[o + P2 - 2], c[o + P2 - 1]]) key = key * 32 + g(v);
    let id = ids.get(key);
    if (id === undefined) { ids.set(key, id = ids.size); sums.push(new Float64Array(P2)); counts.push(0); }
    cls[k] = id; counts[id]++;
    for (let i = 0; i < P2; i++) sums[id][i] += c[o + i];
  }
  const rep = new Float32Array(sums.length * P2);
  sums.forEach((s, id) => s.forEach((v, i) => { rep[id * P2 + i] = v / counts[id]; }));
  return rep;
}

/** The longer side of a drawing's box, and its middle. */
function extent(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { size: Math.max(x1 - x0, y1 - y0) || 1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}
/** Whether stroke `b` starts where stroke `a` ended, more or less, in a drawing of that size. */
const continues = (a, b, size) => Math.hypot(b[0][0] - a[a.length - 1][0], b[0][1] - a[a.length - 1][1]) <= SPLIT_GAP * size;
/**
 * A drawing in its own box (longer side 1): shape, mean point and size of each stroke (c, p), and of
 * each stroke taken as one with the next, if that continues it (c2, p2, near).
 */
function prepare(strokes) {
  const drawn = strokes.map((s) => resample(s)), n = drawn.length, { size, cx, cy } = extent(drawn);
  const d = { n, c: new Float64Array(n * P2), p: new Float64Array(n * 3), c2: new Float64Array(n * P2), p2: new Float64Array(n * 3), near: new Uint8Array(n) };
  drawn.forEach((s, i) => {
    centre(flat(s), 0, d.c, d.p, i, cx, cy, 1 / size);
    if (i + 1 === n || !continues(s, drawn[i + 1], size)) return;
    d.near[i] = 1; centre(flat(resample(s.concat(drawn[i + 1]))), 0, d.c2, d.p2, i, cx, cy, 1 / size);
  });
  return d;
}
/**
 * The ways to read a drawing: as it is, and with strokes that continue each other taken as one, if
 * there are any. Many learners lift the pen at a corner, most of all in 横折 (一 then 丨): once only
 * these are joined, once every stroke that starts where the one before it ended. Some draw a box as
 * four lines in an order of their own; its top and right side belong together (a 横折), whichever
 * came first and whatever was drawn in between (`mixed` counts these).
 */
function readings(strokes) {
  const drawn = strokes.filter((s) => s.length);
  if (!drawn.length) return [];
  const { size } = extent(drawn), ways = [prepare(drawn)];
  const end = (s) => s[s.length - 1];
  const heads = (s, k) => end(s)[k] - s[0][k] > 2 * Math.abs(end(s)[1 - k] - s[0][1 - k]); // k = 0: right, 1: down
  const corner = (top, side) => heads(top, 0) && heads(side, 1) && continues(top, side, size);
  const box = (top, side) => corner(top, side) && drawn.some((s) => s !== side && heads(s, 1) && Math.hypot(s[0][0] - top[0][0], s[0][1] - top[0][1]) <= 2 * SPLIT_GAP * size); // it has a left side
  for (const all of [false, true]) {
    const whole = [];
    let mixed = 0;
    for (const s of drawn) {
      let i = whole.length - 1;
      if (i >= 0 && (all ? continues(whole[i], s, size) : corner(whole[i], s))) { whole.push(whole.pop().concat(s)); continue; }
      while (i >= 0 && !box(whole[i], s) && !box(s, whole[i])) i--;
      if (i < 0) { whole.push(s); continue; }
      const other = whole.splice(i, 1)[0];
      whole.push(corner(s, other) ? s.concat(other) : other.concat(s)); mixed++;
    }
    if (whole.length < ways[ways.length - 1].n) ways.push({ ...prepare(whole), mixed });
  }
  return ways;
}

/** Average distance between the points of stroke `i` of `a` and stroke `j` of `b`, either way round. */
function shape(a, i, b, j, rev) {
  const o = i * P2, u = j * P2;
  let f = 0;
  for (let k = 0; k < P2; k += 2) { const x = a[o + k] - b[u + k], y = a[o + k + 1] - b[u + k + 1]; f += Math.sqrt(x * x + y * y); }
  f /= POINTS;
  if (f <= rev) return f;
  let r = 0;
  for (let k = 0; k < P2; k += 2) { const x = a[o + k] - b[u + P2 - 2 - k], y = a[o + k + 1] - b[u + P2 - 1 - k]; r += Math.sqrt(x * x + y * y); }
  r = r / POINTS + rev;
  return r < f ? r : f;
}

// 1 - e^-x, for x < 8
const SOFT = Float64Array.from({ length: 4097 }, (_, i) => 1 - Math.exp(-i / 512));
/** What it costs that a stroke's offset differs by (x, y) from the running offset `d` strokes before it (`q`: see compare). */
const drift = (x, y, q) => { const v = (Math.sqrt(x * x + y * y) * 512) / (NEAR_AT * q); return NEAR * NEAR_AT * q * (v < 4096 ? SOFT[v | 0] : 1); };

// Work space of compare(): shape costs of the drawn strokes (rows) with single strokes of the
// character (A), with two and three of them written in one go (B, C), and of two drawn strokes
// with one (D); then the table of the pairing in writing order.
let A, B, C, D, best, ox, oy, how;
let c2, p2, c3, p3;
let room = 0;
function makeRoom(n, m) {
  if (room >= (n + 1) * (m + 1)) return;
  room = (n + 1) * (m + 1) * 2;
  [A, B, C, D, best, ox, oy] = Array.from({ length: 7 }, () => new Float64Array(room));
  how = new Uint8Array(room);
  [c2, c3] = [new Float64Array(room * P2), new Float64Array(room * P2)]; [p2, p3] = [new Float64Array(room * 3), new Float64Array(room * 3)];
}
const one = 1, two = 2, three = 3, halves = 4, swapped = 5, extra = 6, missing = 7; // how a cell of the table was reached

/** Strokes at..at+len-1 of the templates written in one go, as stroke `k` of c, p. False when two of them are too far apart. */
function joined(t, at, len, c, p, k) {
  const pts = [];
  for (let s = at; s < at + len; s++) {
    for (let i = s * P2; i < (s + 1) * P2; i += 2) pts.push([t.c[i] + t.p[s * 3], t.c[i + 1] + t.p[s * 3 + 1]]);
    if (s > at) { const [a, b] = pts.slice(-POINTS - 1, -POINTS + 1); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > JOIN_GAP) return false; }
  }
  centre(flat(resample(pts)), 0, c, p, k);
  return true;
}

/**
 * How unlike the first `m` strokes of character `r` the drawing is: the sum over its strokes (0 = the same).
 * `d` is the drawing at the size those strokes have in the whole character, `q` (1 = whole).
 * With `pairs`, an empty list, the strokes that belong together are put in it: [drawn, of the character, kind].
 */
function compare(t, r, m, d, q, pairs = null) {
  const n = d.n, o = t.off[r], w = m + 1;
  makeRoom(n, m);
  const whole = m === t.off[r + 1] - o, joins = whole && n < m, joins3 = whole && n < m - 1, splits = whole && n > 1;
  const rev = REVERSED * q, short = (size) => 1 + SHORT * (0.2 - size / q);
  for (let j = 0; j < m; j++) {
    const s = short(t.p[(o + j) * 3 + 2]);
    const b = joins && j + 1 < m && joined(t, o + j, 2, c2, p2, j), c = joins3 && j + 2 < m && b && joined(t, o + j, 3, c3, p3, j);
    for (let i = 0; i < n; i++) {
      const z = i * m + j;
      A[z] = shape(d.c, i, t.c, o + j, rev) * s;
      B[z] = b ? (shape(d.c, i, c2, j, rev) + JOIN * q) * s : Infinity;
      C[z] = c ? (shape(d.c, i, c3, j, rev) + JOIN3 * q) * s : Infinity;
      D[z] = splits && d.near[i] ? shape(d.c2, i, t.c, o + j, rev) * s + SPLIT * q : Infinity;
    }
  }
  // In writing order: best[i, j] is the cost of the first i drawn strokes against the first j of
  // the character, ox and oy the running offset there.
  best.fill(Infinity, 0, (n + 1) * w); best[0] = ox[0] = oy[0] = 0;
  const step = (to, from, cost, x, y, kind) => {
    if (best[from] + cost >= best[to]) return;
    const dx = x - ox[from], dy = y - oy[from], v = best[from] + cost + drift(dx, dy, q) + FAR * Math.sqrt(x * x + y * y);
    if (v < best[to]) { best[to] = v; ox[to] = ox[from] + dx * FOLLOW; oy[to] = oy[from] + dy * FOLLOW; how[to] = kind; }
  };
  const skip = (to, from, cost, kind) => { if (best[from] + cost < best[to]) { best[to] = best[from] + cost; ox[to] = ox[from]; oy[to] = oy[from]; how[to] = kind; } };
  const wide = 2 + Math.max(0, m - n);
  for (let i = 0; i <= n; i++) {
    for (let j = Math.max(0, i - 2); j <= Math.min(m, i + wide); j++) {
      const at = i * w + j, a = (i - 1) * 3, b = (o + j - 1) * 3;
      if (i && j) {
        const x = d.p[a] - t.p[b], y = d.p[a + 1] - t.p[b + 1], z = (i - 1) * m + j - 1;
        step(at, at - w - 1, A[z], x, y, one);
        if (j > 1 && B[z - 1] < Infinity) step(at, at - w - 2, B[z - 1], d.p[a] - p2[(j - 2) * 3], d.p[a + 1] - p2[(j - 2) * 3 + 1], two);
        if (j > 2 && C[z - 2] < Infinity) step(at, at - w - 3, C[z - 2], d.p[a] - p3[(j - 3) * 3], d.p[a + 1] - p3[(j - 3) * 3 + 1], three);
        if (i > 1 && D[z - m] < Infinity) step(at, at - 2 * w - 1, D[z - m], d.p2[a - 3] - t.p[b], d.p2[a - 2] - t.p[b + 1], halves);
        if (i > 1 && j > 1) {
          const x1 = d.p[a] - t.p[b - 3], y1 = d.p[a + 1] - t.p[b - 2], x2 = d.p[a - 3] - t.p[b], y2 = d.p[a - 2] - t.p[b + 1], mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
          const c = SWAP * q + A[z - 1] + A[z - m];
          if (best[at - 2 * w - 2] + c < best[at]) step(at, at - 2 * w - 2, c + drift(x1 - x2, y1 - y2, q) + FAR * (Math.hypot(x1, y1) + Math.hypot(x2, y2) - Math.hypot(mx, my)), mx, my, swapped);
        }
      }
      if (j) skip(at, at - 1, MISSING * q, missing);
      if (i) skip(at, at - w, EXTRA * q, extra);
    }
  }
  const ordered = best[n * w + m];
  const free = anyOrder(t, o, m, d, q, ordered, pairs);
  if (pairs && free === ordered) {
    pairs.length = 0;
    for (let i = n, j = m; i || j;) {
      const h = how[i * w + j];
      if (h === one) pairs.push([--i, --j, h]);
      else if (h === two || h === three) { i--; j -= h; pairs.push([i, j, h]); }
      else if (h === halves) { i -= 2; j--; pairs.push([i, j, h]); }
      else if (h === swapped) { i -= 2; j -= 2; pairs.push([i + 1, j, one], [i, j + 1, one]); }
      else if (h === extra) i--; else j--;
    }
  }
  return free / q;
}

const E = [[], [], [], [], []]; // cost of each kind of pair in anyOrder(), with its place
/**
 * The cost of compare() with the strokes paired in any order, or `ordered` if that is lower. Cheapest
 * pairs first, then improved by swapping partners; a second round judges each stroke's place by the
 * offsets its neighbours got in the first.
 */
function anyOrder(t, o, m, d, q, ordered, pairs) {
  const n = d.n, nm = n * m;
  const kinds = [[one, A, d.p, t.p, o]]; // kind, shape costs, mean points of the drawn strokes and of the character's, first of these
  if (n < m) kinds.push([two, B, d.p, p2, 0]);
  if (n < m - 1) kinds.push([three, C, d.p, p3, 0]);
  if (n > m) kinds.push([halves, D, d.p2, t.p, o]);
  const lx = new Float64Array(m), ly = new Float64Array(m);
  let low = ordered;
  for (let round = 0; round < 2; round++) {
    for (const [k, S, a, b, bo] of kinds) {
      for (let i = 0, z = 0; i < n; i++) {
        for (let j = 0; j < m; j++, z++) {
          if (S[z] === Infinity) { E[k][z] = Infinity; continue; }
          const x = a[i * 3] - b[(bo + j) * 3], y = a[i * 3 + 1] - b[(bo + j) * 3 + 1], far = Math.sqrt(x * x + y * y);
          E[k][z] = S[z] + (round ? drift(x - lx[j], y - ly[j], q) + FAR * far : PLACE * far);
        }
      }
    }
    const goneI = new Uint8Array(n), goneJ = new Uint8Array(m), made = [];
    for (;;) {
      let bz = -1, bk = 0, bc = (EXTRA + MISSING) * q; // dearer than leaving both without a partner: no pair
      for (const [k] of kinds) {
        const e = E[k];
        for (let z = 0; z < nm; z++) {
          if (e[z] >= bc) continue;
          const i = (z / m) | 0, j = z - i * m;
          if (goneI[i] || goneJ[j] || (k === two && goneJ[j + 1]) || (k === three && (goneJ[j + 1] || goneJ[j + 2])) || (k === halves && goneI[i + 1])) continue;
          bc = e[z]; bz = z; bk = k;
        }
      }
      if (bz < 0) break;
      const i = (bz / m) | 0, j = bz - i * m;
      goneI[i] = goneJ[j] = 1;
      if (bk === halves) goneI[i + 1] = 1; else for (let k = 1; k < bk; k++) goneJ[j + k] = 1;
      made.push([i, j, bk]);
    }
    const e = E[one];
    for (let again = true, r = 0; again && r < 20; r++) {
      again = false;
      for (let a = 0; a < made.length; a++) {
        const u = made[a];
        if (u[2] !== one) continue;
        for (let b = a + 1; b < made.length; b++) {
          const v = made[b];
          if (v[2] !== one || e[u[0] * m + v[1]] + e[v[0] * m + u[1]] >= e[u[0] * m + u[1]] + e[v[0] * m + v[1]] - 1e-9) continue;
          const j = u[1]; u[1] = v[1]; v[1] = j; again = true;
        }
        for (let j = 0; j < m; j++) if (!goneJ[j] && e[u[0] * m + j] < e[u[0] * m + u[1]] - 1e-9) { goneJ[u[1]] = 0; goneJ[j] = 1; u[1] = j; again = true; }
      }
    }
    // The cost of these pairs, read in the character's order; strokes outside the longest run
    // that is still in order were written out of turn.
    made.sort((a, b) => a[1] - b[1]);
    const used = (k) => kinds.find((e) => e[0] === k);
    const at = made.map(([i, j, k]) => { const [, , a, b, bo] = used(k); return [a[i * 3] - b[(bo + j) * 3], a[i * 3 + 1] - b[(bo + j) * 3 + 1]]; });
    let sum = 0, rx = 0, ry = 0;
    const run = [];
    made.forEach(([i, j, k], z) => {
      const [x, y] = at[z], dx = x - rx, dy = y - ry;
      sum += used(k)[1][i * m + j] + drift(dx, dy, q) + FAR * Math.sqrt(x * x + y * y);
      rx += dx * FOLLOW; ry += dy * FOLLOW;
      let l = 0; while (l < run.length && run[l] < i) l++; run[l] = i;
    });
    for (const g of goneI) if (!g) sum += EXTRA * q;
    for (const g of goneJ) if (!g) sum += MISSING * q;
    sum += SWAP * q * (made.length - run.length);
    if (sum < low) { low = sum; if (pairs) { pairs.length = 0; pairs.push(...made); } }
    if (round || !made.length) break;
    for (let j = 0; j < m; j++) {
      let sx = 0, sy = 0, sw = 0;
      made.forEach((u, z) => { const far = Math.abs(u[1] - j); if (far > 2) return; const v = far === 1 ? 1 : 0.5; sx += v * at[z][0]; sy += v * at[z][1]; sw += v; });
      if (sw) { lx[j] = sx / sw; ly[j] = sy / sw; }
    }
  }
  return low;
}

/** Keeps the `size` lowest of the [cost, rank] pairs offered to it. */
function lowest(size) {
  const list = [];
  return {
    list,
    limit: Infinity,
    offer(cost, rank) {
      if (cost >= this.limit) return;
      let i = list.length;
      list.push(null);
      for (; i > 0 && list[i - 1][0] > cost; i--) list[i] = list[i - 1];
      list[i] = [cost, rank];
      if (list.length > size) list.pop();
      if (list.length === size) this.limit = list[size - 1][0];
    },
  };
}

// Weights of the rough score. Distances are |x| + |y| there; the weights allow for that.
const R_PLACE = 0.36, R_NEAR = 0.24, R_NEAR_MAX = 0.14, R_FAR = 0.035, R_EXTRA = 0.35, R_MISSING = 0.06, R_PREFIX = 0.12, R_COMMON = 0.12;
let rows = null; // two rows of the table of roughOrder(): cost and running offset
/** Rough cost of the drawing against `m` strokes whose classes start at `o`, with every stroke given its nearest partner. */
function roughNearest(T, K, cls, o, m, n, xy, tx, ty, sum, limit) {
  for (let i = 0; i < n && sum < limit; i++) {
    const x = xy[i * 3], y = xy[i * 3 + 1], row = i * K;
    let low = Infinity;
    for (let j = 0; j < m; j++) {
      const c = T[row + cls[o + j]] + R_PLACE * (Math.abs(x - tx[j]) + Math.abs(y - ty[j]));
      if (c < low) low = c;
    }
    sum += low;
  }
  return sum;
}
/** The same in writing order: compare()'s table with single strokes only, a row at a time. */
function roughOrder(T, K, cls, o, m, n, xy, tx, ty, add, limit) {
  let [u, ux, uy, v, vx, vy] = rows;
  const wide = 2 + Math.max(0, m - n);
  for (let j = 0; j <= m; j++) { u[j] = j <= wide ? add + j * R_MISSING : Infinity; ux[j] = uy[j] = 0; }
  for (let i = 1; i <= n; i++) {
    const x = xy[i * 3 - 3], y = xy[i * 3 - 2], row = (i - 1) * K, lo = Math.max(1, i - 2), hi = Math.min(m, i + wide);
    let left = i <= 2 ? add + i * R_EXTRA : Infinity, lx = 0, ly = 0, min = left;
    v[lo - 1] = left; vx[lo - 1] = vy[lo - 1] = 0;
    for (let j = lo; j <= hi; j++) {
      const dx = x - tx[j - 1], dy = y - ty[j - 1], ex = dx - ux[j - 1], ey = dy - uy[j - 1];
      let b = R_NEAR * (Math.abs(ex) + Math.abs(ey));
      if (b > R_NEAR_MAX) b = R_NEAR_MAX;
      b += u[j - 1] + T[row + cls[o + j - 1]] + R_FAR * (Math.abs(dx) + Math.abs(dy));
      let bx = ux[j - 1] + ex * 0.7, by = uy[j - 1] + ey * 0.7;
      if (left + R_MISSING < b) { b = left + R_MISSING; bx = lx; by = ly; }
      if (u[j] + R_EXTRA < b) { b = u[j] + R_EXTRA; bx = ux[j]; by = uy[j]; }
      v[j] = left = b; vx[j] = lx = bx; vy[j] = ly = by;
      if (b < min) min = b;
    }
    if (min >= limit) return Infinity;
    if (hi < m) v[hi + 1] = Infinity;
    let z = u; u = v; v = z; z = ux; ux = vx; vx = z; z = uy; uy = vy; vy = z;
  }
  return u[m];
}

/**
 * The ranks of the characters worth comparing properly, from a rough score for all of them: the
 * SHORTLIST best when the strokes are taken in writing order, and when every stroke is given its
 * nearest partner. Rough because a stroke's shape is that of its class (see parseTemplates), so
 * the shape costs of a drawing fit in a small table that is made once per size. Without `ahead`
 * only characters with about as many strokes count, not longer ones that begin like the drawing.
 */
function shortlist(t, d, ahead = true) {
  const { off, p, box, cls, rep, long } = t, N = off.length - 1, n = d.n, K = rep.length / P2;
  const first = lowest(SHORTLIST), any = lowest(SHORTLIST);
  const tables = [];
  const table = (size) => { // costs of the drawing at this size against every class; a table serves sizes up to 9% off
    const step = Math.round(-4 * Math.log2(size));
    if (tables[step]) return tables[step];
    const s = 2 ** (-step / 4), T = tables[step] = new Float32Array(n * K), c = d.c.map((v) => v * s);
    for (let i = 0; i < n; i++) for (let k = 0; k < K; k++) T[i * K + k] = shape(c, i, rep, k, REVERSED * s) / s;
    return T;
  };
  if (!rows || rows[0].length <= long) rows = Array.from({ length: 6 }, () => new Float64Array(long + 2));
  const tx = new Float64Array(long), ty = new Float64Array(long);
  let inOrder = 0, nearest = 0;
  const rough = (r, m, size, cx, cy, add) => {
    const T = table(size), o = off[r];
    for (let j = 0, a = o * 3; j < m; j++, a += 3) { tx[j] = (p[a] - cx) / size; ty[j] = (p[a + 1] - cy) / size; }
    const uneven = 0.7 * (Math.max(0, m - n) * R_MISSING + Math.max(0, n - m) * R_EXTRA);
    nearest = Math.min(nearest, roughNearest(T, K, cls, o, m, n, d.p, tx, ty, add + uneven, any.limit));
    inOrder = Math.min(inOrder, roughOrder(T, K, cls, o, m, n, d.p, tx, ty, add, first.limit));
  };
  const score = (r) => {
    const m = off[r + 1] - off[r], common = (R_COMMON * r) / N;
    if (m < n - 2) return;
    inOrder = nearest = Infinity;
    if (m <= n + 3) rough(r, m, 1, 0, 0, common);
    if (m > n && ahead) { const b = (off[r] + n - 1) * 3; rough(r, n, box[b + 2], box[b], box[b + 1], common + R_PREFIX); }
    first.offer(inOrder, r); any.offer(nearest, r);
  };
  // Characters with as many strokes first: they soon fill the lists with good candidates, and
  // most others are given up after a few strokes.
  for (let r = 0; r < N; r++) if (off[r + 1] - off[r] === n) score(r);
  for (let r = 0; r < N; r++) if (off[r + 1] - off[r] !== n) score(r);
  return new Set([...first.list, ...any.list].map((e) => e[1]));
}

/** The drawing at the size and place of the first strokes of a character, whose box is x, y, size. */
function inBox(d, x, y, size) {
  const e = { ...d, c: d.c.map((v) => v * size), p: new Float64Array(d.p.length) }; // joined strokes are for whole characters only
  for (let i = 0; i < d.p.length; i += 3) { e.p[i] = d.p[i] * size + x; e.p[i + 1] = d.p[i + 1] * size + y; e.p[i + 2] = d.p[i + 2] * size; }
  return e;
}

/** The cost of taking reading `d` of a drawing of `n` strokes for character `r`, whole or not yet finished, per drawn stroke. */
function costOf(t, r, d, n) {
  const m = t.off[r + 1] - t.off[r];
  let cost = m <= d.n + 3 ? compare(t, r, m, d, 1) : Infinity;
  if (m > d.n) { const b = (t.off[r] + d.n - 1) * 3; cost = Math.min(cost, compare(t, r, d.n, inBox(d, t.box[b], t.box[b + 1], t.box[b + 2]), t.box[b + 2]) + PREFIX); }
  return (cost + SPLIT * (n - d.n) + (COMMON * r) / (t.off.length - 1)) / n;
}

/**
 * The characters that best match a drawing: `strokes` is a list of strokes, each a list of
 * [x, y] points in any units with y pointing down. Returns up to `limit` characters, best first:
 * whole characters with about as many strokes, and characters whose first strokes match, so the
 * one wanted often shows up before it is finished.
 */
export function recognize(templates, strokes, limit = 12) {
  const t = templates.data, ways = readings(strokes), costs = new Map();
  for (const d of ways) {
    for (const r of shortlist(t, d, d === ways[0])) {
      const cost = costOf(t, r, d, ways[0].n);
      if (!(costs.get(r) <= cost)) costs.set(r, cost);
    }
  }
  return [...costs].sort((a, b) => a[1] - b[1]).slice(0, limit).map(([r]) => templates[r].ch);
}

const LONG = 0.25; // strokes shorter than this (dots, short ticks) have no clear direction to check
const ranks = new WeakMap();
/**
 * How a drawing of `ch` was written: `order` counts drawn strokes that come after a stroke which
 * belongs later in the character, `reversed` counts long strokes drawn the wrong way round. The
 * strokes are paired as recognize() pairs them, so only an order that explains the drawing clearly
 * better than the right one counts as wrong. null when `ch` has no template.
 */
export function strokeCheck(templates, strokes, ch) {
  if (!ranks.has(templates)) ranks.set(templates, new Map(templates.map((c, r) => [c.ch, r])));
  const r = ranks.get(templates).get(ch), t = templates.data;
  if (r === undefined) return null;
  const ways = readings(strokes);
  if (!ways.length) return null;
  let d = null, pairs = null, low = Infinity;
  for (const way of ways) {
    const p = [], cost = compare(t, r, templates[r].n, way, 1, p) + SPLIT * (ways[0].n - way.n);
    if (cost < low) { low = cost; d = way; pairs = p; }
  }
  let order = d.mixed || 0, reversed = 0, last = -1;
  for (const [i, j, kind] of pairs.sort((a, b) => a[0] - b[0])) {
    if (j < last) order++; else last = j;
    const a = i * P2, b = (t.off[r] + j) * P2, e = P2 - 2, x = t.c[b + e] - t.c[b], y = t.c[b + e + 1] - t.c[b + 1];
    if (kind === one && Math.hypot(x, y) > LONG && (d.c[a + e] - d.c[a]) * x + (d.c[a + e + 1] - d.c[a + 1]) * y < 0) reversed++;
  }
  return { order, reversed };
}
