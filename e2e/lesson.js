// For the browser tests: a learner who plays the lessons of a chapter. It reads what is on the screen, works out the
// right answer from the same data as the app, and answers right or wrong.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { examplesOf, linesOf, piecesOf } from '../web/lib/lesson.js';
import { shortMeaning } from '../web/lib/placement.js';
import { chunksOf } from '../web/lib/sentence.js';
import { textIs } from './helpers.js';

const file = (f) => new globalThis.URL(`../web/${f}`, import.meta.url);
export const read = (f) => JSON.parse(readFileSync(file(f), 'utf8'));
export const LEVELS = [1, 2, 3, 4, 5, 6].filter((lv) => existsSync(file(`lessons-${lv}.json`)));
export const LESSONS = LEVELS.flatMap((lv) => read(`lessons-${lv}.json`));
const STORIES = read('readings.json');
const SWAPS = read('swap.json');
const ROLES = read('roles.json');

/** What the lessons of a chapter ask about: its cards, its story, its questions, and the sentences of the story and of the cards. */
export function chapter(id) {
  const ch = LESSONS.find((c) => c.id === id);
  const story = STORIES.find((p) => p.id === ch.r);
  const lines = linesOf(story);
  const cards = Object.entries(ch.k).flatMap(([set, ns]) => read(`decks/hsk/${set}.json`).cards.filter((c) => ns.includes(Number(c.id))).map((c) => ({ ...c, id: `${set}:${c.id}` })));
  return { ch, story, lines, role: (ROLES[id]?.l || []).map(([zh, , tr, who]) => ({ zh, tr, me: who === ROLES[id].me })), cards, qs: [...story.q, ...(ch.cq || []).flat().map((q) => q[0]).filter((q) => q.q)], sentences: [...piecesOf(lines, ch.lv), ...examplesOf(cards)] };
}
/** The learner's cards of a chapter's words. */
export const cardsIn = (S, ch) => Object.entries(ch.k).flatMap(([set, ns]) => (S.decks.find((d) => d.src === set)?.cards || []).filter((c) => ns.some((n) => c.id === `${set}:${n}`)));

/** The screen of a lesson: its kind, and the texts an answer is worked out from (without pinyin and key hints). */
export const look = (page) => page.evaluate(async () => {
  const stage = document.querySelector('#stage');
  const has = (s) => Boolean(stage.querySelector(s));
  const plain = (e) => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('rt, kbd, .l-lbl, .expy').forEach((x) => x.remove()); return c.textContent.trim(); };
  const text = (s) => plain(stage.querySelector(s));
  const kind = [['akhir', '.finish'], ['kartu', '.l-cards'], ['jodoh', '.l-match'], ['rangkai', '.l-swap'], ['peran-pilih', '.l-replies'], ['peran-ucap', '.l-aloud'], ['dengar', '.l-hear'], ['judul', '.l-title'], ['adegan-soal', '.l-scene .opts'],
    ['adegan', '.l-scene'], ['gambar', '.l-pics'], ['baca', '#tale'], ['susun', '.bank'], ['ucap', '#aloud'], ['tata', '.gexp'], ['isi', '.gramq'], ['paham', '.ask'], ['simak', '.opts.one'], ['suara', '#slow'], ['hanzi', '.mean']].find(([, s]) => has(s))?.[0] || 'arti';
  let picture = -1;
  if (kind === 'gambar') {
    const places = await import('./lib/places.js'); const t = document.createElement('div');
    t.innerHTML = places.picture(places.pictureOf(window.__said.at(-1)));
    picture = [...stage.querySelectorAll('.opt')].findIndex((o) => (o.querySelector('.gb').dataset.dots || o.querySelector('.gb').outerHTML) === (t.firstElementChild.dataset.dots || t.firstElementChild.outerHTML));
  }
  return {
    kind, picture, opts: [...stage.querySelectorAll('.opt')].map(plain), said: window.__said?.at(-1), key: stage.dataset.key,
    word: text('.prompt .tzgs, .prompt .bigm'), mean: text('.mean'), ask: text('.ask, .l-ask').replace(/^Katakan:\s*/, ''), tr: text('.trq'), line: text('#line'), goal: text('.l-goal'), cards: text('.l-card .l-big'),
    slots: [...stage.querySelectorAll('.l-slot')].map((s) => [...s.querySelectorAll('.l-tile')].map(plain).join('|')).join('/'),
  };
});
/** The number of the right option. */
function rightOption(s, { ch, qs, cards, sentences, lines, role }) {
  const of = (t) => s.opts.indexOf(t);
  const same = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '');
  if (s.kind === 'gambar') return s.picture;
  if (s.kind === 'arti') return cards.filter((c) => c.h === s.word).map((c) => of(shortMeaning(c.m))).find((k) => k >= 0) ?? -1; // 花 has two cards
  if (s.kind === 'hanzi') return of(cards.find((c) => c.m === s.mean && s.opts.includes(c.h))?.h); // 星期天 and 星期日 mean the same
  if (s.kind === 'suara') return of(s.said);
  if (['paham', 'adegan-soal', 'dengar'].includes(s.kind)) { const q = qs.find((x) => x.q === s.ask); return of(q.o[q.a]); }
  if (s.kind === 'tata') return of(ch.g.find((g) => g.q[0] === s.ask).q[1][0][0]);
  if (s.kind === 'isi') { const right = (ex) => ex[5][0].map((w) => w[0]).join(''); return ch.g.flatMap((g) => g.x).filter((ex) => ex[2] === s.tr).map((ex) => of(right(ex))).find((k) => k >= 0) ?? -1; }
  if (s.kind === 'peran-pilih') return s.opts.findIndex((o) => [...role, ...lines].some((l) => l.tr === s.ask && same(l.zh, o)));
  return sentences.filter((x) => x.zh === s.said).map((x) => of(x.tr)).find((k) => k >= 0) ?? -1; // simak; the story and a card may translate a sentence differently
}
/** The option of each slot that gives the meaning asked for. */
function pick(ch, s) {
  const plain = (o) => o[0].map((w) => w[0]).join('');
  for (const t of ch.g.flatMap((_, i) => SWAPS[`${ch.id}-${i + 1}`] || [])) {
    if (t.o.map((o) => o.map(plain).join('|')).join('/') !== s.slots) continue;
    const all = t.o.reduce((list, o) => list.flatMap((p) => o.map((_, k) => [...p, k])), [[]]);
    const hit = all.find((p) => t.t.replace(/\{(\d)\}/g, (_, n) => t.o[n - 1][p[n - 1]][1]).toLowerCase() === s.goal.toLowerCase());
    if (hit) return hit;
  }
  return null;
}
const click = (page, sel, n = 0) => page.locator(sel).nth(n).click();

