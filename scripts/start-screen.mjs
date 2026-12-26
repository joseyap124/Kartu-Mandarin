// Draws the start screen of the Android app from what the web app draws itself: the red card of the logo (#open in
// index.html), Hong Hong (web/lib/hong.js) and the first movement of the opening (RISE in web/lib/opening.js).
// Run: node scripts/start-screen.mjs   (after a change to any of these; test/android.test.js notices when it was forgotten)
//
// Android 12 and newer (values-v31/styles.xml): drawable/open_hong.xml, an icon that moves: the first HAND ms of the opening. The page goes on
// from its last picture, so both must be the same to the pixel. Its canvas is 288 dp, and only a circle of 192 dp shows.
// What it moves is drawn in open_parts.xml: the colours that run (<gradient>) are not put inside something inline again.
// Android 11 and older cannot move there: drawable/open_card.xml is the card alone, and the page plays all of it.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { hong } from '../web/lib/hong.js';
import { CARD, HAND, PAWS, RISE } from '../web/lib/opening.js';

const ROOT = new URL('../', import.meta.url);
const RES = 'android/app/src/main/res';
const SIZE = 288; const MID = SIZE / 2;
const EDGE = MID + CARD.down - CARD.h / 2; // the upper edge of the card
const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"\n    xmlns:aapt="http://schemas.android.com/aapt"';
const NOTE = '<!-- Dibuat oleh scripts/start-screen.mjs; jangan diubah dengan tangan. -->';

const n = (x) => String(Math.round(x * 1000) / 1000).replace(/^-0$/, '0');
const pad = (lines, by = 4) => lines.map((l) => ' '.repeat(by) + l);
const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => ` android:${k}="${typeof v === 'number' ? n(v) : v}"`).join('');
const colour = (hex) => `#ff${hex.length === 4 ? [...hex.slice(1)].map((c) => c + c).join('') : hex.slice(1)}`;

/* ---------- shapes as paths ---------- */

const ellipse = (cx, cy, rx, ry) => `M${n(cx - rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx + rx)} ${n(cy)}A${n(rx)} ${n(ry)} 0 1 1 ${n(cx - rx)} ${n(cy)}Z`;
function box(x, y, w, h, round) {
  const r = Math.min(round, w / 2, h / 2); const a = `A${n(r)} ${n(r)} 0 0 1`; const [r2, b] = [x + w, y + h];
  return `M${n(x + r)} ${n(y)}L${n(r2 - r)} ${n(y)}${a} ${n(r2)} ${n(y + r)}L${n(r2)} ${n(b - r)}${a} ${n(r2 - r)} ${n(b)}L${n(x + r)} ${n(b)}${a} ${n(x)} ${n(b - r)}L${n(x)} ${n(y + r)}${a} ${n(x + r)} ${n(y)}Z`;
}
/** A path with a space between all its numbers. */
const spaced = (d) => d.replace(/-?\d*\.?\d+/g, (x) => ` ${n(Number(x))}`).replace(/\s+/g, ' ').replace(/([A-Za-z]) /g, '$1').trim();
/** Android draws no dashes: the pieces of one curve (M…C…) that are drawn, as curves of their own. */
function dashes(d, dash, gap, offset) {
  const p = d.match(/-?\d*\.?\d+/g).map(Number); const P = [0, 1, 2, 3].map((k) => [p[2 * k], p[2 * k + 1]]);
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const cut = (q, t) => { const a = mix(q[0], q[1], t); const b = mix(q[1], q[2], t); const c = mix(q[2], q[3], t); const e = mix(a, b, t); const f = mix(b, c, t); const g = mix(e, f, t); return [[q[0], a, e, g], [g, f, c, q[3]]]; };
  const N = 4000; const far = [0]; let last = P[0];
  for (let k = 1; k <= N; k++) { const at = cut(P, k / N)[0][3]; far.push(far[k - 1] + Math.hypot(at[0] - last[0], at[1] - last[1])); last = at; }
  const when = (s) => { const k = far.findIndex((x) => x >= s); return k < 0 ? 1 : k / N; };
  const out = [];
  for (let s = -offset - Math.ceil(-offset / (dash + gap)) * (dash + gap); s < far[N]; s += dash + gap) {
    if (s + dash <= 0) continue;
    const [t0, t1] = [when(Math.max(0, s)), when(s + dash)]; const [a, b, c, e] = cut(cut(P, t1)[0], t0 / t1)[1];
    out.push(`M${a.map(n).join(' ')}C${[b, c, e].map((x) => x.map(n).join(' ')).join(' ')}`);
  }
  return out;
}

