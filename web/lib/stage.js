// What moves on a study screen. The views draw every screen whole and at once; this looks at what changed and
// lets it come from how it was a moment ago: the progress, a new question, the answer sheet. Hong Hong stands
// beside the question and jumps onto the edge of the sheet when there is an answer. Nothing here keeps a tap
// waiting, and without it the screens do the same.
import { hong, setMood } from './hong.js';
import { calm, comeIn, confetti, countUp, move, pop, shake, SPRING } from './motion.js';

// Where questions come one by one, without a clock. (Kartu draws its own; a quiz against time and a mock exam stay plain.)
const ON = ['learn', 'listen', 'tones', 'review', 'susun', 'dikte', 'artik', 'tbq', 'pasnada', 'sandhi', 'liang', 'langkah'];

let app; let route; let wanted;
let was = null; // what the screen showed at the last look

/* ---------- the question and its answer ---------- */

const text = (el) => (el ? el.textContent : '');
/** What tells one question from the next: where it is in the round, what is asked, and the answers to pick from. */
function keyOf(stage) {
  if (stage.querySelector('#tale')) return 'tale';
  const bar = stage.querySelector('[aria-valuenow]');
  return [bar ? bar.getAttribute('aria-valuenow') : '', text(stage.querySelector('.lvl b')), text(stage.querySelector('.face .bigm, .face .tzg')),
    ...[...stage.querySelectorAll('.prompt, .ask, .gti, .opts')].map(text)].join('|');
}
/** How far the round is: the width of its bar in percent, or the number of its pieces. */
function partOf(stage) {
  const bar = stage.querySelector('.progress > i');
  return bar ? parseFloat(bar.style.width) || 0 : stage.querySelectorAll('.psegs .ok').length;
}
function progress(stage, from, to) {
  if (from === to) return;
  const bar = stage.querySelector('.progress > i');
  if (bar) { if (to) move(bar, [{ transform: `scaleX(${from / to})` }, { transform: 'none' }], 320); return; }
  stage.querySelectorAll('.psegs .ok').forEach((seg, k) => { if (k >= from) move(seg, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 260); });
}
/** A new question comes in from the right, its answers one after the other. */
function arrive(stage) {
  const q = stage.querySelector('.q');
  const parts = q ? [...q.children].flatMap((el) => (el.id === 'fb' ? [] : el.matches('.opts, .bank, .tone-grid') ? [...el.children] : [el])) : [...stage.querySelectorAll('.card-wrap')];
  if (parts.length) comeIn(parts, { dx: 30, step: Math.min(24, 96 / parts.length) });
}
function answered(stage, fb) {
  stage.querySelectorAll('.opt.right, .build.ok, .tone-col.right').forEach((el) => pop(el, 40));
  stage.querySelectorAll('.opt.wrong, .build.bad, .tone-col.wrong').forEach(shake);
  move(fb, [{ transform: 'translateY(70%)' }, { transform: 'none' }], 280, { easing: SPRING });
}
/** The sheet is gone with its question; an empty one slides out of the screen in its place. */
function sheetOut(height) {
  if (calm()) return;
  const el = document.createElement('div');
  el.className = 'sheetout'; el.setAttribute('aria-hidden', 'true'); el.style.height = `${height}px`;
  document.body.append(el);
  move(el, [{ transform: 'none' }, { transform: 'translateY(105%)' }], 170, { easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'both' }).then(() => el.remove());
}
/** A result has come on the screen (scoreHtml in app.js): its number counts up, and a good one gets confetti. */
function cheer(el) {
  const party = el.dataset.cheer; delete el.dataset.cheer;
  if (el.matches('.score')) countUp(el.querySelector('b'), 0);
  const { left, width, top, bottom } = (el.querySelector('.figure') || el).getBoundingClientRect();
  if (party && top < innerHeight && bottom > 0) confetti(left + width / 2, Math.max(80, (top + bottom) / 2));
}

/* ---------- Hong Hong ---------- */

let mate = null; // the element that carries the figure, outside of #app
let at = null; // how far it stands above the bottom of the screen; null: out of sight
let later = 0; let talking = false;

