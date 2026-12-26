// Browser tests: the moving start of the app (lib/opening.js). It plays once per window, over Beranda that stands
// already, leaves nothing behind, and never keeps anyone waiting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL, asAndroid, device, seed, studied } from './helpers.js';

const late = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
/** The app on a phone where it has been used, opened anew after it was closed. `before(page)` runs just before that. */
async function start({ hash = '', change = studied, before, ...opts } = {}) {
  const page = await device(null, { viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true, ...opts });
  await seed(page, change);
  await page.goto(`${URL}manifest.webmanifest`); await page.evaluate(() => sessionStorage.clear());
  await page.addInitScript(() => {
    window.__opened = false; window.__film = [];
    new MutationObserver(() => { window.__opened = true; }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-open'] });
    // Every frame: what can be seen of the opening, and where
    const box = (el) => { const { left, top, width, height } = el.getBoundingClientRect(); return [left + width / 2, top + height / 2, width, height].map((x) => Math.round(x * 10) / 10); };
    window.__box = box;
    const step = () => {
      const layer = document.getElementById('open'); const red = layer?.querySelector('svg'); const chapter = document.querySelector('#app .pathcard'); const fig = document.querySelectorAll('#app .hong');
      if (document.getAnimations().some((a) => a.constructor === Animation)) window.__moved = performance.now();
      if (layer && 'open' in document.documentElement.dataset) {
        window.__film.push({ red: red && getComputedStyle(red).visibility !== 'hidden' ? Number(getComputedStyle(red).opacity) : 0, at: red && box(red), chapter: chapter ? Number(getComputedStyle(chapter).opacity) : 0, figures: fig.length, wide: document.documentElement.scrollWidth });
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await before?.(page);
  await page.goto(URL + hash); await page.waitForFunction(() => !document.querySelector('.loading'));
  return page;
}
const gone = (page) => page.waitForFunction(() => !document.getElementById('open') && !('open' in document.documentElement.dataset), null, { timeout: 5000 });
/** Where the blocks of Beranda are, and everything that still moves or differs from how it was drawn. */
const rests = (page) => page.evaluate(() => ({
  blocks: [...document.querySelectorAll('#app .page > *, #app .hello .hong, #app .hello .bubble, #app .steps i, #tabbar')].map((el) => window.__box(el)),
  odd: [...document.querySelectorAll('#app .page > *, #app .hello *, #tabbar')].filter((el) => getComputedStyle(el).opacity !== '1' && !el.closest('svg')).length,
  moving: document.getAnimations().filter((a) => a.playState !== 'finished').length,
  scroll: scrollY,
}));

test('the opening: the red card of the logo is there first, turns into the card of the chapter, and leaves Beranda as it always is', async () => {
  const page = await start();
  await page.waitForSelector('#open.on', { state: 'attached' });
  await gone(page); await page.waitForFunction(() => !document.getAnimations().length);
  const film = await page.evaluate(() => window.__film);
  assert.ok(film.length > 5);
  assert.deepEqual(film[0].at, [210, 494.5, 88, 108], 'below the middle of the screen, where the start screen of Android has it');
  assert.equal(film[0].red, 1);
  assert.deepEqual(film.filter((f) => f.red < 1 && f.chapter < 1), [], 'one of the two cards can always be seen');
  assert.ok(film.every((f) => f.figures <= 1), 'the Hong Hong that leaps is the one of the greeting');
  assert.ok(film.every((f) => f.wide === 420), 'nothing makes the page wider');
  const played = await rests(page);
  await page.waitForFunction(() => performance.getEntriesByName(new URL('readings.json', document.baseURI).href).length);
  assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /readings\.json|decks\/index\.json/.test(e.name) && e.startTime < window.__moved).map((e) => e.name)), [], 'nothing heavy is loaded while it moves: that would hold it up');
  await page.reload(); await page.waitForSelector('#app .pathcard'); await page.waitForFunction(() => !document.getAnimations().length);
  assert.equal(await page.evaluate(() => window.__opened), false, 'not again when the page is loaded again');
  assert.deepEqual(played, await rests(page));
  assert.equal(played.odd, 0); assert.equal(played.moving, 0);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('the opening: the first tap or key ends it and opens nothing, the next one counts', async () => {
  const page = await start();
  await page.waitForSelector('#open.on', { state: 'attached' });
  const button = await page.evaluate(() => window.__box(document.querySelector('#app .pathcard .btn.primary, #app .pathcard a')));
  await late(250);
  await page.touchscreen.tap(button[0], button[1]);
  assert.equal(await page.evaluate(() => document.getAnimations().filter((a) => a.constructor === Animation).length), 0, 'Beranda stands at once');
  await gone(page);
  assert.equal(await page.evaluate(() => location.hash), '');
  const [x, y] = await page.evaluate(() => window.__box(document.querySelector('#app .pathcard .btn.primary, #app .pathcard a')));
  await page.touchscreen.tap(x, y); await page.waitForFunction(() => location.hash.startsWith('#bab'));
  assert.deepEqual(page.errors, []);
  await page.context().close();

  const keys = await start({ viewport: { width: 1280, height: 720 }, hasTouch: false, isMobile: false });
  await keys.waitForSelector('#open.on', { state: 'attached' });
  await keys.keyboard.press('Tab'); await gone(keys);
  assert.deepEqual(keys.errors, []);
  await keys.context().close();
});

test('no opening: another screen, the first run, without Hong Hong, with less movement', async () => {
  const none = async (what, opts) => {
    const page = await start(opts);
    await late(120);
    assert.deepEqual(await page.evaluate(() => [window.__opened, Boolean(document.getElementById('open'))]), [false, false], what);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };
  await Promise.all([
    none('a link, a reminder or the widget opens a screen', { hash: '#latihan' }),
    none('the first run', { change: (S) => { S.welcome = true; } }),
    none('Hong Hong is turned off', { change: (S) => { studied(S); S.set.maskot = false; } }),
    none('less movement', { reducedMotion: 'reduce' }),
  ]);
});

test('Android: the page goes on where the start screen of the phone ends, and only when that is gone', async () => {
  const page = await start({
    before: (p) => asAndroid(p, () => {
      const look = () => ({ red: window.__box(document.querySelector('#open svg')), fig: window.__box(document.querySelector('#app .hello .hong')), times: [...new Set(document.getAnimations().filter((a) => a.constructor === Animation).map((a) => a.currentTime))] });
      window.__told = [];
      return {
        KartuScreen: {
          theme: () => Promise.resolve(),
          start: () => { window.__told.push(['start']); return Promise.resolve({ from: 600, middle: 500 }); },
          ready: ({ plays }) => { window.__told.push(['ready', plays, look()]); return new Promise((ok) => { setTimeout(() => { window.__told.push(['lifted', look()]); ok(); }, 260); }); },
        },
      };
    }),
  });
  await gone(page);
  const [start0, ready, lifted, ...more] = await page.evaluate(() => window.__told);
  assert.deepEqual([start0, more], [['start'], []]);
  assert.equal(ready[1], true); assert.deepEqual(ready[2].times, [600]);
  assert.deepEqual(ready[2].red, [210, 528, 88, 108], 'below the middle of the window, which is not that of the page');
  assert.ok(ready[2].fig[1] < 528 - 54 && ready[2].fig[2] > 130, 'Hong Hong looks over the edge of the card already');
  assert.deepEqual(lifted[1], ready[2], 'it stands still until the start screen is gone');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('an app that takes very long to load: the red card goes, and does not come back', async () => {
  const page = await start({ before: (p) => p.route('**/app.js', async (r) => { await late(4400); await r.continue(); }) });
  await page.waitForFunction(() => !document.querySelector('.loading')); await late(200);
  const film = await page.evaluate(() => window.__film.map((f) => f.red));
  assert.equal(film[0], 1); assert.equal(film[film.length - 1], 0);
  assert.equal(film.lastIndexOf(1) < film.indexOf(0), true, 'gone once');
  assert.equal(await page.evaluate(() => Boolean(document.getElementById('open'))), false);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
