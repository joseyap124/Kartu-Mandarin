// How each of the five menus arrives when its tab is tapped. Its words and buttons are there from the first moment and
// hear taps at once (nothing starts transparent): they only come the last few pixels, one after another, each menu in
// its own way. Icons have a small movement of their own that says what they are: the roof hops, the cards shift, the
// book opens, the lines of the test are written.
import { calm } from './motion.js';
import { BACK, IN, keep, OUT, SOFT, timeline } from './scene.js';

/* ---------- icons ---------- */

const px = (x, y = 0) => `translate(${x}px, ${y}px)`;
/** Lines that are written one after another. */
const write = (seq, parts, each = 85, t = 0) => parts.forEach((c, k) => seq(c, [[0, 'scaleX(0)'], [t + k * each, 'scaleX(0)', OUT], [t + k * each + 190, 'scaleX(1)']]));
// The parts .i1, .i2 … are those of ICONS in app.js; what each turns about is in style.css ("The parts of the icons").
const MOVES = {
  home(seq) {
    seq('.i1', [[0, px(0), OUT], [130, px(0, -4), IN], [270, px(0), SOFT], [340, px(0, 1), SOFT], [420, px(0)]]);
    seq('.i2', [[0, 'scale(1, 1)', OUT], [110, 'scale(.94, 1.06)', IN], [280, 'scale(1.08, .86)', SOFT], [420, 'scale(1, 1)']]);
  },
  cards(seq) {
    seq('.i1', [[0, 'rotate(0deg)', OUT], [150, 'rotate(-13deg) translate(-1.5px, 0)', SOFT], [330, 'rotate(3deg)', SOFT], [430, 'rotate(0deg)']]);
    seq('.i2', [[0, px(0), OUT], [150, 'translate(1.8px, -1.5px) rotate(7deg)', SOFT], [330, 'translate(-.5px, .5px) rotate(-2deg)', SOFT], [430, 'translate(0, 0) rotate(0deg)']]);
  },
  path(seq) { seq('.i1', [[0, px(0), OUT], [140, px(0, -3), IN], [280, px(0), SOFT], [340, px(0, .8), SOFT], [400, px(0)]]); seq('.i2', [[90, px(0), OUT], [230, px(0, -3), IN], [370, px(0)]]); write(seq, ['.i3'], 0, 60); },
  plus(seq) { seq('.i1', [[0, 'rotate(0deg) scale(1)', SOFT], [90, 'rotate(-14deg) scale(.86)', 'cubic-bezier(.3, 1.6, .5, 1)'], [430, 'rotate(90deg) scale(1)']]); },
  read(seq) { seq('.i1, .i2', [[0, 'scaleX(1)', SOFT], [120, 'scaleX(.22)', OUT], [310, 'scaleX(1.12)', SOFT], [420, 'scaleX(1)']]); },
  test(seq) { write(seq, ['.i1', '.i2', '.i3']); },
  swap(seq) { [['.i1', -1], ['.i2', 1]].forEach(([c, s]) => seq(c, [[0, px(0), OUT], [140, px(3 * s), SOFT], [320, px(-1.4 * s), SOFT], [430, px(0)]])); },
  ear(seq) { [['.i1', 1], ['.i2', -1]].forEach(([c, s]) => seq(c, [[0, px(0), OUT], [90, px(1.6 * s), SOFT], [180, px(0), OUT], [270, px(1.6 * s), SOFT], [390, px(0)]])); },
  bubble(seq, svg) {
    seq(svg, [[0, 'scale(1)', SOFT], [80, 'scale(.8)', BACK], [330, 'scale(1)']]);
    write(seq, ['.i1', '.i2'], 90, 130);
  },
  keyboard(seq) {
    ['.i1', '.i2', '.i3', '.i4'].forEach((c, k) => seq(c, [[k * 60, 'scale(1)', OUT], [k * 60 + 80, 'scale(2.1)', SOFT], [k * 60 + 190, 'scale(1)']]));
    write(seq, ['.i5'], 0, 220);
  },
  tone(seq) { ['.i1', '.i2', '.i3'].forEach((c, k) => seq(c, [[k * 95, px(0), OUT], [k * 95 + 110, px(0, -3.4), IN], [k * 95 + 220, px(0)]])); },
  pen(seq) {
    seq('.i1', [[0, px(0), SOFT], [90, 'translate(-1px, -1px) rotate(-7deg)', SOFT], [190, 'translate(1.5px, 0) rotate(5deg)', SOFT], [290, 'translate(0, -.5px) rotate(-4deg)', SOFT], [400, 'translate(0, 0) rotate(0deg)']]);
    write(seq, ['.i2'], 0, 160);
  },
  learn(seq) { seq('.i1', [[0, px(0), OUT], [140, 'translate(0, -3.5px) rotate(-9deg)', IN], [280, 'translate(0, .6px) rotate(2deg)', SOFT], [390, 'translate(0, 0) rotate(0deg)']]); },
  mic(seq) { seq('.i1', [[0, 'scaleY(1)', OUT], [90, 'scaleY(1.18)', SOFT], [180, 'scaleY(.88)', SOFT], [270, 'scaleY(1.12)', SOFT], [380, 'scaleY(1)']]); },
  check(seq) { seq('.i1', [[0, 1, SOFT], [220, 0]], { prop: (part) => ({ strokeDasharray: '1 2', strokeDashoffset: part }) }); },
};
/** The icons that move, by their name in ICONS. */
export const MOVING = Object.keys(MOVES);
/** The movement of one icon, after `at` ms: its animations. */
function iconMoves(svg, at) {
  const move = svg && MOVES[svg.dataset.icon];
  if (!move) return [];
  const t = timeline(svg);
  move((sel, steps, opt) => t.seq(sel, steps, { at, ...opt }), svg);
  return t.list;
}
/** Plays the movement of an icon. */
export function playIcon(svg) { const list = iconMoves(svg, 0); if (list.length) keep(list); }

