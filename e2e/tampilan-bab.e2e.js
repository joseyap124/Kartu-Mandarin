// Browser tests: every screen of the tab Belajar can be read and fits. The maps, the sheets, and each kind of screen of a
// lesson, asked and answered: contrast (WCAG AA) in light and dark, and nothing past the edge on a narrow phone.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { device, fakeEar, seed, studied, visit } from './helpers.js';
import { answer, chapter, look as screen, read, writing } from './lesson.js';
import { faint, outside } from './looks.js';

const WRITING = read('writing.json');
/** The map and the lessons, answered now right and now wrong until each kind of screen has been seen: its first one, and its answer. */
async function chapters(page, at, look) {
  await fakeEar(page);
  await page.evaluate(() => { window.__said = []; document.addEventListener('kartu:say', (e) => window.__said.push(e.detail.h)); });
  const kinds = new Set();
  /** Plays a lesson. `see` are the kinds to look at again although they were seen in another lesson. */
  const go = async (id, name, see = []) => {
    const x = chapter(id); let k = 0;
    see.forEach((kind) => kinds.delete(kind));
    await at(`#langkah/${id}-${name}`, `${id} ${name}`, '#stage[data-key]');
    for (let s = await screen(page); s.kind !== 'akhir'; s = await screen(page)) {
      const fresh = !kinds.has(s.kind); kinds.add(s.kind);
      if (fresh) await look(s.kind);
      await answer(page, x, k++ % 3 !== 1, fresh ? () => look(`${s.kind}, dijawab`) : undefined);
    }
    await look(`${id} ${name}, selesai`);
  };
  await at('#bab/1', 'peta HSK 1', '.stop.passed'); await at('#bab/hsk1-43', 'lembar bab', '#sheet[open] .lstep');
  await at('#bab/2', 'peta HSK 2', '.stop.now'); await page.locator('#levels').click(); await page.waitForSelector('#sheet[open] .lstep'); await look('pilih tingkat');
  await go('hsk1-46', 'teks-2'); await go('hsk1-43', 'kalimat'); await go('hsk1-43', 'tes', ['arti', 'suara', 'hanzi', 'isi']);
  await at('#bab/hsk4-31', 'lembar bab, empat teks', '#sheet[open] .lstep');
  await go('hsk5-14', 'teks-1', ['simak']);
  for (const lv of [3, 4, 5, 6]) await at(`#bab/${lv}`, `peta HSK ${lv}`, '.map .stop');
  // The lessons about pinyin and hanzi: those that together have every kind of screen.
  for (const [id, list] of Object.entries(WRITING)) for (const [key, name] of [['py', 'pinyin'], ['hz', 'hanzi']]) {
    if (!list[key]?.q.some((q) => !kinds.has(`${key} ${q.t}`))) continue;
    await at(`#langkah/${id}-${name}`, `${id} ${name}`, '#stage[data-key]');
    for (const q of list[key].q) {
      const kind = `${key} ${q.t}`; const fresh = !kinds.has(kind); kinds.add(kind);
      if (fresh) await look(kind);
      await writing(page, q);
      if (fresh && await page.locator('#fb .feedback').count()) await look(`${kind}, dijawab`);
      await page.locator('#cont').click();
    }
    await page.waitForSelector('.finish');
  }
}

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
