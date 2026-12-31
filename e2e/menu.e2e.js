// Browser tests: the five menus and Set baru. Each has a header with Hong Hong at work (Belajar: its map) and arrives in its own way, but what is on it is
// there and can be tapped from the first frame, and in the end everything is where it would be without movement.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { device, seed, studied, landed, visit, shot } from './helpers.js';

const late = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const PHONE = { viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true, colorScheme: 'light' };
const phone = async (opts = {}, change = studied) => { const page = await device(null, { ...PHONE, ...opts }); await seed(page, change); return page; };
const ACTS = { mine: ['kartu', /Set saya/], new: ['buat', /Set baru|Buat set/], read: ['baca', /Bacaan/], latihan: ['angkat', /Latihan/] };
/** Taps the tab `name` ('' is Beranda; `new` is the button on Set saya) and waits until the address is drawn. */
const tap = (page, name) => page.evaluate((h) => new Promise((ok) => {
  addEventListener('hashchange', () => setTimeout(ok), { once: true });
  [...document.querySelectorAll('#tabbar a, .fab')].find((a) => a.getAttribute('href') === `#${h}`).click();
}), name);
const moving = (page) => page.evaluate(() => document.getAnimations().filter((a) => a.constructor === Animation && a.playState === 'running').length);
const still = (page) => page.waitForFunction(() => !document.getAnimations().some((a) => a.constructor === Animation), null, { timeout: 6000 });

