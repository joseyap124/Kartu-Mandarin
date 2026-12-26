// The first thing that is seen when the app opens: the red card of the logo. Something is behind it; Hong Hong looks over
// its edge, leaps to its place on Beranda, and the card turns over and becomes the card of the chapter. The red card
// stands in index.html (#open), so it is there before the app is; theme.js says whether there is an opening at all
// (data-open on <html>). Beranda is drawn under it already and its own blocks do the moving, so nothing is drawn twice
// and nothing jumps at the end. A tap ends it at once.
//
// On Android 12 and newer the start screen of the phone plays the first HAND ms itself, while the app loads: a moving
// icon that scripts/start-screen.mjs makes from the same numbers (CARD, PAWS, RISE). The page goes on from there.
import { calm } from './motion.js';
import { BACK, CUT, IN, keep, OUT, release, SOFT, timeline } from './scene.js';
import { playIcon } from './arrive.js';

/** The red card, in pixels, as #open in style.css draws it: its middle lies `down` below the middle of the screen, and its hanzi is `glyph` wide. */
export const CARD = { w: 88, h: 108, down: 28, round: 10.6, glyph: 52, red: ['#e01a38', '#b30d27'], ink: '#fff6ea', shadow: { down: 2, blur: 6, alpha: 0.35 } };
/** The two paws on its upper edge: the middle of each is `aside` from the middle of the card, and `down` below the edge. */
export const PAWS = { w: 17, h: 16, aside: 28.5, down: 2, colour: '#4a2212' };
/** Until here the start screen of Android plays the same. */
export const HAND = 600;
/** What happens until HAND: [ms, values, curve to the next]. The figure is 100 pixels wide at size 1. */
export const RISE = {
  card: [[0, { y: 0, r: 0 }, SOFT], [60, { y: 0, r: -4 }, SOFT], [120, { y: -5, r: 4 }, SOFT], [180, { y: 0, r: -3 }, SOFT], [250, { y: 0, r: 0 }]],
  paws: [[0, { k: 0 }], [170, { k: 0 }, BACK], [300, { k: 1 }]],
  /** y: the middle of the figure, from the upper edge of the card. */
  figure: [[0, { y: 50, k: 0.86 }], [200, { y: 50, k: 0.86 }, OUT], [380, { y: -9.6, k: 1.54 }, SOFT], [480, { y: -2.6, k: 1.52 }, SOFT], [560, { y: -4.6, k: 1.52 }]],
  ears: [[0, { r: 0 }], [200, { r: -26 }, SOFT], [390, { r: 13 }, SOFT], [500, { r: -6 }, SOFT], [HAND, { r: 0 }]],
};

/** Whether this start of the app has an opening, and it is not over yet. */
export const opens = () => 'open' in document.documentElement.dataset;
/** Takes the red card away. */
export function shut() {
  delete document.documentElement.dataset.open;
  document.getElementById('open')?.remove();
}

const GO = 700; const LAND = 1120; // Hong Hong leaps, and lands in the greeting
const mix = (a, b, p) => a + (b - a) * p;
const both = (p) => (p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2); // soft at both ends
const n = (x) => Math.round(x * 100) / 100;
/** Steps along a path: f(p) is the transform at p, from 0 at t0 to 1 at t1. */
const along = (t0, t1, f, count = 20) => Array.from({ length: count + 1 }, (_, k) => [t0 + ((t1 - t0) * k) / count, f(k / count), 'linear']);

/**
 * Gets the opening ready over Beranda, which is drawn already: everything stands as it does `from` ms after its start.
 * `middle`: where the middle of the phone's screen is, when the page does not fill it (older WebViews). Returns
 * { go, over }: go() lets it go on, and `over` is there when nothing moves any more; or null when there is nothing to play.
 */