/** Answers the screen that is open, right or wrong, and goes on; says what it was. `seen` is called when it is answered, before going on. */
export async function answer(page, x, ok = true, seen = null) {
  const s = await look(page);
  const verdict = async (yes, no) => assert.match(await page.locator('#stage #fb .feedback').innerText(), ok ? yes : no, `${s.kind} ${JSON.stringify(s)}`);
  if (s.kind === 'ucap' && await page.locator('#speak').count()) {
    await page.evaluate((t) => { window.__say = [t]; }, ok ? s.line : '嗯');
    await click(page, '#speak');
    await textIs(page, '#heard', ok ? /Semua kata terdengar/ : /Belum terdengar/);
  } else if (s.kind === 'susun') {
    const bank = (await page.locator('#stage .bank .wtile').allInnerTexts()).sort().join('|');
    const like = x.sentences.filter((y) => y.tr === s.tr).map((y) => chunksOf(y.words).map((t) => t.w));
    const tiles = like.find((l) => [...l].sort().join('|') === bank) || like[0]; // two cards may share a translation
    if (ok) for (const t of tiles) await page.locator('#stage .bank .wtile:not([disabled])').getByText(t, { exact: true }).first().click();
    await click(page, ok ? '#stage #check' : '#stage #idk');
    await verdict(/^Benar/, /^Belum tepat/);
  } else if (s.kind === 'jodoh') {
    const left = await page.locator('#stage .l-tile[data-s=a]').evaluateAll((l) => l.map((e) => { const c = e.cloneNode(true); c.querySelectorAll('rt').forEach((r) => r.remove()); return c.textContent.trim(); }));
    const want = left.map((h) => x.cards.filter((c) => c.h === h).map((c) => shortMeaning(c.m)));
    const tile = (i) => page.evaluate((m) => [...document.querySelectorAll('#stage .l-tile[data-s=b]')].findIndex((e) => !e.disabled && m.includes(e.querySelector('small').textContent)), want[i]);
    if (!ok) { await click(page, '#stage .l-tile[data-s=a]', 0); await click(page, '#stage .l-tile[data-s=b]', await tile(1)); }
    for (let i = 0; i < left.length; i++) { await click(page, '#stage .l-tile[data-s=a]', i); await click(page, '#stage .l-tile[data-s=b]', await tile(i)); }
    await verdict(/^Semua cocok!/, /^Selesai, 1 kali salah pilih/);
  } else if (s.kind === 'rangkai') {
    const at = pick(x.ch, s);
    assert.ok(at, `a sentence that means "${s.goal}"`);
    // Every slot begins with another option, so checking it at once is wrong.
    if (ok) for (const [i, k] of at.entries()) await page.locator(`#stage .l-slot .l-tile[data-i="${i}"][data-k="${k}"]`).click();
    await click(page, '#stage #cont');
    await verdict(/^Benar/, /^Belum tepat/);
  } else if (s.opts.length) {
    const k = rightOption(s, x);
    assert.ok(k >= 0, `${s.kind}: the right one among ${s.opts.join(' | ')} (${s.ask || s.said || s.word})`);
    if (s.kind === 'peran-pilih') {
      if (!ok) await click(page, '#stage .opt', (k + 1) % s.opts.length);
      await click(page, '#stage .opt', k);
      if (seen) await seen();
      return s; // the same sentence, to be said, is a screen of its own
    }
    await click(page, '#stage .opt', ok ? k : (k + 1) % s.opts.length);
    await verdict(/^Benar/, /^Belum tepat/);
  }
  if (seen) await seen();
  await click(page, '#stage #cont');
  return s;
}

