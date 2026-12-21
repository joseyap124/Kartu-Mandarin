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

const P2 = POINTS * 2;
/** Stores the mean of a stroke's points after them (each stroke array has room for it). */
function centre(f) {
  let x = 0, y = 0;
  for (let i = 0; i < P2; i += 2) { x += f[i]; y += f[i + 1]; }
  f[P2] = x / POINTS; f[P2 + 1] = y / POINTS;
  return f;
}

/**
 * Scales a set of strokes (arrays of POINTS points) so the whole drawing's longer side is 1, centred
 * on 0. Each stroke comes back as POINTS x, y pairs followed by the mean point.
 */
function normalize(strokes) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of strokes) for (const [x, y] of s) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const size = Math.max(x1 - x0, y1 - y0) || 1;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return strokes.map((s) => {
    const f = new Float32Array(P2 + 2);
    s.forEach(([x, y], i) => { f[i * 2] = (x - cx) / size; f[i * 2 + 1] = (y - cy) / size; });
    return centre(f);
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
const MISSING = 0.35; // cost of a stroke with no partner (drawn or template)
// A stroke's shape and its place are compared apart: the shape point by point once both strokes
// are moved onto the same mean point, the place as the distance between the mean points, weighted
// PLACE. People draw a stroke's shape more faithfully than where it goes.
const PLACE = 0.7;
const ORDER = 0.08; // weight of strokes drawn in a different order
const COMMON = 0.03; // tie-break towards common characters
const PREFIX = 0.07; // a drawing that only matches the first strokes of a character ranks a bit lower
const JOIN = 0.02; // extra cost for one drawn stroke standing for two joined template strokes
// How far apart (on the 64 grid) a stroke's end and the next one's start may be to be joined. Wide
// enough for a box's left side and its top written in one go (down, back up, across: 日, 目, 用).
const JOIN_GAP = 48;
// Two drawn strokes standing for one template stroke (a 横折 written as 一 then 丨), when the second
// starts within SPLIT_GAP (1 = the drawing's size) of where the first ended.
const SPLIT = 0.02;
const SPLIT_GAP = 0.12;
// People often get the proportions of a character's parts wrong: a wide 钅 leaves 兑 squeezed into
// the right third. So the best SHORTLIST candidates are compared again with the drawing bent at a
// knot (the part left of / above it stretched or squeezed, the rest the other way), costing BEND
// per unit of shift. Measured on synthetic drawings with uneven parts: top-1 86% -> 95% (average
// drawings), 67% -> 81% (sloppy); about the same on evenly proportioned ones.
const SHORTLIST = 40;
const BEND = 0.15;
const KNOTS = [0.4, 0.5, 0.6]; // where the bend is, as a fraction of the drawing's width or height
const SHIFTS = [-0.2, -0.1, 0.1, 0.2]; // how far the knot moves, same units

/**
 * Distance between drawn stroke `a` (normalized, with its mean point) and stroke `j` of `b` (POINTS
 * points each, mean points in `mid`).
 */
function strokeCost(a, b, j, mid) {
  const mx = a[P2] - mid[j * 2], my = a[P2 + 1] - mid[j * 2 + 1];
  let fwd = 0, rev = 0;
  const o = j * P2;
  for (let i = 0; i < POINTS; i++) {
    const r = o + (POINTS - 1 - i) * 2;
    const ax = a[i * 2] - mx, ay = a[i * 2 + 1] - my;
    let dx = ax - b[o + i * 2], dy = ay - b[o + i * 2 + 1];
    fwd += Math.sqrt(dx * dx + dy * dy);
    dx = ax - b[r]; dy = ay - b[r + 1];
    rev += Math.sqrt(dx * dx + dy * dy);
  }
  return Math.min(fwd, rev + REVERSED * POINTS) / POINTS + PLACE * Math.sqrt(mx * mx + my * my);
}

/** Copies `count` strokes of `src` into `dst`, seen in the box (cx, cy, iz), and their mean points into `mid`. */
function place(src, count, cx, cy, iz, dst, mid) {
  for (let k = 0; k < count; k++) {
    let sx = 0, sy = 0;
    for (let i = k * P2; i < (k + 1) * P2; i += 2) {
      const x = (src[i] - cx) * iz, y = (src[i + 1] - cy) * iz;
      dst[i] = x; dst[i + 1] = y; sx += x; sy += y;
    }
    mid[k * 2] = sx / POINTS; mid[k * 2 + 1] = sy / POINTS;
  }
}
let TS = new Float64Array(64 * P2), TSM = new Float64Array(64 * 2);
let TJ = new Float64Array(64 * P2), TJM = new Float64Array(64 * 2);

let COST = new Float64Array(256);
let JCOST = new Float64Array(256);
let SCOST = new Float64Array(256);

/** For each drawn stroke i whose next stroke starts about where it ends: the two as one stroke (else null). */
function splitPairs(norm) {
  const out = [];
  for (let i = 0; i + 1 < norm.length; i++) {
    const a = norm[i], b = norm[i + 1];
    if (Math.hypot(b[0] - a[P2 - 2], b[1] - a[P2 - 1]) > SPLIT_GAP) { out.push(null); continue; }
    const pts = [];
    for (const st of [a, b]) for (let k = 0; k < P2; k += 2) pts.push([st[k], st[k + 1]]);
    const f = new Float32Array(P2 + 2);
    resample(pts).forEach(([x, y], k) => { f[k * 2] = x; f[k * 2 + 1] = y; });
    out.push(centre(f));
  }
  return out;
}
/**
 * How unlike a template the drawing is (0 = identical), using the template's first `m` strokes.
 * Strokes are paired greedily, cheapest first. With fewer drawn strokes than template strokes, a
 * drawn stroke may also stand for two template strokes written without lifting the pen; with more,
 * two drawn strokes (from `drawn.split`, see splitPairs) may stand for one template stroke.
 */
function charCost(drawn, tpl, m, bound, out = null) {
  const n = drawn.length;
  const join = n < m && m === tpl.n;
  const split = !out && n > m && m === tpl.n ? drawn.split : null;
  if (COST.length < n * m) COST = new Float64Array(n * m * 2);
  if (join && JCOST.length < n * m) JCOST = new Float64Array(n * m * 2);
  if (split && SCOST.length < n * m) SCOST = new Float64Array(n * m * 2);
  let prevSplit = Infinity;
  // A lower bound to skip hopeless templates: a drawn stroke costs at least its cheapest partner
  // (half of a split pair's cost), or MISSING if left unpaired; template strokes no drawn stroke
  // can cover cost MISSING each.
  let low = m > n ? MISSING * Math.max(0, m - (join ? 2 * n : n)) : 0;
  const f = tpl.frame, cx = f[(m - 1) * 3], cy = f[(m - 1) * 3 + 1], iz = f[(m - 1) * 3 + 2];
  if (TS.length < m * P2) { TS = new Float64Array(m * P2 * 2); TJ = new Float64Array(m * P2 * 2); TSM = new Float64Array(m * 4); TJM = new Float64Array(m * 4); }
  place(tpl.raw, m, cx, cy, iz, TS, TSM);
  if (join) place(tpl.joined, m - 1, cx, cy, iz, TJ, TJM);
  for (let i = 0; i < n; i++) {
    let best = Infinity;
    for (let j = 0; j < m; j++) { const c = strokeCost(drawn[i], TS, j, TSM); COST[i * m + j] = c; if (c < best) best = c; }
    if (join) {
      for (let j = 0; j + 1 < m; j++) {
        const c = tpl.joinable[j] ? strokeCost(drawn[i], TJ, j, TJM) + JOIN : Infinity;
        JCOST[i * m + j] = c; if (c < best) best = c;
      }
    }
    if (split) {
      let bs = Infinity;
      for (let j = 0; j < m; j++) { const c = split[i] ? strokeCost(split[i], TS, j, TSM) + SPLIT : Infinity; SCOST[i * m + j] = c; if (c < bs) bs = c; }
      best = Math.min(best, bs / 2, prevSplit / 2); prevSplit = bs;
    }
    low += Math.min(best, MISSING);
    if (low / Math.max(n, m) >= bound) return Infinity; // the rest can only add to it
  }
  const pairI = [], pairJ = [], pairC = [];
  let sum = 0, joins = 0, splits = 0;
  const usedI = new Uint8Array(n), usedJ = new Uint8Array(m);
  for (;;) {
    let bi = -1, bj = -1, bc = Infinity, bjoin = false, bsplit = false;
    for (let i = 0; i < n; i++) {
      if (usedI[i]) continue;
      const sp = split && split[i] && !usedI[i + 1];
      for (let j = 0; j < m; j++) {
        if (usedJ[j]) continue;
        if (COST[i * m + j] < bc) { bc = COST[i * m + j]; bi = i; bj = j; bjoin = bsplit = false; }
        if (join && j + 1 < m && !usedJ[j + 1] && JCOST[i * m + j] < bc) { bc = JCOST[i * m + j]; bi = i; bj = j; bjoin = true; bsplit = false; }
        if (sp && SCOST[i * m + j] < bc) { bc = SCOST[i * m + j]; bi = i; bj = j; bjoin = false; bsplit = true; }
      }
    }
    if (bi < 0) break;
    usedI[bi] = usedJ[bj] = 1; sum += bc; pairI.push(bi); pairJ.push(bj); pairC.push(bjoin || bsplit ? -1 : bc);
    if (out) out.push([bi, bj, bjoin ? TJ : TS]);
    if (bjoin) { usedJ[bj + 1] = 1; joins++; }
    if (bsplit) { usedI[bi + 1] = 1; splits++; }
    if (sum / Math.max(n, m) >= bound) return Infinity; // already worse than the candidates kept
  }
  // Taking the cheapest pair first can leave a stroke with a poor partner because an earlier pair
  // took its own: swap two partners, or move a stroke to a template stroke left free, while that
  // is cheaper. (Not for strokeCheck, which reads the greedy pairing.) Joined and split pairs stay.
  if (!out) {
    for (let changed = true, round = 0; changed && round < 20; round++) {
      changed = false;
      for (let a = 0; a < pairI.length; a++) {
        if (pairC[a] < 0) continue;
        const ia = pairI[a];
        for (let b = a + 1; b < pairI.length; b++) {
          if (pairC[b] < 0) continue;
          const ca = COST[ia * m + pairJ[b]], cb = COST[pairI[b] * m + pairJ[a]];
          if (ca + cb >= pairC[a] + pairC[b] - 1e-9) continue;
          sum += ca + cb - pairC[a] - pairC[b];
          const j = pairJ[a]; pairJ[a] = pairJ[b]; pairJ[b] = j; pairC[a] = ca; pairC[b] = cb;
          changed = true;
        }
        for (let j = 0; j < m; j++) {
          const c = COST[ia * m + j];
          if (usedJ[j] || c >= pairC[a] - 1e-9) continue;
          usedJ[pairJ[a]] = 0; usedJ[j] = 1; sum += c - pairC[a]; pairJ[a] = j; pairC[a] = c;
          changed = true;
        }
      }
    }
  }
  const k = pairI.length;
  const units = Math.max(n - splits, m - joins);
  let inv = 0;
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (pairI[a] < pairI[b] && pairJ[a] > pairJ[b]) inv++;
  return (sum + MISSING * (units - k)) / units + (k > 1 ? (ORDER * inv) / ((k * (k - 1)) / 2) : 0);
}

/** Whether drawn stroke `a` runs the other way round from stroke `j` of `b`. */
function backwards(a, b, j) {
  const o = j * POINTS * 2, e = o + (POINTS - 1) * 2;
  const d = (x, y, k) => Math.hypot(x - b[k], y - b[k + 1]);
  const l = (POINTS - 1) * 2;
  return d(a[0], a[1], e) + d(a[l], a[l + 1], o) < d(a[0], a[1], o) + d(a[l], a[l + 1], e);
}
/** Length of stroke `j` of `b`, from its first point to its last (1 = the character's size). */
const span = (b, j) => { const o = j * POINTS * 2, e = o + (POINTS - 1) * 2; return Math.hypot(b[e] - b[o], b[e + 1] - b[o + 1]); };
// Strokes shorter than this (dots, short ticks) have no clear direction to check.
const LONG = 0.25;
// Swapping two pairs that costs less than this is a tie, not a stroke written out of order.
const SAME = 0.03; // measured: no false alarms on neat or average synthetic drawings, 0.3% on sloppy ones
const byChar = new WeakMap();

/**
 * How a drawing of `ch` was written: `order` counts drawn strokes that come after a stroke which
 * belongs later in the character, `reversed` counts long strokes drawn the wrong way round.
 * Strokes are paired as recognize() pairs them. null when `ch` has no template.
 */
export function strokeCheck(templates, strokes, ch) {
  let map = byChar.get(templates);
  if (!map) byChar.set(templates, (map = new Map(templates.map((t) => [t.ch, t]))));
  const tpl = map.get(ch);
  const drawn = strokes.filter((st) => st.length).map((st) => resample(st));
  if (!tpl || !drawn.length) return null;
  const norm = normalize(drawn);
  const pairs = [];
  if (charCost(norm, tpl, tpl.n, Infinity, pairs) === Infinity) return null;
  pairs.sort((x, y) => x[0] - y[0]);
  // Two strokes that fit each other's place about as well (two parallel lines close together) are
  // paired the way that keeps the drawn order: neither pairing is clearly right, so no complaint.
  const m = tpl.n;
  const cost = (i, j, b) => (b === TS ? COST[i * m + j] : Infinity);
  for (let changed = true; changed;) {
    changed = false;
    for (let a = 0; a + 1 < pairs.length; a++) {
      for (let c = a + 1; c < pairs.length; c++) {
        const [ia, ja, ba] = pairs[a], [ic, jc, bc] = pairs[c];
        if (ja < jc || ba !== TS || bc !== TS) continue;
        if (cost(ia, jc, ba) + cost(ic, ja, bc) - cost(ia, ja, ba) - cost(ic, jc, bc) < SAME) { pairs[a][1] = jc; pairs[c][1] = ja; changed = true; }
      }
    }
  }
  let order = 0, last = -1, reversed = 0;
  for (const [i, j, b] of pairs) {
    if (j < last) order++; else last = j;
    if (span(b, j) > LONG && backwards(norm[i], b, j)) reversed++;
  }
  return { order, reversed };
}

/** The drawing with one axis (0 = x, 1 = y) bent: the part before fraction p of its extent is scaled to end at q. */
function bend(norm, axis, p, q) {
  let a = Infinity, b = -Infinity;
  for (const s of norm) for (let i = axis; i < P2; i += 2) { a = Math.min(a, s[i]); b = Math.max(b, s[i]); }
  const w = b - a;
  if (w < 1e-6) return null;
  const k = a + p * w, k2 = a + q * w, lo = q / p, hi = (1 - q) / (1 - p);
  return norm.map((s) => {
    const f = Float32Array.from(s);
    for (let i = axis; i < P2; i += 2) f[i] = f[i] < k ? a + (f[i] - a) * lo : k2 + (f[i] - k) * hi;
    return centre(f);
  });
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
  norm.split = splitPairs(norm);
  const n = norm.length;
  const best = [];
  const total = templates.length;
  const keep = Math.max(limit, SHORTLIST);
  // The drawing against a whole template (similar stroke count) or the start of a longer one.
  const score = (d, tpl, bound) => {
    let cost = tpl.n <= n + 3 ? charCost(d, tpl, tpl.n, bound) : Infinity;
    if (tpl.n > n) cost = Math.min(cost, charCost(d, tpl, n, Math.min(cost, bound) - PREFIX) + PREFIX);
    return cost;
  };
  // Characters with exactly as many strokes go first: they usually fill the list with good
  // candidates, so the bound gets tight early and most other characters are skipped quickly.
  const order = [];
  templates.forEach((tpl, rank) => { if (tpl.n === n) order.push(rank); });
  templates.forEach((tpl, rank) => { if (tpl.n !== n) order.push(rank); });
  order.forEach((rank) => {
    const tpl = templates[rank];
    if (tpl.n < n - 2) return;
    const tie = (COMMON * rank) / total;
    const bound = best.length === keep ? best[keep - 1][0] - tie : Infinity;
    const cost = score(norm, tpl, bound) + tie;
    if (cost >= bound + tie) return;
    best.push([cost, tpl.ch, rank]);
    best.sort((a, b) => a[0] - b[0]);
    if (best.length > keep) best.pop();
  });
  if (n >= 2) {
    const bent = [];
    for (const axis of [0, 1]) for (const p of KNOTS) for (const d of SHIFTS) { const b = bend(norm, axis, p, p + d); if (b) { b.split = splitPairs(b); bent.push([b, BEND * Math.abs(d)]); } }
    // Bending only lowers a cost, so a candidate that cannot beat the limit-th cost seen so far
    // (best first) can never make the list: its comparisons stop early.
    const seen = [];
    for (const e of best) {
      const tpl = templates[e[2]], tie = (COMMON * e[2]) / total;
      for (const [b, pen] of bent) {
        const bound = (seen.length >= limit ? Math.min(e[0], seen[limit - 1]) : e[0]) - tie - pen;
        if (bound <= 0) continue;
        const cost = score(b, tpl, bound) + pen + tie;
        if (cost < e[0]) e[0] = cost;
      }
      seen.push(e[0]); seen.sort((a, b) => a - b);
    }
    best.sort((a, b) => a[0] - b[0]);
  }
  return best.slice(0, limit).map(([, ch]) => ch);
}
