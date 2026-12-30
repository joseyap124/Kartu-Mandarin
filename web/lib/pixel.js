// The pixel look (Pengaturan → Tampilan → Gaya: RPG pixel): the drawings of the app in dots. Nothing is drawn twice for it:
// each picture is made small from the app's own drawing, without soft edges, gets a dark line around it, and is shown
// large again. The colours, letters, windows and buttons are in pixel.css, the icons in pixel-icons.js, the map of
// Belajar in pixel-map.js.
//
// A module that draws gives its picture to dots(). In the usual look that is the picture itself; in the pixel look an
// empty <svg data-dots="…"> of the same kind and class, which is filled here as soon as it has a size on the screen.
import { calm } from './motion.js';

export const pixelOn = () => globalThis.document?.documentElement.dataset.look === 'pixel';

const DRAWING = new Map(); // by its key: what it is made from
const DONE = new Map(); // by key and size in dots: the pictures of it that are ready, [class, address] each
const making = new Map();
/** The kinds of drawings. `pad`: dots kept free for the line around it; `line`: whether it has one; `see`: the part of the drawing that is shown, when it is another than its viewBox. */
const KIND = {
  ruang: { pad: 0, line: false },
  gb: { pad: 1, line: true },
  who: { pad: 1, line: true },
  hong: { pad: 0, line: true },
};
const HZ = '"Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
const SIGNS = `.fu{font:700 60px ${HZ};fill:#ffd98a}.kapur{font:500 66px ${HZ};fill:#eef6f1}.papan{font:700 40px ${HZ};fill:#ffbf5a}`;

/* ---------- the poses ---------- */

const only = (all, ...on) => `${all.filter((c) => !on.includes(c)).join()}{display:none}`;
const FACES = ['.e-open', '.e-joy', '.e-shut', '.e-brow', '.m-smile', '.m-open', '.m-sad', '.m-o', '.zz', '.shade', '.wd', '.leaf', '.sweat'];
const TURN = '.tail,.arm,.ear,.face,.fk{transform-box:view-box}.fk{transform-origin:100px 128px}.tail{transform-origin:146px 166px}.arm.l{transform-origin:70px 146px}.arm.r{transform-origin:130px 146px}.ear.l{transform-origin:70px 78px}.ear.r{transform-origin:130px 78px}';
const pose = (on, more = '') => only(FACES, ...on) + TURN + more;
const arm = (side, x, y, deg, k = 1) => `.arm.${side}{transform:translate(${x}px,${y}px) rotate(${deg}deg) scale(${k})}`;
/** Hong Hong: one picture for each pose; pixel.css says which of them show in a mood, and when. */
const POSES = {
  diam: pose(['.e-open', '.m-smile']),
  kedip: pose(['.e-shut', '.m-smile']),
  sapa: pose(['.e-open', '.m-open'], arm('l', -7, -4, 96, 1.1)),
  sapa2: pose(['.e-open', '.m-open'], arm('l', -7, -4, 70, 1.1)),
  bicara: pose(['.e-open', '.m-open'], arm('r', 8, -6, -84, 1.1)),
  bicara2: pose(['.e-open', '.m-smile'], arm('r', 8, -6, -112, 1.1)),
  senang: pose(['.e-joy', '.m-open'], arm('l', -4, -2, 128) + arm('r', 4, -2, -128)),
  salah: pose(['.e-open', '.e-brow', '.m-sad'], '.ear.l{transform:rotate(-20deg) translateY(4px)}.ear.r{transform:rotate(20deg) translateY(4px)}.tail{transform:rotate(24deg)}'),
  pikir: pose(['.e-open', '.m-o'], '.face{transform:translate(-4px,-4px)}'),
  tidur: pose(['.e-shut', '.m-o', '.zz'], '.zz{color:#7d6a78}'),
};
/** The poses a mood needs first; the others are made when there is time. */
const FIRST = { diam: ['diam'], sapa: ['sapa'], bicara: ['bicara'], senang: ['senang'], selesai: ['senang'], salah: ['salah'], pikir: ['pikir'], tidur: ['tidur'] };
/** What it holds in a menu sticks out of its box: how much of the plane is shown then. */
const ACT = { baca: [10, 14, 180, 172], angkat: [-6, -4, 212, 203] };
const PERSON = { shut: '.glad,.talk{display:none}', talk: '.glad,.shut{display:none}', glad: '.eyes,.talk{display:none}' };