/** Waits for the first screen of a lesson (not the end of the one before it). */
export const begun = (page) => page.waitForFunction(() => { const s = document.querySelector('#stage'); return s?.dataset.key && !s.querySelector('.finish'); });
/** Plays a lesson to its last screen; `wrong(s, k)` says which screens are answered wrong, `until(s)` where to stop. Returns the screens. */
export async function play(page, x, { wrong = () => false, until = () => false } = {}) {
  await begun(page);
  const seen = [];
  while (seen.length < 260) {
    const s = await look(page);
    if (s.kind === 'akhir' || until(s)) return seen;
    seen.push(await answer(page, x, !wrong(s, seen.length)));
  }
  throw new Error('the lesson does not end');
}
export const of = (seen, ...kinds) => seen.filter((s) => kinds.includes(s.kind));

/** Answers a screen of a Pinyin or Hanzi lesson right: `q` is that screen in writing.json. Screens that only show something are looked through. */
export const writing = (page, q) => page.evaluate(async (q) => {
  const all = (s) => [...document.querySelectorAll(`#stage ${s}`)]; const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
  const data = (c) => fetch(`hanzi/${c.codePointAt(0).toString(16)}.json`).then((r) => r.json());
  const plain = (e) => { const c = e.cloneNode(true); c.querySelectorAll('kbd').forEach((k) => k.remove()); return c.textContent.trim(); };
  if (q.t === 'rakit') { q.a.forEach((v, j) => all(`.wr-row button[data-j="${j}"][data-v="${v}"]`)[0].click()); all('#cont')[0].click(); return; }
  if (q.t === 'tanda') { for (const [, at] of q.list) { all(`.wr-letters button[data-i="${at}"]`)[0].click(); await wait(900); } return; }
  if (q.t === 'ketuk') { for (let i = 0, n = all('.tap').length; i < n; i++) all(`.tap[data-i="${i}"]`)[0].dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
  if (q.t === 'ucap') return;
  if (q.t === 'tulis') { // the strokes are drawn with the mouse, along their middle
    const { medians } = await data(q.w[0]); await wait(300);
    const el = all('#wr-box svg')[0]; const r = el.getBoundingClientRect(); const size = (r.width - 28) / 1024;
    const send = (on, type, [x, y] = []) => on.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: r.left + 14 + x * size, clientY: r.top + r.width - 14 - (y + 124) * size }));
    for (const m of medians) { send(el, 'mousedown', m[0]); m.slice(1).forEach((p) => send(el, 'mousemove', p)); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); await wait(160); }
    await wait(300);
    return;
  }
  const opts = all('.opt');
  if (!opts.length) { all('.wr button:not(.chip):not(#play)').slice(0, 3).forEach((b) => b.click()); return; }
  let k = ['dengar', 'arah', 'pola'].includes(q.t) ? q.a : opts.findIndex((o) => plain(o) && plain(o) === (q.t === 'nama' ? q.o[q.a][1] : q.o[q.a]));
  if (['kira', 'pasang'].includes(q.t)) { // the options are drawings
    const { glyph } = await import('./lib/writing.js'); const [c, only] = q.t === 'kira' ? [q.o[q.a], null] : q.o[q.a];
    const t = document.createElement('div'); t.innerHTML = glyph(await data(c), () => 'ink', { only });
    k = opts.findIndex((o) => o.querySelector('svg').innerHTML === t.firstElementChild.innerHTML && o.querySelector('svg').getAttribute('viewBox') === t.firstElementChild.getAttribute('viewBox'));
  }
  if (k < 0) throw new Error(`no right option for ${JSON.stringify(q)}: ${opts.map(plain).join(' | ')}`);
  opts[k].click();
}, q);
