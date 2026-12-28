// Browser tests of Beranda: the chapter to go on with, two numbers, the week, the sets used last, and Hong Hong's greeting.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { reviewQueue } from '../web/lib/srs.js';
import { addDays, daysFrom, dayOf, mondayOf } from '../web/lib/days.js';
import { URL, device, lastSaid, noOverflow, seed, shot, state, stubSpeech, studied, textIs, visit } from './helpers.js';

const phone = { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true };
const texts = (page, sel) => page.locator(sel).evaluateAll((els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
const home = async (page) => { await visit(page, '#'); await page.waitForSelector('#pathcard:not([data-wait])'); };
/** `studied`, with 12 answers today. */
const learner = (S) => { studied(S); S.log[dayOf()] = [12, 5]; };

describe('beranda', { concurrency: 3 }, () => {
  test('what to go on with is one tap away: the chapter, what is due, the week, the last sets', async () => {
    const page = await device(null, phone);
    await seed(page, learner);
    await textIs(page, '#pathcard', /^HSK 1 · Bab 3 dari 15\s+Semua bab\s+Asal dan teman\s[^]*Lanjut: Tata bahasa · Teks 2$/);
    assert.deepEqual(await page.locator('.steps li').evaluateAll((els) => els.map((e) => `${e.className} ${e.innerText.replace(/\s+/g, ' ').trim()}`.trim())),
      ['ok Teks 1 selesai', 'now 2 Teks 2', '3 Teks 3', 'Kalimat', 'Tes']);
    assert.deepEqual(await page.locator('#pathcard a').evaluateAll((els) => els.map((e) => e.getAttribute('href'))),
      ['#bab/1', ...['kata-1', 'tata-2', 'kata-3', 'kalimat', 'tes', 'tata-2'].map((k) => `#langkah/hsk1-43-${k}`)]);
    // The two numbers are those of the pages they lead to.
    const S = await state(page); const cards = S.decks.flatMap((d) => d.cards);
    const due = reviewQueue(cards, { newLimit: 0 }).length;
    assert.deepEqual(await texts(page, '.fact'), [`${due} +${S.set.newLimit} baru perlu diulas`, `${cards.filter((c) => c.miss >= 2).length} sering salah`]);
    // The days in a row; today's ring closes with the daily goal.
    assert.match(await page.locator('.daycard p').innerText(), /^25\s+hari beruntun$/);
    assert.equal(await page.locator('.goal').innerText(), 'Target harian: 12 dari 20');
    const week = daysFrom(mondayOf(dayOf()), 7, S.streak, S.log);
    assert.deepEqual(await page.locator('.days li').evaluateAll((els) => els.map((e) => `${e.innerText.trim()} ${e.className.trim()}`.trim())), week.map((d) => `${d.name} ${d.now ? 'now' : d.learned ? 'ok' : ''}`.trim()));
    assert.equal(await page.locator('.days .now .fill').getAttribute('stroke-dasharray'), '41.5 69.1');
    // Three sets, those with most to review first as none was opened yet, and the way to all of them.
    const counts = (await texts(page, '.setbox .due')).map((t) => parseInt(t, 10));
    assert.equal(counts.length, 3); assert.deepEqual(counts, [...counts].sort((x, y) => y - x));
    assert.match((await texts(page, '.setbox .tile')).join('\n'), /HSK 1 Orang & Keluarga \d+ perlu diulas/);
    assert.equal(await page.locator('h2 a').innerText(), 'Semua (9)');
    // One loud button, nothing too small for a finger, and no name of the app: Hong Hong stands there.
    assert.equal(await page.locator('#app .btn.primary').count(), 1);
    assert.deepEqual(await page.locator('#app a, #app button').evaluateAll((els) => els.filter((e) => e.offsetWidth < 44 || e.offsetHeight < 44).map((e) => e.innerText || e.className)), []);
    assert.doesNotMatch(await page.locator('#app').innerText(), /xiaoka/i);
    assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), 'Beranda');
    await noOverflow(page); await shot(page, 'beranda-360');

    // A set that is opened stands first from then on.
    const last = S.decks.find((d) => d.src === 'cy-01');
    await visit(page, `#deck/${last.id}`); await home(page);
    assert.equal(await page.locator('.setbox .tile').first().getAttribute('href'), `#deck/${last.id}`);
    // One review later the number is one lower, and today's goal one closer.
    await page.locator('.fact').first().click(); await page.locator('#show').click(); await page.locator('[data-r="2"]').click();
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).log[k][0] === 13, dayOf());
    await home(page);
    assert.match((await texts(page, '.fact'))[0], new RegExp(`^${due - 1} `));
    assert.equal(await page.locator('.goal').innerText(), 'Target harian: 13 dari 20');
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('today is ticked off when the goal is reached, at once and for the rest of the day', async () => {
    const page = await device(null, phone);
    await stubSpeech(page);
    await seed(page, (S) => { S.set.goal = 1; });
    assert.equal(await page.locator('.goal').innerText(), 'Target harian: 0 dari 1');
    assert.equal(await page.locator('.days .ok').count(), 0);
    const known = await page.locator('.setbox .tile').first().getAttribute('href');
    await visit(page, known.replace('deck', 'flash')); await page.waitForSelector('.card');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((k) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).log?.[k]?.[0], dayOf());
    await home(page);
    assert.equal(await page.locator('.goal').innerText(), 'Target harian tercapai');
    assert.match(await page.locator('.daycard p').innerText(), /^1\s+hari beruntun$/);
    assert.equal(await page.locator('.days .now').getAttribute('class'), 'ok now new', 'the tick comes in');
    assert.match(await page.locator('.hello').innerText(), /太棒了！\s+Hebat sekali!/);
    await visit(page, '#stats'); await home(page);
    assert.equal(await page.locator('.days .now').getAttribute('class'), 'ok now', 'only once');
    // Without a goal any answer will do, and nothing is said about one. A day without an answer ends the row.
    await seed(page, (S) => { S.set.goal = 0; });
    assert.equal(await page.locator('.goal').count(), 0); assert.equal(await page.locator('.days .now.ok').count(), 1);
    await seed(page, (S) => { S.log = {}; S.streak = { last: addDays(dayOf(), -2), n: 9, best: 9 }; });
    assert.match(await page.locator('.daycard p').innerText(), /^0\s+hari beruntun$/);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('without Hong Hong, without sets, without the lessons: Beranda still leads somewhere', async () => {
    const page = await device(null, phone);
    // Someone new: the first chapter, new words instead of reviews, nothing missed yet.
    await textIs(page, '#pathcard', /HSK 1 · Bab 1 dari 15[^]*Mulai: Kata baru · Teks 1$/);
    assert.deepEqual(await texts(page, '.fact'), ['15 kata baru', '0 dikuasai']);
    assert.equal(await page.locator('h2 a').count(), 0, 'all sets are here already');
    // The greeting is there without Hong Hong too, and is said at a tap.
    await seed(page, (S) => { S.set.maskot = false; });
    await stubSpeech(page);
    assert.equal(await page.locator('#app .hong').count(), 0);
    const hello = (await page.locator('.hello b').innerText()).trim();
    await page.locator('.hello').click();
    assert.equal(`${await lastSaid(page)}！`, hello);
    await seed(page, (S) => { S.decks = []; });
    assert.equal(await page.locator('.fact').count(), 0);
    assert.equal(await page.locator('#app .btn.primary').count(), 1, 'the chapter; the library is the quieter button');
    await page.locator('.empty a[href="#library"]').click(); await page.waitForSelector('details[data-group]');
    // The lessons cannot be had: the card says no chapter, and leads to the list, which says why.
    await page.route('**/lessons-*.json', (r) => r.abort());
    await seed(page, () => {});
    await page.waitForSelector('#pathcard[data-wait]:not([aria-busy])');
    assert.match(await page.locator('#pathcard').innerText(), /^HSK 1\s+Semua bab\s+Belajar per bab\s[^]*Buka bab$/);
    await page.locator('#pathcard .btn').click();
    await page.waitForFunction(() => location.hash === '#bab/1');
    await page.unroute('**/lessons-*.json');
    await seed(page, () => {});
    await textIs(page, '#pathcard', /Bab 1 dari 15/);
    await noOverflow(page);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('the place of the chapter is kept while its lessons are on the way', async () => {
    const page = await device(null, phone);
    await seed(page, learner);
    await page.waitForSelector('#pathcard:not([data-wait])');
    const place = () => page.evaluate(() => ['#pathcard', '.duo', '.daycard'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)));
    const full = await place();
    let free; const hold = new Promise((ok) => { free = ok; });
    await page.route('**/lessons-1.json', async (r) => { await hold; await r.continue(); });
    await seed(page, () => {});
    assert.equal(await page.locator('#pathcard').getAttribute('aria-busy'), 'true');
    assert.equal(await page.locator('#pathcard .btn').isVisible(), false, 'no button to a chapter that is not known yet');
    assert.deepEqual(await place(), full, 'nothing below it moves when they arrive');
    free();
    await page.waitForSelector('#pathcard:not([data-wait])');
    assert.deepEqual(await place(), full);
    assert.equal(page.url(), URL);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });
});