/* ---------- Hong Hong ---------- */

/** The drawing as a tree of { tag, a: its attributes, kids }. */
function tree(svg) {
  const root = { a: {}, kids: [] }; const up = [root];
  for (const [, end, tag, rest, own] of svg.matchAll(/<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>/g)) {
    if (end) { up.pop(); continue; }
    const node = { tag, a: Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])), kids: [] };
    up[up.length - 1].kids.push(node);
    if (!own) up.push(node);
  }
  return root;
}
const HIDDEN = ['shade', 'arm', 'e-joy', 'e-shut', 'e-brow', 'm-open', 'm-sad', 'm-o', 'zz']; // not seen while it looks over the card
/** Whether something at these points (of its 200 box, `thick` more on every side) stays behind the card all the time. */
function covered(points, thick) { // (points: its corners and where its curves bend to)
  const xs = points.map((p) => p[0]); const ys = points.map((p) => p[1]);
  return RISE.figure.every(([, { y, k }]) => {
    const at = (v, half) => ((v - 100) * k) / 2 + half;
    return at(Math.min(...ys) - thick, y) > 2 && at(Math.max(...ys) + thick, y) < CARD.h - 6 && at(Math.min(...xs) - thick, 0) > 5 - CARD.w / 2 && at(Math.max(...xs) + thick, 0) < CARD.w / 2 - 5;
  });
}
const pointsOf = (d) => { const p = d.replace(/A[^A-Z]*/g, (a) => { const v = a.match(/-?\d*\.?\d+/g).map(Number); const [x, y] = v.slice(5); return `L${x} ${y}L${x} ${y - v[1]}L${x} ${y + v[1]}`; }).match(/-?\d*\.?\d+/g).map(Number); return p.filter((_, k) => k % 2 === 0).map((x, k) => [x, p[2 * k + 1]]); };

/** The lines of a <path>. `fill` may be the gradient [y0, y1, colour, colour]. */
function path(d, { fill, alpha = 1, stroke, width, cap, join, strokeAlpha = 1 }) {
  const head = `<path android:pathData="${d}"${attrs({ fillColor: typeof fill === 'string' ? colour(fill) : undefined, fillAlpha: fill && alpha < 1 ? alpha : undefined, strokeColor: stroke ? colour(stroke) : undefined, strokeWidth: stroke ? Number(width) : undefined, strokeAlpha: stroke && strokeAlpha < 1 ? strokeAlpha : undefined, strokeLineCap: stroke ? cap : undefined, strokeLineJoin: stroke ? join : undefined })}`;
  if (!Array.isArray(fill)) return [`${head}/>`];
  const [y0, y1, c0, c1] = fill;
  return [`${head}>`, '    <aapt:attr name="android:fillColor">', `        <gradient android:type="linear" android:startX="0" android:startY="${n(y0)}" android:endX="0" android:endY="${n(y1)}">`,
    `            <item android:offset="0" android:color="${colour(c0)}"/>`, `            <item android:offset="1" android:color="${colour(c1)}"/>`, '        </gradient>', '    </aapt:attr>', '</path>'];
}
/** Hong Hong as <group>s and <path>s; its ears are the groups ear_l and ear_r. */
function figure() {
  const svg = tree(hong('diam')).kids[0]; const defs = svg.kids.find((k) => k.tag === 'defs').kids;
  const stops = defs[0].kids.map((s) => s.a['stop-color']); const clip = spaced(defs[1].kids[0].a.d);
  const clipBox = pointsOf(clip); const top = 46; const bottom = 138; // the head, from its crown to its chin: the gradient runs over that
  if (!clipBox.some(([, y]) => y === top) || !clipBox.some(([, y]) => y === bottom)) throw new Error('The head has another height now: change top and bottom.');
  const draw = (node, from) => {
    const cls = (node.a.class || '').split(' ');
    if (node.tag === 'defs' || cls.some((c) => HIDDEN.includes(c))) return [];
    const a = { ...from, ...node.a };
    if (node.kids.length) {
      const inside = node.kids.flatMap((k) => draw(k, { ...a, class: '', d: undefined }));
      if (!inside.length) return [];
      if (cls[0] === 'ear') { const [x, name] = cls[1] === 'l' ? [70, 'ear_l'] : [130, 'ear_r']; return [`<group android:name="${name}" android:pivotX="${x}" android:pivotY="78">`, ...pad(inside), '</group>']; }
      if (node.a['clip-path']) return ['<group>', `    <clip-path android:pathData="${clip}"/>`, ...pad(inside), '</group>'];
      return inside;
    }
    const v = (k) => Number(node.a[k]);
    const d = node.tag === 'path' ? spaced(node.a.d) : ellipse(v('cx'), v('cy'), node.tag === 'circle' ? v('r') : v('rx'), node.tag === 'circle' ? v('r') : v('ry'));
    const stroke = a.stroke && a.stroke !== 'none' ? a.stroke : undefined; const fill = a.fill === 'none' ? undefined : a.fill || '#000000';
    if (covered(pointsOf(d), stroke ? Number(a['stroke-width']) / 2 : 0)) return [];
    const look = { fill: fill?.startsWith('url') ? [top, bottom, ...stops] : fill, alpha: Number(a.opacity ?? 1), stroke, width: a['stroke-width'], cap: a['stroke-linecap'], join: a['stroke-linejoin'], strokeAlpha: Number(a['stroke-opacity'] ?? 1) };
    if (node.a['stroke-dasharray']) return dashes(d, ...node.a['stroke-dasharray'].split(' ').map(Number), Number(node.a['stroke-dashoffset'] || 0)).flatMap((piece) => path(piece, look));
    const turn = /^rotate\((\S+) (\S+) (\S+)\)$/.exec(node.a.transform || '');
    return turn ? [`<group android:rotation="${turn[1]}" android:pivotX="${turn[2]}" android:pivotY="${turn[3]}">`, ...pad(path(d, look)), '</group>'] : path(d, look);
  };
  return draw({ ...svg, a: {} }, {});
}