export function opening(app, nav, { from = 0, middle = 0 } = {}) {
  const layer = document.getElementById('open'); const fig = app.querySelector('.hello .hong');
  if (!opens() || !layer || !fig || calm() || getComputedStyle(layer).visibility === 'hidden') { shut(); return null; } // hidden: the app came so late that the card has gone (style.css)
  if (middle) layer.style.setProperty('--open-y', `${n(middle)}px`);
  const [red, paws] = layer.children;
  const rect = (el) => { const { left, top, width: w, height: h } = el.getBoundingClientRect(); return { cx: left + w / 2, cy: top + h / 2, w, h }; };
  const H = layer.clientHeight; const C = rect(red); const F = rect(fig); const edge = C.cy - C.h / 2;
  const page = [...app.querySelector('.page').children].flatMap((el) => (el.matches('.duo') ? [...el.children] : [el])).filter((el) => el.getBoundingClientRect().top < H);
  const chapter = page.find((el) => el.matches('.pathcard')); const B = chapter && rect(chapter);
  const bubble = app.querySelector('.hello .bubble'); const search = app.querySelector('.searchbar');
  const front = timeline(layer); const rest = timeline(app); const { list, seq, ears, blink, swap } = timeline(fig);

  // The red card rocks, gives way as Hong Hong takes off, and turns over on its way to the card of the chapter
  const lies = ({ y, r }) => `translate(0px, ${y}px) rotate(${r}deg)`;
  const still = [[GO - 90, lies({ y: 0, r: 0 }), SOFT], [GO - 20, lies({ y: 5, r: 0 }), OUT]];
  const rocks = RISE.card.map(([t, v, e]) => [t, lies(v), e]);
  const t0 = GO + 10; const t1 = GO + 370; const mid = (t0 + t1) / 2; // what is on the layer ends at t1, all at once: then the layer goes
  if (chapter) {
    const way = Math.sign(B.cx - C.cx) || 1;
    const at = (own, turn) => (p) => {
      const m = both(p); const w = mix(C.w, B.w, m); const h = mix(C.h, B.h, m);
      return `translate(${n(mix(C.cx, B.cx, m) - own.cx)}px, ${n(mix(C.cy, B.cy, m) - 26 * Math.sin(Math.PI * m) - own.cy)}px) perspective(900px) rotateY(${n(180 * m * way + turn)}deg) scale(${(w / own.w).toFixed(4)}, ${(h / own.h).toFixed(4)})`;
    };
    front.seq(red, [...rocks, ...still, ...along(t0, t1, at(C, 0))]);
    front.seq(red, [[0, 1, CUT], [mid, 0, CUT], [t1, 0]], { prop: 'opacity' });
    rest.seq(chapter, along(t0, t1, at(B, -180 * way)));
    rest.seq(chapter, [[0, 0, CUT], [mid, 1]], { prop: 'opacity' });
  } else front.seq(red, [...rocks, ...still, [t1, `translate(0px, ${Math.round(H * 0.7)}px) rotate(16deg)`]]);
  front.seq(paws, [...RISE.paws.map(([t, { k }, e]) => [t, `translateY(0px) scaleY(${k})`, e]), [GO - 90, 'translateY(0px) scaleY(1)', SOFT], [GO - 20, 'translateY(5px) scaleY(1)', IN], [GO + 50, 'translateY(-10px) scaleY(0)'], [t1, 'translateY(-10px) scaleY(0)']]);

  // Hong Hong is the one of the greeting: put behind the card, then up over its edge, and in one leap to its place
  const pose = ({ cx = C.cx, cy, k, r = 0 }) => `translate(${n(cx - F.cx)}px, ${n(cy - F.cy)}px) rotate(${n(r)}deg) scale(${n(k)})`;
  const [, peek] = RISE.figure[RISE.figure.length - 1]; const off = { cy: edge + peek.y + 15, k: peek.k };
  const top = Math.min(F.cy, off.cy) - 22; const u = 0.74; // how high it leaps, and when it is there
  seq(fig, [...RISE.figure.map(([t, { y, k }, e]) => [t, pose({ cy: edge + y, k }), e]), [GO - 90, pose({ cy: edge + peek.y, k: peek.k }), SOFT], [GO - 4, pose(off)],
    ...along(GO, LAND, (p) => pose({ cx: mix(C.cx, F.cx, both(p)), cy: p < u ? mix(off.cy, top, 1 - (1 - p / u) ** 2) : mix(top, F.cy, ((p - u) / (1 - u)) ** 2), k: mix(peek.k, 1, both(p)), r: -15 * Math.sin(Math.PI * p) }), 24)]);
  const up = LAND - 330;
  seq('.sq', [[0, 'scale(1, 1)'], [GO - 40, 'scale(1, 1)', SOFT], [up - 30, 'scale(1.1, .86)', OUT], [up + 90, 'scale(.93, 1.1)', SOFT], [LAND, 'scale(1, 1)', OUT], [LAND + 80, 'scale(1.16, .82)', OUT], [LAND + 200, 'scale(.95, 1.07)', SOFT], [LAND + 310, 'scale(1, 1)']]);
  const arm = (x, d, k = 1) => `translate(${x}px, ${x ? -4 : 0}px) rotate(${d}deg) scale(${k})`;
  seq('.arm.l', [[0, arm(0, 0)], [up, arm(0, 0), OUT], [up + 120, arm(-7, 128)], [LAND, arm(-7, 128), SOFT], ...[72, 110, 72, 110, 72, 96].map((d, k) => [LAND + 150 + k * 120, arm(-7, d, 1.1), SOFT])]);
  seq('.arm.r', [[0, arm(0, 0)], [up, arm(0, 0), OUT], [up + 120, arm(7, -128)], [LAND, arm(7, -128), SOFT], [LAND + 160, arm(0, 0)]]);
  seq('.shade', [[0, 0, CUT], [LAND - 30, 0], [LAND + 60, 0.16]], { prop: 'opacity' }); // .16: how dark it is at rest
  ears([...RISE.ears.map(([t, { r }, e]) => [t, r, e]), [GO, 10, SOFT], [GO + 160, -20, SOFT], [LAND, 10, SOFT], [LAND + 150, -5, SOFT], [LAND + 280, 0]]);
  swap('.e-joy', '.e-open', HAND + 30, LAND + 900); blink(LAND + 760);
  seq('.m-smile', [[0, 1, CUT], [HAND + 30, 0]], { prop: 'opacity' }); seq('.m-open', [[0, 0, CUT], [HAND + 30, 1]], { prop: 'opacity' });
  // The greeting comes out of its mouth
  seq(bubble, [[0, 'scale(.2) rotate(-10deg)'], [LAND + 40, 'scale(.2) rotate(-10deg)', BACK], [LAND + 330, 'scale(1) rotate(0deg)']]);
  seq(bubble, [[0, 0, CUT], [LAND + 40, 0], [LAND + 100, 1]], { prop: 'opacity' });

  // The rest of Beranda comes in from all sides while it is in the air. (Chrome before 90 cannot cut off what sticks out
  // at the side and would make the page wider for it: nothing comes from there then.)
  const cut = CSS.supports('overflow', 'clip');
  const comes = (el, t, dx, dy, ms = 340) => {
    if (!el) return;
    const away = `translate(${cut ? dx : 0}px, ${dy}px)`;
    rest.seq(el, [[0, away], [t, away, 'cubic-bezier(.2, 1.02, .34, 1)'], [t + ms, 'translate(0px, 0px)']]);
    rest.seq(el, [[0, 0], [t, 0], [t + 80, 1]], { prop: 'opacity' });
  };
  const t = GO + 130;
  app.querySelectorAll('.top.home .icon').forEach((el, k) => comes(el, t + 90 + k * 40, 36, 0, 280));
  comes(search, t + 20, 0, -34, 300);
  page.filter((el) => el !== chapter).forEach((el, k) => { const side = el.matches('.fact') ? (el.previousElementSibling ? 50 : -50) : 0; comes(el, t + 60 + k * 32, side, side ? 40 : 84); });
  comes(nav.hidden ? null : nav, t + 80, 0, 76, 320);
  chapter?.querySelectorAll('.steps li a > i').forEach((el, k) => {
    const at = GO + 330 + k * 65;
    rest.seq(el, [[0, 'scale(1)'], [at, 'scale(1)', SOFT], [at + 60, 'scale(.7)', BACK], [at + 300, 'scale(1)']]);
  });

  // The first tap ends the opening and does nothing else: what it would hit cannot be seen yet
  let tapped = false;
  const skip = () => { tapped = true; release(); };
  document.addEventListener('keydown', skip, { capture: true, once: true });
  layer.addEventListener('pointerdown', skip);
  keep(front.list, () => {
    document.removeEventListener('keydown', skip, { capture: true });
    red.remove(); paws.remove();
    if (!tapped) { shut(); return; }
    layer.addEventListener('click', shut); setTimeout(shut, 350);
  });
  delete fig.dataset.k; fig.dataset.play = '';
  const over = Promise.all([
    new Promise((ok) => { keep(rest.list, ok); }),
    new Promise((ok) => { keep(list, () => { delete fig.dataset.play; ok(); }, fig); }),
  ]);
  const all = [...front.list, ...rest.list, ...list];
  all.forEach((a) => { a.pause(); a.currentTime = from; });
  layer.className = 'on';
  const go = () => {
    all.forEach((a) => { if (a.playState === 'paused') a.play(); });
    chapter?.querySelectorAll('.steps svg').forEach((svg, k) => setTimeout(() => { if (all.some((a) => a.playState === 'running')) playIcon(svg); }, GO + 430 + k * 65 - from));
  };
  return { go, over };
}