test('every menu has a header in a colour of its own with Hong Hong at work; without Hong Hong it is the plain one', async () => {
  const page = await phone();
  const head = () => page.evaluate(() => {
    const el = document.querySelector('header.top'); const actor = el.querySelector('.actor');
    return { act: el.dataset.act, title: el.querySelector('h1').innerText, figures: document.querySelectorAll('#app .hong').length, hidden: actor?.getAttribute('aria-hidden'), colour: el.style.getPropertyValue('--podium'), bar: document.querySelector('meta[name=theme-color]').content, wide: document.documentElement.scrollWidth };
  });
  const colours = new Set();
  for (const [name, [act, title]] of Object.entries(ACTS)) {
    await tap(page, name); await still(page);
    const h = await head();
    assert.equal(h.act, act); assert.match(h.title, title); assert.equal(h.figures, 1, 'one Hong Hong'); assert.equal(h.hidden, 'true'); assert.equal(h.wide, 420);
    assert.match(h.colour, /^#[0-9a-f]{6}$/); assert.equal(h.bar, h.colour, 'the bar of the browser goes on in the same colour'); colours.add(h.colour);
    await shot(page, `80-menu-${name}`);
    if (name === 'new') { await visit(page, '#mine'); }
  }
  assert.equal(colours.size, 4);
  assert.deepEqual(page.errors, []);
  await page.context().close();

  const plain = await phone({}, (S) => { studied(S); S.set.maskot = false; });
  for (const [name, [, title]] of Object.entries(ACTS)) {
    await visit(plain, `#${name}`);
    assert.deepEqual(await plain.evaluate(() => [document.querySelectorAll('.podium, #app .hong').length, document.querySelector('meta[name=theme-color]').content]), [0, '#f7f5f3']);
    assert.match(await plain.locator('header.top h1').innerText(), title);
  }
  assert.deepEqual(plain.errors, []);
  await plain.context().close();
});

test('every scene and every icon ends in the pose it has at rest, so nothing jumps when it is over', async () => {
  const page = await phone(); const drawn = [];
  for (const h of ['', '#latihan', '#read', '#mine']) { await visit(page, h || '#'); await page.waitForFunction(() => !document.querySelector('.wait')); drawn.push(...await page.evaluate(() => [...document.querySelectorAll('svg[data-icon]')].map((el) => el.outerHTML))); }
  const wrong = await page.evaluate(async (drawings) => {
    const [{ ACTS, figure, perform }, { MOVING, playIcon }] = await Promise.all([import('./lib/scene.js'), import('./lib/arrive.js')]);
    const { hong } = await import('./lib/hong.js');
    const box = document.createElement('div'); document.body.append(box); const out = [];
    const look = (svg) => [svg, ...svg.querySelectorAll('*')].map((el) => { const c = getComputedStyle(el); return [el.getAttribute('class') || el.tagName, el.closest('.sweat, .wd, .leaf') && getComputedStyle(el.closest('.sweat, .wd, .leaf')).opacity === '0' ? [0] : c.transform === 'none' ? [1, 0, 0, 1, 0, 0] : c.transform.match(/-?[\d.]+(e-?\d+)?/g).map(Number), Number(c.opacity), c.strokeDashoffset]; });
    const check = (name, svg, play) => {
      const rest = look(svg); play();
      const moves = document.getAnimations().filter((a) => a.effect.target && box.contains(a.effect.target) && a.constructor === Animation);
      if (!moves.length) { out.push(`${name}: nothing moves`); return; }
      for (const a of moves) { a.pause(); a.currentTime = a.effect.getComputedTiming().endTime; }
      look(svg).forEach(([part, m, o, dash], k) => {
        const [, m0, o0, dash0] = rest[k];
        // A blank dash is the same as none, hidden things may be anywhere ([0]), and a plus turned by a quarter looks the same.
        if (name === 'plus' && m.join() === '0,1,-1,0,0,0') return;
        if (Math.abs(o - o0) > 0.01 || (o0 > 0 && m.some((x, j) => Math.abs(x - m0[j]) > 0.02)) || (parseFloat(dash) || 0) !== (parseFloat(dash0) || 0)) out.push(`${name} ${part}: ${m0.map((x) => x.toFixed(2))} ${o0} → ${m.map((x) => x.toFixed(2))} ${o}`);
      });
    };
    const draw = (html) => { box.innerHTML = html; const svg = box.firstElementChild; delete svg.dataset.k; return svg; };
    for (const act of ['sapa', ...ACTS]) { const svg = draw(act === 'sapa' ? hong('sapa') : figure(act)); check(act, svg, () => perform(act, svg)); }
    const left = new Set(MOVING);
    for (const html of drawings) { const svg = draw(html); if (left.delete(svg.dataset.icon)) check(svg.dataset.icon, svg, () => playIcon(svg)); }
    return { out, unseen: [...left] };
  }, drawn);
  assert.deepEqual(wrong, { out: [], unseen: [] });
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a tap on a tab is answered at once: nothing is transparent in the first frame, and at the end all is where it is without movement', async () => {
  const [page, calm] = await Promise.all([phone(), phone({ reducedMotion: 'reduce' })]);
  // The disc of the chapter to go on with beats and its flag sways all the time, and what falls in the scenery (.fall) falls through the whole window: none of it is an arrival.
  const places = (p) => p.evaluate(() => [...document.querySelectorAll('#app header.top *, #app .page *, #app .map *')].filter((el) => !el.closest('svg, .fall, .stop.now .disc, .stop .flag') && el.getClientRects().length && el.getBoundingClientRect().top < innerHeight)
    .map((el) => { const r = el.getBoundingClientRect(); return `${el.tagName}.${el.className} ${[r.left, r.top, r.width, r.height].map((x) => Math.round(x * 4) / 4)}`; }));
  for (const name of ['latihan', 'read', '', 'bab', 'mine', 'new']) {
    const first = await page.evaluate((h) => new Promise((ok) => {
      const see = () => {
        const faint = []; let far = 0;
        for (const el of document.querySelectorAll('#app .page *, #app .map *')) {
          if (el.closest('svg, .bubble') || !el.getClientRects().length) continue;
          if (Number(getComputedStyle(el).opacity) < 0.5 && el.textContent.trim() && !el.matches(':disabled, [aria-disabled=true]')) faint.push(el.className || el.tagName);
        }
        const arrive = document.getAnimations().filter((a) => !a.effect.target.closest('.fall'));
        for (const a of arrive) { const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(a.effect.target).transform); if (m && !a.effect.target.closest('svg') && !a.effect.pseudoElement) { const [, , , , x, y] = m[1].split(',').map(Number); if (!a.effect.target.closest('.bar-p')) far = Math.max(far, Math.abs(x), Math.abs(y)); } }
        ok({ faint, far, title: document.querySelector('#app h1, #app .hello').innerText, moves: arrive.length });
      };
      addEventListener('hashchange', () => requestAnimationFrame(see), { once: true });
      [...document.querySelectorAll('#tabbar a, .fab')].find((a) => a.getAttribute('href') === `#${h}`).click();
    }), name);
    assert.deepEqual(first.faint, [], `${name || 'Beranda'}: all of it can be read at once`);
    assert.ok(first.moves > 5, 'it does move'); assert.ok(first.far <= 70, `from close by (${first.far} px)`);
    if (ACTS[name]) assert.match(first.title, ACTS[name][1]);
    await still(page);
    assert.equal(await page.evaluate(() => document.querySelectorAll('[data-play]').length), 0);
    await tap(calm, name); await late(60);
    // (style.css leaves 0.01 ms of every animation: such a one is still there when a busy machine has not drawn the next frame.)
    assert.equal(await calm.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime > 1).length + document.querySelectorAll('[data-play]').length), 0, 'with less movement nothing moves');
    assert.deepEqual(await places(page), await places(calm), name || 'Beranda');
  }
  assert.deepEqual([...page.errors, ...calm.errors], []);
  await page.context().close(); await calm.context().close();
});

