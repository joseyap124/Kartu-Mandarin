// Browser tests: the tab Belajar. The map of a level, the sheet of a chapter, and the way from one lesson to the next.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KEY, device, fakeDrive, fakeEar, landed, noOverflow, open, question, seed, shot, state, still, stubSpeech, sync, textIs, visit as go } from './helpers.js';
import { answer, begun, cardsIn, chapter, LESSONS, LEVELS, look, of, play } from './lesson.js';

const HSK1 = LESSONS.filter((c) => c.lv === 1);
const primary = (page) => page.locator('#app .btn.primary');
/** The map, drawn. */
const map = async (page, hash) => { await go(page, hash); await page.waitForSelector('.map .stop'); };
const sheet = async (page, id) => { await map(page, `#bab/${id}`); await page.waitForSelector('#sheet[open] .lstep'); };
/** The lessons in the sheet: title, stars or v when finished, and < for the one to go on with. */
const rows = (page) => page.locator('#sheet .lstep').evaluateAll((l) => l.map((e) => `${e.querySelector('b').textContent}${e.querySelector('.stars3') ? ` *${e.querySelectorAll('.stars3 .on').length}` : e.querySelector('.vh') ? ' v' : ''}${e.classList.contains('now') ? ' <' : ''}`));
const at = (page) => page.evaluate(() => location.hash);

