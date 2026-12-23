// How often web/lib/hwr.js recognizes a drawing, measured on made-up drawings of common hanzi.
// Run it before and after changing anything there, with a seed that was not used for tuning:
//   node scripts/hwr-eval.mjs [seed] [--with other/hwr.js] [--tomoe handwriting-zh_CN.s] [--misses]
// Needs hanzi-writer-data (npm ci). --with measures another version of the recognizer on the same
// drawings. --tomoe adds human drawings: the file is in zinnia-tomoe-0.6.0-20080911 on
// SourceForge (LGPL: use it to measure, keep it out of this repository).
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EACH = 300; // drawings per group

// How a group is drawn. Lengths are in units of the 1024 x 1024 box, chances are per hanzi or stroke.
const neat = { skew: 0.08, turn: 0.04, shake: 12, shift: 15, swap: 0.05, back: 0.03 };
const medium = { skew: 0.15, turn: 0.08, shake: 22, shift: 30, swap: 0.2, back: 0.08, join: 0.1 };
const messy = { skew: 0.22, turn: 0.12, shake: 35, shift: 45, swap: 0.4, back: 0.15, join: 0.25 };
const finger = { skew: 0.15, turn: 0.06, shake: 10, shift: 18, swap: 0.06, back: 0.02, join: 0.06, wave: 14 }; // smooth, mostly in order
const uneven = { parts: 0.28, place: 80 }; // the radical and the rest each get their own size and place
const GROUPS = {
  rapi: neat,
  sedang: medium,
  berantakan: messy,
  'bagian tidak seimbang': { ...finger, ...uneven },
  'bagian tidak seimbang, berantakan': { ...messy, ...uneven },
  'gaya jari: sudut dan titik juga meleset': { ...medium, ...uneven, wave: 18, legs: 0.35, dots: 0.45 },
  'dua goresan disambung': { ...finger, joins: 1 },
  'dua sambungan': { ...finger, joins: 2 },
  'tiga sambungan': { ...finger, joins: 3 },
  'satu sudut ditulis dua goresan': { ...finger, splits: 1 },
  'dua sudut ditulis dua goresan': { ...finger, splits: 2 },
  'urutan goresan acak': { ...medium, shuffle: true },
  'hanzi pendek (sampai 5 goresan)': { ...medium, few: 5 },
  'baru 70% goresan': { ...finger, part: 0.7 },
};
const HUMAN = { 'manusia (Tomoe), apa adanya': null, 'manusia (Tomoe), dibuat berantakan': messy };

const dist = ([a, b], [c, d]) => Math.hypot(a - c, b - d);
const last = (a) => a[a.length - 1];
/** The sharpest corner inside a stroke, over 60 degrees and with both legs over 80 units, or -1. */
function cornerOf(s) {
  let at = -1, most = Math.PI / 3;
  for (let i = 1; i + 1 < s.length; i++) {
    const a = Math.atan2(s[i][1] - s[i - 1][1], s[i][0] - s[i - 1][0]), b = Math.atan2(s[i + 1][1] - s[i][1], s[i + 1][0] - s[i][0]);
    const turn = Math.min(Math.abs(a - b), 2 * Math.PI - Math.abs(a - b));
    if (turn > most && dist(s[0], s[i]) > 80 && dist(s[i], last(s)) > 80) { most = turn; at = i; }
  }
  return at;
}

