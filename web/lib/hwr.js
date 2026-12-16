// Handwriting lookup: matches the strokes a user drew against the stroke medians of ~9,500
// characters (web/hwr.txt, built by scripts/hwr-data.mjs). No network, no model: each drawn
// stroke is resampled to a few points, the drawing and each template are scaled to the same box,
// and strokes are paired up by distance. Stroke order and direction count a little, not a lot,
// because learners often get them wrong.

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

/** Scales a set of strokes (arrays of POINTS points) so the whole drawing's longer side is 1, centred on 0. */
function normalize(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return strokes.map((s) => {
    const f = new Float32Array(POINTS * 2);
    s.forEach(([x, y], i) => { f[i * 2] = (x - cx) / size; f[i * 2 + 1] = (y - cy) / size; });
    return f;
  });
}

/**
 * Parses web/hwr.txt into templates, most common characters first. Each keeps its raw points and,
 * for every k, the box of its first k strokes, so a half-drawn character can be compared with the
 * start of a longer one.
 */
export function parseTemplates(text) {
  const out = [];
  for (const line of text.split('\n')) {
    if (!line || line[0] === '#') continue;
    const tab = line.indexOf('\t');
    const ch = line.slice(0, tab);
    const codes = line.slice(tab + 1).split(' ');
    const m = codes.length;
    const raw = new Float32Array(m * POINTS * 2);
    const frame = new Float32Array(m * 3);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    codes.forEach((c, k) => {
      for (let i = 0; i < POINTS; i++) {
        const x = IDX[c[i * 2]] + 0.5, y = IDX[c[i * 2 + 1]] + 0.5;
        raw[(k * POINTS + i) * 2] = x; raw[(k * POINTS + i) * 2 + 1] = y;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
      frame[k * 3] = (x0 + x1) / 2; frame[k * 3 + 1] = (y0 + y1) / 2; frame[k * 3 + 2] = 1 / (Math.max(x1 - x0, y1 - y0) || 1);
    });
    // Strokes k and k+1 written in one go (the pen does not lift between them), for every pair
    // whose end and start are close enough that people join them when writing fast.
    const joined = new Float32Array(Math.max(0, m - 1) * POINTS * 2);
    const joinable = new Uint8Array(Math.max(0, m - 1));
    for (let k = 0; k + 1 < m; k++) {
      const e = (k * POINTS + POINTS - 1) * 2, st = (k + 1) * POINTS * 2;
      if (Math.hypot(raw[e] - raw[st], raw[e + 1] - raw[st + 1]) > JOIN_GAP) continue;
      joinable[k] = 1;
      const pts = [];
      for (let i = 0; i < POINTS * 2; i++) pts.push([raw[(k * POINTS + i) * 2], raw[(k * POINTS + i) * 2 + 1]]);
      resample(pts).forEach(([x, y], i) => { joined[(k * POINTS + i) * 2] = x; joined[(k * POINTS + i) * 2 + 1] = y; });
    }
    out.push({ ch, n: m, raw, frame, joined, joinable });
  }
  return out;
}

const REVERSED = 0.12; // extra cost for a stroke drawn the wrong way round
const MISSING = 0.45; // cost of a stroke with no partner (drawn or template)
const ORDER = 0.08; // weight of strokes drawn in a different order
const COMMON = 0.03; // tie-break towards common characters
const PREFIX = 0.07; // a drawing that only matches the first strokes of a character ranks a bit lower
const JOIN = 0.02; // extra cost for one drawn stroke standing for two joined template strokes
const JOIN_GAP = 32; // how far apart (on the 64 grid) a stroke's end and the next one's start may be to be joined

/** Distance between drawn stroke `a` and stroke `j` of `b` (both normalized, POINTS points each). */
function strokeCost(a, b, j) {
  let fwd = 0, rev = 0;
  const o = j * POINTS * 2;
  for (let i = 0; i < POINTS; i++) {
    const r = o + (POINTS - 1 - i) * 2;
    const ax = a[i * 2], ay = a[i * 2 + 1];
    let dx = ax - b[o + i * 2], dy = ay - b[o + i * 2 + 1];
    fwd += Math.sqrt(dx * dx + dy * dy);
    dx = ax - b[r]; dy = ay - b[r + 1];
    rev += Math.sqrt(dx * dx + dy * dy);
  }
  return Math.min(fwd, rev + REVERSED * POINTS) / POINTS;
}

/** Copies `count` strokes of `src` into `dst`, seen in the box (cx, cy, iz). */
function place(src, count, cx, cy, iz, dst) {
  for (let i = 0; i < count * POINTS * 2; i += 2) { dst[i] = (src[i] - cx) * iz; dst[i + 1] = (src[i + 1] - cy) * iz; }
}
let TS = new Float64Array(64 * POINTS * 2);
let TJ = new Float64Array(64 * POINTS * 2);

let COST = new Float64Array(256);
let JCOST = new Float64Array(256);
/**
 * How unlike a template the drawing is (0 = identical), using the template's first `m` strokes.
 * Strokes are paired greedily, cheapest first. With fewer drawn strokes than template strokes, a
 * drawn stroke may also stand for two template strokes written without lifting the pen.
 */
function charCost(drawn, tpl, m, bound) {
  const n = drawn.length;
  const join = n < m && m === tpl.n;
  if (COST.length < n * m) COST = new Float64Array(n * m * 2);
  if (join && JCOST.length < n * m) JCOST = new Float64Array(n * m * 2);
  // A lower bound to skip hopeless templates: a drawn stroke costs at least its cheapest partner,
  // or MISSING if left unpaired; template strokes no drawn stroke can cover cost MISSING each.
  let low = m > n ? MISSING * Math.max(0, m - (join ? 2 * n : n)) : 0;
  const f = tpl.frame, cx = f[(m - 1) * 3], cy = f[(m - 1) * 3 + 1], iz = f[(m - 1) * 3 + 2];
  if (TS.length < m * POINTS * 2) { TS = new Float64Array(m * POINTS * 4); TJ = new Float64Array(m * POINTS * 4); }
  place(tpl.raw, m, cx, cy, iz, TS);
  if (join) place(tpl.joined, m - 1, cx, cy, iz, TJ);
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (let j = 0; j < m; j++) { const c = strokeCost(drawn[i], TS, j); COST[i * m + j] = c; if (c < best) best = c; }
    if (join) {
      for (let j = 0; j + 1 < m; j++) {
        const c = tpl.joinable[j] ? strokeCost(drawn[i], TJ, j) + JOIN : Infinity;
        JCOST[i * m + j] = c; if (c < best) best = c;
      }
    }
    low += Math.min(best, MISSING);
    if (low / Math.max(n, m) >= bound) return Infinity; // the rest can only add to it
  }
  const pairI = [], pairJ = [];
  let sum = 0, joins = 0;
  const usedI = new Uint8Array(n), usedJ = new Uint8Array(m);
  for (;;) {
    let bi = -1, bj = -1, bc = Infinity, bjoin = false;
    for (let i = 0; i < n; i++) {
      if (usedI[i]) continue;
      for (let j = 0; j < m; j++) {
        if (usedJ[j]) continue;
        if (COST[i * m + j] < bc) { bc = COST[i * m + j]; bi = i; bj = j; bjoin = false; }
        if (join && j + 1 < m && !usedJ[j + 1] && JCOST[i * m + j] < bc) { bc = JCOST[i * m + j]; bi = i; bj = j; bjoin = true; }
      }
    }
    if (bi < 0) break;
    usedI[bi] = usedJ[bj] = 1; sum += bc; pairI.push(bi); pairJ.push(bj);
    if (bjoin) { usedJ[bj + 1] = 1; joins++; }
    if (sum / Math.max(n, m) >= bound) return Infinity; // already worse than the candidates kept
  }
  const k = pairI.length;
  const units = Math.max(n, m - joins);
  let inv = 0;
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (pairI[a] < pairI[b] && pairJ[a] > pairJ[b]) inv++;
  return (sum + MISSING * (units - k)) / units + (k > 1 ? (ORDER * inv) / ((k * (k - 1)) / 2) : 0);
}

