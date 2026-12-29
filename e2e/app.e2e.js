// Browser tests: first run, home, sets, the study modes, statistics, and the Android shell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syllables, baseOf, toneOf } from '../web/lib/pinyin.js';
import { URL, browser, open, skipWelcome, stubSpeech, shot, noOverflow, deckId, countIsN, exactOpt, countIs, card, device, seed, state, makeSet, KEY } from './helpers.js';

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
  assert.equal(await page.locator('#app .opt').count(), 4);
  // Pinyin is an optional help on a word.
  assert.equal(await page.locator('.pt-py').count(), 0);
  await page.locator('#pt-py').click();
  await page.waitForSelector('.pt-py');
  // An answer is marked: the right meaning green.
  await page.locator('#app .opt').first().click();
  await page.waitForSelector('#app .opt.right');
  // Then a sentence to hear, and one to put in order.
  await page.waitForSelector('.pt-step:has-text("soal 2 dari 8")');
  assert.equal(await page.locator('#pt-play').count(), 1, 'listening');
  assert.equal(await page.locator('.pt-word').count(), 0, 'no hanzi while listening');
  await page.locator('#pt-idk').click();
  await page.waitForSelector('.pt-step:has-text("soal 3 dari 8")');
  const tiles = await page.locator('#app .bank .wtile').count();
  assert.ok(tiles >= 4 && tiles <= 8, `${tiles} tiles`);
  assert.ok(await page.locator('#pt-check').isDisabled());
  for (let k = 0; k < tiles; k++) await page.locator('#app .bank .wtile:not([disabled])').first().click();
  await page.locator('#pt-check').click();
  await page.waitForSelector('#build.ok, #build.bad');
  // Not knowing the next ones makes 5 of 8 out of reach: the test stops at HSK 1.
  for (let k = 0; k < 8; k++) {
    await page.waitForFunction(() => document.querySelector('#pt-go') || !document.querySelector('#app .opt[disabled], #pt-idk[disabled]'));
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
  await countIsN(page, '.tile', 2);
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
  assert.ok(await page.locator('.card-wrap.out-r .stamp.yes').count(), 'known card flies right with a stamp');
  assert.ok(await page.locator('#yes.hit').count());
  await page.keyboard.press('1');
  assert.ok(await page.locator('.card-wrap.out-l .stamp.no').count(), 'still-learning card flies left');
  await countIs(page, /3 \/ 30[\s\S]*1 masih dipelajari[\s\S]*1 sudah tahu/);
  assert.ok(await page.locator('#c-no.bump').count(), 'the tally pulses');
  for (let i = 0; i < 28; i++) await page.locator('#yes').click();
  await page.waitForSelector('#again-still');
  await page.locator('#again-still').click();
  assert.match(await page.locator('.count').innerText(), /1 \/ 1/);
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
  assert.equal(await page.locator('#card .front [data-cstar]').getAttribute('aria-pressed'), 'true');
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
  const starred = await page.locator('#card .back [data-cstar]').getAttribute('aria-pressed');
  await page.keyboard.press('Enter');
  assert.notEqual(await page.locator('#card .back [data-cstar]').getAttribute('aria-pressed'), starred, 'Enter pressed the focused star');
  assert.ok(await page.locator('#card.flip').count(), 'and did not flip the card');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#card.flip').count(), 0, 'Balik kartu flips back');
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
  assert.equal(await page.locator('.wayring').first().getAttribute('aria-label'), 'HSK 1: 0 dari 15 bab lulus, 0 bintang');
  await shot(page, '16-stats');
  await page.locator('.wayring').nth(1).click(); // its chapters
  await page.waitForSelector('.map[data-lv="2"]');
  assert.deepEqual(errors, []);
});

test('learn: multiple choice, then writing pinyin with tone numbers', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#learn/${id}`);
  await page.waitForSelector('#app .opt');
  await shot(page, '5-learn-mc');
  // Answer every multiple-choice question in the round correctly.
  for (let k = 0; k < 7; k++) {
    const h = await page.locator('#app .prompt .tzgs').innerText().catch(() => null);
    if (!h) break;
    const c = await card(page, h.replace(/\s/g, ''));
    await (await exactOpt(page, c.m)).click();
    assert.ok(await page.locator('#app .feedback.ok').count());
    await page.locator('#cont').click();
  }
  // Round summary, then the next round starts with written questions for those cards.
  await page.locator('#go').click();
  let wrote = false;
  for (let k = 0; k < 30 && !wrote; k++) {
    if (await page.locator('#ans').count()) {
      const h = (await page.locator('#app .prompt .tzgs').innerText()).replace(/\s/g, '');
      const c = await card(page, h);
      const numbered = syllables(c.p).map((x) => baseOf(x.text) + toneOf(x.text)).join(''); // e.g. dui4bu5qi3
      await shot(page, '6-learn-write');
      await page.fill('#ans', numbered);
      await page.keyboard.press('Enter');
      assert.ok(await page.locator('#app .feedback.ok').count(), `pinyin ${numbered} for ${c.p}`);
      assert.equal(await page.locator('#ans').isVisible(), false); // the answer takes the place of the field
      await shot(page, '6-learn-written');
      assert.equal((await card(page, h)).lv, 2);
      wrote = true;
    } else if (await page.locator('#go').count()) {
      await page.locator('#go').click(); // another round summary: the order is random
    } else {
      // Answer correctly, so every card moves on to its written question (a wrong answer sends it back).
      const c = await card(page, (await page.locator('#app .prompt .tzgs').innerText()).replace(/\s/g, ''));
      await (await exactOpt(page, c.m)).click();
      await page.locator('#cont').click();
    }
    if (!wrote) await page.waitForSelector('#ans, #app .opt, #go');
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
  assert.match(await page.locator('.fact').first().innerText(), /^15\s+kata baru$/, 'nothing learned yet');
  await page.locator('a[href="#review/all"]').click();
  await page.waitForSelector('#show');
  await page.locator('#show').click();
  await shot(page, '9-review');
  assert.equal(await page.locator('[data-r]').count(), 4);
  assert.match(await page.locator('[data-r="2"]').innerText(), /1 hr/);
  const h = (await page.locator('#app .face .tzgs').first().innerText()).replace(/\s/g, '');
  await page.locator('[data-r="2"]').click();
  const c = await card(page, h);
  assert.equal(c.ivl, 1);
  assert.equal(c.reps, 1);
  assert.ok(c.due > Date.now());
  assert.deepEqual(errors, []);
});

