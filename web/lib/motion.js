// Movement: small helpers around the browser's own animations. All of it is short (0.3 s at most where
// someone is waiting), never keeps the next tap waiting, and is left out when the device asks for less motion.

export const SPRING = 'cubic-bezier(.34, 1.45, .5, 1)'; // a little too far, then back
export const OUT = 'cubic-bezier(.2, .8, .2, 1)'; // quick at first, soft at the end
/** For what crosses the whole screen: the eye can follow its start. As in "Between two screens" in style.css. */
export const SLIDE = 'cubic-bezier(.25, .1, .1, 1)';

const less = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
/** Whether the device asks for less motion (Android: "Hapus animasi" in its accessibility settings). */
export const calm = () => less.matches;

/** Plays keyframes on an element that is already where it belongs; resolves when they are over. */
export function move(el, frames, ms, options = {}) {
  if (!el || !el.animate || calm()) return Promise.resolve();
  const a = el.animate(frames, { duration: ms, easing: OUT, fill: 'backwards', ...options });
  return new Promise((done) => { a.onfinish = done; a.oncancel = done; });
}

/** The right one gives a little jump: it grows for a moment, `by` as much. */
export const pop = (el, delay = 0, by = 1.035) => move(el, [{ transform: 'none' }, { transform: `scale(${by})` }, { transform: 'none' }], 260, { delay, easing: 'ease-in-out' });
/** A small jump on the spot: the words of a right sentence, one after the other. */
export const hop = (el, delay = 0) => move(el, [{ transform: 'none' }, { transform: 'translateY(-8px)' }, { transform: 'none' }], 240, { delay, easing: 'ease-in-out' });
/** The wrong one shakes its head. */
export const shake = (el) => move(el, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), 280, { easing: 'linear' });

/**
 * New things come in one after the other, from the side (dx) or from below (dy), the first after `wait` ms. `solid`:
 * they can be seen from the start and only move, for what takes the place of something else: the screen is never empty.
 */
