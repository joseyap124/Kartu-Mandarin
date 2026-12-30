// Hong Hong with something to do at the top of each menu: a fan of cards (Set saya), a new card (Set baru), a book
// (Bacaan), a barbell (Latihan). The figure is the one of hong.js; here are the things it holds, and how all of it
// moves. A scene ends in the pose the drawing has by itself, so nothing jumps when it is over, and without movement
// the picture is the same one. The poses at rest and what each part turns about are in style.css ("Hong Hong at the
// top of a menu").
import { hong } from './hong.js';
import { calm } from './motion.js';
import { hopDots, pixelOn } from './pixel.js';

/* ---------- playing ---------- */

export const OUT = 'cubic-bezier(.2, .8, .2, 1)'; // quick at first, soft at the end
export const IN = 'cubic-bezier(.55, 0, .9, .55)'; // falls
export const SOFT = 'cubic-bezier(.4, 0, .4, 1)';
export const BACK = 'cubic-bezier(.34, 1.5, .5, 1)'; // a little too far, then back
export const CUT = 'steps(1, end)'; // stays as it is, and changes at the next moment

/**
 * Collects the animations of one scene under `root` in `list`. The steps of a part are [ms, value, curve to the next
 * step]. Before the first step a part is in its first pose already, after the last one it keeps the last pose until it
 * is let go of (keep). With "kurangi gerakan" there is no movement, and `list` stays empty.
 */
export function timeline(root) {
  const list = [];
  const seq = (sel, steps, { prop = 'transform', at = 0, pseudo } = {}) => {
    if (calm()) return;
    const els = typeof sel === 'string' ? root.querySelectorAll(sel) : sel instanceof Element ? [sel] : sel;
    const first = steps[0][0]; const total = steps[steps.length - 1][0] - first;
    const frames = steps.map(([t, v, easing]) => ({ offset: (t - first) / total, ...(typeof prop === 'string' ? { [prop]: v } : prop(v)), ...(easing ? { easing } : {}) }));
    els.forEach((el) => { if (el.animate) list.push(el.animate(frames, { delay: at + first, duration: total, fill: 'both', ...(pseudo ? { pseudoElement: pseudo } : {}) })); });
  };
  /** Shows `on` instead of `off` between two moments. */
  const swap = (on, off, a, b) => {
    seq(on, [[0, 0, CUT], [a, 1, CUT], [b, 0]], { prop: 'opacity' });
    seq(off, [[0, 1, CUT], [a, 0, CUT], [b, 1]], { prop: 'opacity' });
  };
  const ears = (steps) => {
    seq('.ear.l', steps.map(([t, d, e]) => [t, `rotate(${d}deg)`, e]));
    seq('.ear.r', steps.map(([t, d, e]) => [t, `rotate(${-d}deg)`, e]));
  };
  /** The tail beats `n` times, from the moment `from` on. */
  const wag = (from, n, by = 11, beat = 130) => seq('.tail', [[0, 'rotate(0deg)', SOFT], [from, 'rotate(0deg)', SOFT],
    ...Array.from({ length: n * 2 }, (_, k) => [from + beat * (k + 1), `rotate(${k % 2 ? 0 : by}deg)`, SOFT])]);
  const blink = (t) => seq('.eye', [[0, 'scaleY(1)'], [t, 'scaleY(1)', SOFT], [t + 70, 'scaleY(.08)', SOFT], [t + 150, 'scaleY(1)']]);
  return { list, seq, swap, ears, wag, blink };
}

const runs = new Set(); // what is playing
/**
 * Lets the animations of `list` play, and lets go of each one as soon as it is over: what it moved stands in its last
 * pose already. `after` is called when all are over, or cut short. `own`: what they belong to, for halt().
 */
export function keep(list, after, own) {
  const run = { own, end() { if (!runs.delete(run)) return; list.forEach((a) => a.cancel()); after?.(); } };
  runs.add(run);
  const over = list.map((a) => { const end = a.finished.catch(() => {}); a.onfinish = () => a.cancel(); return end; });
  Promise.all(over).then(run.end);
}
/** Ends what plays on `own`: it stands still, in its last pose. */
export const halt = (own) => [...runs].forEach((run) => { if (run.own === own) run.end(); });
/** Ends everything that plays: another screen comes. */
export const release = () => [...runs].forEach((run) => run.end());