// Each test has its own page and storage, so three of them run at the same time.
describe('bab', { concurrency: 3 }, () => {
  test('the map: tabs, sheets and levels go back the way they came, and a finished lesson closes its ring', async () => {
    const { page, errors } = await open();
    await stubSpeech(page);
    assert.deepEqual(await page.locator('#tabbar a').allInnerTexts(), ['Beranda', 'Set saya', 'Belajar', 'Bacaan', 'Latihan']);
    await page.locator('#tabbar a[href="#bab"]').click();
    await page.waitForSelector('.map .stop');
    await landed(page);
    // Back closes the sheet, and leaves the map where it was.
    await page.locator('.map .stop').nth(1).click();
    await page.waitForSelector('#sheet[open]');
    await page.goBack();
    await page.waitForFunction(() => !document.querySelector('#sheet'));
    assert.match(await at(page), /^#bab(\/1)?$/);
    await page.locator('.map .stop').nth(1).click();
    await page.waitForSelector('#sheet[open]');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#sheet'));
    await page.locator('.map .stop').nth(1).click();
    await page.waitForSelector('#sheet[open]');
    await page.mouse.click(200, 12); // beside the sheet
    await page.waitForFunction(() => !document.querySelector('#sheet'));
    assert.match(await at(page), /^#bab(\/1)?$/);
    // The levels, and the one looked at last opens again.
    await page.locator('#levels').click();
    await page.waitForSelector('#sheet[open]');
    assert.deepEqual(await page.locator('#sheet .lstep b').allInnerTexts(), LEVELS.map((lv) => `HSK ${lv}`));
    assert.match(await page.locator('#sheet [aria-current="page"]').innerText(), /HSK 1/);
    await page.locator('#sheet .lstep').nth(1).click();
    await page.waitForFunction(() => document.querySelector('.map')?.dataset.lv === '2' && !document.querySelector('#sheet'));
    await landed(page);
    assert.equal(await page.locator('.map .stop').count(), 15);
    await noOverflow(page);
    await go(page, '#'); await textIs(page, '#pathcard', /HSK 2 · Bab 1 dari 15/);
    await page.locator('#tabbar a[href="#bab"]').click();
    await page.waitForFunction(() => document.querySelector('.map')?.dataset.lv === '2');
    // Every level has its own scenery, and opens at the chapter to go on with.
    const views = new Set();
    for (const lv of LEVELS) {
      await seed(page, (S) => { const all = LESSONS.filter((c) => c.lv === lv); S.path = Object.fromEntries(all.slice(0, 8).map((c) => [c.id, { t: 90, d: 5, at: 5 }])); });
      await map(page, `#bab/${lv}`);
      views.add(await page.evaluate(() => document.querySelector('.map svg').innerHTML.length));
      assert.ok(await page.locator('.stop.now').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), `HSK ${lv}: the chapter to go on with is on the screen`);
      assert.equal(await page.locator('.stop.passed').count(), 8);
      await noOverflow(page);
    }
    assert.equal(views.size, LEVELS.length);
    // A level is a year: spring at its first chapter, winter at its last one, and never more than two seasons at a time.
    const seasons = () => page.evaluate(() => [...document.querySelectorAll('.season')].filter((e) => !e.hidden && Number(e.style.opacity || 1) > 0).map((e) => e.classList[1]));
    const scrolled = (part) => page.evaluate((f) => new Promise((ok) => { scrollTo(0, f * (document.documentElement.scrollHeight - innerHeight)); requestAnimationFrame(() => requestAnimationFrame(ok)); }), part);
    await seed(page, (S) => { S.path = {}; });
    await map(page, '#bab/2');
    const year = [];
    for (let i = 0; i <= 20; i++) { await scrolled(i / 20); const now = await seasons(); assert.ok(now.length === 1 || now.length === 2, now.join()); if (year.join() !== [...new Set([...year, ...now])].join()) year.push(...now.filter((x) => !year.includes(x))); }
    assert.deepEqual(year, ['semi', 'panas', 'gugur', 'dingin']);
    assert.deepEqual([await seasons(), await page.locator('.goon').getAttribute('class')], [['dingin'], 'goon dingin']);
    // The map opens in the season of the chapter to go on with: spring is not seen first.
    await seed(page, (S) => { S.path = Object.fromEntries(LESSONS.filter((c) => c.lv === 5).slice(0, 40).map((c) => [c.id, { t: 90, d: 5, at: 5 }])); });
    await go(page, '#read/1');
    const first = await page.evaluate(() => new Promise((ok) => { const look = () => { const e = document.querySelector('.map .season'); if (e) ok(e.classList[1]); else requestAnimationFrame(look); }; location.hash = '#bab/5'; look(); }));
    assert.equal(first, 'dingin');
    // A chapter begun in a level makes that level the one to go on with; one answer is enough.
    await seed(page, (S) => { S.path = {}; });
    await stubSpeech(page);
    const x = chapter('hsk3-32');
    await go(page, '#langkah/hsk3-32-teks-1');
    await play(page, x, { until: (s) => ['arti', 'suara', 'gambar'].includes(s.kind) });
    await go(page, '#'); await textIs(page, '#pathcard', /HSK 1 · Bab 1 dari 15|HSK 3 · Bab 1 dari 18/);
    await go(page, '#langkah/hsk3-32-teks-1');
    await play(page, x, { until: (s) => ['arti', 'suara', 'gambar'].includes(s.kind) });
    await page.locator('#stage .opt').first().click();
    await go(page, '#'); await page.locator('#dlg-yes').click();
    await textIs(page, '#pathcard', /HSK 3 · Bab 2 dari 18[^]*Mulai: /);
    // A chapter, a step or a story of an earlier version, bookmarked or left open: the map, not an error.
    for (const [old, now] of [['#langkah/hsk1-23-kata', '#bab/1'], ['#bab/hsk2-05', '#bab/2'], ['#susun/b1-21', '#latihan/1'], ['#langkah/hsk1-44-kata-2', '#langkah/hsk1-44-teks-2'], ['#langkah/hsk5-02-cerita', '#bab/hsk5-02'],
      ['#langkah/hsk4-31-teks-9', '#bab/hsk4-31'], ['#langkah/hsk4-31-pinyin', '#bab/hsk4-31'], ['#bab/hsk1-99', '#bab/1'], ['#flash/bab-hsk1-99', '#bab/1'], ['#langkah/x', '#bab/3']]) {
      await go(page, '#'); await page.waitForSelector('.daycard');
      await go(page, old);
      await page.waitForFunction((h) => location.hash === h || (h.startsWith('#bab/') && location.hash.startsWith('#bab/') && h.length < 7), now, { timeout: 5000 }).catch(async () => assert.equal(await at(page), now, old));
    }
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a sheet goes with the finger: pulled down it closes, a short pull lets it come back, and its lessons scroll first', async () => {
    const page = await device(null, { viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
    await go(page, '#mine'); await page.locator('#tabbar a[href="#bab"]').click(); await page.waitForSelector('.map .stop'); await landed(page);
    const cdp = await page.context().newCDPSession(page);
    let clock = Date.now() / 1000; // each touch says when it was, so a fast finger is fast on a slow machine too
    const touch = (type, y, ms = 8) => { clock += ms / 1000; return cdp.send('Input.dispatchTouchEvent', { type, timestamp: clock, touchPoints: y === undefined ? [] : [{ x: 210, y }] }); };
    const drag = async (ys, { rest = 8, end = 'touchEnd' } = {}) => {
      clock = Math.max(clock, Date.now() / 1000);
      await touch('touchStart', ys[0]);
      for (const y of ys.slice(1)) { await touch('touchMove', y); await page.waitForTimeout(8); }
      const mid = await where();
      await touch(end, undefined, rest);
      return mid;
    };
    const where = () => page.evaluate(() => { const d = document.querySelector('#sheet'); return { y: Math.round(new DOMMatrix(getComputedStyle(d).transform).m42), dark: Number(getComputedStyle(d, '::backdrop').opacity), top: d.scrollTop, map: scrollY }; });
    const line = (a, b) => Array.from({ length: 11 }, (_, k) => a + ((b - a) * k) / 10);
    const opened = async (n = 1) => { await page.locator('.map .stop').nth(n).click(); await page.waitForSelector('#sheet[open] .lstep'); await page.waitForTimeout(400); };
    const back = async (why) => { await page.waitForTimeout(420); assert.deepEqual(await where(), { y: 0, dark: 1, top: 0, map: 0 }, why); };
    const shut = async () => { await page.waitForFunction(() => !document.querySelector('#sheet'), null, { timeout: 2000 }); assert.match(await at(page), /^#bab(\/1)?$/); };
    await opened();
    const mid = await drag(line(300, 420), { rest: 200 });
    assert.ok(mid.y > 95 && mid.y <= 120, `the sheet is where the finger is: ${mid.y}`);
    assert.ok(mid.dark > 0.8 && mid.dark < 0.95, `and the map gets lighter with it: ${mid.dark}`);
    await back('a short pull');
    await drag(line(520, 620), { rest: 200 }); await back('a short pull on a lesson'); assert.equal(await at(page), '#bab/hsk1-42', 'does not open it');
    await drag([...line(300, 640), 600, 550, 500]); await back('thrown up again');
    await drag(line(300, 700), { end: 'touchCancel' }); await back('the phone took the finger for something else');
    await drag(line(90, 20)); await back('what lies behind the sheet stays where it is');
    await drag(line(520, 840), { rest: 200 }); await shut(); // from a lesson, which is not opened by that
    await opened(); await drag([300, 330, 365, 400]); await shut(); // short, but fast
    await opened(); // caught on its way back up
    await drag(line(300, 480), { rest: 200 }); await page.waitForTimeout(60); await drag(line(500, 800), { rest: 200 }); await shut();
    // The way back is as it was: none of the closed sheets is on it.
    await page.goBack(); await page.waitForFunction(() => location.hash === '#mine');
    await page.goForward(); await page.waitForSelector('.map .stop'); await landed(page);
    // Two quick taps on ✕ close the sheet, and nothing more.
    await opened();
    await page.evaluate(() => { const x = document.querySelector('#sheet .shut'); x.click(); setTimeout(() => x.click(), 90); });
    await page.waitForTimeout(500); await shut();
    // The levels, and a sheet opened by its address.
    await page.locator('#levels').click(); await page.waitForSelector('#sheet[open]'); await page.waitForTimeout(400);
    await drag(line(480, 760), { rest: 200 }); await shut();
    await page.setViewportSize({ width: 420, height: 560 });
    await go(page, '#bab/hsk1-41'); await page.waitForSelector('#sheet[open] .lstep'); await page.waitForTimeout(300);
    await page.evaluate(() => { document.querySelector('#sheet').scrollTop = 120; }); await page.waitForTimeout(250);
    const scrolled = await drag(line(150, 230), { rest: 200 }); assert.ok(scrolled.y === 0 && scrolled.top < 120 && scrolled.top > 0, `its lessons scroll: ${JSON.stringify(scrolled)}`);
    await page.evaluate(() => { document.querySelector('#sheet').scrollTop = 0; }); await page.waitForTimeout(250);
    await drag(line(150, 400), { rest: 200 }); await shut();
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('the test of a chapter: leaving asks once something was answered, and below 80% the chapter stays open', async () => {
    const x = chapter('hsk1-41');
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page);
    const toTest = async () => { await sheet(page, 'hsk1-41'); await page.locator('#sheet .lstep', { hasText: 'Tes bab' }).click(); await begun(page); };
    await toTest();
    await page.locator('header.top a.icon').click(); // nothing answered yet
    await page.waitForSelector('.map .stop');
    await toTest();
    await answer(page, x, false);
    const before = await look(page);
    await page.locator('header.top a.icon').click();
    await page.waitForFunction(() => document.getElementById('dlg').open);
    await page.locator('#dlg button', { hasText: 'Batal' }).click();
    assert.deepEqual((await look(page)).opts, before.opts, 'still the same question');
    const seen = await play(page, x, { wrong: () => true });
    await textIs(page, '.finish', /Belum lulus\s+Nilai 0%/);
    assert.equal(await page.locator('.seal').count(), 0);
    assert.equal(await page.locator('.finish .hong').getAttribute('data-s'), 'pikir');
    assert.match(await page.locator('.sec h2').innerText(), new RegExp(`Perlu diulang \\(${seen.length + 1}\\)`));
    let S = await state(page);
    assert.ok(!S.path['hsk1-41'].d);
    await page.locator('#go').click(); // Coba lagi
    await play(page, x);
    await textIs(page, '.finish', /Bab 1 selesai!/);
    S = await state(page);
    assert.equal(S.path['hsk1-41'].t, 100);
    // The chapter is finished, its other lessons can still be done.
    await sheet(page, 'hsk1-41');
    assert.match(await page.locator('#sheet .lstep').last().innerText(), /Nilai terbaik 100%/);
    assert.equal(await page.locator('.stop.passed').count(), 1);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a chapter of four texts: only its own words, every speaker with a voice, and Beranda leads on', async () => {
    const x = chapter('hsk4-31');
    const { page, errors } = await open(); await still(page);
    await page.route('**/voice.json', (r) => r.fulfill({ json: {} })); // without recordings: the device voice, one higher than the other
    await stubSpeech(page); await fakeEar(page);
    await sheet(page, 'hsk4-31');
    assert.deepEqual(await rows(page), [`${x.story.tx[0].ti} <`, ...x.story.tx.slice(1).map((t) => t.ti), 'Hanzi', 'Susun dan ucapkan', 'Tes bab']);
    assert.match(await page.locator('#sheet .lstep').first().innerText(), new RegExp(`${x.ch.tx[0].w} kata · pola`));
    await noOverflow(page);
    await shot(page, 'belajar-empat-teks');
    await page.locator('#sheet .lstep').first().click();
    await begun(page);
    await page.evaluate(() => { window.__voices = []; const one = window.speechSynthesis.speak; window.speechSynthesis.speak = (u) => { window.__voices.push([u.text, u.pitch]); return one.call(window.speechSynthesis, u); }; });
    let seen = await play(page, x, { until: (s) => s.kind === 'dengar' });
    assert.match(await page.locator('.l-title').innerText(), new RegExp(`Bab 1 · Dialog 1\\s+${x.story.tx[0].ti}[^]*${x.story.tx[0].s.slice(0, 10)}`), 'where and when it takes place');
    seen = [...seen, ...await play(page, x)];
    const words = of(seen, 'kartu').map((s) => s.cards);
    assert.equal(words.length, x.ch.tx[0].w, 'only the words of this text');
    assert.ok(words.every((h) => x.story.ps.slice(0, x.story.tx[0].p).flat().map((l) => l[0]).join('').includes(h)));
    assert.equal(of(seen, 'tata').length, 1, 'the one pattern of this text');
    const voices = new Map(await page.evaluate(() => window.__voices));
    const [ani, miko] = ['安妮', '美子'].map((hz) => x.lines.slice(1, x.ch.c[0]).filter((l) => l.who.hz === hz).map((l) => voices.get(l.zh)).filter((v) => v !== undefined));
    assert.ok(ani.length && miko.length && new Set(ani).size === 1 && new Set(miko).size === 1 && ani[0] !== miko[0], `Ani ${ani} · Miko ${miko}`);
    let S = await state(page);
    assert.deepEqual([S.path['hsk4-31'].ca, S.path['hsk4-31'].ra, S.reads[x.story.id]], [1, 2, undefined], 'one text is not yet the whole story');
    await go(page, '#');
    await textIs(page, '#pathcard', /Lanjut: Dialog 2 · Kosakata$/);
    assert.deepEqual([await page.locator('.steps li').count(), await page.locator('.steps .ok').count()], [7, 1]);
    await shot(page, 'beranda-teks');
    // The other scenes and texts, each left when its pattern comes: what is finished counts.
    for (const k of [2, 3, 4]) {
      await go(page, `#langkah/hsk4-31-teks-${k}`);
      seen = await play(page, x, { until: (s) => s.kind === 'tata' });
      assert.deepEqual([of(seen, 'dengar').length, of(seen, 'adegan-soal', 'paham').length], [1, x.ch.cq[k - 1].length - 1]);
      await go(page, '#bab/hsk4-31');
      if (await question(page)) await page.locator('#dlg-yes').click();
      await page.waitForSelector('#sheet[open]');
    }
    S = await state(page);
    assert.deepEqual([S.reads[x.story.id].score, S.reads[x.story.id].n], [8, 8], 'all four read: the story counts as read');
    // In Bacaan each text has its heading, and in Simak cerita the speaker stands above the sentence.
    await go(page, `#readp/${x.story.id}`); await page.waitForSelector('.rtext');
    assert.equal(await page.locator('.tno').count(), 4);
    assert.ok(await page.locator('.by').count() >= 10);
    await go(page, `#dengarp/${x.story.id}`); await page.waitForSelector('.lrow');
    assert.equal(await page.locator('.thead').count(), 4);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('two patterns in one text, and the Tata bahasa menu in the order of the chapters with a way back to them', async () => {
    const x = chapter('hsk1-44'); const [, first, second] = x.ch.g;
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page);
    await sheet(page, 'hsk1-44');
    await textIs(page, '#sheet .lstep.now, #sheet', new RegExp(`${first.w} dan ${second.w}`.replace(/[?？]/g, '.')));
    await go(page, '#langkah/hsk1-44-teks-2');
    const seen = await play(page, x);
    assert.deepEqual([of(seen, 'tata').length, of(seen, 'isi').length >= first.x.length + second.x.length, of(seen, 'rangkai').length >= 2], [2, true, true]);
    const S = await state(page);
    assert.ok(S.path['hsk1-44'].gb && S.grams[first.p] && S.grams[second.p], 'both are noted');
    // The menu: the points of the first chapter first, those of no chapter under their own heading, and each leads to its chapters.
    await go(page, '#tb/1'); await page.waitForSelector('#glist .rcard');
    const labels = await page.locator('#glist .rcard .meta').allInnerTexts();
    const numbers = labels.map((t) => Number(t.match(/^Bab (\d+)/)[1]));
    assert.ok(numbers[0] === 1 && numbers.every((n, k) => !k || n >= numbers[k - 1]), numbers.join(' '));
    await textIs(page, '#glist h2.sub', /Di luar bab/);
    assert.equal(await page.locator('#glist h2.sub + .rlist .meta').count(), 0);
    await go(page, `#tbp/${second.p}`);
    await page.locator('.tools.more .chip', { hasText: /^\s*Bab 4$/ }).click();
    await textIs(page, '#sheet h2', /Keluarga dan umur/);
    assert.equal(await at(page), '#bab/hsk1-44');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the words of a chapter come from several sets: those missing are added, and its other exercises have just these words', async () => {
    const { page, errors } = await open();
    await stubSpeech(page);
    const x = chapter('hsk1-44'); const { ch, cards } = x;
    const sets = Object.keys(ch.k);
    assert.ok(sets.length > 1);
    // Sentences with these words, and the lessons about pinyin, need no set.
    await go(page, '#langkah/hsk1-44-kalimat');
    await page.waitForSelector('#app .bank');
    await go(page, '#langkah/hsk1-44-pinyin'); await begun(page);
    assert.equal((await state(page)).decks.some((d) => /^hsk/.test(d.src)), false);
    await go(page, '#langkah/hsk1-44-teks-1');
    await begun(page);
    // The sets of the chapter first, so that the lesson opens at once, and those of the rest of the level behind it.
    const whole = () => page.waitForFunction((key) => JSON.parse(localStorage.getItem(key)).decks.filter((d) => /^hsk1-/.test(d.src)).length === 19, KEY);
    await whole();
    let S = await state(page);
    assert.deepEqual(S.decks.filter((d) => /^hsk1-/.test(d.src)).map((d) => d.src), JSON.parse(readFileSync(new URL('../web/decks/index.json', import.meta.url))).decks.map((d) => d.id).filter((d) => /^hsk1-/.test(d)));
    const id = S.decks.find((d) => d.src === sets[0]).id;
    // A set that was deleted comes back alone, and the lessons wait for it: what is left of the words does not count as all.
    await seed(page, (s) => { s.decks = s.decks.filter((d) => d.src !== sets[1]); for (const c of cardsIn(s, ch)) c.lv = 1; });
    await sheet(page, 'hsk1-44');
    assert.equal((await rows(page)).filter((r) => /[*v]\d?$/.test(r)).length, 0);
    await stubSpeech(page);
    await go(page, '#langkah/hsk1-44-teks-1');
    await begun(page);
    await whole();
    S = await state(page);
    assert.deepEqual([cardsIn(S, ch).length, S.decks.filter((d) => /^hsk1-/.test(d.src)).length], [ch.w, 19]);
    await go(page, `#deck/${id}`);
    await page.locator('a.pathrow[href="#bab/1"]').click();
    await page.waitForSelector('.map .stop');
    await sheet(page, 'hsk1-44');
    await page.locator('#sheet .more .chip', { hasText: 'Kartu' }).click();
    await page.waitForSelector('.card');
    assert.match(await page.locator('header.top h1').innerText(), /^Kartu · HSK 1 · Bab 4\s+Keluarga dan umur$/i);
    assert.equal(await page.locator('header.top a.icon').first().getAttribute('href'), '#bab/hsk1-44');
    // Opened anew there, before the lessons are loaded, it is the same.
    await page.reload(); await page.waitForSelector('.card');
    assert.match(await page.locator('#app').innerText(), new RegExp(`1 / ${ch.w}\\b`));
    await page.locator('header.top a.icon').first().click();
    await page.waitForSelector('#sheet[open]');
    await go(page, '#match/bab-hsk1-44');
    await page.waitForSelector('.mtile, .match, #app button');
    assert.ok(cards.some((c) => c.h === '爸爸'));
    await go(page, '#deck/bab-hsk1-44');
    await page.waitForSelector('#sheet[open]');
    await go(page, `#deck/${id}`);
    await page.locator('.modes a', { hasText: 'Kartu' }).click();
    await page.waitForSelector('.card');
    assert.equal(await page.locator('header.top a.icon').first().getAttribute('href'), `#deck/${id}`);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the chapter to go on with: on the home page, on another device after syncing, and gone after the last one', async () => {
    const drive = fakeDrive();
    const [a, b] = await Promise.all([device(drive), device(drive)]);
    const old = Date.now() - 5000;
    // The words, the story and the pattern of the first text were finished with an older version, where Pinyin came first and was left out: it comes now.
    await seed(a, (S) => { S.path = { 'hsk1-47': { va: 1, ca: 1, ga: 1, at: old } }; });
    await textIs(a, '#pathcard', new RegExp(`Bab 7 dari 15[^]*Jam dan jadwal[^]*Lanjut: Pinyin$`));
    assert.deepEqual(await a.locator('.steps li').evaluateAll((els) => els.map((e) => `${e.className} ${e.innerText.trim()}`.trim())), ['ok', 'now', '2', '3', '', '', '']);
    assert.equal(await primary(a).getAttribute('href'), '#langkah/hsk1-47-pinyin');
    await a.locator('#pathcard a[href="#bab/1"]').click();
    await a.waitForSelector('.stop.now');
    assert.ok(await a.locator('.stop.now').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'the map opens at that chapter');
    assert.equal(await sync(a), 'ok');
    assert.equal(await sync(b), 'ok');
    assert.deepEqual((await state(b)).path, { 'hsk1-47': { va: 1, ca: 1, ga: 1, at: old } });
    await go(b, '#');
    await textIs(b, '#pathcard', /Bab 7/);
    // All of HSK 1 is finished: HSK 2 is next. After the last level there is nothing to go on with.
    // Finished before 2.0.6, when HSK 1 had other chapters, it counts as well.
    const finish = (list) => seed(b, (S) => { for (const c of list) S.path[c.id] = { t: 90, d: old, at: old }; });
    await finish([...new Set(HSK1.flatMap((c) => Object.keys(c.k)))].map((id) => ({ id })));
    await textIs(b, '#pathcard', /HSK 2 · Bab 1 dari 15[^]*Mulai: /);
    await map(b, '#bab/1');
    assert.deepEqual([await b.locator('.stop.passed').count(), await b.locator('.goon').count()], [15, 0]);
    await finish(LESSONS);
    await textIs(b, '#pathcard', /^Belajar per bab\s+HSK 6 selesai\s+Semua bab$/);
    assert.equal(await primary(b).count(), 0);
    assert.deepEqual([...a.errors, ...b.errors], []);
    await Promise.all([a.context().close(), b.context().close()]);
  });
});
