// Drives the real app in Chromium: every study mode, the editor, and backup/restore.
// SHOTS=dir saves screenshots there.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../scripts/serve.js';
import { syllables, baseOf, toneOf } from '../web/lib/pinyin.js';
import { toneTargets } from '../web/lib/drill.js';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 5199;
const URL = `http://localhost:${PORT}/`;
let server; let browser;
const shots = process.env.SHOTS;

before(async () => {
  server = serve(PORT);
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); server?.close(); });

async function open(width = 400) {
  const page = await browser.newPage({ viewport: { width, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.startsWith('https://raw.githubusercontent.com/')) errors.push(m.text()); });
  // Sets normally come from GitHub; tests use the copies inside the app.
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  return { page, errors };
}
/** A first run opens on the welcome screen; most tests start from the example sets instead. */
async function skipWelcome(page) {
  await page.waitForSelector('.tile, [data-script]');
  if (await page.locator('[data-script="simp"]').count()) await page.locator('[data-script="simp"]').click();
  if (await page.locator('#ob-skip').count()) await page.locator('#ob-skip').click();
  await page.waitForSelector('.tile');
}
/** Records each word said (recording or device voice) in window.__said, without real sound. */
const stubSpeech = (page) => page.evaluate(() => {
  window.__said = [];
  document.addEventListener('kartu:say', (e) => window.__said.push(e.detail.h));
  window.speechSynthesis.speak = (u) => { if (!window.__inSay) window.__said.push(u.text); u.onend?.(); };
  HTMLMediaElement.prototype.play = function play() { setTimeout(() => this.dispatchEvent(new Event('ended')), 0); return Promise.resolve(); };
});
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
const noOverflow = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'page scrolls sideways');
const deckId = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].id);
/** Waits until the text of the first element matching `sel` matches `re` (text can fill in after data loads). */
const textIs = (page, sel, re) => page.waitForFunction(([s, src, fl]) => new RegExp(src, fl).test(document.querySelector(s)?.innerText || ''), [sel, re.source, re.flags], { timeout: 5000 });
/** Waits until `sel` matches exactly `n` elements. */
const countIsN = (page, sel, n) => page.waitForFunction(([s, k]) => document.querySelectorAll(s).length === k, [sel, n], { timeout: 5000 });
/** The answer button whose text (without its 1–4 key hint) is exactly `text`. */
const exactOpt = async (page, text) => {
  const k = await page.locator('.opt').evaluateAll((els, t) => els.findIndex((e) => e.textContent.replace(/^\s*\d/, '').trim() === t), text);
  assert.ok(k >= 0, `no choice reads exactly ${text}`);
  return page.locator('.opt').nth(k);
};
/** Waits until the flashcard counter matches: a marked card first flies off (about half a second). */
const countIs = (page, re) => page.waitForFunction(([src, fl]) => new RegExp(src, fl).test(document.querySelector('.count')?.innerText || ''), [re.source, re.flags], { timeout: 3000 })
  .catch(async () => assert.match(await page.locator('.count').innerText(), re));
const card = (page, h) => page.evaluate((h) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.flatMap((d) => d.cards).find((c) => c.h === h), h);

test('onboarding: the optional placement test suggests a level, and choosing one yourself still works', async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await page.locator('[data-script="simp"]').click();
  assert.equal(await page.locator('[data-lv]').count(), 6, 'own choice stays');
  await page.locator('#ob-test').click();
  await page.waitForSelector('.pt-word .hz');
  assert.match(await page.locator('.pt-step').textContent(), /bagian 1 · soal 1 dari 8/);
  assert.equal(await page.locator('.opt').count(), 4);
  // Pinyin is an optional help on a word.
  assert.equal(await page.locator('.pt-py').count(), 0);
  await page.locator('#pt-py').click();
  await page.waitForSelector('.pt-py');
  // An answer is marked: the right meaning green.
  await page.locator('.opt').first().click();
  await page.waitForSelector('.opt.right');
  // Then a sentence to hear, and one to put in order.
  await page.waitForSelector('.pt-step:has-text("soal 2 dari 8")');
  assert.equal(await page.locator('#pt-play').count(), 1, 'listening');
  assert.equal(await page.locator('.pt-word').count(), 0, 'no hanzi while listening');
  await page.locator('#pt-idk').click();
  await page.waitForSelector('.pt-step:has-text("soal 3 dari 8")');
  const tiles = await page.locator('.bank .wtile').count();
  assert.ok(tiles >= 4 && tiles <= 8, `${tiles} tiles`);
  assert.ok(await page.locator('#pt-check').isDisabled());
  for (let k = 0; k < tiles; k++) await page.locator('.bank .wtile:not([disabled])').first().click();
  await page.locator('#pt-check').click();
  await page.waitForSelector('#build.ok, #build.bad');
  // Not knowing the next ones makes 5 of 8 out of reach: the test stops at HSK 1.
  for (let k = 0; k < 8; k++) {
    await page.waitForFunction(() => document.querySelector('#pt-go') || !document.querySelector('.opt[disabled], #pt-idk[disabled]'));
    if (await page.locator('#pt-go').count()) break;
    await page.locator('#pt-idk').click();
  }
  await page.waitForSelector('#pt-go');
  assert.match(await page.locator('.welcome').textContent(), /bantuan pinyin/);
  assert.match(await page.locator('h1').textContent(), /HSK 1/);
  assert.match(await page.locator('.welcome').textContent(), /perkiraan/);
  assert.match(await page.locator('.pt-sum').textContent(), /Arti kata.*Mendengar.*Susun kalimat/);
  await page.locator('#pt-own').click();
  await page.waitForSelector('[data-lv]');
  await page.locator('#ob-test').click();
  await page.waitForSelector('#pt-stop');
  await page.locator('#pt-stop').click();
  await page.locator('[data-lv="2"]').click();
  await page.waitForSelector('[data-goal]');
  assert.deepEqual(errors, []);
  await page.close();
});

test('android: the back button steps back through the app and leaves only from home; reminder time fits', async () => {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });
  // The Android app as Capacitor shows it to the page: a native platform whose plugins answer.
  await ctx.addInitScript(() => {
    const stub = (name) => new Proxy({}, { get: (_, k) => (k === 'addListener' ? (ev, cb) => { (window.__on ||= {})[`${name}.${ev}`] = cb; return Promise.resolve({ remove() {} }); } : k === 'exitApp' ? () => { window.__exited = true; } : k === 'getInfo' ? () => Promise.resolve({ version: '1.0.171' }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.route('https://api.github.com/**', (r) => r.abort()); // the look-up for a newer APK
  const back = async () => {
    await page.evaluate(() => { window.__exited = false; window.__on['App.backButton'](); });
    await page.waitForTimeout(300);
    return page.evaluate(() => (window.__exited ? 'exit' : location.hash || '#'));
  };
  await page.goto(URL);
  await page.locator('[data-script="simp"]').click();
  await page.waitForSelector('[data-lv]');
  assert.equal(await back(), '#');
  assert.ok(await page.locator('[data-script]').count(), 'back to the first welcome step');
  await page.locator('[data-script="simp"]').click();
  await page.locator('#ob-skip').scrollIntoViewIfNeeded();
  await page.locator('#ob-skip').click();
  await page.waitForSelector('.tile');
  assert.equal(await page.evaluate(() => scrollY), 0, 'home opens at the top');
  const deck = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].id);
  await page.goto(`${URL}#deck/${deck}`);
  await page.goto(`${URL}#flash/${deck}`);
  await page.waitForSelector('.card');
  assert.equal(await back(), `#deck/${deck}`, 'a study mode closes to its set');
  assert.equal(await back(), '#');
  assert.equal(await back(), 'exit', 'only home leaves the app');
  await page.goto(`${URL}#latihan/1`);
  assert.equal(await back(), '#', 'a tab without ← goes home');
  await page.goto(`${URL}#word/${encodeURIComponent('学习')}`);
  await page.locator('[data-keep]').first().click();
  await page.waitForSelector('dialog[open]');
  await back();
  assert.equal(await page.locator('dialog[open]').count(), 0, 'an open menu closes first');
  await page.goto(`${URL}#settings`);
  const label = await page.locator('label[for=remindAt] .txt').boundingBox();
  assert.ok(label.width > 80, `reminder label has room: ${label.width}`);
  // The APK's version (versionName) under Tentang; the commit is stamped only by scripts/build.js.
  await page.waitForFunction(() => document.querySelector('#ver')?.textContent === '1.0.171');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('android: a newer APK on GitHub shows a notice on Beranda and in Pengaturan', async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  // The installed APK's version comes from App.getInfo(); 'test.ver' stands in for installing another one.
  await ctx.addInitScript(() => {
    const stub = (name) => new Proxy({}, { get: (_, k) => (k === 'addListener' ? (ev, cb) => { (window.__on ||= {})[`${name}.${ev}`] = cb; return Promise.resolve({ remove() {} }); } : k === 'getInfo' ? () => Promise.resolve({ version: localStorage.getItem('test.ver') || '1.0.171' }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  const apk = 'https://github.com/joseyap124/Kartu-Mandarin/releases/download/v1.0.999/Xiaoka-1.0.999.apk';
  let latest = '1.0.999'; let calls = 0;
  await page.route('https://api.github.com/**', (r) => {
    calls++;
    return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({
      tag_name: `v${latest}`, draft: false, prerelease: false, html_url: `https://github.com/joseyap124/Kartu-Mandarin/releases/tag/v${latest}`,
      assets: [{ name: `Xiaoka-${latest}.apk`, state: 'uploaded', size: 34372041, browser_download_url: `https://github.com/joseyap124/Kartu-Mandarin/releases/download/v${latest}/Xiaoka-${latest}.apk` }] }) });
  });
  await page.goto(URL);
  await skipWelcome(page);
  await page.waitForSelector('#upd');
  assert.match(await page.locator('#upd').innerText(), /Versi baru tersedia\s+1\.0\.999 · 34 MB/);
  assert.equal(await page.locator('#upd a').getAttribute('href'), apk, 'one tap downloads the APK');
  assert.equal(calls, 1);
  await noOverflow(page);
  // Looked up again only after some hours, also when the app comes back to the front.
  await page.reload();
  await page.waitForSelector('#upd');
  await page.evaluate(() => window.__on['App.resume']());
  await page.waitForTimeout(200);
  assert.equal(calls, 1, 'no look-up within the hour');
  await page.evaluate(() => { const u = JSON.parse(localStorage.getItem('kartu-mandarin.update')); u.at -= 7 * 3600_000; localStorage.setItem('kartu-mandarin.update', JSON.stringify(u)); });
  await page.evaluate(() => window.__on['App.resume']());
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('kartu-mandarin.update')).at > Date.now() - 60_000);
  assert.equal(calls, 2);
  // Closed: gone for this version, also after a restart; Pengaturan still offers it.
  await page.locator('#upd-x').click();
  assert.equal(await page.locator('#upd').count(), 0);
  await page.reload();
  await page.waitForSelector('.daycard');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#upd').count(), 0, 'closed stays closed');
  await page.goto(`${URL}#settings`);
  await page.waitForSelector('#upd-act a');
  assert.equal(await page.locator('#upd-act a').getAttribute('href'), apk);
  assert.equal(await page.locator('#upd-state').textContent(), 'Versi 1.0.999 tersedia');
  // A version after that one brings the notice back.
  latest = '1.0.1000';
  await page.evaluate(() => { const u = JSON.parse(localStorage.getItem('kartu-mandarin.update')); u.at = 0; localStorage.setItem('kartu-mandarin.update', JSON.stringify(u)); });
  await page.goto(URL);
  await page.reload();
  await page.waitForSelector('#upd');
  assert.match(await page.locator('#upd').innerText(), /1\.0\.1000/);
  // Once it is installed: no notice, and Periksa says so.
  await page.evaluate(() => localStorage.setItem('test.ver', '1.0.1000'));
  await page.reload();
  await page.waitForSelector('.daycard');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#upd').count(), 0, 'nothing newer than the installed APK');
  await page.goto(`${URL}#settings`);
  await page.locator('#upd-check').click();
  await page.waitForFunction(() => document.querySelector('#upd-state')?.textContent === 'Sudah versi terbaru');
  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 403, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"message":"API rate limit exceeded"}' }));
  await page.locator('#upd-check').click();
  await page.waitForFunction(() => /Coba lagi nanti/.test(document.querySelector('#upd-state')?.textContent));
  await page.unroute('https://api.github.com/**');
  await page.route('https://api.github.com/**', (r) => r.abort());
  await page.locator('#upd-check').click();
  await page.waitForFunction(() => /koneksi internet/.test(document.querySelector('#upd-state')?.textContent));
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('home lists the starter decks and a deck shows its cards', async () => {
  const { page, errors } = await open(360);
  // A study mode of a set without cards shows the set's empty state instead of an empty round.
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); s.decks.push({ id: 'kosong', title: 'Kosong', desc: '', cards: [], created: Date.now(), best: 0 }); localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s)); });
  await page.reload();
  for (const m of ['flash', 'learn', 'test']) {
    await page.goto(`${URL}#${m}/kosong`);
    await page.waitForFunction(() => location.hash === '#deck/kosong');
    await page.waitForSelector('text=Set ini masih kosong.');
  }
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); s.decks = s.decks.filter((d) => d.id !== 'kosong'); localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s)); });
  await page.goto(URL);
  await page.reload();
  assert.equal(await page.locator('.tile').count(), 2);
  await noOverflow(page);
  await shot(page, '1-home');
  await page.locator('.tile').first().click();
  await page.waitForSelector('.terms li');
  assert.equal(await page.locator('.terms li').count(), 30);
  // 你好 nǐ hǎo: both characters coloured as third tone.
  assert.equal(await page.locator('.terms li').first().locator('.h .t3').count(), 2);
  await noOverflow(page);
  await shot(page, '2-deck');
  await page.locator('[data-star]').first().click();
  assert.equal(await page.locator('[data-star][aria-pressed=true]').count(), 1);
  assert.deepEqual(errors, []);
});