/* ---------- the card and the paws ---------- */

/** The soft shadow of the card, laid on in thin layers: what box-shadow draws with { down, blur, alpha }. */
function shadow({ down, blur, alpha }) {
  const sigma = blur / 2; const N = 9; const [outer, inner] = [blur * 0.95, -down - 0.5]; const step = (outer - inner) / N;
  const erf = (x) => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
  const dark = (x) => (alpha * (1 - erf(x / sigma / Math.SQRT2))) / 2; // how dark it is x outside of its edge
  let before = 0;
  return Array.from({ length: N }, (_, k) => {
    const by = outer - k * step; const now = dark(by - step / 2); const own = 1 - (1 - now) / (1 - before); before = now;
    return `<path android:pathData="${box(-CARD.w / 2 - by, -CARD.h / 2 - by + down, CARD.w + 2 * by, CARD.h + 2 * by, CARD.round + by)}" android:fillColor="#ff000000" android:fillAlpha="${own.toFixed(4)}"/>`;
  });
}
/** The card, drawn around its middle. */
function card() {
  const zh = /<div id="open"[^>]*><svg viewBox="0 0 100 100"><path fill="[^"]*" d="([^"]+)"/.exec(readFileSync(new URL('web/index.html', ROOT), 'utf8'))[1];
  const k = CARD.glyph / 100;
  return [...shadow(CARD.shadow), ...path(box(-CARD.w / 2, -CARD.h / 2, CARD.w, CARD.h, CARD.round), { fill: [-CARD.h / 2, CARD.h / 2, ...CARD.red] }),
    `<group android:scaleX="${k}" android:scaleY="${k}" android:translateX="${-CARD.glyph / 2}" android:translateY="${-CARD.glyph / 2}">`, ...pad(path(spaced(zh), { fill: CARD.ink })), '</group>'];
}
const paws = () => [-1, 1].flatMap((s) => path(box(s * PAWS.aside - PAWS.w / 2, 0, PAWS.w, PAWS.h, PAWS.w / 2), { fill: PAWS.colour }));

/* ---------- the movement ---------- */

const CURVES = {}; // the curves that are used: { name: [x1, y1, x2, y2] }
function curve(css) {
  if (!css) return '@android:interpolator/linear';
  const v = /^cubic-bezier\(([^)]+)\)$/.exec(css)[1].split(',').map(Number); const name = `open_${v.map((x) => String(Math.round(x * 100))).join('_')}`;
  CURVES[name] = v;
  return `@interpolator/${name}`;
}
/** What moves the group `name`: every property from step to step. `steps` are [ms, { property: value }, curve]. */
function moves(name, steps) {
  const lines = Object.keys(steps[0][1]).flatMap((prop) => steps.slice(1).flatMap(([t, to], k) => {
    const [t0, from, css] = steps[k];
    if (from[prop] === to[prop]) return [];
    return [`<objectAnimator android:propertyName="${prop}" android:startOffset="${t0}" android:duration="${t - t0}" android:valueFrom="${n(from[prop])}" android:valueTo="${n(to[prop])}" android:valueType="floatType" android:interpolator="${curve(css)}"/>`];
  }));
  return [`<target android:name="${name}">`, '    <aapt:attr name="android:animation">', '        <set>', ...pad(lines, 12), '        </set>', '    </aapt:attr>', '</target>'];
}