/**
 * `svg`: the drawing as text, `kind`: one of KIND, `key`: what tells it from the others of its kind. In the usual look
 * the drawing comes back as it is.
 */
export function dots(svg, kind, key) {
  if (!pixelOn()) return svg;
  const id = `${kind}:${key}`;
  if (!DRAWING.has(id)) DRAWING.set(id, { svg, kind });
  return `${svg.slice(0, svg.indexOf('>'))} data-dots="${id.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></svg>`;
}

/** What shall be seen of a drawing, and its pictures: [their class, the css that makes them]. */
function plan(id, el) {
  const { svg, kind } = DRAWING.get(id);
  const box = /viewBox="([^"]*)"/.exec(svg)[1].split(' ').map(Number);
  if (kind === 'who') return { box, list: Object.entries(box[0] ? { shut: PERSON.shut } : PERSON), first: 1 };
  if (kind !== 'hong') return { box, list: [['', kind === 'ruang' ? SIGNS : '']], first: 1 };
  const act = /class="hong act (\w+)"/.exec(svg)?.[1];
  if (act) return { box: ACT[act] || [-20, -8, 240, 230], list: [['tetap', `${POSES.diam}text{font-family:${HZ};font-weight:700;text-anchor:middle}`]], first: 1 };
  const now = FIRST[el.dataset.s] || FIRST.diam;
  return { box, list: Object.entries(POSES).sort(([a], [b]) => now.includes(b) - now.includes(a)), first: now.length };
}

/* ---------- from a drawing to dots ---------- */

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/** The drawing at `w` × `h` dots, each of one colour. */
function small(svg, css, box, w, h) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => { const c = canvas(w, h); c.getContext('2d').drawImage(img, 0, 0, w, h); ok(c); };
    img.onerror = () => no(new Error('svg'));
    const at = svg.indexOf('>');
    const head = svg.slice(0, at).replace(/viewBox="[^"]*"/, `viewBox="${box.join(' ')}"`).replace('<svg', `<svg xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" width="${w}" height="${h}"`);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`${head}><style>${css}</style>${svg.slice(at + 1)}`)}`;
  });
}
const [LR, LG, LB] = [38, 20, 28];
/** A dark line of one dot around it, and nothing half transparent. */
function lined(c, pad) {
  const w = c.width + pad * 2; const h = c.height + pad * 2; const o = canvas(w, h); const g = o.getContext('2d');
  g.drawImage(c, pad, pad);
  const { data } = g.getImageData(0, 0, w, h); const out = new Uint8ClampedArray(data);
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && data[(y * w + x) * 4 + 3] > 110;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (on(x, y)) out[i + 3] = 255;
      else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) { out[i] = LR; out[i + 1] = LG; out[i + 2] = LB; out[i + 3] = 255; } else out[i + 3] = 0;
    }
  }
  g.putImageData(new ImageData(out, w, h), 0, 0);
  return o;
}
async function make(id, css, box, cols, rows) {
  const { svg, kind } = DRAWING.get(id); const { pad, line } = KIND[kind];
  const c = await small(svg, css, box, cols - pad * 2, rows - pad * 2);
  return (line ? lined(c, pad) : c).toDataURL();
}

/* ---------- onto the screen ---------- */