test('flashcards flip, sort, and finish a round', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('#card');
  await shot(page, '3-flash-front');
  await page.locator('#card').click();
  assert.ok(await page.locator('#card.flip').count());
  await page.waitForTimeout(500);
  await shot(page, '4-flash-back');
  await page.keyboard.press('2');
  // The choice is animated: the card flies right with a stamp, the button lights up.
  assert.ok(await page.locator('#wrap.out-r .stamp.yes').count(), 'known card flies right with a stamp');
  assert.ok(await page.locator('#yes.hit').count());
  await page.keyboard.press('1');
  assert.ok(await page.locator('#wrap.out-l .stamp.no').count(), 'still-learning card flies left');
  await countIs(page, /3 \/ 30[\s\S]*1 masih dipelajari[\s\S]*1 sudah tahu/);
  assert.ok(await page.locator('#c-no.bump').count(), 'the tally pulses');
  for (let i = 0; i < 28; i++) await page.locator('#yes').click();
  await page.waitForSelector('#again-still');
  await page.locator('#again-still').click();
  assert.match(await page.locator('.count').innerText(), /1 \/ 1/);
  assert.deepEqual(errors, []);
});

test('tapping a word in the example sentence shows its meaning without flipping the card', async () => {
  const { page, errors } = await open(360);
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.locator('#card').click();
  await page.waitForTimeout(500);
  // 你好，我是学生。 splits into 你好 / 我 / 是 / 学生.
  assert.deepEqual(await page.locator('.back .ex .w').allInnerTexts(), ['你好', '我', '是', '学生']);
  await page.locator('.back .ex .w', { hasText: '学生' }).click();
  await page.waitForSelector('#wpop');
  assert.match(await page.locator('#wpop').innerText(), /^学生\nxuésh\S+ [^\n]*pelajar\nLihat detail kata$/);
  assert.ok(await page.locator('#card.flip').count(), 'the card stayed on its back');
  await shot(page, '4b-word');
  await page.locator('.count').click();
  assert.equal(await page.locator('#wpop').count(), 0);
  assert.deepEqual(errors, []);
});

test('flashcard keyboard shortcuts work like Quizlet', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('#card');
  await page.keyboard.press('Space');
  assert.ok(await page.locator('#card.flip').count(), 'Space flips');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#card.flip').count(), 0, 'Down arrow flips back');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await countIs(page, /3 \/ 30[\s\S]*1 masih dipelajari[\s\S]*1 sudah tahu/);
  await page.keyboard.press('Control+z');
  await countIs(page, /2 \/ 30[\s\S]*0 masih dipelajari[\s\S]*1 sudah tahu/);
  await page.keyboard.press('s');
  assert.equal(await page.locator('.front [data-cstar]').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('?');
  assert.match(await page.locator('dialog.keys').innerText(), /Pintasan papan ketik[\s\S]*Ctrl \+ Z/);
  await page.keyboard.press('Escape');
  // Lacak progres off: the arrows only move between cards.
  await page.locator('#track').click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  assert.match(await page.locator('.count').innerText(), /^4 \/ 30$/);
  await page.keyboard.press('ArrowLeft');
  assert.match(await page.locator('.count').innerText(), /^3 \/ 30$/);
  // With Tab: a flip button shows on focus, and Enter on a focused button presses that button.
  for (let k = 0; k < 15 && (await page.evaluate(() => document.activeElement.id)) !== 'flipb'; k++) await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'flipb', 'Tab reaches the flip button before the card');
  assert.ok(await page.locator('#flipb').isVisible(), 'the flip button shows when focused');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#card.flip').count(), 'Enter on Balik kartu flips');
  assert.ok(await page.evaluate(() => document.querySelector('#card .front').inert), 'the face turned away cannot be tabbed into');
  // The next Tab goes into the face shown; Enter there presses that button, not the card.
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => Boolean(document.activeElement.closest('#card .back'))), 'Tab moves into the back face');
  const starred = await page.locator('.back [data-cstar]').getAttribute('aria-pressed');
  await page.keyboard.press('Enter');
  assert.notEqual(await page.locator('.back [data-cstar]').getAttribute('aria-pressed'), starred, 'Enter pressed the focused star');
  assert.ok(await page.locator('#card.flip').count(), 'and did not flip the card');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#card.flip').count(), 0, 'Balik kartu flips back');
  assert.deepEqual(errors, []);
});

test('search finds words by hanzi, toneless pinyin and meaning, then opens the word page', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#search`);
  await page.fill('#q', 'xuexi');
  await page.waitForSelector('#res .terms li');
  assert.match(await page.locator('#res .terms li').first().innerText(), /学习[\s\S]*xuéxí/);
  await page.fill('#q', 'perpustakaan');
  await page.waitForFunction(() => document.querySelector('#res .terms li')?.innerText.includes('图书馆'));
  assert.match(await page.locator('#res .terms li').first().innerText(), /图书馆/);
  await page.locator('#res .wrow').first().click();
  await page.waitForSelector('.worddet');
  assert.match(await page.locator('.worddet').innerText(), /图书馆[\s\S]*túshūguǎn[\s\S]*HSK 3/);
  await page.click('[data-tab=chars]');
  await page.waitForSelector('.parts');
  assert.match(await page.locator('.charinfo').first().innerText(), /Komponen[\s\S]*Kata lain dengan/);
  await shot(page, '15-word');
  assert.deepEqual(errors, []);
});

test('the full dictionary: words outside HSK by pinyin and Indonesian, a sentence split into words, word tabs, save as card', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#search`);
  await page.fill('#q', 'tangping');
  await page.waitForFunction(() => document.querySelector('#res')?.innerText.includes('躺平'), null, { timeout: 20000 });
  const tpRow = await page.locator('#res .terms li', { hasText: '躺平' }).innerText();
  assert.match(tpRow, /tǎngpíng[\s\S]*berbaring terlentang/);
  assert.doesNotMatch(tpRow, /\bEN\b/, 'Indonesian meaning, no English tag');
  // An Indonesian meaning finds the HSK word first, not a second dictionary row for it.
  await page.fill('#q', 'perpustakaan');
  await page.waitForFunction(() => document.querySelector('#res .terms li')?.innerText.includes('图书馆'));
  assert.match(await page.locator('#res .terms li').first().innerText(), /HSK 3[\s\S]*perpustakaan/);
  assert.equal(await page.locator('#res .terms li .h', { hasText: /^图书馆$/ }).count(), 1);
  await page.fill('#q', '我今天想去图书馆看书');
  await page.waitForFunction(() => /Kata dalam teks ini/.test(document.querySelector('#res')?.innerText || ''));
  const parts = await page.locator('#res .terms').first().locator('.wrow .h').allInnerTexts();
  assert.deepEqual(parts, ['我', '今天', '想', '去', '图书馆', '看书']);
  await page.goto(`${URL}#word/${encodeURIComponent('内卷')}`);
  await page.waitForSelector('.senses ol li');
  assert.match(await page.locator('.worddet').innerText(), /nèijuǎn[\s\S]*kompetitif[\s\S]*Kata di luar HSK[\s\S]*CC-CIDICT/);
  // ＋ opens a menu of the user's own sets: tick one, or make a new set.
  await page.locator('.worddet [data-keep]').click();
  await page.waitForSelector('#setpick[open]');
  const picks = await page.locator('#setpick .picks b').allInnerTexts();
  assert.equal(picks[0], 'Kata dari kamus');
  assert.ok(!picks.some((t) => /Bab \d/.test(t)), 'HSK chapter sets are not offered');
  assert.deepEqual((await page.locator('#setpick .picks h3').allTextContents()), ['Set saya', 'Laboratorium', 'Permesinan', 'Chengyu']);
  await page.locator('#setpick .picks label', { hasText: 'Kata dari kamus' }).click();
  await page.locator('#setpick #sp-done').click();
  await page.waitForFunction(() => /Tersimpan di Kata dari kamus/.test(document.querySelector('.worddet')?.innerText || ''));
  const decks = () => page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.filter((d) => !d.src).map((d) => [d.title, d.cards.map((c) => c.h)]));
  assert.deepEqual((await decks()).find(([t]) => t === 'Kata dari kamus'), ['Kata dari kamus', ['内卷']]);
  // From the results: ＋ on 躺平, then a new set "Bahasa gaul".
  await page.goto(`${URL}#search`);
  await page.fill('#q', 'tangping');
  await page.waitForFunction(() => document.querySelector('#res')?.innerText.includes('躺平'));
  const tp = page.locator('#res li', { hasText: '躺平' }).first().locator('[data-keep]');
  assert.equal(await tp.getAttribute('aria-pressed'), 'false');
  await tp.click();
  await page.waitForSelector('#setpick[open]');
  await page.fill('#sp-name', 'Bahasa gaul');
  await page.locator('#sp-new button').click();
  await page.waitForFunction(() => document.querySelector('#setpick .picks')?.innerText.includes('Bahasa gaul'));
  assert.ok(await page.locator('#setpick .picks label', { hasText: 'Bahasa gaul' }).locator('input').isChecked());
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('setpick'));
  assert.equal(await tp.getAttribute('aria-pressed'), 'true');
  assert.deepEqual((await decks()).find(([t]) => t === 'Bahasa gaul'), ['Bahasa gaul', ['躺平']]);
  // A topic chapter not added yet is added when ticked, with the word as the user's own card.
  await tp.click();
  await page.waitForSelector('#setpick[open]');
  await page.locator('#setpick .picks label', { hasText: 'Keselamatan' }).first().click();
  await page.waitForFunction(() => document.querySelector('#setpick .picks')?.innerText.match(/Keselamatan\s*\n?\s*\d+ kartu/));
  await page.keyboard.press('Escape');
  const lab = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.find((d) => d.src === 'lab-03'));
  assert.ok(lab.cards.length > 5 && lab.cards.at(-1).h === '躺平' && !lab.cards.at(-1).src);
  // The new set is an ordinary set: it opens in flashcards.
  const gaul = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.find((d) => d.title === 'Bahasa gaul').id);
  await page.goto(`${URL}#flash/${gaul}`);
  await page.waitForSelector('#card');
  assert.match(await page.locator('#card').innerText(), /躺平/);
  // Tabs: related words and example sentences from the readers.
  await page.goto(`${URL}#word/${encodeURIComponent('图书馆')}`);
  await page.click('[data-tab=words]');
  await page.waitForFunction(() => document.querySelector('.terms')?.innerText.includes('图书馆员'));
  await page.click('[data-tab=sents]');
  await page.waitForSelector('.sents li');
  const first = await page.locator('.sents li').first();
  assert.equal(await first.locator('.hit').first().innerText(), '图书馆');
  assert.ok((await first.locator('.m').innerText()).length > 5, 'each sentence has its Indonesian translation');
  await shot(page, '15b-word-sents');
  assert.deepEqual(errors, []);
});