/* ---------- what Hong Hong holds ---------- */

const PAPER = '#fff6ea'; const EDGE = '#e3c7a5'; const PAW = '#4a2212'; const TOE = '#7a4a30';
const RED = '#d3122f'; const RED_2 = '#a90d27'; const GOLD = '#f2b53c';
const hz = (y, size, colour, text) => `<text x="100" y="${y}" font-size="${size}" fill="${colour}">${text}</text>`;

// Set saya: five cards behind the head, one for each tone
const FAN = [[-74, '妈', 'mā', '#b5179e'], [-37, '人', 'rén', '#c2660a'], [0, '好', 'hǎo', '#128043'], [37, '是', 'shì', '#1a56c4'], [74, '吗', 'ma', '#6e6560']];
const fan = (zh) => `<g class="fan">${FAN.map(([deg, h, py, c]) => `<g class="fk" style="transform:rotate(${deg}deg)"><rect x="76" y="2" width="48" height="74" rx="8" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.6"/>${hz(31, 27, c, zh(h, py))}</g>`).join('')}</g>`;

// Bacaan: an open book in front, a page that turns, and words that come out of it
const PAGE = 'M100 147C88 138 64 136 41 141V177C64 172 88 174 100 182Z';
const MIRROR = 'transform="matrix(-1 0 0 1 200 0)"';
const lines = (x) => `<path d="M${x} 149q12-2 26 0M${x} 157.5q12-2 32 1M${x} 166q12-2 22 0" fill="none" stroke="#d8bfa3" stroke-width="3" stroke-linecap="round"/>`;
const BOOK = `<g class="book"><path d="M100 151C87 142 62 140 34 146V184C62 179 87 181 100 189C113 181 138 179 166 184V146C138 140 113 142 100 151Z" fill="${RED_2}"/>
  <g class="wing"><path d="${PAGE}" fill="${PAPER}"/>${lines(53)}</g>
  <g class="wing"><path d="${PAGE}" fill="${PAPER}" ${MIRROR}/>${lines(113)}</g>
  <g class="leaf"><path d="${PAGE}" fill="#fffdf8" stroke="#ecd9c0" ${MIRROR}/>${lines(113)}</g>
  <path d="M100 147V183" stroke="#d8bfa3" stroke-width="2"/></g>
  <g class="paws" fill="${PAW}"><ellipse cx="38" cy="166" rx="9" ry="8"/><ellipse cx="162" cy="166" rx="9" ry="8"/></g>`;
const WORDS = [['我', 'wǒ', '#1a56c4'], ['爱', 'ài', '#c2660a'], ['书', 'shū', RED]];
const words = (zh) => WORDS.map(([h, py, c]) => `<g class="wd"><rect x="85" y="86" width="30" height="34" rx="7" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.4"/>${hz(111.5, 22, c, zh(h, py))}</g>`).join('');

// Latihan: a barbell over the head
const ARMS = '<g class="lift" fill="none" stroke="#5e2c18" stroke-width="15" stroke-linecap="round"><path d="M68 146L40 36"/><path d="M132 146L160 36"/></g>';
const plates = (x, s) => `<rect x="${x - 7}" y="3" width="14" height="54" rx="6" fill="${RED}"/><rect x="${s > 0 ? x + 2 : x - 7}" y="3" width="5" height="54" rx="2.5" fill="${RED_2}"/><rect x="${x + s * 12 - 5}" y="12" width="10" height="36" rx="4.5" fill="${GOLD}"/>`;
const BARBELL = `<g class="weight"><rect y="27" width="200" height="6" rx="3" fill="#a99d95"/>${plates(14, -1)}${plates(186, 1)}<g fill="${PAW}" stroke="${TOE}" stroke-width="1.6"><ellipse cx="40" cy="31" rx="10" ry="9"/><ellipse cx="160" cy="31" rx="10" ry="9"/></g></g>
  <g class="sweat" fill="#7cc4ff"><path d="M168 58q7 9 0 14q-7-5 0-14z"/><path d="M32 62q7 9 0 14q-7-5 0-14z"/></g>`;