/* ---------- menus ---------- */

const SPRING = 'cubic-bezier(.22, 1.12, .36, 1)';
/** Puts the elements a bit aside and lets them come, one every `each` ms. */
const from = (t, els, start, { at = 0, each = 24, ms = 340, curve = SPRING } = {}) => els.forEach((el, k) => t.seq(el, [[0, start, curve], [ms, 'translate(0px, 0px) scale(1) rotate(0deg)']], { at: at + k * each }));
/** Bars fill from the left; their two colours come as one. */
const fill = (t, bars, at, each = 40) => bars.forEach(({ parts, width }, k) => parts.forEach((i) => t.seq(i, [[0, px(-width), OUT], [460, px(0)]], { at: at + k * each })));
/** Presses an element in, and it jumps back. */
const press = (t, el, at, small = 0.72) => t.seq(el, [[0, 'scale(1)', SOFT], [70, `scale(${small})`, BACK], [330, 'scale(1)']], { at });
const BELOW = 'translate(0px, 22px) scale(1) rotate(0deg)';
/** `x` pixels to the right. A browser that cannot cut off what sticks out there (Chrome before 90) would make the page wider for it, so there it comes from below. */
const aside = (x, deg = 0) => (CSS.supports('overflow', 'clip') ? `translate(${x}px, 0px) scale(1) rotate(${deg}deg)` : BELOW);