test('statistics show answers logged today', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('#card');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await page.goto(`${URL}#stats`);
  await page.waitForSelector('.stats3');
  assert.match(await page.locator('.stats3').innerText(), /2\s*jawaban, 30 hari[\s\S]*50%/);
  assert.equal(await page.locator('.bcol').count(), 30);
  await shot(page, '16-stats');
  assert.deepEqual(errors, []);
});

test('learn: multiple choice, then writing pinyin with tone numbers', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#learn/${id}`);
  await page.waitForSelector('.opt');
  await shot(page, '5-learn-mc');
  // Answer every multiple-choice question in the round correctly.
  for (let k = 0; k < 7; k++) {
    const h = await page.locator('.prompt .tzgs').innerText().catch(() => null);
    if (!h) break;
    const c = await card(page, h.replace(/\s/g, ''));
    await (await exactOpt(page, c.m)).click();
    assert.ok(await page.locator('.feedback.ok').count());
    await page.locator('#cont').click();
  }
  // Round summary, then the next round starts with written questions for those cards.
  await page.locator('#go').click();
  let wrote = false;
  for (let k = 0; k < 30 && !wrote; k++) {
    if (await page.locator('#ans').count()) {
      const h = (await page.locator('.prompt .tzgs').innerText()).replace(/\s/g, '');
      const c = await card(page, h);
      const numbered = syllables(c.p).map((x) => baseOf(x.text) + toneOf(x.text)).join(''); // e.g. dui4bu5qi3
      await shot(page, '6-learn-write');
      await page.fill('#ans', numbered);
      await page.keyboard.press('Enter');
      assert.ok(await page.locator('.feedback.ok').count(), `pinyin ${numbered} for ${c.p}`);
      assert.equal((await card(page, h)).lv, 2);
      wrote = true;
    } else if (await page.locator('#go').count()) {
      await page.locator('#go').click(); // another round summary: the order is random
    } else {
      // Answer correctly, so every card moves on to its written question (a wrong answer sends it back).
      const c = await card(page, (await page.locator('.prompt .tzgs').innerText()).replace(/\s/g, ''));
      await (await exactOpt(page, c.m)).click();
      await page.locator('#cont').click();
    }
    await page.waitForSelector('#ans, .opt, #go');
  }
  assert.ok(wrote, 'reached a written question');
  assert.deepEqual(errors, []);
});

test('test mode grades a mixed test', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#test/${id}`);
  await page.fill('#nq', '8');
  await page.locator('#cfg button').click();
  await page.waitForSelector('.tq');
  assert.equal(await page.locator('.tq').count(), 8);
  await noOverflow(page);
  await shot(page, '7-test');
  await page.locator('#test > button').click();
  await page.locator('#dlg-yes').click();
  await page.waitForSelector('.score');
  assert.match(await page.locator('.score').innerText(), /0%|\d+%/);
  assert.ok(await page.locator('#again').count());
  assert.deepEqual(errors, []);
});

test('match: pairing every tile finishes with a time', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#match/${id}`);
  await page.waitForSelector('.cell');
  await shot(page, '8-match');
  const pairs = await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].cards;
    return [...document.querySelectorAll('.cell')].map((b, k) => ({ k, text: b.innerText.trim(), byH: data.find((c) => c.h === b.innerText.trim()) }));
  });
  const meaningIndex = (m) => pairs.find((p) => !p.byH && p.text === m).k;
  for (const p of pairs.filter((x) => x.byH)) {
    await page.locator('.cell').nth(p.k).click();
    await page.locator('.cell').nth(meaningIndex(p.byH.m)).click();
  }
  await page.waitForSelector('.score');
  assert.match(await page.locator('.score').innerText(), /Rekor baru/);
  assert.deepEqual(errors, []);
});

test('review schedules cards with spaced repetition', async () => {
  const { page, errors } = await open();
  await page.locator('.review-cta').click();
  await page.waitForSelector('#show');
  await page.locator('#show').click();
  await shot(page, '9-review');
  assert.equal(await page.locator('[data-r]').count(), 4);
  assert.match(await page.locator('[data-r="2"]').innerText(), /1 hr/);
  const h = (await page.locator('.face .tzgs').first().innerText()).replace(/\s/g, '');
  await page.locator('[data-r="2"]').click();
  const c = await card(page, h);
  assert.equal(c.ivl, 1);
  assert.equal(c.reps, 1);
  assert.ok(c.due > Date.now());
  assert.deepEqual(errors, []);
});

test('editor imports a pasted list and backup restores it', async () => {
  const { page, errors } = await open();
  await page.locator('.fab').click();
  await page.fill('#title', 'Warna');
  await page.fill('#bulk', '红色\thong2se4\tmerah\n蓝色 | lan2se4 | biru\n绿色\tlv4se4\thijau');
  await page.locator('#add-bulk').click();
  assert.equal(await page.locator('.erow').count(), 3);
  assert.equal(await page.locator('.erow [data-f=p]').nth(2).inputValue(), 'lǜsè');
  await noOverflow(page);
  await shot(page, '10-editor');
  await page.locator('#save').click();
  await page.waitForSelector('.terms li');
  assert.equal(await page.locator('.terms li').count(), 3);
  assert.match(await page.locator('.top h1').innerText(), /Warna/);
  // Backup round trip through the paste box.
  const backup = await page.evaluate(() => JSON.stringify({ decks: JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.slice(0, 1) }));
  await page.goto(`${URL}#settings`);
  assert.equal(await page.textContent('#ver'), 'Versi pengembangan', 'served straight from web/, no build stamp');
  await page.locator('summary', { hasText: 'Cara lain' }).click();
  await page.fill('#paste', backup);
  await page.locator('#restore').click();
  await page.locator('#dlg-yes').click();
  await page.waitForSelector('.tile');
  assert.equal(await page.locator('.tile').count(), 1);
  assert.match(await page.locator('.tile').innerText(), /Warna/);
  assert.deepEqual(errors, []);
});

test('the library adds one HSK chapter, then a whole level, and keeps them after reload', async () => {
  const { page, errors } = await open(360);
  await page.goto(`${URL}#library`);
  await page.waitForSelector('details[data-group]');
  assert.deepEqual(await page.locator('details[data-group]').evaluateAll((els) => els.map((e) => e.dataset.group)),
    ['HSK 1', 'HSK 2', 'HSK 3', 'HSK 4', 'HSK 5', 'HSK 6', 'Permesinan', 'Laboratorium', 'Chengyu']);
  const hsk1 = page.locator('details[data-group="HSK 1"]');
  await hsk1.locator('summary').click();
  await shot(page, '9-library');
  await noOverflow(page);
  await hsk1.locator('[data-add]').first().click();
  await page.waitForSelector('details[data-group="HSK 1"] a.btn[href^="#deck/"]');
  // The group stays open after re-rendering.
  assert.ok(await page.locator('details[data-group="HSK 1"][open]').count());
  const n = await page.locator('details[data-group="HSK 1"] .tile').count();
  await page.locator('details[data-group="HSK 1"] [data-addall]').click();
  await page.waitForFunction((n) => document.querySelectorAll('details[data-group="HSK 1"] a.btn[href^="#deck/"]').length === n, n, { timeout: 20000 });
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')));
  const hsk = state.decks.filter((d) => /^hsk1-/.test(d.src || ''));
  assert.equal(hsk.length, n);
  assert.equal(hsk.reduce((k, d) => k + d.cards.length, 0), 300);
  assert.ok(hsk.every((d) => d.cards.length <= 50));
  await page.goto(URL);
  await page.reload();
  await page.waitForSelector('.tile');
  // With many sets the home page stays short: four recent sets and one folder per level.
  assert.equal(await page.locator('.tile').count(), 4);
  assert.match(await page.locator('.folder[href="#mine/HSK%201"]').innerText(), new RegExp(`${n} set`));
  await shot(page, '10-home-with-hsk');
  await noOverflow(page);
  // "Set saya" lists the level's chapters in order, without the "HSK 1 · " prefix.
  await page.locator('.folder[href="#mine/HSK%201"]').click();
  await page.waitForSelector('.tools.tabs .chip[aria-current="page"]');
  const rows = await page.locator('.tile.row h3').allInnerTexts();
  assert.equal(rows.length, n);
  assert.match(rows[0], /^Bab 1: /);
  assert.match(rows[1], /^Bab 2: /);
  await noOverflow(page);
  // A set opened from the folder goes back to the folder.
  await page.locator('.tile.row').nth(1).click();
  await page.locator('header .icon[aria-label="Kembali"]').click();
  await page.waitForURL(/#mine\/HSK%201$/);
  // The library opens with every group closed.
  await page.goto(`${URL}#library`);
  await page.waitForSelector('details[data-group]');
  assert.equal(await page.locator('details[data-group][open]').count(), 0);
  assert.deepEqual(errors, []);
});

test('flashcards can read each hanzi aloud automatically', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('#card');
  assert.deepEqual(await page.evaluate(() => window.__said), []);
  await page.locator('#autosay').click();
  assert.equal(await page.locator('#autosay[aria-pressed=true]').count(), 1);
  await page.locator('#yes').click();
  await countIs(page, /^2 \/ 30/);
  const said = await page.evaluate(() => window.__said);
  const first = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].cards.slice(0, 2).map((c) => c.h));
  assert.deepEqual(said, first);
  assert.deepEqual(errors, []);
});


const lastSaid = (page) => page.evaluate(() => window.__said.at(-1));

test('listen: hear a word and pick it, then type its pinyin', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#listen/${id}`);
  await page.waitForSelector('.opt');
  await shot(page, '10-listen');
  for (let k = 0; k < 10; k++) {
    const h = await lastSaid(page);
    // Choices show plain hanzi with no tone colours or pinyin, so only the ear can tell.
    assert.equal(await page.locator('.opt .t1, .opt .t2, .opt .t3, .opt .t4, .opt .pyb').count(), 0);
    await (await exactOpt(page, h)).click();
    assert.ok(await page.locator('.feedback.ok').count(), `picked ${h}`);
    await page.locator('#cont').click();
  }
  assert.match(await page.locator('.score').innerText(), /100%/);
  await page.locator('#lmode').click();
  await page.waitForSelector('#ans');
  const h = await lastSaid(page);
  const c = await card(page, h);
  await page.fill('#ans', syllables(c.p).map((x) => baseOf(x.text) + toneOf(x.text)).join(' '));
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('.feedback.ok').count(), `typed ${c.p}`);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.listenMode), 'py');
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('tones: mark each syllable, wrong tones are shown', async () => {
  const { page, errors } = await open(360);
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#tones/${id}`);
  await page.waitForSelector('.tone-col');
  for (let k = 0; k < 10; k++) {
    const c = await card(page, await lastSaid(page));
    const tones = syllables(c.p.split('/')[0]).map((x) => toneOf(x.text));
    assert.equal(await page.locator('.tone-col').count(), tones.length, c.p);
    assert.ok(await page.locator('#check').isDisabled());
    if (k === 0) {
      // Get the first one wrong on purpose: every syllable one tone off.
      for (const [n, t] of toneTargets(c.p, c.h).entries()) await page.locator(`.tone-col[data-k="${n}"] [data-t="${[1, 2, 3, 4, 5].find((x) => !t.accept.includes(x))}"]`).click();
      await shot(page, '11-tones');
      await page.locator('#check').click();
      assert.ok(await page.locator('.feedback.bad').count());
      assert.ok(await page.locator('.tone-col.wrong').count());
    } else {
      for (const t of tones) await page.keyboard.press(String(t));
      await page.locator('#check').click();
      assert.ok(await page.locator('.feedback.ok').count(), c.p);
    }
    await page.locator('#cont').click();
  }
  assert.match(await page.locator('.score').innerText(), /90%/);
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('write: drawing each stroke along its path completes the hanzi', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.evaluate((id) => { // a one-card set keeps the test short
    const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1'));
    const d = s.decks.find((x) => x.id === id);
    d.cards = d.cards.filter((c) => c.h === '你好');
    localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s));
  }, id);
  await page.goto(URL);
  await page.goto(`${URL}#write/${id}`);
  for (const ch of ['你', '好']) {
    // The next hanzi gets a fresh drawing board shortly after the previous one is finished.
    await page.waitForFunction(() => { const s = document.querySelector('#pad svg'); return s && !s.dataset.used && s.querySelector(':scope > g path'); });
    await page.evaluate(() => { document.querySelector('#pad svg').dataset.used = '1'; });
    const data = await page.evaluate((ch) => fetch(`hanzi/${ch.codePointAt(0).toString(16)}.json`).then((r) => r.json()), ch);
    if (ch === '你') await shot(page, '12-write');
    for (const median of data.medians) {
      const pts = await page.evaluate((median) => {
        const svg = document.querySelector('#pad svg');
        const ctm = svg.querySelector(':scope > g path').getScreenCTM();
        return median.map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(ctm); return [p.x, p.y]; });
      }, median);
      await page.mouse.move(...pts[0]);
      await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(...p, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(120);
    }
    await page.waitForSelector(`#wdone .good >> text=${ch}`);
  }
  await page.waitForSelector('.feedback.ok');
  assert.match(await page.locator('.feedback').innerText(), /Sempurna/);
  await shot(page, '13-write-done');
  await page.locator('#cont').click();
  assert.match(await page.locator('.score').innerText(), /100%/);
  assert.deepEqual(errors, []);
});

