// What moves on a study screen. The views draw every screen whole and at once; this looks at what changed and
// lets it come from how it was a moment ago: the progress, a new question, the answer sheet. Hong Hong stands
// beside the question and jumps onto the edge of the sheet when there is an answer. Nothing here keeps a tap
// waiting, and without it the screens do the same.
import { glance, hong, setMood } from './hong.js';
import { calm, comeIn, confetti, countUp, hop, move, pop, shake, SLIDE, SPRING, stamp, unfold } from './motion.js';
import { halt } from './scene.js';

// Where questions come one by one, without a clock. (Kartu draws its own; a quiz against time and a mock exam stay plain.)
const ON = ['learn', 'listen', 'tones', 'review', 'susun', 'dikte', 'artik', 'tbq', 'pasnada', 'sandhi', 'liang', 'langkah'];

let app; let route; let wanted; let praised;
let was = null; // what the screen showed at the last look
let seenY = 0; // how far the page was scrolled when it was last painted: a new question scrolls it to the top first
let run = 0; let ended = 0; // right answers one after the other on this screen, and how many there were before the last wrong one

/* ---------- the question and its answer ---------- */

const text = (el) => (el ? el.textContent : '');
/** What tells one question from the next: where it is in the round, what is asked, and the answers to pick from. */
function keyOf(stage) {
  if (stage.dataset.key) return stage.dataset.key; // a lesson counts its screens itself
  if (stage.querySelector('#tale')) return 'tale';
  const bar = stage.querySelector('[aria-valuenow]');
  const card = stage.querySelector('.face .bigm') ? '.face .bigm' : '.face .tzg';
  return [bar ? bar.getAttribute('aria-valuenow') : '', text(stage.querySelector('.lvl b')), ...[...stage.querySelectorAll(card)].slice(0, card === '.face .bigm' ? 1 : 6).map(text),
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
  if (bar) { if (to) move(bar, [{ transform: `scaleX(${from / to})` }, { transform: 'none' }], 320, { easing: SPRING }); return; }
  stage.querySelectorAll('.psegs .ok').forEach((seg, k) => { if (k >= from) move(seg, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 260, { pseudoElement: '::before' }); });
}
const isHead = (el) => el.matches('.progress, .psegs, .count, .lvl'); // how far the round is: it stays while the questions change
const partsOf = (nodes, all = false) => [...nodes].filter((el) => el.nodeType === 1 && el.id !== 'fb' && (all || !isHead(el)));
/** The nodes of the question before, when the whole of it was taken out of the stage just now. */
const takenOut = (records, stage) => { const first = records.find((r) => r.target === stage && r.removedNodes.length); return first ? [...first.removedNodes].filter((el) => el.nodeType === 1) : []; };
/** A copy of an element without what is in it: the same box, for something else. */
function boxOf(el) { const box = el.cloneNode(false); box.removeAttribute('id'); return box; }
/** Something that was taken out of the page is shown once more on its way out: nothing hears, reads or finds it there. */
function ghost(el) {
  el.setAttribute('aria-hidden', 'true'); el.inert = true;
  el.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
  document.body.append(el);
}
let pushed = null; // what is sliding: { layer, parts }
/** Ends the slide: everything new stands in its place. */
function land() {
  if (!pushed) return;
  const { layer, parts } = pushed;
  pushed = null;
  layer.remove();
  parts.forEach((el) => el.getAnimations().forEach((a) => a.finish()));
}
const PUSH_MS = 260;
/**
 * The next question comes in from the right and pushes the one before (`gone`) out, both in one piece, so that the
 * screen is never empty. The old one slides in a layer of its own; the new one is the real thing and can be answered
 * at once. The bar with the progress stays, unless only one of the two has it (the result at the end), and so does
 * what both begin with ("Lihat cerita lagi").
 */
function push(stage, gone, old, now) {
  const all = !(old.head && now.head);
  let parts = partsOf(stage.children, all); const leaving = partsOf(gone, all);
  if (!parts.length || !leaving.length) return;
  let same = 0;
  while (leaving[same] && parts[same] && leaving[same].isEqualNode(parts[same])) same++;
  if (same < parts.length) { parts = parts.slice(same); leaving.slice(0, same).forEach((el) => { el.style.visibility = 'hidden'; }); }
  const layer = document.createElement('div');
  layer.className = 'pushout';
  let box = boxOf(stage);
  box.append(...leaving);
  for (let up = stage.parentElement; up && up !== app; up = up.parentElement) { const outer = boxOf(up); outer.append(box); box = outer; }
  layer.append(box);
  const head = app.querySelector('header.top');
  const top = all ? (head ? head.getBoundingClientRect().bottom : 0) : now.tops[1] - scrollY;
  layer.style.top = `${top}px`;
  ghost(layer);
  box.style.marginTop = `${(all ? old.tops[0] : old.tops[1]) - seenY - leaving[0].getBoundingClientRect().top}px`;
  // Across the whole screen on a phone; on a wide window a few steps, while one fades into the other.
  const far = innerWidth < 760 && CSS.supports('overflow', 'clip') ? innerWidth : 0;
  const slide = { easing: SLIDE }; const fade = { easing: 'linear' };
  const out = far ? move(box, [{ transform: 'none' }, { transform: `translateX(${-far}px)` }], PUSH_MS, { ...slide, fill: 'both' })
    : move(box, [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-20px)', opacity: 0 }], 150, { ...fade, fill: 'both' });
  parts.forEach((el) => {
    if (far) { move(el, [{ transform: `translateX(${far}px)` }, { transform: 'none' }], PUSH_MS, slide); return; }
    move(el, [{ opacity: 0 }, { opacity: 1 }], 150, fade); move(el, [{ transform: 'translateX(28px)' }, { transform: 'none' }], 240);
  });
  const mine = { layer, parts };
  pushed = mine;
  out.then(() => { layer.remove(); if (pushed === mine) pushed = null; });
}
function answered(stage, fb) {
  stage.querySelectorAll('.opt.right, .tone-col.right').forEach((el) => pop(el, 40));
  stage.querySelectorAll('.build.ok > *').forEach((el, k) => hop(el, 40 + k * 30));
  stage.querySelectorAll('.opt.wrong, .build.bad, .tone-col.wrong').forEach(shake);
  move(fb, [{ transform: 'translateY(70%)' }, { transform: 'none' }], 280, { easing: SPRING });
}
/** What stood at the bottom of the screen goes down with its question. */
function sheetOut(el) {
  el.removeAttribute('id'); el.classList.add('sheetout');
  ghost(el);
  move(el, [{ transform: 'none' }, { transform: 'translateY(105%)' }], 190, { easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'both' }).then(() => el.remove());
}
/** The next line of a story: the bubble opens from the side of who speaks, told text rises. */
function told(line, k) {
  const wait = k * 90; const bub = line.querySelector('.bub');
  if (!bub) { comeIn([line], { dy: 16, wait }); return; }
  unfold(line.querySelector('.ava'), wait); unfold(bub, wait + 40);
  comeIn(line.querySelectorAll(':scope > button'), { wait: wait + 140 });
}
/**
 * A result has come on the screen (scoreHtml in app.js): its number counts up, a passed test gets its seal, and a good
 * one confetti. Its parts rise one after the other, unless it slides in as a whole (`slides`) in place of a question.
 */
function cheer(el, slides) {
  const party = el.dataset.cheer; delete el.dataset.cheer;
  const { left, width, top, bottom } = (el.querySelector('.figure') || el).getBoundingClientRect();
  if (el.matches('.score')) {
    const seal = el.querySelector('.seal'); const below = [];
    for (let next = el.nextElementSibling; next; next = next.nextElementSibling) below.push(next);
    countUp(el.querySelector('b'), 0);
    if (!slides) comeIn([...[...el.children].filter((x) => !x.matches('.figure, .seal, b')), ...below], { dy: 14, step: 50, ms: 220, wait: 60 });
    if (seal) stamp(seal, el, 380);
    const week = el.parentElement.querySelector('.week');
    if (week) { countUp(week.querySelector('b'), Number(week.dataset.from), 700); pop(week.querySelector('.now'), 520, 1.35); }
  }
  if (party && top < innerHeight && bottom > 0) setTimeout(() => { if (el.isConnected) confetti(left + width / 2, Math.max(80, (top + bottom) / 2)); }, slides ? PUSH_MS - 60 : 0);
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
/** Says `words` (html) in a bubble beside it, or nothing more. */
function says(words) {
  mate.querySelectorAll('.bubble').forEach((el) => el.remove());
  if (!words) return;
  const bubble = document.createElement('span');
  bubble.className = 'bubble'; bubble.innerHTML = words;
  mate.append(bubble);
  unfold(bubble, 180);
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
/** How a figure stands when it has nothing to do: the one on Beranda with a hand up. */
const rest = (figure) => (figure.closest('.hello') ? 'sapa' : 'diam');
/** A word or sentence is being said (`kartu:say`), or the last one is over (`kartu:said`): Hong Hong talks along, also on Beranda. */
function heard({ type }) {
  talking = type === 'kartu:say';
  const figure = at === null ? app.querySelector('.hello .hong') : mate.firstElementChild;
  if (!figure) return;
  if (at !== null) clearTimeout(later);
  halt(figure);
  if (talking) setMood(figure, 'bicara'); else if (figure.dataset.s === 'bicara') setMood(figure, rest(figure));
}

/* ---------- at every change of the screen ---------- */

function look(records = []) {
  const page = ON.includes(route()) ? app.querySelector('#stage') : null;
  const stage = page && !page.querySelector('.wait') ? page : null; // not while it says "Memuat…"
  mate.hidden = !stage;
  if (!stage) {
    app.querySelectorAll('[data-cheer]').forEach((el) => cheer(el));
    land(); was = null; at = null; mate.style.transform = ''; clearTimeout(later); says(''); return;
  }
  const fb = stage.querySelector('#fb');
  const bar = Boolean(fb && fb.firstChild); // something stands at the bottom of the screen: the answer, or only buttons
  if (pushed && bar && pushed.parts.some((el) => el.contains(fb))) land(); // answered while it was coming in: the sheet does not move with it
  const sheet = !bar || fb.classList.contains('still') ? '' : fb.querySelector('.feedback.bad') ? 'salah' : 'senang';
  const first = [partsOf(stage.children, true)[0], partsOf(stage.children)[0]];
  const now = { here: location.hash, key: keyOf(stage), part: partOf(stage), lines: stage.querySelectorAll('#tale > .line').length, open: Boolean(stage.querySelector('.rate')), bar, sheet, height: bar ? fb.offsetHeight : 0,
    head: Boolean(first[0] && isHead(first[0])), tops: first.map((el) => (el ? el.getBoundingClientRect().top + scrollY : 0)) };
  const old = was && was.here === now.here ? was : null; // null: the first look at this screen, which comes in as a whole
  was = now;
  const fresh = !old || now.key !== old.key || (old.open && !now.open);
  const gone = old && fresh && !sheet && !calm() && !document.hidden ? takenOut(records, stage) : [];
  const verdict = sheet && sheet !== (old && old.sheet); // an answer was judged just now
  if (!old) { run = 0; ended = 0; }
  // "Jawaban saya benar" takes a wrong mark back, and the run goes on where it was.
  if (verdict && sheet === 'senang') run = (old && old.sheet === 'salah' ? ended : run) + 1; else if (verdict) { ended = run; run = 0; }
  if (old) {
    progress(stage, old.part, now.part);
    if (sheet && !old.sheet) answered(stage, fb);
    if (gone.length) {
      land();
      const under = gone.map((el) => (el.id === 'fb' ? el : el.querySelector('#fb'))).find((el) => el && el.firstChild);
      if (under && (old.sheet || !bar)) sheetOut(under);
    }
    if (old.lines && now.lines > old.lines) [...stage.querySelectorAll('#tale > .line')].slice(old.lines).forEach(told);
    if (!fresh && now.open && !old.open) { comeIn(stage.querySelectorAll('.face .mb, .face .ex'), { dy: 10 }); comeIn(stage.querySelectorAll('.rate > button'), { dy: 12, step: 16, solid: true }); }
  }
  app.querySelectorAll('[data-cheer]').forEach((el) => cheer(el, gone.length > 0));
  if (gone.length) push(stage, gone, old, now);
  const hidden = at === null;
  stand(place(stage, now));
  if (at === null) { says(''); return; }
  if (sheet) {
    if (hidden || verdict) mood(sheet);
    if (verdict) says(sheet === 'senang' ? praised(run) : '');
    return;
  }
  says('');
  if (!hidden && !fresh && !(old && old.sheet)) return;
  if (talking) mood('bicara'); else if (old && now.part > old.part && route() === 'review') mood('senang', 1200); else mood('pikir', 1300);
}

/** Draws the figure beside the questions anew: in the other look (lib/pixel.js). */
export function newMate() { if (mate) mate.innerHTML = hong(); }
/** Starts watching. `route()` names the screen, `wanted()` says whether Hong Hong is switched on, `praised(run)` what it says (html) to that many right answers in a row. */
export function watchStage(root, options) {
  app = root; ({ route, wanted, praised } = options);
  mate = document.createElement('div');
  mate.id = 'hong'; mate.hidden = true; mate.setAttribute('aria-hidden', 'true');
  mate.innerHTML = hong();
  document.body.append(mate);
  new MutationObserver(look).observe(app, { childList: true, subtree: true });
  addEventListener('scroll', () => { seenY = scrollY; }, { passive: true });
  let due = 0;
  addEventListener('resize', () => { cancelAnimationFrame(due); due = requestAnimationFrame(() => { if (was) look(); }); });
  document.addEventListener('kartu:say', heard);
  document.addEventListener('kartu:said', heard);
  // The end of a sound is not always heard of: Hong Hong stops talking when its hand has waved for six seconds.
  document.addEventListener('animationend', (e) => { if (/^hh-wave/.test(e.animationName)) { const figure = e.target.closest('.hong'); setMood(figure, rest(figure)); } });
  // It looks where the finger comes down. When nothing is touched for a while it falls asleep beside the question, and wakes at a touch.
  let bed = 0;
  const awake = (e) => {
    clearTimeout(bed);
    bed = setTimeout(() => { if (at !== null && was && !was.sheet && !talking && !document.hidden) mood('tidur'); }, 40000);
    if (at !== null && mate.firstElementChild.dataset.s === 'tidur') mood('pikir', 1300);
    if (e.clientX && !calm()) document.querySelectorAll('.hong[data-s=diam], .hong[data-s=sapa], .hong[data-s=pikir]').forEach((el) => glance(el, e.clientX, e.clientY));
  };
  addEventListener('pointerdown', awake, { passive: true }); addEventListener('keydown', awake);
  // Now and then a sign of life from every Hong Hong on the screen that stands still.
  const live = () => {
    setTimeout(live, 3200 + Math.random() * 2600);
    if (document.hidden || calm()) return;
    const still = document.querySelectorAll('.hong[data-s=diam]:not([data-play]), .hong[data-s=sapa]:not([data-play])'); // not one that plays a scene (lib/scene.js)
    still.forEach((el) => { if (!('k' in el.dataset)) el.dataset.k = el.dataset.s === 'sapa' && Math.random() < 0.4 ? 'hai' : ''; });
    setTimeout(() => still.forEach((el) => delete el.dataset.k), 1350);
  };
  setTimeout(live, 1600);
}
