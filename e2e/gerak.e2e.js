// Browser tests: from one screen or question to the next nothing is empty, blinks, jumps or starts anew.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { URL, KEY, asAndroid, browser, open, skipWelcome, stubSpeech, deckId, exactOpt, lastSaid, landed, visit, shot } from './helpers.js';

const goTo = async (page, hash, ready) => { await visit(page, hash); await page.waitForSelector(ready); };
const late = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

test('Lanjut: the question before slides out while the next one comes in, and the next one hears a tap at once', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  await goTo(page, `#listen/${await deckId(page)}`, '#app .opt');
  await (await exactOpt(page, await lastSaid(page))).click(); await page.waitForSelector('#cont');
  // Frame by frame: how much of the width the answers of the two questions fill together.
  const frames = await page.evaluate(() => new Promise((ok) => {
    const all = [];
    const step = () => {
      const layer = document.querySelector('.pushout');
      const width = [...document.querySelectorAll('.pushout .opts, #app .opts')].map((el) => el.getBoundingClientRect()).reduce((n, r) => n + Math.max(0, Math.min(innerWidth, r.right) - Math.max(0, r.left)), 0);
      all.push({ full: width / innerWidth, old: Boolean(layer), still: !layer || (layer.getAttribute('aria-hidden') === 'true' && layer.inert && !layer.querySelector('[id]')), wide: document.documentElement.scrollWidth });
      if (all.length < 90 && (layer || all.length < 4)) requestAnimationFrame(step); else ok(all);
    };
    document.querySelector('#cont').click();
    requestAnimationFrame(step);
  }));
  assert.ok(frames[0].old, 'the question before is still there in the first frame');
  assert.deepEqual(frames.filter((f) => f.full < 0.85), [], 'never an empty screen');
  assert.ok(frames.every((f) => f.still), 'what goes out is only a picture'); assert.ok(frames.every((f) => f.wide === 420));
  assert.equal(frames.at(-1).old, false, 'and it is gone afterwards');
  await shot(page, '70-soal-berikut');

  await (await exactOpt(page, await lastSaid(page))).click(); await page.waitForSelector('#cont');
  const quick = await page.evaluate(() => new Promise((ok) => {
    document.querySelector('#cont').click();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const moving = Boolean(document.querySelector('.pushout'));
      const said = window.__said.at(-1);
      [...document.querySelectorAll('#app .opt')].find((e) => e.textContent.replace(/^\s*\d/, '').trim() === said).click();
      setTimeout(() => ok({ moving, landed: !document.querySelector('.pushout'), right: Boolean(document.querySelector('#fb .feedback.ok')) }), 0);
    }));
  }));
  assert.deepEqual(quick, { moving: true, landed: true, right: true }, 'an answer while it slides counts, and ends the slide');
  assert.deepEqual(errors, []);
});