test('write, mode Bebas: the whole hanzi is drawn, then read by the recogniser', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.evaluate((id) => {
    const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1'));
    const d = s.decks.find((x) => x.id === id);
    d.cards = d.cards.filter((c) => c.h === '你好');
    localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s));
  }, id);
  await page.goto(URL);
  await page.goto(`${URL}#write/${id}`);
  await page.locator('.wmode label', { hasText: 'Bebas' }).click();
  // Medians of a hanzi (1024 box, y up), drawn over the pad.
  const draw = async (ch, order = null) => {
    await page.waitForSelector('#pad canvas.fpad:not([data-used])'); // the next hanzi's fresh pad
    const box = await page.locator('#pad canvas').boundingBox();
    const data = await page.evaluate((ch) => fetch(`hanzi/${ch.codePointAt(0).toString(16)}.json`).then((r) => r.json()), ch);
    for (const m of order ? order.map((i) => data.medians[i]) : data.medians) {
      const pts = m.map(([x, y]) => [box.x + (x / 1024) * box.width, box.y + ((900 - y) / 1024) * box.width]);
      await page.mouse.move(...pts[0]); await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(...p, { steps: 2 });
      await page.mouse.up();
    }
  };
  assert.ok(await page.locator('#wcheck').isDisabled(), 'nothing to check on an empty pad');
  await draw('你');
  await noOverflow(page);
  await shot(page, '68-tulis-bebas');
  for (const w of [320, 360]) { await page.setViewportSize({ width: w, height: 800 }); const ys = await page.locator('#wkeys .btn').evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().top))); assert.equal(new Set(ys).size, 1, `keys on one row at ${w}px`); await noOverflow(page); }
  await page.setViewportSize({ width: 400, height: 860 });
  await page.locator('#wcheck').click();
  await page.waitForSelector('#wdone .good >> text=你');
  assert.doesNotMatch(await page.locator('#wnote').innerText(), /Urutan|arah/, 'strokes in their order: no remark');
  // A wrong hanzi is read as what it looks like; the pad keeps it until it is cleared.
  await page.evaluate(() => { document.querySelector('#pad canvas').dataset.used = '1'; });
  await page.waitForSelector('#pad canvas.fpad:not([data-used])');
  await draw('人');
  await page.locator('#wcheck').click();
  await textIs(page, '#wnote', /Terbaca sebagai 人\. Coba lagi\./);
  await page.locator('#wundo').click();
  await page.locator('#wclear').click();
  assert.ok(await page.locator('#wcheck').isDisabled());
  await page.evaluate(() => { delete document.querySelector('#pad canvas').dataset.used; });
  await draw('好', [3, 4, 5, 0, 1, 2]); // 子 before 女: still 好, with a remark on the order
  await page.locator('#wcheck').click();
  await page.waitForSelector('#wdone .good >> text=好');
  await textIs(page, '#wnote', /^Benar\..*Urutan goresan 好 belum tepat\.$/);
  await page.waitForSelector('.feedback.ok');
  assert.match(await page.locator('.feedback').innerText(), /Bagus! 1 kali belum terbaca/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.writeFree), true, 'the choice is kept');
  assert.deepEqual(errors, []);
});

test('reading: graded text with pinyin, tap a word, translation, questions and a deck', async () => {
  const { page, errors } = await open(360);
  await page.locator('a[href="#read"]').click();
  await countIsN(page, '.rcard', 24); // 19 chapter stories and 5 extra readings
  await noOverflow(page);
  await shot(page, '10-read-list');
  await page.locator('.rcard[href="#readp/h1-01"]').click();
  await page.waitForSelector('.rtext ruby');
  // 我叫小明 → 我 wǒ / 叫 jiào / 小明 (glossary name).
  assert.deepEqual(await page.locator('.rtext .rp').first().locator('rt').evaluateAll((r) => r.slice(0, 3).map((x) => x.textContent)), ['Wǒ', 'jiào', 'Xiǎo Míng']);
  await noOverflow(page);
  await shot(page, '11-read');
  await page.locator('.rtext .w', { hasText: '小明' }).first().click();
  await textIs(page, '#wpop', /Xiao Ming/);
  await page.locator('#rtrb').click();
  await textIs(page, '.rtr', /Nama saya Xiao Ming/);
  await page.locator('#rpy').click();
  await countIsN(page, '.rtext ruby', 0); // pinyin can be hidden
  const answers = ['Dokter', 'Di Beijing', 'Empat'];
  for (const [k, a] of answers.entries()) await page.locator(`.rq[data-k="${k}"] .opt`, { hasText: a }).first().click();
  await textIs(page, '#rres', /3\/3/);
  assert.deepEqual(await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('kartu-mandarin.v1')).reads['h1-01']; return [r.score, r.n]; }), [3, 3]);
  await page.locator('#rdeck').click();
  await page.waitForFunction(() => /Bacaan: 我的家/.test(document.querySelector('h1')?.innerText), null, { timeout: 3000 });
  assert.ok(await page.locator('.terms li').count() > 5);
  assert.deepEqual(errors, []);
});

test('reading: an own text is saved on the device and split into words', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#readnew`);
  await page.fill('#rt', 'Pelajaran 1');
  await page.fill('#rx', '我是学生。\n我喜欢猫。');
  await page.locator('#rsave').click();
  await page.waitForSelector('.rtext .w');
  assert.deepEqual(await page.locator('.rtext .w').evaluateAll((els) => els.map((e) => e.dataset.w)), ['我', '是', '学生', '我', '喜欢', '猫']);
  await page.locator('#rdone').click();
  await page.goto(`${URL}#read/saya`);
  assert.match(await page.locator('.rcard').innerText(), /Pelajaran 1[\s\S]*Sudah dibaca/);
  assert.deepEqual(errors, []);
});

test('sync: two devices merge through Google Drive (Google and Drive are simulated)', async () => {
  const drive = { file: null };
  const fake = async (page) => {
    await page.addInitScript(() => { window.__KARTU_TEST_GOOGLE_ID = 'test.apps.googleusercontent.com'; });
    await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: 'tok', expires_in: 3600 }), 10) }), revoke: () => {} } } };` }));
    await page.route('https://www.googleapis.com/**', async (r) => {
      const req = r.request(); const url = new globalThis.URL(req.url());
      assert.equal(req.headers().authorization, 'Bearer tok');
      if (url.pathname === '/drive/v3/files' && req.method() === 'GET') return r.fulfill({ json: { files: drive.file ? [{ id: 'f1' }] : [] } });
      if (url.pathname === '/drive/v3/files' && req.method() === 'POST') { assert.deepEqual(JSON.parse(req.postData()).parents, ['appDataFolder']); return r.fulfill({ json: { id: 'f1' } }); }
      if (url.pathname === '/drive/v3/files/f1' && req.method() === 'GET') return drive.file ? r.fulfill({ body: drive.file, contentType: 'application/json' }) : r.fulfill({ status: 404, body: '' });
      if (url.pathname === '/upload/drive/v3/files/f1' && req.method() === 'PATCH') { drive.file = req.postData(); return r.fulfill({ json: { id: 'f1' } }); }
      if (url.pathname === '/drive/v3/about') return r.fulfill({ json: { user: { emailAddress: 'anda@example.com' } } });
      return r.fulfill({ status: 400, body: '' });
    });
  };
  const signIn = async (page) => {
    await page.goto(`${URL}#settings`);
    await page.locator('#sync-in').click();
    await page.waitForSelector('#sync-now');
    assert.match(await page.locator('#sync-box').innerText(), /anda@example\.com[\s\S]*Terakhir disinkronkan hari ini/);
  };
  // Device A: stars a card and makes its own set.
  const A = await browser.newPage(); await fake(A);
  await A.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await A.goto(URL); await skipWelcome(A);
  await A.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); S.decks[0].cards[0].star = true; S.decks[0].cards[0].reps = 3; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(S)); });
  await A.goto(`${URL}#new`); await A.reload();
  await A.fill('#title', 'Set dari HP');
  await A.fill('#bulk', '猫 | mao1 | kucing');
  await A.locator('#add-bulk').click();
  await A.locator('#save').click();
  await A.waitForFunction(() => location.hash.startsWith('#deck/'));
  await signIn(A);
  await shot(A, '20-sync');
  // Reopening within the hour syncs on its own, without a tap.
  const lastA = await A.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).sync.last);
  await A.goto(URL); await A.reload(); await A.waitForSelector('.tile');
  await A.waitForFunction((t) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).sync.last > t, lastA);
  const fileA = JSON.parse(drive.file);
  assert.ok(fileA.decks.some((d) => d.title === 'Set dari HP'));
  // Device B: fresh, answers one card, then signs in: it gets A's set and star, and keeps its own log.
  const B = await browser.newPage(); await fake(B);
  await B.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await B.goto(URL); await skipWelcome(B);
  await signIn(B);
  await B.goto(URL); await B.waitForSelector('.tile');
  const titles = await B.locator('.tile h3').allInnerTexts();
  assert.equal(new Set(titles).size, titles.length, 'no set is duplicated');
  assert.ok(titles.some((t) => /Set dari HP/.test(t)));
  const first = await B.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].cards[0]);
  assert.equal(first.star, true); assert.equal(first.reps, 3);
  // Sign out keeps the data.
  await B.goto(`${URL}#settings`);
  await B.locator('#sync-out').click();
  await B.locator('#dlg-yes').click();
  await B.waitForSelector('#sync-in');
  await A.close(); await B.close();
});

/** The tiles of the sentence a Susun kalimat page asks about, in the reading's order. */
const rightTiles = (page) => page.evaluate(async () => {
  const m = await import('./lib/sentence.js');
  const tr = document.querySelector('.trq').textContent;
  const all = await (await fetch('readings.json')).json();
  for (const p of all) for (const para of p.ps) for (const s of para) if (s[2] === tr) return m.chunksOf(s[1]).map((t) => t.w);
  return null;
});