/** All files, as { path: text }. */
export function startScreen() {
  const still = (steps) => attrs(steps[0][1]);
  const HONG = RISE.figure.map(([t, { y, k }, e]) => [t, { translateY: EDGE + y, scaleX: k / 2, scaleY: k / 2 }, e]);
  const SHEET = RISE.card.map(([t, { y, r }, e]) => [t, { translateY: EDGE + CARD.h / 2 + y, rotation: r }, e]);
  const PAW = RISE.paws.map(([t, { k }, e]) => [t, { scaleY: k }, e]);
  const ear = (s) => RISE.ears.map(([t, { r }, e]) => [t, { rotation: r * s }, e]);
  const vector = (inside) => ['<?xml version="1.0" encoding="utf-8"?>', NOTE, `<vector ${NS}`, `    android:width="${SIZE}dp"`, `    android:height="${SIZE}dp"`, `    android:viewportWidth="${SIZE}"`, `    android:viewportHeight="${SIZE}">`, ...pad(inside), '</vector>'];
  const files = {
    [`${RES}/drawable/open_card.xml`]: vector([`<group android:translateX="${MID}" android:translateY="${n(EDGE + CARD.h / 2)}">`, ...pad(card()), '</group>']),
    [`${RES}/drawable/open_parts.xml`]: vector([
      `<group android:name="hong" android:translateX="${MID}"${still(HONG)}>`, '    <group android:translateX="-100" android:translateY="-100">', ...pad(figure(), 8), '    </group>', '</group>',
      `<group android:name="card" android:translateX="${MID}"${still(SHEET)}>`, ...pad(card()), '</group>',
      `<group android:name="paws" android:translateX="${MID}" android:translateY="${n(EDGE + PAWS.down)}"${still(PAW)}>`, ...pad(paws()), '</group>',
    ]),
    [`${RES}/drawable/open_hong.xml`]: ['<?xml version="1.0" encoding="utf-8"?>', NOTE, `<animated-vector ${NS}`, '    android:drawable="@drawable/open_parts">',
      ...pad([...moves('hong', HONG), ...moves('card', SHEET), ...moves('paws', PAW), ...moves('ear_l', ear(1)), ...moves('ear_r', ear(-1))]), '</animated-vector>'],
  };
  for (const [name, v] of Object.entries(CURVES)) files[`${RES}/interpolator/${name}.xml`] = ['<?xml version="1.0" encoding="utf-8"?>', NOTE, `<pathInterpolator xmlns:android="http://schemas.android.com/apk/res/android" android:controlX1="${v[0]}" android:controlY1="${v[1]}" android:controlX2="${v[2]}" android:controlY2="${v[3]}"/>`];
  const last = Math.max(...Object.values(RISE).map((s) => s[s.length - 1][0]));
  if (last > HAND) throw new Error(`RISE goes on until ${last} ms, after HAND`);
  return Object.fromEntries(Object.entries(files).map(([f, lines]) => [f, `${lines.join('\n')}\n`]));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = startScreen();
  const { mkdirSync } = await import('node:fs');
  for (const [f, text] of Object.entries(files)) { mkdirSync(new URL('./', new URL(f, ROOT)), { recursive: true }); writeFileSync(new URL(f, ROOT), text); console.log(f, text.length); }
}