const free = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 600 }) : setTimeout(ok, 30)));
/** Makes the pictures of a drawing at a size, the first ones at once, the others when there is time. `DONE` holds them as they come. */
function start(at, id, { box, list, first }, cols, rows) {
  if (making.has(at)) return making.get(at);
  const got = []; DONE.set(at, got);
  const add = async ([cls, css]) => { got.push([cls, await make(id, css, box, cols, rows)]); };
  const run = (async () => {
    for (const one of list.slice(0, first)) await add(one);
    const rest = (async () => { for (const one of list.slice(first)) { await free(); await add(one); } })();
    return { rest };
  })().catch(() => ({ rest: Promise.resolve() }));
  making.set(at, run);
  return run;
}
/** Until all of its poses are there (`data-full`) a figure shows one: the one of its mood, else the first. */
function put(el, got, { box, list, first }, cols, rows) {
  const { kind } = DRAWING.get(el.dataset.dots); let [x, y, w, h] = box; const full = got.length >= list.length;
  if (kind === 'ruang') { [x, y, w, h] = [0, 0, cols, rows]; el.setAttribute('viewBox', `0 0 ${cols} ${rows}`); }
  const seen = full || first > 1 ? got : [got.find(([cls]) => cls === list[0][0]) || got[0]];
  const all = seen.map(([cls, src]) => `<image${cls && ` class="${cls}"`} x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" href="${src}"/>`).join('');
  el.innerHTML = kind === 'hong' ? `<g class="hop">${all}</g>` : all;
  el.toggleAttribute('data-full', full && list.length > 1);
}
/** A dot is 3 px wide, 2 in a small picture, and always a whole number of the pixels of the screen. */
const dotOf = (w) => { const k = window.devicePixelRatio || 1; return Math.max(1, Math.round((w >= 60 ? 3 : w >= 30 ? 2 : 1.5) * k)) / k; };
function fill(el, w, h) {
  const id = el.dataset.dots;
  if (!w || !h || !DRAWING.has(id)) return;
  const p = plan(id, el); const own = /viewBox="([^"]*)"/.exec(DRAWING.get(id).svg)[1].split(' ').map(Number);
  // A place fills its box from the bottom up and is cut off at the top or the sides: one picture serves every height.
  const room = DRAWING.get(id).kind === 'ruang'; const k = Math.max(w / own[2], h / own[3]);
  const d = dotOf(w); const cols = Math.max(8, Math.round((room ? own[2] * k : (w * p.box[2]) / own[2]) / d)); const rows = Math.max(8, Math.round((room ? own[3] * k : (h * p.box[3]) / own[3]) / d));
  const at = `${id}|${cols}|${rows}`;
  if (el.dots === at) return;
  el.dots = at;
  const show = () => { if (el.dots === at) put(el, DONE.get(at), p, cols, rows); };
  if (DONE.get(at)?.length >= p.first) show();
  if (DONE.get(at)?.length >= p.list.length) return;
  start(at, id, p, cols, rows).then(({ rest }) => { show(); if (p.list.length > p.first) rest.then(show); });
}

let sizes;
/** Fills every picture under the page from now on, as it comes on the screen. */
export function watchDots() {
  if (sizes || !window.ResizeObserver) return;
  sizes = new ResizeObserver((list) => list.forEach(({ target, contentRect }) => fill(target, contentRect.width, contentRect.height)));
  const look = (el) => { if (el.nodeType !== 1) return; if (el.dataset?.dots) sizes.observe(el); else if (el.firstElementChild) el.querySelectorAll('[data-dots]').forEach((one) => sizes.observe(one)); };
  new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(look))).observe(document.documentElement, { childList: true, subtree: true });
  look(document.documentElement);
}

/** Hong Hong hops, from dot to dot: what it does in this look when a menu opens. */
export function hopDots(svg, times = 2) {
  if (!svg || calm()) return;
  const f = (y) => ({ transform: `translateY(${y}px)`, easing: 'steps(1, end)' });
  svg.animate([f(0), f(-6), f(-12), f(-15), f(-12), f(-6), f(0), f(0)], { duration: 380, iterations: times });
}