test('susun kalimat per chapter, and answering aloud', async () => {
  const { page, errors } = await open();
  // A stand-in recognizer that "hears" whatever window.__say holds.
  await page.evaluate(() => {
    const F = class { start() { setTimeout(() => { this.onresult?.({ results: [window.__say.map((t) => ({ transcript: t }))] }); this.onend?.(); }, 50); } stop() {} };
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: F, configurable: true, writable: true });
    Object.defineProperty(window, 'SpeechRecognition', { value: F, configurable: true, writable: true });
  });
  await page.goto(`${URL}#readp/h1-02`);
  await page.locator('a[href="#susun/h1-02"]').click();
  await page.waitForSelector('.bank .wtile');
  await textIs(page, 'header.top h1 small', /HSK 1 · 星期天/);
  const chapter = await page.evaluate(async () => (await (await fetch('readings.json')).json()).find((p) => p.id === 'h1-02').ps.flat().map((s) => s[2]));
  assert.ok(chapter.includes(await page.locator('.trq').innerText()), 'the sentence comes from that chapter');
  const right = await rightTiles(page);
  await page.evaluate(() => { window.__say = ['你好吗']; });
  await page.locator('#speak').click();
  await textIs(page, '#stage', /Terdengar: 你好吗/);
  // Digits and punctuation from the recognizer are fine.
  await page.evaluate((t) => { window.__say = ['嗯', `${t.replace(/八/g, '8')}。`]; }, right.join(''));
  await page.locator('#speak').click();
  await textIs(page, '#fb .feedback', /Benar/);
  assert.equal(await page.locator('#build').innerText(), right.join(''));
  await page.locator('#cont').click();
  await page.locator('#idk').click();
  await page.locator('#cont').click();
  // A wrong tile order can be counted right by the learner.
  const tiles = await page.locator('.bank .wtile').count();
  for (let k = 0; k < tiles; k++) await page.locator('.bank .wtile:not([disabled])').first().click();
  await page.locator('#check').click();
  if (/Belum tepat/.test(await page.locator('#fb .feedback').innerText())) {
    await page.locator('#mine').click();
    assert.match(await page.locator('#fb .feedback').innerText(), /atas penilaian Anda/);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('latihan: susun kalimat checks the order, dikte checks pinyin, both log answers', async () => {
  const { page, errors } = await open();
  assert.match(await page.locator('.goal').innerText(), /Target harian: 0 dari 20/);
  await page.locator('a[href="#latihan"]').click();
  await page.locator('a[href="#latihan/2"]').click();
  await page.locator('a[href="#susun/2"]').click();
  await page.waitForSelector('.bank .wtile');
  await shot(page, '21-susun');
  // Build the right order from the sentence the page is asking about.
  const right = await rightTiles(page);
  assert.ok(right, 'sentence found');
  for (const w of right) await page.locator('.bank .wtile:not([disabled])', { hasText: new RegExp(`^${w}$`) }).first().click();
  await page.locator('#check').click();
  assert.match(await page.locator('#fb .feedback').innerText(), /Benar/);
  await page.waitForSelector('.sentans ruby');
  await shot(page, '22-susun-benar');
  await page.locator('#cont').click();
  await page.locator('#idk').click();
  assert.match(await page.locator('#fb .feedback').innerText(), /Belum tepat/);

  await page.goto(`${URL}#dikte/1`);
  await page.waitForSelector('#ans');
  const pin = await page.evaluate(async () => {
    const all = await (await fetch('readings.json')).json();
    const hint = document.querySelector('#hinttext').textContent;
    for (const p of all) for (const para of p.ps) for (const s of para) if (s[2] === hint) return s[1].filter((t) => /\p{Script=Han}/u.test(t[0])).map((t) => t[1]).join(' ');
    return null;
  });
  await page.fill('#ans', pin);
  await shot(page, '23-dikte');
  await page.locator('#f button.primary').click();
  assert.match(await page.locator('#fb .feedback').innerText(), /Benar/);
  const today = await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); return Object.values(S.log)[0]; });
  assert.deepEqual(today, [3, 2]);
  await page.goto(URL); await page.waitForSelector('.goal');
  assert.match(await page.locator('.goal').innerText(), /3 dari 20/);
  await shot(page, '24-home-goal');
  assert.deepEqual(errors, []);
  await page.close();
});

test('ujian HSK: 20 timed questions, a score, and a set from the wrong answers', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#ujian/1`);
  await page.locator('#go').click();
  await page.waitForSelector('#clock');
  await shot(page, '25-ujian');
  for (let k = 0; k < 20; k++) {
    assert.match(await page.locator('.lvl').innerText(), new RegExp(`Soal ${k + 1} dari 20`));
    await page.locator('.opt').first().click();
  }
  await page.waitForSelector('.score');
  const head = await page.locator('.score h2').innerText();
  assert.match(head, /(Lulus|Belum lulus): \d+ dari 20 benar/);
  await shot(page, '26-ujian-hasil');
  const ex = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).exams[1]);
  assert.equal(typeof ex.best, 'number');
  if (await page.locator('#xdeck').count()) {
    await page.locator('#xdeck').click();
    await page.waitForFunction(() => location.hash.startsWith('#deck/'));
    await page.waitForSelector('.modes');
    assert.match(await page.locator('h1').innerText(), /Kuis HSK 1: kata yang salah/);
  }
  assert.deepEqual(errors, []);
  await page.close();
});

test('rekam suara: records with the microphone, then offers play and compare', async () => {
  const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ permissions: ['microphone'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(`${URL}#word/${encodeURIComponent('你好')}`);
  await page.locator('[data-rec]').click();
  await page.waitForSelector('[data-rec].recording');
  await page.waitForTimeout(600);
  await page.locator('[data-rec].recording').click();
  await page.waitForSelector('[data-recplay]');
  assert.match(await page.locator('[data-rec]').innerText(), /Rekam ulang/);
  assert.equal(await page.locator('[data-reccmp]').count(), 1);
  await shot(page, '27-rekam');
  assert.deepEqual(errors, []);
  await b.close();
});

test('simulasi HSK 3.0: three sections, answers can change, survives a reload, graded when handed in', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#latihan/2`);
  await page.locator('.mockcta').click();
  await page.waitForSelector('#go');
  assert.match(await page.locator('.fmt').innerText(), /Mendengar\s+25 soal[\s\S]*Membaca\s+25 soal[\s\S]*Menulis\s+10 soal[\s\S]*60 soal/);
  await shot(page, '28-simulasi-intro');
  await page.locator('#go').click();
  await page.waitForSelector('.mockbar');
  assert.match(await page.locator('.mockbar').innerText(), /Mendengar · Soal 1 dari 25/);
  await page.locator('#play').click();
  await page.locator('#play').click();
  assert.equal(await page.locator('#play').isDisabled(), true, 'plays at most twice');
  await page.locator('.opt').nth(1).click();
  assert.equal(await page.locator('.opt.picked').count(), 1);
  await page.locator('.opt').nth(0).click(); // change the answer
  assert.equal(await page.locator('.opt').nth(0).getAttribute('aria-pressed'), 'true');
  await shot(page, '29-simulasi-soal');
  await page.locator('#next').click();
  assert.match(await page.locator('.mockbar').innerText(), /Soal 2 dari 25/);
  // Reloading keeps the exam and its answers.
  await page.reload();
  await page.waitForSelector('.mockbar');
  assert.match(await page.locator('.mockbar').innerText(), /Soal 2 dari 25[\s\S]*1\/60 dijawab/);
  // Jump to a reading gap question and to the writing section through the list.
  await page.locator('#grid').click();
  await page.locator('.qgrid').nth(2).locator('.qn').first().click();
  assert.match(await page.locator('.mockbar').innerText(), /Menulis · Soal 1 dari 10/);
  await page.locator('.bank .wtile').first().click();
  assert.equal(await page.locator('#build .wtile').count(), 1);
  await shot(page, '30-simulasi-menulis');
  await page.locator('#grid').click();
  await page.locator('.qgrid').nth(1).locator('.qn').nth(5).click();
  await page.waitForSelector('.prompt .label');
  await shot(page, '31-simulasi-membaca');
  // Hand in with unanswered questions.
  await page.locator('#grid').click();
  await page.locator('#hand2').click();
  assert.match(await page.locator('dialog').innerText(), /belum dijawab/);
  await page.locator('#dlg-yes').click();
  await page.waitForSelector('.secscores');
  assert.equal(await page.locator('.secscores > div').count(), 3);
  assert.match(await page.locator('.score h2').innerText(), /dari 300/);
  assert.ok(await page.locator('#review li').count() >= 57, 'the wrong and unanswered ones are listed');
  await shot(page, '32-simulasi-hasil');
  const st = await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); return { run: S.mockRun, hist: S.mocks[2].length }; });
  assert.equal(st.run, null); assert.equal(st.hist, 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test('suara: a word is played from the recording of its own pinyin (只 zhī ≠ 只 zhǐ)', async () => {
  const { page, errors } = await open();
  const heard = [];
  page.on('request', (r) => { const m = /\/audio\/(w|s)\/(.+)\.mp3$/.exec(decodeURIComponent(r.url())); if (m) heard.push(`${m[1]}/${m[2]}`); });
  await page.goto(`${URL}#word/${encodeURIComponent('只')}`);
  await page.waitForSelector('.worddet .wl [data-py]');
  assert.equal(await page.locator('.worddet .wl [data-py]').count(), 2, 'one sound button per reading');
  await page.locator('.worddet .wl [data-py="zhǐ"]').click();
  await page.waitForFunction(() => true);
  await page.waitForTimeout(400);
  assert.ok(heard.includes('s/zhi3'), `heard ${heard}`);
  assert.ok(!heard.includes('s/zhi1'));
  heard.length = 0;
  await page.locator('.worddet .wl [data-py="zhī"]').click();
  await page.waitForTimeout(400);
  assert.ok(heard.includes('s/zhi1'), `heard ${heard}`);
  await shot(page, '33-suara-zhi');
  // A checked whole-word recording.
  heard.length = 0;
  await page.goto(`${URL}#word/${encodeURIComponent('学习')}`);
  await page.locator('.worddet [data-py]').first().click();
  await page.waitForTimeout(400);
  assert.deepEqual(heard, ['w/学习']);
  // The setting switches back to the device voice.
  await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); S.set.voice = 'tts'; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(S)); });
  await page.reload();
  heard.length = 0;
  await page.locator('.worddet [data-py]').first().click();
  await page.waitForTimeout(400);
  assert.deepEqual(heard, []);
  assert.deepEqual(errors, []);
  await page.close();
});

test('laboratorium: twelve sets in their own group, glassware with pictures, traditional words composed', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#library`);
  const g = page.locator('details[data-group="Laboratorium"]');
  assert.match(await g.locator('summary').innerText(), /12 set/);
  assert.equal(await g.locator('.fmark').innerText(), '验');
  await g.locator('summary').click();
  await g.locator('[data-add]').first().click();
  const href = await g.locator('a.btn[href^="#deck/"]').first().getAttribute('href');
  await page.goto(`${URL}${href}`);
  await page.waitForSelector('.wrow');
  assert.ok(await page.locator('.wrow .cimg.sm').count() >= 15, 'thumbnails in the word list');
  assert.ok(await page.evaluate(async () => (await fetch('img/lab/烧杯.svg')).ok));
  await shot(page, '36-lab-deck');
  assert.deepEqual(errors, []);
  await page.close();
});

test('permesinan: a card with a picture shows it with the meaning, in the theme colour', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#library`);
  const g = page.locator('details[data-group="Permesinan"]');
  await g.locator('summary').click();
  await g.locator('[data-add]').first().click();
  const href = await g.locator('a.btn[href^="#deck/"]').first().getAttribute('href');
  await page.goto(`${URL}${href}`);
  await page.waitForSelector('.wrow');
  assert.ok(await page.locator('.wrow .cimg.sm').count() >= 10, 'thumbnails in the word list');
  await page.locator('.wrow').nth(3).scrollIntoViewIfNeeded();
  await shot(page, '34-mesin-deck');
  await page.goto(`${URL}${href.replace('#deck/', '#flash/')}`);
  // Cards come in order; find 齿轮 (gear), which has a picture, and flip it.
  for (let i = 0; i < 25 && !(await page.locator('.face.back .hzs', { hasText: '齿轮' }).count()); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); }
  await page.locator('#card').click();
  await page.waitForSelector('#card.flip');
  const img = page.locator('.face.back .cimg');
  assert.equal(await img.count(), 1);
  const st = await img.evaluate((e) => ({ mask: getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage, w: e.getBoundingClientRect().width }));
  assert.match(st.mask, /img\/mesin\/.+\.svg/);
  assert.ok(st.w > 40);
  // The front shows only the hanzi: the picture would give the meaning away.
  assert.equal(await page.locator('.face.front .cimg').count(), 0);
  const ok = await page.evaluate(async () => (await fetch('img/mesin/齿轮.svg')).ok);
  assert.ok(ok);
  await page.waitForTimeout(800);
  await shot(page, '35-mesin-card');
  assert.deepEqual(errors, []);
  await page.close();
});