/**
 * The characters that best match a drawing: `strokes` is a list of strokes, each a list of
 * [x, y] points in any units with y pointing down. Returns up to `limit` characters, best first:
 * whole characters with about as many strokes, and characters whose first strokes match, so the
 * one wanted often shows up before it is finished.
 */
export function recognize(templates, strokes, limit = 12) {
  const drawn = strokes.filter((s) => s.length).map((s) => resample(s));
  if (!drawn.length) return [];
  const norm = normalize(drawn);
  const n = norm.length;
  const best = [];
  const total = templates.length;
  // Characters with exactly as many strokes go first: they usually fill the list with good
  // candidates, so the bound gets tight early and most other characters are skipped quickly.
  const order = [];
  templates.forEach((tpl, rank) => { if (tpl.n === n) order.push(rank); });
  templates.forEach((tpl, rank) => { if (tpl.n !== n) order.push(rank); });
  order.forEach((rank) => {
    const tpl = templates[rank];
    if (tpl.n < n - 2) return;
    const tie = (COMMON * rank) / total;
    const bound = best.length === limit ? best[limit - 1][0] - tie : Infinity;
    let cost = tpl.n <= n + 3 ? charCost(norm, tpl, tpl.n, bound) : Infinity;
    if (tpl.n > n) cost = Math.min(cost, charCost(norm, tpl, n, Math.min(cost, bound) - PREFIX) + PREFIX);
    cost += tie;
    if (cost >= bound + tie) return;
    best.push([cost, tpl.ch]);
    best.sort((a, b) => a[0] - b[0]);
    if (best.length > limit) best.pop();
  });
  return best.map(([, ch]) => ch);
}
