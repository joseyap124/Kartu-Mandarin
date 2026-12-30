// Browser tests of the look "RPG pixel" (Pengaturan → Tampilan → Gaya; web/pixel.css and web/lib/pixel*.js): it is chosen
// and left again without a restart, everything is drawn in dots, and every screen can be read and fits as in the usual look.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { device, seed, state, studied, visit } from './helpers.js';
import { faint, outside } from './looks.js';
import { chapters, tour } from './tour.js';

const pixel = (S) => { studied(S); S.set = { ...S.set, look: 'pixel' }; };

/** Pictures on the screen that are not in dots, or that stayed empty. */
const smooth = () => {
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight; };
  return [...document.querySelectorAll('svg')].filter(seen).filter((el) => (el.dataset.dots ? !el.firstElementChild : el.matches('.gb, .hong, .who, .ruang, .scene, .face'))).map((el) => el.dataset.dots || el.getAttribute('class'));
};
const inDots = async (page, where) => {
  await page.waitForFunction(() => [...document.querySelectorAll('svg[data-dots]')].every((el) => { const r = el.getBoundingClientRect(); return r.width < 2 || r.bottom < 0 || r.top > innerHeight || el.firstElementChild; }), null, { timeout: 8000 });
  assert.deepEqual(await page.evaluate(smooth), [], where);
};
const lookOf = (page) => page.evaluate(() => document.documentElement.dataset.look || 'biasa');

describe('gaya pixel: chosen and left again', { concurrency: 3 }, () => {
  test('chosen in Pengaturan without a restart, kept after one, and left again', async () => {
    const page = await device(); await seed(page, studied);
    await visit(page, '#settings'); assert.equal(await lookOf(page), 'biasa');
    await page.locator('#look input[value=pixel]').check({ force: true });
    assert.equal(await lookOf(page), 'pixel');
    assert.equal((await state(page)).set.look, 'pixel');
    // The choice keeps the keyboard, although the page was drawn anew.
    assert.equal(await page.evaluate(() => document.activeElement.value), 'pixel');
    await page.locator('.tabbar a').first().click(); await page.waitForSelector('.home .hello .hong[data-dots]'); await inDots(page, 'Beranda');
    // On the next start the look is there before the app: without app.js, from theme.js alone.
    await page.route('**/app.js', (r) => r.abort()); await page.reload(); assert.equal(await lookOf(page), 'pixel');
    await page.unroute('**/app.js'); await page.reload(); await page.waitForSelector('.home .hello .hong[data-dots]');
    await visit(page, '#settings'); await page.locator('#look input[value=biasa]').check({ force: true });
    assert.equal(await lookOf(page), 'biasa'); assert.equal((await state(page)).set.look, 'biasa');
    await page.locator('.tabbar a').first().click(); await page.waitForSelector('.home .hello .hong');
    assert.equal(await page.locator('[data-dots], .land').count(), 0, 'nothing of the pixel look stays behind');
    await visit(page, '#bab/1'); await page.waitForSelector('.map .stop'); assert.equal(await page.locator('[data-dots], .land').count(), 0);
    assert.deepEqual(page.errors, []); await page.context().close();
  });

  test('menus, map, chapter and lesson are in dots', async () => {
    const page = await device(null, { viewport: { width: 420, height: 933 }, reducedMotion: 'reduce' }); await seed(page, pixel);
    for (const [h, ready] of [['#', '.hello'], ['#mine', '.podium .hong'], ['#read/1', '.podium .hong'], ['#latihan/1', '.podium .hong'], ['#bab/1', '.map .stop'], ['#bab/hsk1-43', '#sheet[open] .sroom .ruang'], ['#langkah/hsk1-46-teks-2', '#stage[data-key]'], ['#langkah/hsk5-14-teks-1', '#stage[data-key]']]) {
      await visit(page, h); await page.waitForSelector(ready); await inDots(page, h);
    }
    assert.deepEqual(page.errors, []); await page.context().close();
  });

  test('the map: land under every chapter, no plate over the next landmark, and night in the dark theme', async () => {
    for (const width of [320, 420]) {
      const page = await device(null, { viewport: { width, height: 800 }, reducedMotion: 'reduce', colorScheme: 'light' }); await seed(page, pixel);
      for (const lv of width === 320 ? [2, 4] : [1, 3, 5, 6]) {
        await visit(page, `#bab/${lv}`); await page.waitForSelector('.map .stop');
        const hidden = await page.evaluate(() => { const box = (el) => el.getBoundingClientRect(); const all = [...document.querySelectorAll('.map .stop')];
          return all.slice(1).map((el, i) => { const plate = box(all[i].querySelector('.plate')); const top = box(el).top + 156 - parseFloat(el.style.getPropertyValue('--h')); const aside = Math.abs(box(el).left + 84 - (plate.left + plate.right) / 2) > plate.width / 2 + 40; return aside ? 0 : Math.round(plate.bottom - top); }).filter((n) => n > 6); });
        assert.deepEqual(hidden, [], `HSK ${lv}, ${width} px`);
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        await page.waitForFunction(() => { const land = document.querySelector('.land'); const end = Math.min(innerHeight, land.getBoundingClientRect().bottom) - 5; return [...land.querySelectorAll('canvas')].some((c) => { const r = c.getBoundingClientRect(); return r.top <= end && r.bottom >= end; }); }, null, { timeout: 5000 });
      }
      const light = () => page.evaluate(() => { const c = document.querySelector('.land canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum / (d.length / 4) / 3; });
      const day = await light(); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(400);
      assert.ok((await light()) < day - 25, 'the dark theme shows the map at night');
      assert.deepEqual(page.errors, []); await page.context().close();
    }
  });
});

describe('gaya pixel: every screen', { concurrency: 3 }, () => {
  const walk = async (opts, wrong, all) => {
    const page = await device(null, { viewport: { width: 360, height: 780 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true, ...opts });
    await seed(page, pixel);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.look), 'pixel');
    // The page has a pattern of a few dots: without it, what stands on the page is measured too.
    const plain = () => page.addStyleTag({ content: '[data-look] body { background-image: none; }' });
    await plain(); page.on('load', () => plain().catch(() => {}));
    const found = []; let n = 0;
    const look = async (name) => { n++; found.push(...(await page.evaluate(wrong)).map((x) => `${name}: ${x}`)); };
    if (all) await tour(page, look); else await chapters(page, async (h, name, ready) => { await visit(page, h); await page.waitForSelector(ready); await look(name); }, look);
    assert.deepEqual([...new Set(found)], [], `${n} screens`);
    assert.ok(n > 40, `screens seen: ${n}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };
  for (const all of [true, false]) {
    const what = all ? 'the app' : 'the lessons';
    test(`contrast in the light theme, ${what}`, () => walk({ colorScheme: 'light' }, faint, all));
    test(`contrast in the dark theme, ${what}`, () => walk({ colorScheme: 'dark' }, faint, all));
    test(`nothing sticks out on a phone 320 px wide, ${what}`, () => walk({ viewport: { width: 320, height: 640 } }, outside, all));
  }
});