test('suara: a recording heard once plays again without the network', async () => {
  // Its own server, stopped halfway, and its own context: page.route (used by open()) keeps
  // requests away from the service worker.
  const own = serve(PORT + 1);
  const base = `http://localhost:${PORT + 1}/`;
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  // The app registers its service worker on https only; localhost registers it here.
  await page.evaluate(async () => { await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready; });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 10000 });
  await page.goto(`${base}#word/${encodeURIComponent('学习')}`);
  await page.locator('.worddet [data-py]').first().click();
  const u = `audio/w/${encodeURIComponent('学习')}.mp3`;
  // (waitForFunction does not await an async predicate, so poll by hand.)
  let cached = false;
  for (let i = 0; i < 50 && !cached; i++) {
    cached = await page.evaluate(async (u) => Boolean(await (await caches.open('kartu-mandarin-audio-v1')).match(u)), u);
    if (!cached) await page.waitForTimeout(100);
  }
  assert.ok(cached, 'the recording is in the audio cache');
  // Big data fetched on demand goes to the data cache, which an app update keeps.
  await page.evaluate(() => fetch('hwr.txt').then((r) => r.text()));
  let kept = false;
  for (let i = 0; i < 50 && !kept; i++) {
    kept = await page.evaluate(async () => Boolean(await (await caches.open('kartu-mandarin-data-v1')).match('hwr.txt')));
    if (!kept) await page.waitForTimeout(100);
  }
  assert.ok(kept, 'hwr.txt is in the data cache');
  await new Promise((ok) => { own.close(ok); own.closeAllConnections?.(); });
  const size = await page.evaluate(async (u) => { const r = await fetch(u); return r.ok ? (await r.blob()).size : 0; }, u);
  assert.ok(size > 1000, 'served from the cache with the server gone');
  assert.ok(await page.evaluate(async () => (await (await fetch('hwr.txt')).text()).length > 1e6), 'handwriting data offline');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('suara kalimat: optional sentence audio from word recordings, device voice by default', async () => {
  const { page, errors } = await open();
  const heard = [];
  page.on('request', (r) => { const m = /\/audio\/(w|s)\/(.+)\.mp3$/.exec(decodeURIComponent(r.url())); if (m) heard.push(`${m[1]}/${m[2]}`); });
  const words = [['我', 'Wǒ'], ['叫', 'jiào'], ['小明', 'Xiǎo Míng'], ['，', ','], ['你', 'nǐ'], ['也', 'yě'], ['是', 'shì'], ['学生', 'xuésheng'], ['。', '.']];
  const press = () => page.evaluate((w) => {
    const b = document.createElement('button');
    b.dataset.say = w.map((x) => x[0]).join(''); b.dataset.sw = JSON.stringify(w);
    document.getElementById('app').append(b); b.click(); b.remove();
  }, words);
  await stubSpeech(page);
  await press();
  await page.waitForTimeout(400);
  assert.deepEqual(heard, [], 'the device voice by default');
  assert.ok((await page.evaluate(() => window.__said)).includes('我叫小明，你也是学生。'));
  await page.goto(`${URL}#settings`);
  await page.locator('#sentVoice input[value=rec]').check();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.sentVoice), 'rec');
  await stubSpeech(page);
  await press();
  await page.waitForTimeout(800);
  // 你也 nǐ yě is said ní yě; each word from its own pinyin.
  assert.deepEqual(heard, ['s/wo3', 's/jiao4', 's/xiao3', 's/ming2', 's/ni2', 's/ye3', 's/shi4', 's/xue2', 's/sheng5']);
  assert.ok(!(await page.evaluate(() => window.speechSynthesis.speaking)));
  assert.deepEqual(errors, []);
  await page.close();
});

test('halus: going back returns to the scroll position, a new visit starts at the top', async () => {
  const { page, errors } = await open(360);
  await page.locator('.tile').first().click();
  await page.waitForSelector('.terms li');
  const deckHash = await page.evaluate(() => location.hash);
  await page.evaluate(() => window.scrollTo(0, 1200));
  const y = await page.evaluate(() => window.scrollY);
  assert.ok(y > 600, `deck page scrolls (${y})`);
  await page.goto(`${URL}#search`);
  await page.waitForSelector('#q');
  await page.goBack();
  await page.waitForSelector('.terms li');
  await page.waitForFunction((want) => Math.abs(window.scrollY - want) < 5, y, { timeout: 2000 })
    .catch(async () => assert.equal(await page.evaluate(() => window.scrollY), y));
  // Opening the same set again from a link is a new visit.
  await page.goto(`${URL}#`);
  await page.waitForSelector('.tile');
  await page.evaluate((h) => { location.hash = h; }, deckHash);
  await page.waitForSelector('.terms li');
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.scrollY), 0);
  assert.deepEqual(errors, []);
  await page.close();
});

test('cerita bab: each HSK 1 chapter has a story, linked from its set, next goes to the next chapter', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#read/1`);
  await page.waitForSelector('#rlist .rcard');
  const nums = await page.locator('#rlist .rcard.num .rno').allInnerTexts();
  assert.equal(nums.length, 19);
  assert.deepEqual(nums.slice(0, 3), ['1', '2', '3']);
  assert.equal(await page.locator('#rlist .mockcta[href="#readp/b1-01"]').count(), 1, 'a start button points at chapter 1');
  assert.match(await page.locator('#rlist .rprog').innerText(), /0 dari 19 bab/);
  assert.equal(await page.locator('#rlist .rcard').count(), 24, '19 chapter stories and 5 extra readings');
  assert.equal(await page.locator('#rlist .meta', { hasText: 'HSK 1 ·' }).count(), 0, 'no level label in a level list');
  await shot(page, '37-cerita-bab');
  // From the HSK 1 chapter 4 set.
  await page.goto(`${URL}#library`);
  await page.locator('details[data-group="HSK 1"] summary').click();
  await page.locator('[data-add="hsk1-04"]').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.some((d) => d.src === 'hsk1-04'));
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.find((d) => d.src === 'hsk1-04').id);
  await page.goto(`${URL}#deck/${id}`);
  await page.waitForSelector('#babstory a[href="#readp/b1-04"]');
  await shot(page, '38-set-cerita-bab');
  await page.goto(`${URL}#readp/b1-04`);
  await page.waitForSelector('a.btn.wide[href="#readp/b1-05"]');
  assert.match(await page.locator('.top, header').first().innerText(), /Bab 4/i);
  assert.deepEqual(errors, []);
  await page.close();
});

test('simak cerita: plays sentence by sentence, pauses, shows text, saves the quiz; arti kalimat scores', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.goto(`${URL}#latihan/1`);
  await page.locator('a[href="#simak/1"]').click();
  await page.waitForSelector('#slist a[href="#dengarp/b1-01"]');
  assert.equal(await page.locator('#slist .rcard.num').count(), 19);
  await page.locator('#slist a[href="#dengarp/b1-01"]').click();
  await page.waitForSelector('#lplay');
  // Text starts hidden: only numbered rows.
  assert.equal(await page.locator('#ltrans .lhide').count(), 8);
  assert.equal(await page.locator('#ltrans .sent').count(), 0);
  // Stop after each sentence: one press plays exactly one sentence, the next press the next one.
  await page.locator('label[for=lstepc]').click();
  await page.locator('#lplay').click();
  await page.waitForFunction(() => new Set(window.__said).size === 1 && document.querySelector('#lplay').getAttribute('aria-pressed') === 'false');
  await page.locator('#lplay').click();
  await page.waitForFunction(() => new Set(window.__said).size === 2);
  // The stub hears both the app's say event and the speech call, so count distinct sentences.
  const said = await page.evaluate(() => [...new Set(window.__said)]);
  const all = await page.evaluate(async () => (await (await fetch('readings.json')).json()).find((p) => p.id === 'b1-01').ps.flat().map((s) => s[0]));
  assert.deepEqual(said, all.slice(0, 2));
  await page.waitForFunction(() => document.querySelector('#lpos').textContent === 'Kalimat 2 dari 8');
  // Show hanzi + pinyin + meaning; the current sentence is marked.
  await page.locator('input[name=lshow][value=tr]').check({ force: true });
  assert.equal(await page.locator('#ltrans .sent').count(), 8);
  assert.equal(await page.locator('#ltrans .lrow.now').getAttribute('data-i'), '1');
  await shot(page, '39-simak');
  // Tapping a row plays it.
  await page.locator('#ltrans .lrow[data-i="5"]').click();
  await page.waitForFunction((t) => window.__said.at(-1) === t, all[5]);
  // Quiz: the right answers are saved for this story.
  const qs = await page.evaluate(async () => (await (await fetch('readings.json')).json()).find((p) => p.id === 'b1-01').q);
  for (let k = 0; k < qs.length; k++) await page.locator(`.rq[data-k="${k}"] .opt[data-o="${qs[k].a}"]`).click();
  assert.match(await page.locator('#lres').innerText(), new RegExp(`${qs.length}/${qs.length}`));
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).listens['b1-01']);
  assert.equal(log.score, qs.length);
  await page.goto(`${URL}#simak/1`);
  await page.waitForSelector('#slist .rcard.done');
  // Arti kalimat: the sentence is said, and choosing its meaning counts as right.
  await page.goto(`${URL}#artik/2`);
  await page.waitForSelector('#stage .opt');
  const heard = await page.evaluate(() => window.__said.at(-1));
  const tr = await page.evaluate(async (zh) => { for (const p of await (await fetch('readings.json')).json()) for (const s of p.ps.flat()) if (s[0] === zh) return s[2]; return null; }, heard);
  assert.ok(tr, 'the said sentence is a reading sentence');
  const k = await page.locator('#stage .opt span').evaluateAll((els, t) => els.findIndex((e) => e.textContent === t), tr);
  assert.ok(k >= 0);
  await page.keyboard.press(String(k + 1));
  await page.waitForSelector('.feedback.ok');
  assert.match(await page.locator('.count, .drill-head, #stage').first().innerText(), /1/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('tata bahasa: list per level, a point with examples, a fill-the-gap quiz that saves its score', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.locator('a[href="#tb"]').click();
  await page.waitForSelector('#glist .rcard.num');
  const n = await page.locator('#glist .rcard.num').count();
  assert.ok(n >= 20, `HSK 1 has ${n} grammar points`);
  assert.match(await page.locator('#glist .rprog').innerText(), new RegExp(`0 dari ${n} pola`));
  await noOverflow(page);
  await shot(page, '50-tata-bahasa');
  await page.locator('#glist .rcard.num').first().click();
  await page.waitForSelector('.gpat');
  assert.ok(await page.locator('.gex li').count() >= 2);
  assert.ok(await page.locator('.gex mark.gk').count() >= 2, 'key words are marked');
  // Tapping a word shows its meaning. (Scroll first: the popup closes on scroll, and a scroll made
  // by the click itself would arrive after the tap.)
  await page.locator('.gex .w').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.locator('.gex .w').first().click();
  await page.waitForSelector('#wpop');
  await noOverflow(page);
  await shot(page, '51-pola');
  await page.goBack();
  await page.waitForSelector('#glist .rcard.done');
  // Quiz.
  await page.goto(`${URL}#tbq/1`);
  await page.waitForSelector('.gq .gap');
  for (let k = 0; k < 10; k++) {
    await page.waitForSelector('.opt:not([disabled])');
    await page.locator('.opt').first().click();
    await page.waitForSelector('#cont');
    if (k === 0) { assert.equal(await page.locator('.gfrom a').count(), 1); await shot(page, '52-kuis-tata-bahasa'); }
    await page.locator('#cont').click();
  }
  await page.waitForSelector('.score');
  const q = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).grams.q1);
  assert.equal(q.n, 10);
  assert.ok(q.best >= 0 && q.best <= 10);
  assert.deepEqual(errors, []);
  await page.close();
});