test('the start: Beranda is drawn once and whole, also when the list of sets comes in from GitHub, and stays where it was', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 620 } });
  await ctx.addInitScript(() => {
    window.__drawn = [];
    new MutationObserver((l) => { const app = document.getElementById('app'); if (l.some((r) => r.target === app) && !app.querySelector('.loading')) window.__drawn.push(app.textContent); }).observe(document, { childList: true, subtree: true });
  });
  const index = readFileSync(new globalThis.URL('../web/decks/index.json', import.meta.url), 'utf8');
  await ctx.route('https://raw.githubusercontent.com/**', async (r) => {
    if (!r.request().url().includes('index.json')) { await r.abort(); return; }
    await late(300); await r.fulfill({ contentType: 'application/json', body: index });
  });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const synced = (since) => page.waitForFunction(([k, t]) => (JSON.parse(localStorage.getItem(k)).lastSync || 0) > t, [KEY, since], { timeout: 8000 });
  await page.goto(URL); await skipWelcome(page); await synced(0);
  await page.evaluate(() => scrollTo(0, 150)); await late(60);
  const place = await page.evaluate(() => scrollY); assert.ok(place > 100);
  const now = Date.now();
  await page.reload(); await page.waitForSelector('.tile'); await synced(now); await late(120);
  const drawn = await page.evaluate(() => window.__drawn);
  assert.equal(drawn.length, 1, 'drawn once');
  assert.equal(drawn[0], await page.evaluate(() => document.getElementById('app').textContent), 'and whole from the start');
  assert.equal(await page.evaluate(() => scrollY), place);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a page that needs its data slides in with it, and only a long wait shows that something is loading', async () => {
  const { page, errors } = await open(420);
  // What every lesson needs is there: only the data of the level is late.
  await goTo(page, '#langkah/hsk1-43-teks-1', '.l-cards');
  let ms = 40; // far less than the page waits for (PATIENCE in motion.js), also on a busy machine
  await page.route(/lessons-[45]\.json/, async (r) => { await late(ms); await r.continue(); });
  /** For every frame until the page stands: whether it says that it is loading. */
  const film = (hash, ready) => page.evaluate(([h, sel]) => new Promise((ok) => {
    const all = []; const before = document.querySelector(`#app ${sel}`); // the chapter shown until now has one too
    const step = () => { all.push(Boolean(document.querySelector('#app .wait'))); const now = document.querySelector(`#app ${sel}`); if (now && now !== before && !document.documentElement.dataset.way) ok(all); else requestAnimationFrame(step); };
    location.hash = h; requestAnimationFrame(step);
  }), [hash, ready]);
  assert.ok(!(await film('#langkah/hsk4-31-teks-1', '.l-cards')).includes(true), 'the data was there a moment later: nothing empty slid in');
  await goTo(page, '#read/1', '.rlist a');
  ms = 900;
  assert.ok((await film('#langkah/hsk5-01-teks-1', '.l-cards')).includes(true), 'the tap is answered even when the data takes long');
  // Belajar is a tab: its scenery stands at once, and the chapters come onto it.
  await page.route(/lessons-6\.json/, async (r) => { await late(400); await r.continue(); });
  await goTo(page, '#read/1', '.rlist a');
  await page.evaluate(() => { location.hash = '#bab/6'; });
  await page.waitForFunction(() => document.querySelector('.map svg'), null, { timeout: 300 });
  assert.equal(await page.locator('.map .stop').count(), 0);
  await page.waitForSelector('.map .stop');
  assert.deepEqual(errors, []);
});

test('back: the screen before stands where it was from its first frame on', async () => {
  const { page, errors } = await open(420);
  await goTo(page, '#read/1', '.rlist a');
  await page.evaluate(() => scrollTo(0, 700)); await late(60);
  const place = await page.evaluate(() => scrollY); assert.ok(place > 400, `${place}`);
  await page.evaluate(() => [...document.querySelectorAll('.rlist a')].find((a) => a.getBoundingClientRect().top > 200).click());
  await page.waitForSelector('.rtext'); await landed(page);
  const seen = await page.evaluate(() => new Promise((ok) => {
    const all = []; let n = 0;
    const step = () => { if (document.querySelector('.rlist')) all.push(Math.round(scrollY)); if (++n < 45) requestAnimationFrame(step); else ok([...new Set(all)]); };
    history.back(); requestAnimationFrame(step);
  }));
  assert.deepEqual(seen, [Math.round(place)]);
  assert.deepEqual(errors, []);
});