test('editor imports a pasted list and backup restores it', async () => {
  const { page, errors } = await open();
  await page.locator('#tabbar a[href="#mine"]').click();
  await page.locator('#app a[href="#new"]').click();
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
  // With many sets the home page stays short: three of them, and the way to all.
  assert.equal(await page.locator('.tile').count(), 3);
  await shot(page, '10-home-with-hsk');
  await noOverflow(page);
  // "Set saya" lists the level's sets in order, without the "HSK 1 · " prefix.
  await page.locator('a', { hasText: `Semua (${n + 2})` }).click();
  await page.locator('.tools.tabs .chip', { hasText: `HSK 1 ${n}` }).click();
  await page.waitForSelector('.tools.tabs .chip[href="#mine/HSK%201"][aria-current="page"]');
  const rows = await page.locator('.tile.row h3').allInnerTexts();
  assert.equal(rows.length, n);
  assert.deepEqual(rows.slice(0, 2), ['Salam & Ungkapan', 'Orang & Keluarga']);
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
  await page.waitForSelector('.tile', { timeout: 20000 });
  assert.match(await page.locator('h2.sec').first().innerText(), /^Set terakhir\s+Semua \(\d+\)$/);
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
    await page.locator('#app .opt').first().click();
    if (await page.locator('#app .opt.wrong').count()) break;
    await page.locator('#cont').click();
  }
  const missed = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].cards.filter((c) => c.miss === 1).length);
  assert.equal(missed, 1);
  await page.goto(URL);
  await page.waitForSelector('.duo');
  assert.equal(await page.locator('a[href="#deck/sulit"]').count(), 0, 'one miss is not enough');
  await page.evaluate(() => { const S = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); S.decks[0].cards.find((c) => c.miss === 1).miss = 2; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(S)); });
  await page.reload();
  assert.match(await page.locator('a[href="#deck/sulit"]').innerText(), /^1\s+sering salah$/);
  await page.locator('a[href="#deck/sulit"]').click();
  await countIsN(page, '.terms li', 1);
  await noOverflow(page);
  await shot(page, '30-sulit');
  await page.locator('a.start').click();
  await page.waitForSelector('#app .prompt');
  assert.deepEqual(errors, []);
});

test('tes: another word is not a slip of the pen; Atur ulang kemajuan also empties the list of missed words', async () => {
  const page = await device(null);
  const id = await makeSet(page, 'Sifat', '大 | da4 | besar\n懒 | lan3 | malas\n猫 | mao1 | kucing');
  await page.evaluate((h) => { location.hash = h; }, `#test/${id}`);
  await page.waitForSelector('#cfg');
  for (const t of ['mc', 'mcr', 'tf', 'py']) await page.locator(`[name=t][value=${t}]`).uncheck();
  await page.locator('[name=t][value=wm]').check();
  await page.locator('#cfg button.primary').click();
  const typed = { 大: 'benar', 懒: 'malam', 猫: 'kuching' }; // two other words, one slip
  for (const q of await page.locator('.tq').all()) await q.locator('input').fill(typed[(await q.locator('.hz').innerText()).trim()]);
  await page.locator('#test .btn.primary').click();
  await page.waitForSelector('.score');
  assert.match(await page.locator('.score').innerText(), /1 dari 3 benar/);
  assert.match(await page.locator('#app').innerText(), /Jawaban Anda: benar/);
  // The two missed words get onto the list, then the set is reset.
  await seed(page, (S) => { S.decks.find((d) => d.id === id).cards.forEach((c) => { if (c.miss) c.miss = 2; c.star = true; }); });
  assert.match(await page.locator('a[href="#deck/sulit"]').innerText(), /^2\s+sering salah$/);
  await page.goto(`${URL}#deck/${id}`);
  await page.locator('#reset').click();
  await page.locator('#dlg-yes').click();
  // The answer reaches the app a moment after the click; opening the next page at once would come before it.
  await page.waitForFunction(([k, set]) => JSON.parse(localStorage.getItem(k)).decks.find((d) => d.id === set).cards.every((c) => !c.miss), [KEY, id]);
  await page.goto(URL);
  await page.waitForSelector('.tile');
  assert.equal(await page.locator('a[href="#deck/sulit"]').count(), 0);
  const { cards } = (await state(page)).decks.find((d) => d.id === id);
  assert.ok(cards.every((c) => !c.miss && !c.reps && c.star), 'stars stay');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
