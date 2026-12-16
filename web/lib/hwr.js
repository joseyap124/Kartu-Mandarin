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
    out.push({ ch, n: m, raw, frame });
  }
  return out;
}

const REVERSED = 0.12; // extra cost for a stroke drawn the wrong way round
const MISSING = 0.45; // cost of a stroke with no partner (drawn or template)
const ORDER = 0.08; // weight of strokes drawn in a different order
const COMMON = 0.03; // tie-break towards common characters
const PREFIX = 0.07; // a drawing that only matches the first strokes of a character ranks a bit lower

/** Distance between drawn stroke `a` (normalized) and template stroke `j` seen in the box (cx, cy, iz). */
function strokeCost(a, raw, j, cx, cy, iz) {
  let fwd = 0, rev = 0;
  const o = j * POINTS * 2;
  for (let i = 0; i < POINTS; i++) {
    const r = o + (POINTS - 1 - i) * 2;
    const bx = (raw[o + i * 2] - cx) * iz, by = (raw[o + i * 2 + 1] - cy) * iz;
    const rx = (raw[r] - cx) * iz, ry = (raw[r + 1] - cy) * iz;
    let dx = a[i * 2] - bx, dy = a[i * 2 + 1] - by;
    fwd += Math.sqrt(dx * dx + dy * dy);
    dx = a[i * 2] - rx; dy = a[i * 2 + 1] - ry;
    rev += Math.sqrt(dx * dx + dy * dy);
  }
  return Math.min(fwd, rev + REVERSED * POINTS) / POINTS;
}

let COST = new Float64Array(256);
/** How unlike a template the drawing is (0 = identical). Strokes are paired greedily, cheapest first. */
function charCost(drawn, tpl, m, bound) {
  const n = drawn.length, big = Math.max(n, m), k = Math.min(n, m);
  if (COST.length < n * m) COST = new Float64Array(n * m * 2);
  // A lower bound to skip hopeless templates: a drawn stroke costs at least its nearest template
  // stroke, or MISSING if left unpaired; extra template strokes cost MISSING each.
  let low = m > n ? MISSING * (m - n) : 0;
  const f = tpl.frame, cx = f[(m - 1) * 3], cy = f[(m - 1) * 3 + 1], iz = f[(m - 1) * 3 + 2];
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (let j = 0; j < m; j++) { const c = strokeCost(drawn[i], tpl.raw, j, cx, cy, iz); COST[i * m + j] = c; if (c < best) best = c; }
    low += Math.min(best, MISSING);
  }
  if (low / big >= bound) return Infinity;
  const pairI = [], pairJ = [];
  let sum = 0;
  const usedI = new Uint8Array(n), usedJ = new Uint8Array(m);
  for (let step = 0; step < k; step++) {
    let bi = -1, bj = -1, bc = Infinity;
    for (let i = 0; i < n; i++) {
      if (usedI[i]) continue;
      for (let j = 0; j < m; j++) if (!usedJ[j] && COST[i * m + j] < bc) { bc = COST[i * m + j]; bi = i; bj = j; }
    }
    usedI[bi] = usedJ[bj] = 1; sum += bc; pairI.push(bi); pairJ.push(bj);
  }
  let inv = 0;
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (pairI[a] < pairI[b] && pairJ[a] > pairJ[b]) inv++;
  return (sum + MISSING * (big - k)) / big + (k > 1 ? (ORDER * inv) / ((k * (k - 1)) / 2) : 0);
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
  templates.forEach((tpl, rank) => {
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