// Set baru: it looks over a new card, as on the logo
const CARD = `<g class="sheet"><rect x="42" y="107" width="116" height="100" rx="11" fill="${PAPER}" stroke="${EDGE}" stroke-width="1.6"/>
  <g fill="none" stroke="#2a1108" stroke-width="7" stroke-linecap="round"><path class="p1" pathLength="1" d="M83 148H117"/><path class="p2" pathLength="1" d="M100 131V165"/></g></g>
  <g class="paws"><rect x="50" y="98" width="21" height="19" rx="9.5" fill="${PAW}"/><rect x="129" y="98" width="21" height="19" rx="9.5" fill="${PAW}"/><path d="M57 110v4M64 110v4M136 110v4M143 110v4" stroke="${TOE}" stroke-width="2" stroke-linecap="round"/></g>`;

const HOLDS = {
  kartu: (zh) => ({ back: fan(zh) }),
  buat: () => ({ front: CARD, arms: false }),
  baca: (zh) => ({ back: words(zh), front: BOOK, arms: false }),
  angkat: () => ({ back: ARMS, front: BARBELL, arms: false }),
};
/** The scenes a figure can be drawn for. */
export const ACTS = Object.keys(HOLDS);
/** Hong Hong in the scene `act`, in the pose it rests in. `zh(hanzi, pinyin)` writes the hanzi as the learner reads them (traditional). */
export const figure = (act, zh = (h) => h) => hong('diam', `act ${act}`, HOLDS[act](zh));

/* ---------- how it moves ---------- */

