// Browser tests: every screen of the tab Belajar can be read and fits. The maps, the sheets, and each kind of screen of a
// lesson, asked and answered: contrast (WCAG AA) in light and dark, and nothing past the edge on a narrow phone.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { device, seed, studied, visit } from './helpers.js';
import { faint, outside } from './looks.js';
import { chapters } from './tour.js';

describe('belajar: tampilan', { concurrency: 3 }, () => {
  const walk = async (opts, wrong) => {
    const page = await device(null, { viewport: { width: 360, height: 780 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true, ...opts });
    await seed(page, studied);
    const found = []; let n = 0;
    const at = async (h, name, ready) => { await visit(page, h); await page.waitForSelector(ready); await look(name); };
    const look = async (name) => { n++; found.push(...(await page.evaluate(wrong)).map((x) => `${name}: ${x}`)); };
    await chapters(page, at, look);
    assert.deepEqual([...new Set(found)], [], `${n} screens`);
    assert.ok(n > 90, `screens seen: ${n}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };
  test('contrast in the light theme', () => walk({ colorScheme: 'light' }, faint));
  test('contrast in the dark theme', () => walk({ colorScheme: 'dark' }, faint));
  test('nothing sticks out on a phone 320 px wide', () => walk({ viewport: { width: 320, height: 640 } }, outside));
});