// `see` gives those of a selector that are on the screen now, `bars` the same for progress bars. They look at the
// layout, so they come first, before anything moves.
const ARRIVE = {
  /** Beranda: the blocks rise, the greeting comes out of the mouth, and the steps of the chapter pop one after another. */
  '': (t, see, bars) => {
    const blocks = see('.searchbar, .pathcard, .updcard, .fact, .daycard, h2.sec, .setbox, .xgrid'); const steps = see('.steps li a > i'); const days = see('.days i'); const filled = bars('.setbox .bar-p');
    from(t, blocks, BELOW, { each: 26 });
    t.seq('.hello .bubble', [[0, 'scale(.3) rotate(-8deg)', BACK], [300, 'scale(1) rotate(0deg)']], { at: 130 });
    t.seq('.hello .bubble', [[0, 0], [70, 1]], { prop: 'opacity', at: 130 });
    steps.forEach((el, k) => { press(t, el, 150 + k * 75); t.list.push(...iconMoves(el.querySelector('svg'), 200 + k * 75)); });
    days.forEach((el, k) => t.seq(el, [[0, px(0), OUT], [90, px(0, -5), IN], [190, px(0)]], { at: 420 + k * 34 }));
    fill(t, filled, 240);
  },
  /** Set saya: the sets are dealt from the right, and their hanzi turn over one after another. */
  mine: (t, see, bars) => {
    const chips = see('.levels'); const heads = see('h2.sec'); const rows = see('.tile.row'); const minis = rows.map((r) => r.querySelector('.mini')); const filled = bars('.tile.row .bar-p');
    from(t, chips, aside(26), { ms: 300 });
    from(t, heads, aside(18), { at: 20, each: 34 });
    from(t, rows, aside(64, 2.5), { each: 34, ms: 380 });
    minis.forEach((el, k) => {
      const at = 210 + k * 62;
      t.seq(el, [[0, 'scaleX(1)', IN], [110, 'scaleX(0)', 'linear'], [112, 'scaleX(0)', BACK], [350, 'scaleX(1)']], { at });
      t.seq(el, [[0, 1, 'steps(1, end)'], [110, 0]], { prop: 'opacity', at, pseudo: '::before' }); // the back of the card
    });
    fill(t, filled, 260);
  },
  /** Set baru: the form rises, and the empty cards are laid down one by one. */
  new: (t, see) => {
    const form = see('.page > .field, .page > details'); const head = see('.page > div:last-child > .row'); const cards = see('.erow');
    from(t, form, 'translate(0px, 24px) scale(1) rotate(0deg)', { each: 34 });
    from(t, head, 'translate(0px, 24px) scale(1) rotate(0deg)', { at: 80 });
    cards.forEach((el, k) => t.seq(el, [[0, `translate(-34px, 46px) rotate(${k % 2 ? 4 : -4}deg)`, SPRING], [420, 'translate(0px, 0px) rotate(0deg)']], { at: 90 + k * 70 }));
  },
  read: (t, see) => from(t, see('.levels'), aside(26), { ms: 300 }),
  /** The list of Bacaan, which may come later than its header: the stories fall open like pages, and the finished ones get their tick. */
  stories: (t, see, bars) => {
    const blocks = see('.mockcta, .rprog, .rhelp, h2.sec'); const cards = see('.rcard'); const lead = see('.mockcta > svg:first-child'); const filled = bars('.rprog .bar-p');
    from(t, blocks, BELOW, { each: 30 });
    cards.forEach((el, k) => {
      const at = 90 + k * 52; const no = el.querySelector('.rno');
      t.seq(el, [[0, 'perspective(700px) translateY(30px) rotateX(-34deg)', SPRING], [400, 'perspective(700px) translateY(0px) rotateX(0deg)']], { at });
      if (no) { press(t, no, at + 150, 0.74); t.list.push(...iconMoves(no.querySelector('svg'), at + 230)); }
    });
    lead.forEach((svg) => t.list.push(...iconMoves(svg, 170)));
    fill(t, filled, 200);
  },
  /** Belajar: the chapters pop up along the way, from the one in the middle of the screen outwards, and the card to go on with rises. */
  bab: (t, see) => {
    const discs = see('.stop > .disc'); const plates = see('.stop > .plate'); const card = see('.goon > a'); const pills = see('.mtop > .pill');
    const mid = (discs.length - 1) / 2;
    discs.forEach((el, k) => t.seq(el, [[0, 'scale(.6)', 'cubic-bezier(.3, 1.5, .5, 1)'], [380, 'scale(1)']], { at: Math.abs(k - mid) * 60 }));
    plates.forEach((el, k) => t.seq(el, [[0, 'translateY(-14px)', SPRING], [320, 'translateY(0px)']], { at: 50 + Math.abs(k - mid) * 60 }));
    from(t, card, 'translate(0px, 40px) scale(1) rotate(0deg)', { ms: 380 });
    from(t, pills, 'translate(0px, -18px) scale(1) rotate(0deg)', { each: 40, ms: 300 });
  },
  /** Latihan: the exercises pop up in a wave from the top left, each with its icon. */
  latihan: (t, see) => {
    const chips = see('.levels'); const exam = see('.mockcta'); const tiles = see('.mode');
    from(t, chips, aside(26), { ms: 300 });
    from(t, exam, BELOW); exam.forEach((el) => t.list.push(...iconMoves(el.querySelector('svg'), 150)));
    tiles.forEach((el, k) => {
      const at = 40 + (Math.floor(k / 2) + (k % 2)) * 58;
      t.seq(el, [[0, 'translate(0px, 26px) scale(.9)', 'cubic-bezier(.3, 1.35, .5, 1)'], [360, 'translate(0px, 0px) scale(1)']], { at });
      t.list.push(...iconMoves(el.querySelector('svg'), at + 170));
    });
  },
};
/** The menus that arrive, by the name of their page ('' is Beranda, 'stories' the list of Bacaan). */
export const MENUS = Object.keys(ARRIVE);

/** Lets the menu `name`, which is drawn under `root` already, arrive. */
export function arrive(name, root) {
  if (calm()) return;
  const see = (sel) => {
    const on = [];
    for (const el of root.querySelectorAll(sel)) {
      const { top, bottom, height } = el.getBoundingClientRect();
      if (top >= innerHeight) break; // the rest lies further down
      if (height && bottom > 0) on.push(el);
    }
    return on;
  };
  const bars = (sel) => see(sel).map((el) => { const parts = [...el.querySelectorAll('i')]; return { parts, width: Math.ceil(parts.reduce((n, i) => n + i.offsetWidth, 0)) }; }).filter((b) => b.width);
  const t = timeline(root);
  ARRIVE[name](t, see, bars);
  if (t.list.length) keep(t.list);
}