export function comeIn(els, { dx = 0, dy = 0, step = 24, ms = 200, wait = 0, solid = false } = {}) {
  [...els].slice(0, 12).forEach((el, k) => move(el, [{ transform: `translate(${dx}px, ${dy}px)`, opacity: solid ? 1 : 0 }, { transform: 'none', opacity: 1 }], ms, { delay: wait + k * step }));
}
/** Opens from its corner or edge (its transform-origin), like a bubble from a mouth. */
export const unfold = (el, delay = 0) => move(el, [{ transform: 'scale(.6)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], 240, { delay, easing: SPRING });
/** A seal comes down on the paper, and the paper gives way a little. */
export function stamp(seal, paper, delay = 0) {
  const at = 'rotate(-9deg)';
  move(seal, [{ transform: 'rotate(-24deg) scale(2.6)', opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: at, opacity: 1 }], 200, { delay, easing: 'cubic-bezier(.6, 0, 1, .6)' });
  move(seal, [{ transform: `${at} scale(.93)` }, { transform: at }], 160, { delay: delay + 200, fill: 'none' });
  move(paper, [{ transform: 'translateY(4px)' }, { transform: 'none' }], 200, { delay: delay + 200, fill: 'none', easing: SPRING });
}

/** Lets an element come from the rectangle `was` to the place it has now: in an arc from afar, straight from nearby. */
export function glide(el, was, ms = 220) {
  if (!was || calm()) return;
  const now = el.getBoundingClientRect();
  const dx = Math.round(was.left - now.left); const dy = Math.round(was.top - now.top);
  if (!dx && !dy) return;
  const over = Math.abs(dy) > 40 ? [{ transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 12}px) scale(1.08)`, offset: 0.55 }] : [];
  move(el, [{ transform: `translate(${dx}px, ${dy}px)` }, ...over, { transform: 'none' }], ms);
}

/** Where a count from `from` to `to` stands at `part` (0–1) of its time: fast at first. */
export const countAt = (from, to, part) => Math.round(from + (to - from) * (1 - (1 - Math.min(1, Math.max(0, part))) ** 3));
/**
 * Counts from `from` to the whole number an element begins with. Its text stays what it is, for screen readers
 * too: the counting is painted over it ([data-count] in style.css).
 */
export function countUp(el, from, ms = 520) {
  const m = el ? el.textContent.match(/^(\d+)(?![.,]\d)(.*)$/) : null;
  if (!m || calm() || Number(m[1]) === from) return;
  const to = Number(m[1]); const start = performance.now();
  const step = (now) => {
    const part = (now - start) / ms;
    if (part >= 1 || !el.isConnected) { delete el.dataset.count; return; }
    el.dataset.count = `${countAt(from, to, part)}${m[2]}`;
    requestAnimationFrame(step);
  };
  el.dataset.count = `${from}${m[2]}`;
  requestAnimationFrame(step);
}

/** Little cards and dots that fly up from (x, y) on the screen and fall. */
export function confetti(x, y, n = 34) {
  if (calm()) return;
  const layer = document.createElement('div');
  layer.className = 'bits'; layer.setAttribute('aria-hidden', 'true');
  const colours = ['#e01a38', '#f7c65a', '#e9a72a', '#fff6ea', '#11a35a', '#b30d27'];
  const flights = Array.from({ length: n }, (_, k) => {
    const bit = document.createElement('i');
    const card = k % 3 !== 0; const w = card ? 9 + (k % 4) * 2 : 7;
    bit.style.cssText = `width:${w}px;height:${card ? w * 1.35 : w}px;background:${colours[k % colours.length]};border-radius:${card ? '3px' : '50%'}`;
    layer.append(bit);
    const way = -Math.PI / 2 + (Math.random() - 0.5) * 2.5; const far = 120 + Math.random() * 170;
    const dx = Math.cos(way) * far; const dy = Math.sin(way) * far; const turn = Math.random() * 720 - 360;
    return () => move(bit, [
      { transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 1, easing: 'cubic-bezier(.1, .7, .4, 1)' },
      { transform: `translate(${x + dx}px, ${y + dy}px) rotate(${turn}deg)`, opacity: 1, offset: 0.36, easing: 'cubic-bezier(.4, 0, .9, .8)' },
      { transform: `translate(${x + dx * 1.35}px, ${y + dy + 330}px) rotate(${turn * 2.4}deg)`, opacity: 0 }], 1200 + Math.random() * 450, { fill: 'both' });
  });
  document.body.append(layer);
  Promise.all(flights.map((go) => go())).then(() => layer.remove());
}

let turning = null; // the slide that is under way
let caught = false; // a finger was quicker than it
let still = 0;
const PATIENCE = 250; // ms a slide waits for the data of the next screen; after that it brings "Memuat…"
/**
 * Draws another screen with `draw(sliding)` and lets the two slide past each other where the browser can (view
 * transitions, from Chromium 111 on; the styles are under "Between two screens"). `way`: 'maju' (deeper in),
 * 'mundur' (back) or 'ganti' (beside each other, such as two tabs: there nothing slides); it stands on <html> until
 * the slide is over. `draw` returns a promise when its screen needs data first, so that it does not come in empty.
 */
export function turnTo(way, draw) {
  const root = document.documentElement;
  root.dataset.way = way;
  clearTimeout(still);
  const aside = way === 'ganti';
  if (aside || calm() || document.hidden || !document.startViewTransition) {
    if (turning) turning.skipTransition();
    draw(aside);
    still = setTimeout(() => { if (!turning) delete root.dataset.way; }, aside ? 200 : 300);
    return;
  }
  if (!turning) {
    // The slide is a picture and hears no taps: touching the screen ends it, and the tap goes to what lies there.
    addEventListener('pointerdown', touched, true); addEventListener('click', tapped, true);
  }
  const t = document.startViewTransition(() => Promise.race([draw(true), new Promise((ok) => setTimeout(ok, PATIENCE))]));
  turning = t;
  // A slide cut short by the next one is no error; a screen that cannot be drawn is.
  t.updateCallbackDone.catch((e) => { setTimeout(() => { throw e; }); });
  t.ready.catch(() => {});
  t.finished.catch(() => {}).then(() => { if (turning === t) { turning = null; delete root.dataset.way; } });
}
function touched() { if (turning) { caught = true; turning.skipTransition(); } }
function tapped(e) {
  if (caught && e.target === document.documentElement) document.elementFromPoint(e.clientX, e.clientY)?.click();
  caught = false;
}