const sc = (x, y) => `scale(${x}, ${y})`;
const SCENES = {
  /** Beranda: a hop, then it waves. */
  sapa({ seq, ears, wag, blink }) {
    seq('.sq', [[0, sc(1, 1), OUT], [100, sc(1.1, 0.86), OUT], [230, sc(0.93, 1.1), SOFT], [380, sc(1, 1), SOFT], [470, sc(1.08, 0.91), OUT], [620, sc(1, 1)]]);
    seq('.hop', [[0, 'translateY(0px)'], [100, 'translateY(0px)', 'cubic-bezier(.2, .7, .4, 1)'], [270, 'translateY(-26px)', IN], [440, 'translateY(0px)']]);
    seq('.shade', [[0, sc(1, 1)], [100, sc(1, 1), OUT], [270, sc(0.7, 0.7), IN], [440, sc(1, 1)]]);
    ears([[0, 0, SOFT], [120, 8, SOFT], [270, -14, SOFT], [450, 9, SOFT], [600, 0]]);
    const arm = (deg) => `translate(-7px, -4px) rotate(${deg}deg) scale(1.1)`;
    seq('.arm.l', [[0, arm(96), SOFT], [430, arm(96), SOFT], ...[72, 108, 72, 108, 72, 96].map((d, k) => [560 + k * 130, arm(d), SOFT])]);
    wag(420, 3); blink(980);
  },
  /** Set saya: the cards jump up behind the head and open into a fan. */
  kartu({ seq, swap, ears, wag }, svg) {
    seq('.sq', [[0, sc(1, 1), OUT], [110, sc(1.08, 0.88), OUT], [270, sc(0.94, 1.09), SOFT], [420, sc(1.03, 0.97), SOFT], [540, sc(1, 1)]]);
    seq('.hop', [[0, 'translateY(0px)'], [110, 'translateY(0px)', 'cubic-bezier(.2, .7, .4, 1)'], [250, 'translateY(-10px)', IN], [380, 'translateY(0px)']]);
    ears([[0, 0, SOFT], [110, 9, SOFT], [270, -15, SOFT], [430, 7, SOFT], [560, 0]]);
    svg.querySelectorAll('.fk').forEach((el, j) => {
      const deg = FAN[j][0]; const t = 330 + Math.abs(j - 2) * 25; const u = 860 + j * 60;
      const at = (d, r = 0) => `rotate(${d}deg) translateY(${r}px)`;
      seq(el, [[0, at(0, 74)], [90, at(0, 74), OUT], [290, at(0, -9), SOFT], [t, at(0), 'cubic-bezier(.3, .1, .3, 1)'], [t + 210, at(deg * 1.13), SOFT], [t + 330, at(deg * 0.96), SOFT], [t + 430, at(deg)],
        [u, at(deg), OUT], [u + 90, at(deg, -10), SOFT], [u + 230, at(deg)]]);
    });
    const up = (s, d) => `translate(${-4 * s}px, -2px) rotate(${d * s}deg)`;
    for (const [arm, s] of [['.arm.l', 1], ['.arm.r', -1]]) seq(arm, [[0, up(0, 0), SOFT], [110, `translate(0px, 0px) rotate(${-14 * s}deg)`, OUT], [300, up(s, 138), SOFT], [420, up(s, 122), SOFT], [520, up(s, 128)], [1180, up(s, 128), SOFT], [1380, 'translate(0px, 0px) rotate(0deg)']]);
    swap('.e-joy, .m-open', '.e-open, .m-smile', 340, 1230); wag(330, 3);
  },
  /** Set baru: a blank card comes up, it looks over the edge, and the plus is drawn. */
  buat({ seq, ears, wag, blink }) {
    seq('.sheet', [[0, 'translateY(88px)', OUT], [210, 'translateY(-6px)', SOFT], [320, 'translateY(0px)'], [740, 'translateY(0px) scale(1, 1)', OUT], [840, 'translateY(0px) scale(1.05, 1.05)', SOFT], [980, 'translateY(0px) scale(1, 1)']]);
    seq('.body', [[0, 'translateY(160px)'], [170, 'translateY(160px)', OUT], [410, 'translateY(-11px)', SOFT], [540, 'translateY(3px)', SOFT], [630, 'translateY(0px)']]);
    seq('.paws', [[0, sc(1, 0)], [170, sc(1, 0), BACK], [320, sc(1, 1)]]);
    ears([[0, 0, SOFT], [200, -26, SOFT], [410, 12, SOFT], [540, -6, SOFT], [660, 0]]);
    const drawn = { prop: (part) => ({ strokeDasharray: '1 2', strokeDashoffset: part }) };
    seq('.p1', [[0, 1], [500, 1, SOFT], [610, 0]], drawn);
    seq('.p2', [[0, 1], [630, 1, SOFT], [740, 0]], drawn);
    seq('.face', [[0, 'translate(0px, 0px)'], [470, 'translate(0px, 0px)', OUT], [560, 'translate(0px, 5px)'], [760, 'translate(0px, 5px)', OUT], [880, 'translate(0px, 0px)']]);
    wag(520, 3); blink(950);
  },
  /** Bacaan: the book opens, it reads two lines, a page turns, and words come out. */
  baca({ seq, swap, ears, wag, blink }, svg) {
    seq('.sq', [[0, sc(1, 1), OUT], [100, sc(1.05, 0.93), OUT], [260, sc(0.98, 1.03), SOFT], [380, sc(1, 1)]]);
    seq('.book, .paws', [[0, 'translateY(66px)', OUT], [220, 'translateY(-7px)', SOFT], [330, 'translateY(0px)']]);
    seq('.wing', [[0, 'scaleX(.16)'], [170, 'scaleX(.16)', OUT], [380, 'scaleX(1.05)', SOFT], [470, 'scaleX(1)']]);
    ears([[0, 0, SOFT], [120, 8, SOFT], [260, -8, SOFT], [400, 0]]);
    const look = (x, y) => `translate(${x}px, ${y}px)`;
    seq('.face', [[0, look(0, 0)], [330, look(0, 0), OUT], [420, look(-6, 6), 'linear'], [620, look(6, 6), OUT], [680, look(-6, 7), 'linear'], [860, look(6, 7), OUT], [930, look(0, 5)], [1020, look(0, 5), OUT], [1120, look(0, 0)]]);
    // The page that turns: narrower and slanted on the way, as if it came towards the reader
    seq('.leaf', [[0, 0, CUT], [780, 1, CUT], [1060, 0]], { prop: 'opacity' });
    seq('.leaf', [[780, 'scaleX(1) skewY(0deg)', 'cubic-bezier(.5, 0, .8, .6)'], [910, 'scaleX(.02) skewY(-20deg)', 'linear'], [912, 'scaleX(-.02) skewY(20deg)', 'cubic-bezier(.2, .4, .5, 1)'], [1060, 'scaleX(-1) skewY(0deg)']]);
    svg.querySelectorAll('.wd').forEach((el, k) => {
      const [x, y, r] = [[-56, -64, -13], [0, -88, 0], [56, -64, 13]][k]; const t = 960 + k * 90;
      const far = (p, s) => `translate(${x * p}px, ${y * p}px) rotate(${r * p}deg) scale(${s})`;
      seq(el, [[t, far(0, 0.4), OUT], [t + 260, far(1.06, 1.04), SOFT], [t + 360, far(1, 1)], [t + 760, far(1, 1), IN], [t + 960, far(0.2, 0.5)]]);
      seq(el, [[0, 0, CUT], [t, 0], [t + 60, 1], [t + 860, 1], [t + 960, 0]], { prop: 'opacity' });
    });
    swap('.e-joy, .m-open', '.e-open, .m-smile', 1080, 1760); wag(1060, 2); blink(2010);
  },
  /** Latihan: down, and the barbell goes up; it trembles, then it is proud. */
  angkat({ seq, swap, ears, wag }) {
    seq('.sq', [[0, sc(1, 1), SOFT], [170, sc(1.12, 0.82)], [250, sc(1.12, 0.82), 'cubic-bezier(.2, .8, .3, 1)'], [370, sc(0.92, 1.13), SOFT], [500, sc(1.05, 0.95), SOFT], [610, sc(1, 1)], [960, sc(1, 1), SOFT], [1040, sc(1.05, 0.95), OUT], [1150, sc(0.98, 1.03), SOFT], [1240, sc(1, 1)]]);
    const y = (d, r = 0) => `translateY(${d}px) rotate(${r}deg)`;
    seq('.weight', [[0, y(118), SOFT], [170, y(122)], [250, y(122), 'cubic-bezier(.15, .8, .3, 1)'], [390, y(-7), SOFT], [500, y(4), SOFT], [600, y(0)], ...[2.4, -2.2, 1.8, -1.4, 0.8, 0].map((r, k) => [660 + k * 60, y(0, r), SOFT]), [1000, y(0), SOFT], [1050, y(5), OUT], [1150, y(-4), SOFT], [1240, y(0)]]);
    seq('.lift', [[0, sc(1, 0)], [270, sc(1, 0), OUT], [385, sc(1, 1.05), SOFT], [500, sc(1, 0.98), SOFT], [600, sc(1, 1)]]);
    ears([[0, 0, SOFT], [200, 14, SOFT], [370, -22, SOFT], [520, 8, SOFT], [640, 0]]);
    swap('.e-brow, .m-o', '.m-open', 60, 900); swap('.e-joy', '.e-open', 900, 1620);
    seq('.sweat', [[0, 0, CUT], [560, 1, CUT], [900, 0]], { prop: 'opacity' });
    seq('.sweat path:first-child', [[560, 'translate(0px, 0px) scale(.5)', OUT], [900, 'translate(16px, -10px) scale(1)']]);
    seq('.sweat path:last-child', [[620, 'translate(0px, 0px) scale(.5)', OUT], [900, 'translate(-16px, -8px) scale(1)']]);
    wag(940, 3);
  },
};

/** Plays the scene `act` on its figure from the start. While it plays, `data-play` keeps the small signs of life away (lib/stage.js). */
export function perform(act, svg) {
  if (!svg || calm()) return;
  if (pixelOn()) { hopDots(svg); return; }
  halt(svg);
  const t = timeline(svg);
  SCENES[act](t, svg);
  delete svg.dataset.k; svg.dataset.play = '';
  keep(t.list, () => { delete svg.dataset.play; }, svg);
}