/** A drawing of a hanzi: `strokes` are its centre lines (y down), `radical` the indices of the radical's strokes. */
function draw(strokes, radical, g, rnd) {
  const normal = () => { let u = 0; for (let i = 0; i < 12; i++) u += rnd(); return u - 6; };
  let s = strokes.map((m) => m.map((p) => p.slice()));
  const around = (pts) => { const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; };
  if (g.parts && radical.length && radical.length < s.length) {
    for (const inside of [true, false]) {
      const ks = s.map((_, k) => k).filter((k) => radical.includes(k) === inside), [cx, cy] = around(ks.flatMap((k) => s[k]));
      const w = Math.exp(normal() * g.parts), h = Math.exp(normal() * g.parts), dx = normal() * g.place, dy = normal() * g.place;
      for (const k of ks) s[k] = s[k].map(([x, y]) => [cx + (x - cx) * w + dx, cy + (y - cy) * h + dy]);
    }
  }
  if (g.legs) {
    s = s.map((m) => {
      if (m.slice(1).reduce((v, p, i) => v + dist(p, m[i]), 0) < 230) { // a dot or short tick: turned and resized
        const a = normal() * g.dots, k = Math.exp(normal() * 0.25), [cx, cy] = around(m);
        return m.map(([x, y]) => [cx + k * ((x - cx) * Math.cos(a) - (y - cy) * Math.sin(a)), cy + k * ((x - cx) * Math.sin(a) + (y - cy) * Math.cos(a))]);
      }
      const at = cornerOf(m), k1 = Math.exp(normal() * g.legs), k2 = Math.exp(normal() * g.legs);
      return at < 0 ? m : m.map(([x, y], i) => { const k = i < at ? k1 : k2; return [m[at][0] + (x - m[at][0]) * k, m[at][1] + (y - m[at][1]) * k]; });
    });
  }
  for (let n = 0; n < (g.splits || 0); n++) {
    const ks = s.map((_, k) => k).filter((k) => cornerOf(s[k]) >= 0);
    if (!ks.length) break;
    const k = ks[Math.floor(rnd() * ks.length)], at = cornerOf(s[k]);
    s.splice(k, 1, s[k].slice(0, at + 1), s[k].slice(at));
  }
  const w = 1 + normal() * g.skew * 0.7, h = 1 + normal() * g.skew * 0.7, r = normal() * g.turn * 0.7, lean = normal() * g.turn * 0.7;
  s = s.map((m) => {
    const dx = normal() * g.shift * 0.7, dy = normal() * g.shift * 0.7, wx = normal() * (g.wave || 0) * 0.7, wy = normal() * (g.wave || 0) * 0.7, from = rnd() * 6.3, speed = 3 + rnd() * 6;
    const pts = m.flatMap((p, i) => (i + 1 < m.length ? [0, 0.25, 0.5, 0.75].map((t) => [p[0] + (m[i + 1][0] - p[0]) * t, p[1] + (m[i + 1][1] - p[1]) * t]) : [p]));
    return pts.map(([x, y], i) => {
      const X = x - 512, Y = y - 512, b = Math.sin(from + (speed * i) / pts.length);
      return [512 + w * (X * Math.cos(r) - Y * Math.sin(r)) + lean * Y + dx + b * wx + normal() * g.shake * 0.7, 512 + h * (X * Math.sin(r) + Y * Math.cos(r)) + dy + b * wy + normal() * g.shake * 0.7];
    });
  });
  for (let i = 0; i + 1 < s.length; i++) if (rnd() < (2 * g.swap) / s.length) [s[i], s[i + 1]] = [s[i + 1], s[i]];
  if (g.shuffle) for (let i = s.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [s[i], s[j]] = [s[j], s[i]]; }
  s = s.map((m) => (rnd() < g.back ? m.slice().reverse() : m));
  const join = (i) => s.splice(i, 2, s[i].concat(s[i + 1]));
  if (s.length > 2 && rnd() < (g.join || 0)) join(Math.floor(rnd() * (s.length - 1)));
  for (let n = 0; n < (g.joins || 0); n++) { // the two strokes with the least to bridge, as fast writers do
    let at = -1, gap = 250;
    for (let i = 0; i + 1 < s.length; i++) { const d = dist(last(s[i]), s[i + 1][0]); if (d < gap) { gap = d; at = i; } }
    if (at < 0) break;
    join(at);
  }
  return g.part ? s.slice(0, Math.ceil(s.length * g.part)) : s;
}