test('from tab to tab nothing fades', async () => {
  const { page, errors } = await open(420);
  await page.waitForFunction(() => document.querySelector('#tabbar a'));
  const seen = await page.evaluate(() => new Promise((ok) => {
    const all = []; let n = 0;
    const step = () => {
      // Parts of a drawing, the back of a card and the bubble of the greeting may come and go; what is read and tapped does not.
      const faded = document.getAnimations().filter((a) => a.playState === 'running' && !a.effect.pseudoElement && !a.effect.target.closest('svg, .bubble') && a.effect.getKeyframes().some((k) => 'opacity' in k)).map((a) => a.effect.target.className || a.effect.target.tagName);
      all.push(...faded, ...(Number(getComputedStyle(document.querySelector('.page')).opacity) < 1 ? ['.page'] : []));
      if (++n < 20) requestAnimationFrame(step); else ok([...new Set(all)]);
    };
    document.querySelector('#tabbar a[href="#latihan"]').click(); requestAnimationFrame(step);
  }));
  assert.deepEqual(seen, []);
  assert.match(await page.locator('#app h1').first().innerText(), /Latihan/);
  assert.deepEqual(errors, []);
});

test('what changes on a screen changes in its place: a star, and the word page when the large dictionary arrives', async () => {
  const { page, errors } = await open(420);
  await goTo(page, `#deck/${await deckId(page)}`, '.terms li');
  await page.evaluate(() => { window.__rows = [...document.querySelectorAll('.terms li')]; });
  await page.locator('.terms li [data-star]').nth(2).click();
  assert.deepEqual(await page.evaluate(() => [window.__rows.every((x) => x.isConnected), window.__rows[2].querySelector('[data-star]').getAttribute('aria-pressed')]), [true, 'true']);

  const other = await browser.newContext({ viewport: { width: 420, height: 860 } });
  let release; const held = new Promise((ok) => { release = ok; });
  await other.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await other.route('**/kamus.txt', async (r) => { await held; await r.continue(); });
  const word = await other.newPage(); word.on('pageerror', (e) => errors.push(e.message));
  await word.goto(`${URL}#word/${encodeURIComponent('打')}`);
  await word.waitForSelector('[data-rec]'); await late(300); // also the list of sets, which adds a line about the chapter
  await word.evaluate(() => { window.__rec = document.querySelector('[data-rec]'); });
  const before = await word.locator('.page').innerText();
  release();
  await word.waitForFunction((t) => document.querySelector('.page').innerText !== t, before);
  assert.equal(await word.evaluate(() => window.__rec.isConnected), true, 'a recording that runs is not cut off');
  await other.close();
  assert.deepEqual(errors, []);
});

test('Android: the start screen stays until the first screen stands, and the colour behind the page follows the theme', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true, colorScheme: 'light' });
  await asAndroid(ctx, () => {
    window.__told = [];
    return {
      KartuScreen: {
        ready: ({ plays }) => { window.__told.push(['ready', Boolean(document.querySelector('#app [data-script], #app .tile')), document.fonts.status, plays]); return Promise.resolve(); },
        theme: ({ theme }) => { window.__told.push(['theme', theme]); return Promise.resolve(); },
      },
      SystemBars: { setStyle: ({ style }) => { window.__told.push(['bars', style]); return Promise.resolve(); } },
    };
  });
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort()); await page.route('https://api.github.com/**', (r) => r.abort());
  const told = () => page.evaluate(() => window.__told.splice(0));
  await page.goto(URL); await skipWelcome(page); await page.waitForFunction(() => window.__told.some(([k]) => k === 'ready'));
  assert.deepEqual(await told(), [['bars', 'LIGHT'], ['theme', 'auto'], ['ready', true, 'loaded', false]], 'once, when the first screen and its letters are there');
  await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForFunction(() => window.__told.length > 1);
  assert.deepEqual(await told(), [['bars', 'DARK'], ['theme', 'auto']], 'the phone turned dark while the app was open');
  await goTo(page, '#settings', '#theme, [name=theme]');
  await page.evaluate(() => { const el = document.querySelector('#theme') || document.querySelector('[name=theme]'); const x = el.matches('select') ? el : document.querySelector('[name=theme][value=light]'); x.value = 'light'; if ('checked' in x) x.checked = true; x.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => window.__told.length > 1);
  assert.deepEqual(await told(), [['bars', 'LIGHT'], ['theme', 'light']]);
  assert.deepEqual(errors, []);
  await ctx.close();
});