function mood(name, ms = 0) {
  clearTimeout(later);
  setMood(mate.firstElementChild, name);
  if (ms) later = setTimeout(() => mood('diam'), ms);
}
/** Where there is room for it: on the edge of the sheet or of the bar with Lanjut, else on the ground under the question. */
function place(stage, now) {
  const { classList } = document.body;
  const q = stage.querySelector('.q');
  if (!wanted() || !(q || stage.querySelector('.card-wrap')) || stage.querySelector('.score') || classList.contains('hwdock') || (!now.bar && classList.contains('typing'))) return null;
  const size = mate.offsetWidth; const inset = mate.offsetHeight - size; // inset: the gesture bar of the phone
  const up = now.bar ? now.height - inset - size * 0.12 : 6;
  const ends = [...stage.children, ...(q ? q.children : [])].filter((el) => el !== q && el.id !== 'fb' && el.offsetHeight).map((el) => el.getBoundingClientRect().bottom + (now.sheet ? 0 : scrollY));
  return innerHeight - inset - up - size * 0.88 > Math.max(60, ...ends) ? Math.round(up) : null;
}
/** Goes to `to` in one jump, or down out of sight. */
function stand(to) {
  const from = at;
  at = to;
  if (from === to) return;
  const y = (px) => `translateY(${px === null ? '105%' : `${-px}px`})`;
  if (mate.getAnimations) mate.getAnimations().forEach((a) => a.cancel());
  mate.style.transform = y(to);
  if (to === null) move(mate, [{ transform: y(from) }, { transform: y(to) }], 180, { easing: 'cubic-bezier(.5, 0, 1, 1)' });
  else if (from === null) move(mate, [{ transform: y(from) }, { transform: y(to) }], 300, { easing: SPRING });
  else move(mate, [{ transform: y(from), easing: 'cubic-bezier(.2, .7, .4, 1)' }, { transform: y(Math.max(from, to) + 26), offset: 0.45, easing: 'cubic-bezier(.6, 0, .8, .4)' }, { transform: y(to) }], 320);
}
/** A word or sentence is being said (`kartu:say`), or the last one is over (`kartu:said`): Hong Hong talks along, also on Beranda. */
function heard({ type }) {
  talking = type === 'kartu:say';
  const figure = at === null ? app.querySelector('.hello .hong') : mate.firstElementChild;
  if (!figure) return;
  if (at !== null) clearTimeout(later);
  if (talking) setMood(figure, 'bicara'); else if (figure.dataset.s === 'bicara') setMood(figure, 'diam');
}

/* ---------- at every change of the screen ---------- */

function look() {
  app.querySelectorAll('[data-cheer]').forEach(cheer);
  const stage = ON.includes(route()) ? app.querySelector('#stage') : null;
  mate.hidden = !stage;
  if (!stage) { was = null; at = null; mate.style.transform = ''; clearTimeout(later); return; }
  const fb = stage.querySelector('#fb');
  const bar = Boolean(fb && fb.firstChild); // something stands at the bottom of the screen: the answer, or only buttons
  const sheet = !bar || fb.classList.contains('still') ? '' : fb.querySelector('.feedback.bad') ? 'salah' : 'senang';
  const now = { here: location.hash, key: keyOf(stage), part: partOf(stage), lines: stage.querySelectorAll('#tale > .line').length, open: Boolean(stage.querySelector('.rate')), bar, sheet, height: bar ? fb.offsetHeight : 0 };
  const old = was && was.here === now.here ? was : null; // null: the first look at this screen, which comes in as a whole
  was = now;
  const fresh = !old || now.key !== old.key;
  if (old) {
    progress(stage, old.part, now.part);
    if (sheet && !old.sheet) answered(stage, fb);
    if (!sheet && old.sheet) sheetOut(old.height);
    if (!sheet && fresh) arrive(stage);
    if (old.lines && now.lines > old.lines) comeIn([stage.querySelector('#tale').lastElementChild], { dy: 16 });
    if (!fresh && now.open && !old.open) comeIn(stage.querySelectorAll('.face .mb, .face .ex, .rate > button'), { dy: 10, step: 16 });
  }
  const hidden = at === null;
  stand(place(stage, now));
  if (at === null) return;
  if (sheet) { if (hidden || !old || sheet !== old.sheet) mood(sheet); return; }
  if (!hidden && !fresh && !(old && old.sheet)) return;
  if (talking) mood('bicara'); else if (old && now.part > old.part && route() === 'review') mood('senang', 1200); else mood('pikir', 1300);
}

/** Starts watching. `route()` names the screen, `wanted()` says whether Hong Hong is switched on. */
export function watchStage(root, options) {
  app = root; ({ route, wanted } = options);
  mate = document.createElement('div');
  mate.id = 'hong'; mate.hidden = true; mate.setAttribute('aria-hidden', 'true');
  mate.innerHTML = hong();
  document.body.append(mate);
  new MutationObserver(look).observe(app, { childList: true, subtree: true });
  let due = 0;
  addEventListener('resize', () => { cancelAnimationFrame(due); due = requestAnimationFrame(() => { if (was) look(); }); });
  document.addEventListener('kartu:say', heard);
  document.addEventListener('kartu:said', heard);
  // The end of a sound is not always heard of: Hong Hong stops talking when its hand has waved for six seconds.
  document.addEventListener('animationend', (e) => { if (e.animationName === 'hh-wave') setMood(e.target.closest('.hong'), 'diam'); });
  // Now and then a sign of life from every Hong Hong on the screen that stands still.
  const live = () => {
    setTimeout(live, 3200 + Math.random() * 2600);
    if (document.hidden || calm()) return;
    const still = document.querySelectorAll('.hong[data-s=diam]');
    still.forEach((el) => { el.dataset.k = ''; });
    setTimeout(() => still.forEach((el) => delete el.dataset.k), 1050);
  };
  setTimeout(live, 1600);
}
