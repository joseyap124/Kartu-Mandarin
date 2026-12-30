// A sheet that goes with the finger: pulled down from its top it closes when it is let go low enough or thrown, and
// comes back up otherwise. For touch only: with a mouse there are the ✕ and everything beside the sheet.

import { calm } from './motion.js';

const EASE = 'cubic-bezier(.32, .72, 0, 1)'; // as dialog.sheet.down in learn.css; no bounce, it would show what is below the sheet

/** Whether a sheet of `high` px that is let go `y` px down closes, at `speed` px per ms (more than 0: down). Thrown up it never does. */
export const closes = (y, high, speed) => speed > -0.2 && (y > Math.min(220, high / 4) || (y > 12 && speed > 0.5));

/** How fast the finger was at the end of `trail`, [[ms, y], …], when it was lifted at `now`: 0 if it rested before that. */
export function speedAt(trail, now) {
  const last = trail[trail.length - 1];
  if (trail.length < 2 || now - last[0] > 50) return 0;
  let k = trail.length - 2;
  while (k > 0 && last[0] - trail[k - 1][0] <= 40) k--;
  return (last[1] - trail[k][1]) / Math.max(4, last[0] - trail[k][0]);
}

/** Makes the sheet `d` (an open dialog that scrolls) follow the finger. `leave()` is called once it is out of sight. */
export function pull(d, leave) {
  let from = null; // where the finger came down, for as long as it may be for the sheet
  let held = false; let base = 0; let y = 0; let high = 1; let trail = [];
  let scrolled = -1000; let gone = 0; let dark = null;
  const where = () => new DOMMatrix(getComputedStyle(d).transform).m42;
  /** The backdrop goes with the sheet: from `a` to `b` (1: as dark as it gets) in `ms`; without them it is held, for `put` to set. */
  const shade = (a = 1, b = 0, ms = 0) => {
    const old = dark;
    try {
      dark = d.animate([{ opacity: a }, { opacity: b }], { duration: ms || 1000, easing: ms ? EASE : 'linear', fill: b < 1 ? 'both' : 'backwards', pseudoElement: '::backdrop' });
      if (!ms) dark.pause();
    } catch (e) { dark = null; } // it cannot be reached there: it stays dark until the sheet is gone
    if (old) old.cancel();
  };
  const part = (v) => Math.min(1, v / high);
  const put = (to) => {
    y = Math.max(0, to);
    if (to < 0) d.scrollTop = -to; // pulled up again, further than it was: the finger scrolls
    d.style.transform = y ? `translateY(${y}px)` : '';
    if (dark) dark.currentTime = part(y) * 1000;
  };
  /** Let go: the rest of the way, up to its place (0) or down. */
  const glide = (to, ms) => {
    if (calm()) { put(to); return; }
    shade(1 - part(y), 1 - part(to), ms);
    d.animate([{ transform: `translateY(${y}px)` }, { transform: `translateY(${to}px)` }], { duration: ms, easing: EASE, fill: to ? 'forwards' : 'none' });
    if (!to) { y = 0; d.style.transform = ''; }
  };
  const mine = (e) => { if (e.cancelable) e.preventDefault(); };

  d.addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });
  d.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1) { from = null; if (held) { held = false; glide(0, 280); } return; }
    const t = e.touches[0]; const r = d.getBoundingClientRect();
    // Still rolling to its top when the finger comes down again: that is for scrolling on, not for closing.
    from = { x: t.clientX, y: t.clientY, inside: t.clientY >= r.top && t.clientX >= r.left && t.clientX <= r.right, top: d.scrollTop < 1 && performance.now() - scrolled > 150 };
  }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (!from) return;
    const t = e.touches[0]; const dx = t.clientX - from.x; const dy = t.clientY - from.y;
    if (!held) {
      if (!from.inside) { mine(e); return; } // what lies behind stays where it is
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) return;
      const now = where(); // more than 0: it is on its way, and is caught there
      if (now < 1 && (!from.top || dy <= Math.abs(dx))) { from = null; return; }
      held = true; trail = []; high = d.offsetHeight;
      clearTimeout(gone);
      d.getAnimations().forEach((a) => a.cancel());
      shade();
      base = now - Math.sign(dy) * Math.min(16, Math.abs(dy)); // starts from where it is, without a jump
    }
    mine(e);
    trail.push([e.timeStamp, t.clientY]); if (trail.length > 12) trail.shift();
    put(base + dy);
  }, { passive: false });
  const end = (e) => {
    from = null;
    if (!held) return;
    held = false;
    const speed = e.type === 'touchend' ? speedAt(trail, e.timeStamp) : 0;
    if (e.type !== 'touchend' || !closes(y, high, speed)) { glide(0, 280); return; }
    const ms = Math.max(140, Math.min(240, (1.7 * (high - y)) / Math.max(0.1, speed)));
    glide(high + 12, ms);
    gone = setTimeout(() => { d.dataset.away = '1'; leave(); }, calm() ? 0 : ms);
  };
  d.addEventListener('touchend', end);
  d.addEventListener('touchcancel', end);
}