/** Human drawings from the Tomoe file: [hanzi, strokes]. */
function human(file, known) {
  const out = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const ch = /^\(character \(value (.+?)\)\(width/.exec(line)?.[1];
    if (!known.has(ch)) continue;
    const s = [...line.slice(line.indexOf('(strokes ') + 9).matchAll(/\(((?:\(\d+ \d+\))+)\)/g)].map((m) => [...m[1].matchAll(/\((\d+) (\d+)\)/g)].map((p) => [Number(p[1]), Number(p[2])]));
    if (s.length) out.push([ch, s]);
  }
  return out;
}

if (!isMainThread) {
  const { module, seed, jobs, tomoe } = workerData;
  const { parseTemplates, recognize } = await import(pathToFileURL(module));
  const templates = parseTemplates(readFileSync(path.join(root, 'web/hwr.txt'), 'utf8'));
  const strokesOf = (ch) => { const d = JSON.parse(readFileSync(path.join(root, 'node_modules/hanzi-writer-data', `${ch}.json`), 'utf8')); return [d.medians.map((m) => m.map(([x, y]) => [x, 900 - y])), d.radStrokes || []]; };
  const people = tomoe ? human(tomoe, new Set(templates.map((t) => t.ch))) : [];
  for (const [name, g] of jobs) {
    let state = (seed * 48271 + [...name].reduce((v, c) => (v * 31 + c.codePointAt(0)) % 2147483647, 7)) % 2147483646 + 1;
    const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
    const res = { name, n: 0, first: 0, five: 0, twelve: 0, ms: 0, misses: [] };
    const pool = templates.slice(0, 3000).filter((t) => (g?.few ? t.n <= g.few : t.n >= (g?.part ? 6 : g?.joins ? g.joins + 2 : 1)));
    while (res.n < EACH) {
      let ch, strokes;
      if (name in HUMAN) { const [c, s] = people[Math.floor(rnd() * people.length)]; ch = c; strokes = g ? draw(s, [], g, rnd) : s; } else {
        ch = pool[Math.floor(rnd() * pool.length)].ch;
        const [lines, radical] = strokesOf(ch);
        if (g.splits && lines.filter((m) => cornerOf(m) >= 0).length < g.splits) continue;
        strokes = draw(lines, radical, g, rnd);
      }
      const t = performance.now(), got = recognize(templates, strokes, 12), at = got.indexOf(ch);
      res.ms += performance.now() - t; res.n++;
      if (at === 0) res.first++; else res.misses.push(`${ch}→${got[0]}`);
      if (at >= 0 && at < 5) res.five++;
      if (at >= 0) res.twelve++;
    }
    parentPort.postMessage(res);
  }
} else {
  const args = process.argv.slice(2), after = (flag) => { const i = args.indexOf(flag); return i < 0 ? null : path.resolve(args[i + 1]); };
  const tomoe = after('--tomoe'), module = after('--with') || path.join(root, 'web/lib/hwr.js');
  const seed = Number(args.find((a) => /^\d+$/.test(a))) || 1;
  const jobs = Object.entries({ ...GROUPS, ...(tomoe ? HUMAN : {}) }), threads = Math.min(4, availableParallelism(), jobs.length), done = new Map();
  await Promise.all(Array.from({ length: threads }, (_, k) => new Promise((ok, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { module, seed, tomoe, jobs: jobs.filter((__, i) => i % threads === k) } });
    w.on('message', (r) => done.set(r.name, r)).on('error', fail).on('exit', ok);
  })));
  const pc = (v, r) => `${((100 * v) / r.n).toFixed(1)}%`.padStart(7);
  console.log('pertama  5 besar 12 besar     ms  kelompok');
  for (const [name] of jobs) { const r = done.get(name); console.log(`${pc(r.first, r)}  ${pc(r.five, r)}  ${pc(r.twelve, r)}  ${(r.ms / r.n).toFixed(0).padStart(5)}  ${name}${args.includes('--misses') ? `  ${r.misses.join(' ')}` : ''}`); }
  const mean = (k) => `${(jobs.reduce((v, [name]) => v + (100 * done.get(name)[k]) / EACH, 0) / jobs.length).toFixed(1)}%`.padStart(7);
  console.log(`${mean('first')}  ${mean('five')}  ${mean('twelve')}         rata-rata (${jobs.length * EACH} gambar, benih ${seed})`);
}