test('first run: pick a level and a daily goal, the level is added and the examples go', async () => {
  const page = await browser.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await page.waitForSelector('[data-script]');
  assert.equal(await page.locator('#tabbar a').count(), 0, 'no tab bar on the welcome screen');
  // First question: simplified or traditional hanzi (simplified is the default).
  assert.equal(await page.locator('[data-script="simp"]').getAttribute('aria-pressed'), 'true');
  await noOverflow(page);
  await shot(page, '00-welcome');
  await page.locator('[data-script="trad"]').click();
  await page.waitForSelector('#ob-skip');
  await noOverflow(page);
  await page.locator('[data-lv="2"]').click();
  await page.locator('[data-goal="2"]').click();
  await page.waitForSelector('.folder[href="#mine/HSK%202"]', { timeout: 20000 });
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')));
  assert.equal(st.welcome, false);
  assert.deepEqual([st.set.goal, st.set.newLimit, st.set.script], [40, 25, 'trad']);
  assert.ok(st.decks.length > 5 && st.decks.every((d) => d.src?.startsWith('hsk2-')), 'only HSK 2 chapters, no example sets');
  await page.reload();
  await page.waitForSelector('.tile');
  assert.equal(await page.locator('[data-script]').count(), 0, 'the welcome screen shows once');
  assert.deepEqual(errors, []);
  await page.close();
});

test('kata sering salah: a wrong answer is counted, two put the word on the list, which can be practised', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].id);
  await page.goto(`${URL}#learn/${id}`);
  for (let k = 0; k < 10; k++) {
    await page.locator('.opt').first().click();
    if (await page.locator('.opt.wrong').count()) break;
    await page.locator('#cont').click();
  }
  const missed = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].cards.filter((c) => c.miss === 1).length);
  assert.equal(missed, 1);
  await page.goto(URL);
  assert.equal(await page.locator('.hardrow').count(), 0, 'one miss is not enough');
  await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); S.decks[0].cards.find((c) => c.miss === 1).miss = 2; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(S)); });
  await page.reload();
  await page.waitForSelector('.hardrow');
  assert.match(await page.locator('.hardrow').innerText(), /1 kata sering salah/);
  await page.locator('.hardrow').click();
  await countIsN(page, '.terms li', 1);
  await noOverflow(page);
  await shot(page, '30-sulit');
  await page.locator('a.start').click();
  await page.waitForSelector('.prompt');
  assert.deepEqual(errors, []);
});

test('nada: tone pairs are heard and picked, missed pairs are counted; sandhi asks how 不, 一 and 3 + 3 are said', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.locator('a[href="#latihan"]').click();
  await page.locator('a[href="#pasnada/1"]').click();
  await page.waitForSelector('.opt');
  assert.equal(await page.locator('.opt').count(), 4);
  assert.equal(await page.locator('.prompt .hz').count(), 0, 'the word is hidden until answered');
  await page.waitForFunction(() => window.__said.length > 0);
  // Ten answers, right or wrong: each is counted under its tone pair.
  for (let k = 0; k < 10; k++) {
    await page.waitForSelector('.opt:not([disabled])');
    await page.locator('.opt').nth(k % 2 ? 0 : 1).click();
    await page.waitForSelector('#cont');
    if (k === 0) { await noOverflow(page); await shot(page, '60-pasangan-nada'); }
    await page.locator('#cont').click();
  }
  await page.waitForSelector('.score');
  const pairs = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).tonePairs);
  assert.equal(Object.values(pairs).reduce((n, [, t]) => n + t, 0), 10);
  await page.goto(`${URL}#sandhi/1`);
  await page.waitForSelector('.pyopt');
  const label = await page.locator('.prompt .label').innerText();
  assert.match(label, /不|一|Ditulis/);
  await page.locator('.opt').first().click();
  await page.waitForSelector('.feedback .why');
  assert.match(await page.locator('.feedback .why').innerText(), /nada|ringan|akhir/);
  await noOverflow(page);
  await shot(page, '61-perubahan-nada');
  assert.deepEqual(errors, []);
  await page.close();
});

test('kata penggolong: 一 ＿ noun, four choices, the phrase and the rule after the answer', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.locator('a[href="#latihan"]').click();
  await page.locator('a[href="#liang/1"]').click();
  await page.waitForSelector('.liangq');
  assert.equal(await page.locator('.opt').count(), 4);
  assert.match(await page.locator('.liangq').innerText(), /^一/);
  for (let k = 0; k < 10; k++) {
    await page.waitForSelector('.opt:not([disabled])');
    await page.locator('.opt').nth(k % 4).click();
    await page.waitForSelector('#cont');
    // The answer shown is the whole phrase, said aloud, with what the measure word counts.
    assert.match(await page.locator('.feedback .ans').innerText(), /^一\p{Script=Han}{2,}/u);
    assert.ok((await page.locator('.feedback .why').innerText()).length > 10);
    if (k === 0) { await noOverflow(page); await shot(page, '62-kata-penggolong'); }
    await page.locator('#cont').click();
  }
  await page.waitForSelector('.score');
  assert.ok(await page.evaluate(() => window.__said.some((h) => /^一/.test(h))));
  assert.deepEqual(errors, []);
  await page.close();
});

test('bentuk hanzi: simplified by default; Tradisional shows traditional hanzi in place, and search takes either', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#deck/${id}`);
  await page.waitForSelector('.terms .h');
  let terms = (await page.locator('.terms .h').allInnerTexts()).join(' ');
  assert.match(terms, /我们/);
  await page.goto(`${URL}#settings`);
  assert.equal(await page.locator('#script input[value="simp"]').isChecked(), true);
  await page.locator('#script label', { hasText: 'Tradisional' }).click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.script), 'trad');
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('trad')), true);
  // The settings page shows an icon beside each group title.
  assert.ok(await page.locator('.set-h svg').count() >= 6);
  await page.goto(`${URL}#deck/${id}`);
  await page.waitForFunction(() => [...document.querySelectorAll('.terms .h')].some((el) => el.textContent.includes('我們')));
  terms = (await page.locator('.terms .h').allInnerTexts()).join(' ');
  assert.doesNotMatch(terms, /我们/);
  assert.match(terms, /你好/); // written the same in both
  await noOverflow(page);
  await shot(page, '63-tradisional');
  await page.goto(`${URL}#search`);
  for (const q of ['學習', '学习']) {
    await page.fill('#q', q);
    await page.waitForFunction(() => /學習/.test(document.querySelector('#res .wrow')?.textContent || ''));
  }
  // Back to Sederhana: simplified again.
  await page.goto(`${URL}#settings`);
  await page.locator('#script label', { hasText: 'Sederhana' }).click();
  await page.goto(`${URL}#deck/${id}`);
  await page.waitForSelector('.terms .h');
  assert.match((await page.locator('.terms .h').allInnerTexts()).join(' '), /我们/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('bagikan: shared long text opens Tambah bacaan filled in, saved simplified; a shared word opens Cari Kata', async () => {
  const { page, errors } = await open();
  const shared = (q) => `${URL.replace(/#.*$/, '')}?${new URLSearchParams(q)}`;
  await page.goto(shared({ title: '週末', text: '今天天氣很好，我們去公園玩。\nhttps://example.com/a' }));
  await page.waitForSelector('#rshared');
  assert.equal(await page.inputValue('#rx'), '今天天氣很好，我們去公園玩。');
  assert.equal(await page.inputValue('#rt'), '週末');
  assert.equal(await page.evaluate(() => location.search), '', 'the shared text leaves the address');
  await noOverflow(page);
  await shot(page, '64-bagikan');
  await page.click('#rsave');
  await page.waitForSelector('button.w[data-w="天气"]');
  const own = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).myReads?.[0] || null);
  assert.equal(own?.text, '今天天气很好，我们去公园玩。');
  await page.goto(shared({ text: '學習' }));
  await page.waitForFunction(() => location.hash === '#search' && /学习/.test(document.querySelector('#res .wrow')?.textContent || ''));
  await page.goto(shared({ text: 'hello world' }));
  await page.waitForFunction(() => /tidak berisi hanzi/.test(document.body.textContent));
  assert.deepEqual(errors, []);
  await page.close();
});

/** A WAV file of a voice-like sound: a level syllable, a pause, a falling one (医院 yīyuàn, tones 1 + 4). */
function toneWav() {
  const sr = 16000;
  const parts = [[0.25, 0], [0.32, () => 250], [0.07, 0], [0.38, (t) => 300 * (160 / 300) ** t], [0.6, 0]];
  const out = [];
  let ph = 0;
  for (const [sec, f] of parts) {
    const n = Math.round(sec * sr);
    for (let i = 0; i < n; i++) {
      if (!f) { out.push(0); continue; }
      ph += (2 * Math.PI * f(i / n)) / sr;
      const env = Math.min(1, i / 300, (n - i) / 300);
      out.push(env * (0.5 * Math.sin(ph) + 0.25 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph)));
    }
  }
  const buf = Buffer.alloc(44 + out.length * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + out.length * 2, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(out.length * 2, 40);
  out.forEach((v, i) => buf.writeInt16LE(Math.round(v * 32000), 44 + i * 2));
  const file = join(mkdtempSync(join(tmpdir(), 'km-')), 'yiyuan.wav');
  writeFileSync(file, buf);
  return file;
}