test('taps while a menu still arrives count: an exercise opens, and of many tabs the last one stays', async () => {
  const page = await phone();
  await tap(page, 'latihan');
  assert.ok(await moving(page) > 5);
  await page.locator('.mode').nth(2).tap(); await page.waitForFunction(() => location.hash.length > 1 && location.hash !== '#latihan'); await landed(page);
  await page.goBack(); await landed(page); await page.waitForSelector('.mode');
  assert.equal(await page.evaluate(() => document.querySelector('.actor .hong').dataset.play), undefined, 'gone back to: no scene');
  for (const name of ['mine', 'read', '', 'latihan', 'mine']) { await tap(page, name); await late(45); }
  await still(page);
  assert.deepEqual(await page.evaluate(() => [location.hash, document.querySelector('.podium').dataset.act, document.querySelectorAll('.tabbar').length, document.querySelectorAll('#app .hong').length]), ['#mine', 'kartu', 1, 1]);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('another level: the page stays where it is scrolled to, and the scene is not played again', async () => {
  const page = await phone();
  await tap(page, 'read'); await page.waitForSelector('.rcard'); await still(page);
  await page.evaluate(() => scrollTo(0, 90)); await late(60);
  const seen = await page.evaluate(() => new Promise((ok) => {
    const all = []; let n = 0; const chip = [...document.querySelectorAll('.tools.levels a')].find((a) => !a.hasAttribute('aria-current')); const top = document.querySelector('.tools.levels').getBoundingClientRect().top;
    const step = () => { all.push([scrollY, Math.round(document.querySelector('.tools.levels').getBoundingClientRect().top - top), Boolean(document.querySelector('[data-play]'))].join()); if (++n < 20) requestAnimationFrame(step); else ok([...new Set(all)]); };
    chip.click(); requestAnimationFrame(step);
  }));
  assert.deepEqual(seen, ['90,0,false'], 'the levels stay under the finger');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Set baru: the bar of tabs goes down, Batal and Simpan stay at the top, and back it is where it was', async () => {
  const page = await phone();
  await tap(page, 'mine'); await still(page); await page.evaluate(() => scrollTo(0, 240)); await late(60);
  await tap(page, 'new');
  assert.equal(await page.evaluate(() => { const old = document.querySelector('.tabbar[aria-hidden]'); return Boolean(old) && old.inert && !old.id; }), true, 'only a picture of the bar goes down');
  await still(page);
  assert.equal(await page.locator('.tabbar[aria-hidden]').count(), 0);
  const save = () => page.evaluate(() => { const b = document.querySelector('#save'); const r = b.getBoundingClientRect(); const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { hit: b.contains(x), top: r.top, bottom: r.bottom, title: document.querySelector('h1').getBoundingClientRect().bottom, faint: getComputedStyle(document.querySelector('.actor')).opacity }; });
  const above = await save(); assert.ok(above.hit); assert.equal(above.faint, '1');
  await page.evaluate(() => scrollTo(0, 900)); await late(350);
  const below = await save();
  assert.ok(below.hit && below.top >= 0 && below.bottom < 80 && below.title > 20, `Simpan can still be tapped: ${JSON.stringify(below)}`);
  assert.equal(below.faint, '0', 'Hong Hong is not cut in half');
  await page.goBack(); await landed(page); await page.waitForSelector('.tile.row');
  assert.equal(await page.evaluate(() => scrollY), 240);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