test('perkiraan nada: a recording on the word page gets each syllable\'s tone, with the expected shape beside it', async () => {
  // Chromium's fake microphone plays the file in a loop; recording for the length of one loop.
  const b = await chromium.launch({ ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${toneWav()}`] });
  const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await page.goto(`${URL}#word/${encodeURIComponent('医院')}`);
  await page.click('[data-rec]');
  await page.waitForTimeout(1600);
  await page.click('[data-rec]');
  await page.waitForSelector('.tonefb .tf', { timeout: 15000 });
  assert.equal(await page.locator('.tonefb .tf').count(), 2);
  assert.match(await page.locator('.tonefb .tfh').innerText(), /dari 2 tepat/);
  assert.equal(await page.locator('.tonefb .tf .ideal').count(), 2);
  assert.ok(await page.locator('.tonefb .tf .you').count() >= 1);
  await noOverflow(page);
  await shot(page, '65-perkiraan-nada');
  assert.deepEqual(errors, []);
  await b.close();
});

test('cari dengan menggambar: Tulis opens a pad; drawn strokes suggest hanzi; picking one searches it', async () => {
  const { page, errors } = await open();
  const { readFileSync } = await import('node:fs');
  await page.goto(`${URL}#search`);
  await page.locator('#hw-toggle').click();
  assert.equal(await page.locator('#hw-toggle').getAttribute('aria-expanded'), 'true');
  await page.waitForSelector('#hw-cands p:not(:has-text("Memuat"))', { timeout: 30000 });
  assert.ok(await page.locator('#hw-undo').isDisabled());
  const box = await page.locator('#hw-canvas').boundingBox();
  const draw = async (ch) => {
    for (const m of JSON.parse(readFileSync(`node_modules/hanzi-writer-data/${ch}.json`, 'utf8')).medians) {
      // the guide square sits in the middle of the pad, as tall as the pad
      const ox = box.x + (box.width - box.height) / 2;
      const pts = m.map(([x, y]) => [ox + (x / 1024) * box.height, box.y + ((900 - y) / 1024) * box.height]);
      await page.mouse.move(...pts[0]); await page.mouse.down();
      for (const q of pts.slice(1)) await page.mouse.move(...q, { steps: 2 });
      await page.mouse.up();
    }
    await page.waitForSelector('#hw-cands[aria-busy="false"]');
  };
  const settle = () => page.waitForSelector('#hw-cands[aria-busy="false"]');
  await draw('学');
  assert.equal(await page.locator('.hw-c').first().innerText(), '学');
  // The best guess already stands in the box, with its results, before any hanzi is tapped.
  assert.equal(await page.inputValue('#q'), '学');
  await page.waitForFunction(() => document.querySelector('#res .terms li .h')?.textContent === '学');
  assert.equal(await page.locator('.hw-c.cur').innerText(), '学');
  await noOverflow(page);
  await shot(page, '66-cari-tulis');
  // Batalkan takes back one stroke at a time; 7 of 8 strokes still suggest 学 (it matches the start).
  await page.locator('#hw-undo').click(); await settle();
  assert.ok((await page.locator('.hw-c').allInnerTexts()).includes('学'));
  for (let k = 0; k < 7; k++) await page.locator('#hw-undo').click();
  assert.ok(await page.locator('#hw-undo').isDisabled());
  assert.equal(await page.locator('.hw-c').count(), 0);
  assert.equal(await page.inputValue('#q'), '', 'no strokes, no guess in the box');
  await draw('人');
  assert.equal(await page.inputValue('#q'), '人');
  await page.locator('#hw-clear').click();
  assert.equal(await page.locator('.hw-c').count(), 0);
  assert.equal(await page.inputValue('#q'), '');
  await draw('习');
  await page.locator('.hw-c', { hasText: '习' }).first().click();
  await draw('学');
  assert.equal(await page.inputValue('#q'), '习学', 'a tapped hanzi stays; the next guess follows it');
  await page.locator('.hw-c').first().click();
  assert.equal(await page.inputValue('#q'), '习学');
  assert.equal(await page.locator('.hw-c').count(), 0, 'the pad is cleared for the next hanzi');
  await page.waitForSelector('#res .terms li');
  // ⌫ deletes the last character of the query; the results keep room above the docked pad.
  await page.locator('#hw-back').click();
  assert.equal(await page.inputValue('#q'), '习');
  await page.waitForFunction(() => document.querySelector('#res .terms li .h')?.textContent === '习');
  const padTop = (await page.locator('#hw').boundingBox()).y;
  // Scroll to the end until it stays there: results drawn again once the full dictionary or the
  // traditional table has loaded start with stand-in row heights (content-visibility).
  for (let k = 0, y = -1; k < 10; k++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(150);
    const now = await page.evaluate(() => scrollY);
    if (now === y) break;
    y = now;
  }
  const last = await page.locator('#res li').last().boundingBox();
  assert.ok(last.y + last.height <= padTop + 1, `the last result can be scrolled above the pad: ${JSON.stringify({ last, padTop, page: await page.evaluate(() => [scrollY, innerHeight, document.documentElement.scrollHeight, document.querySelector('.page').style.paddingBottom, document.querySelectorAll('#res li').length]) })}`);
  // Ketik swaps the pad for the keyboard; Tulis brings it back.
  await page.locator('#hw-kbd').click();
  assert.ok(await page.locator('#hw').isHidden());
  assert.equal(await page.evaluate(() => document.activeElement.id), 'q');
  await page.locator('#hw-toggle').click();
  assert.ok(await page.locator('#hw').isVisible());
  // Tapping the text box also hides the pad.
  await page.locator('#q').click();
  assert.ok(await page.locator('#hw').isHidden());
  assert.deepEqual(errors, []);
  await page.close();
});

test('dikte dan simulasi: hanzi answers can be written on the same pad as Cari', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const { readFileSync } = await import('node:fs');
  // Draw a hanzi from its medians on the pad (the guide square is as tall as the pad, centred).
  const draw = async (ch) => {
    await page.locator('#hw-cands p:not(:has-text("Memuat"))').first().waitFor({ state: 'attached', timeout: 30000 });
    const box = await page.locator('#hw-canvas').boundingBox();
    const ox = box.x + (box.width - box.height) / 2;
    for (const m of JSON.parse(readFileSync(`node_modules/hanzi-writer-data/${ch}.json`, 'utf8')).medians) {
      const pts = m.map(([x, y]) => [ox + (x / 1024) * box.height, box.y + ((900 - y) / 1024) * box.height]);
      await page.mouse.move(...pts[0]); await page.mouse.down();
      for (const q of pts.slice(1)) await page.mouse.move(...q, { steps: 2 });
      await page.mouse.up();
    }
    await page.locator('#hw-cands[aria-busy="false"]').first().waitFor({ state: 'attached' });
  };
  // Every hanzi but the last is tapped in the row; the last is left as the live guess.
  const write = async (chars) => {
    for (const [j, ch] of chars.entries()) {
      await draw(ch);
      if (j < chars.length - 1) { await page.locator(`.hw-c[data-ch="${ch}"]`).click(); await page.locator('#hw-undo:disabled').first().waitFor({ state: 'attached' }); }
    }
  };
  await page.goto(`${URL}#dikte/1`);
  await page.locator('#ans').first().waitFor({ state: 'attached' });
  await page.locator('#dmode').click(); // Jawab: tulis hanzi
  await page.locator('#dmode[aria-pressed="true"]').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('#hw-toggle').getAttribute('aria-expanded'), 'false', 'with a mouse the keyboard comes first');
  const han = await page.evaluate(async () => {
    const all = await (await fetch('readings.json')).json();
    const hint = document.querySelector('#hinttext').textContent;
    for (const p of all) for (const para of p.ps) for (const s of para) if (s[2] === hint) return [...s[1].map((t) => t[0]).join('')].filter((c) => /\p{Script=Han}/u.test(c));
    return null;
  });
  // Type the start, write the last two hanzi by hand.
  await page.fill('#ans', han.slice(0, -2).join(''));
  await page.locator('#hw-toggle').click();
  assert.equal(await page.locator('#hw-toggle').getAttribute('aria-expanded'), 'true');
  assert.ok(await page.evaluate(() => document.body.classList.contains('hwdock')));
  await write(han.slice(-2));
  assert.equal(await page.inputValue('#ans'), han.join(''), 'the guess for the last hanzi already stands in the box');
  await noOverflow(page);
  await shot(page, '69-dikte-tulis');
  // Periksa is scrolled up above the docked pad.
  const chk = await page.locator('#f button.primary').boundingBox();
  assert.ok(chk.y + chk.height <= (await page.locator('#hw').boundingBox()).y + 1, 'Periksa above the pad');
  await page.locator('#f button.primary').click();
  assert.match(await page.locator('#fb .feedback').innerText(), /Benar/);
  assert.ok(await page.locator('#hw').isHidden(), 'the pad goes away with the answer');
  assert.ok(!(await page.evaluate(() => document.body.classList.contains('hwdock'))));
  // Old pads are let go: a pad for every sentence must not keep the ones before alive (a canvas is
  // several MB on a sharp phone screen). Counted with the DevTools protocol after a garbage collection.
  const cdp = await page.context().newCDPSession(page);
  const canvases = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { result: proto } = await cdp.send('Runtime.evaluate', { expression: 'HTMLCanvasElement.prototype', objectGroup: 'leak' });
    const { objects } = await cdp.send('Runtime.queryObjects', { prototypeObjectId: proto.objectId, objectGroup: 'leak' });
    const { result } = await cdp.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: 'function () { return this.length; }', returnByValue: true, objectGroup: 'leak' });
    await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'leak' });
    return result.value;
  };
  for (let n = 0; n < 4; n++) {
    await page.locator('#cont').click();
    await page.locator('#hw-canvas').waitFor();
    await page.locator('#idk').click();
  }
  assert.ok(await canvases() <= 2, `old pads are not kept: ${await canvases()} canvases`);
  await cdp.detach();
  // The next sentence opens with the pad again; tapping the box brings the keyboard back.
  await page.locator('#cont').click();
  await page.locator('#hw-canvas').first().waitFor({ state: 'attached' });
  await page.locator('#ans').click();
  assert.ok(await page.locator('#hw').isHidden());
  assert.equal(await page.locator('#hw-toggle').getAttribute('aria-expanded'), 'false');

  // Simulasi: the hanzi for a pinyin word.
  await page.goto(`${URL}#latihan/2`);
  await page.locator('.mockcta').click();
  await page.locator('#go').click();
  await page.locator('.mockbar').first().waitFor({ state: 'attached' });
  await page.locator('#grid').click();
  await page.locator('.qgrid').nth(2).locator('.qn').nth(5).click();
  await page.locator('#wh').first().waitFor({ state: 'attached' });
  const q = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('kartu-mandarin.v1')).mockRun; return { k: r.k, answer: r.mock.qs[r.k].answer }; });
  await page.locator('#hw-toggle').click();
  await write([...q.answer]);
  assert.equal(await page.inputValue('#wh'), q.answer);
  const saved = await page.evaluate((k) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).mockRun.answers[k], q.k);
  assert.equal(saved, q.answer, 'a written answer is kept like a typed one');
  await noOverflow(page);
  const nav = await page.locator('.mocknav').boundingBox();
  assert.ok(nav.y + nav.height <= (await page.locator('#hw').boundingBox()).y + 1, 'Berikutnya above the pad');
  await shot(page, '70-simulasi-tulis');
  await page.locator('#next').click();
  await page.locator('#wh').first().waitFor({ state: 'attached' });
  assert.equal(await page.inputValue('#wh'), '');
  assert.ok(await page.locator('#hw-canvas').isVisible(), 'the pad stays the way of writing');
  await page.locator('#prev').click();
  assert.equal(await page.inputValue('#wh'), q.answer);
  // A question without a hanzi box has no pad.
  await page.locator('#grid').click();
  await page.locator('.qgrid').nth(2).locator('.qn').first().click();
  await page.locator('#build').first().waitFor({ state: 'attached' });
  assert.equal(await page.locator('#hw').count(), 0);
  assert.ok(!(await page.evaluate(() => document.body.classList.contains('hwdock'))));
  assert.equal(await page.evaluate(() => document.querySelector('.page').style.paddingBottom), '');
  assert.deepEqual(errors, []);
});

test('riwayat: Cari Kata with an empty box lists the words opened lately; clearing can be taken back', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#search`);
  assert.equal(await page.locator('.hist-head').count(), 0, 'no history yet');
  for (const w of ['学习', '朋友', '学习']) { await page.goto(`${URL}#word/${encodeURIComponent(w)}`); await page.waitForSelector('.top h1'); }
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); s.lastQuery = ''; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s)); });
  await page.goto(`${URL}#search`);
  await page.fill('#q', '');
  await page.waitForSelector('.hist-head');
  // newest first, each word once
  assert.deepEqual(await page.locator('#res .wrow .h').allInnerTexts(), ['学习', '朋友']);
  await noOverflow(page);
  await page.locator('#hist-clear').click();
  assert.equal(await page.locator('#res .wrow').count(), 0);
  await page.locator('#hist-undo').click();
  assert.equal(await page.locator('#res .wrow').count(), 2);
  // typing replaces the history with results
  await page.fill('#q', 'pengyou');
  await page.waitForFunction(() => !document.querySelector('.hist-head') && document.querySelector('#res .wrow'));
  // ← from a word opened from the results keeps the query; a fresh visit starts empty.
  await page.fill('#q', 'makan');
  await page.waitForFunction(() => /吃/.test(document.querySelector('#res .wrow')?.textContent || ''));
  await page.locator('#res .wrow').first().click();
  await page.waitForSelector('.top h1');
  await page.locator('header.top a.icon[aria-label="Kembali"]').click();
  await page.waitForSelector('#q');
  assert.equal(await page.inputValue('#q'), 'makan');
  await page.goto(`${URL}#`);
  await page.waitForSelector('.tile');
  await page.locator('a.searchbar').click();
  await page.waitForSelector('#q');
  assert.equal(await page.inputValue('#q'), '', 'opening Cari Kata again starts empty');
  await page.waitForSelector('.hist-head');
  assert.deepEqual(errors, []);
  await page.close();
});

test('cari dengan menggambar di layar sentuh: the pad is open from the start, docked at the bottom, and the bar below is hidden', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await page.goto(`${URL}#search`);
  await page.waitForSelector('#hw-cands p:not(:has-text("Memuat"))', { timeout: 30000 });
  const pad = await page.locator('#hw').boundingBox();
  assert.ok(Math.abs(pad.y + pad.height - 844) < 2, 'docked at the bottom');
  assert.ok(await page.locator('.tabbar').isHidden());
  assert.notEqual(await page.evaluate(() => document.activeElement.id), 'q', 'no keyboard over the pad');
  await noOverflow(page);
  await shot(page, '67-cari-papan-tulis');
  await page.goto(`${URL}#library`);
  await page.waitForSelector('.tabbar');
  assert.ok(await page.locator('.tabbar').isVisible(), 'the bar comes back on other pages');
  assert.ok(await page.locator('#hw').count() === 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
