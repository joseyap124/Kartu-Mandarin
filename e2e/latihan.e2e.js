// Browser tests: practice. Writing, sentences, exams, grammar, measure words, sets with pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL, browser, open, skipWelcome, stubSpeech, shot, noOverflow, deckId, textIs, card, rightTiles, fakeEar, landed } from './helpers.js';

/** Waits for the empty writing square of the next hanzi. */
const freshPad = async (page) => {
  // The next hanzi gets a fresh drawing board shortly after the previous one is finished.
  await page.waitForFunction(() => { const s = document.querySelector('#pad svg'); return s && !s.dataset.used && s.querySelector(':scope > g path'); });
  await landed(page);
  await page.evaluate(() => { document.querySelector('#pad svg').dataset.used = '1'; });
};
/** Draws the strokes `from` to `to` of a hanzi along their paths. */
const drawAlong = async (page, ch, from = 0, to = 99) => {
  const data = await page.evaluate((ch) => fetch(`hanzi/${ch.codePointAt(0).toString(16)}.json`).then((r) => r.json()), ch);
  for (const median of data.medians.slice(from, to)) {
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
};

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
    await freshPad(page);
    if (ch === '你') await shot(page, '12-write');
    await drawAlong(page, ch);
    await page.waitForSelector(`#wdone .good >> text=${ch}`);
  }
  await page.waitForSelector('#app .feedback.ok');
  assert.match(await page.locator('#app .feedback').innerText(), /Sempurna/);
  await shot(page, '13-write-done');
  await page.locator('#cont').click();
  assert.match(await page.locator('.score').innerText(), /100%/);
  assert.deepEqual(errors, []);
});

test('write: Lewati is quicker than the example, or than the next hanzi, and neither gets in the way later', async () => {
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
  await freshPad(page);
  await page.locator('#demo').click();
  await page.waitForTimeout(300);
  await page.locator('#skip').click(); // the example of 你 goes on, out of sight
  await freshPad(page);
  await drawAlong(page, '好', 0, 2);
  await page.waitForTimeout(3600); // by now it is over, and must not begin 好 anew
  await drawAlong(page, '好', 2);
  await page.waitForSelector('#wdone .good >> text=好');
  await page.locator('#skip').click(); // finished: only on to the answer sooner
  await page.waitForSelector('#app .feedback.bad', { timeout: 300 });
  assert.match(await page.locator('#app .feedback').innerText(), /^1 hanzi dilewati/);
  await page.waitForTimeout(700);
  await page.locator('#cont').click();
  assert.match(await page.locator('.score').innerText(), /^0%[\s\S]*0 dari 1/);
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
  await page.waitForSelector('#app .feedback.ok');
  assert.match(await page.locator('#app .feedback').innerText(), /Bagus! 1 kali belum terbaca/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.writeFree), true, 'the choice is kept');
  assert.deepEqual(errors, []);
});

test('write: the square fills the room on the screen, with every button in sight; it follows a turned phone', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.evaluate((id) => {
    const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1'));
    const d = s.decks.find((x) => x.id === id);
    d.cards = d.cards.filter((c) => c.h === '你好');
    localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s));
  }, id);
  const pad = () => page.evaluate(() => {
    const p = document.querySelector('#pad').getBoundingClientRect();
    return { side: Math.round(p.width), height: Math.round(p.height), left: Math.round(p.left), seen: Math.max(p.bottom, document.querySelector('#skip').getBoundingClientRect().bottom) <= innerHeight, scroll: document.documentElement.scrollHeight - innerHeight };
  });
  for (const [w, h, least] of [[420, 933, 370], [360, 800, 310], [393, 780, 340], [360, 640, 240], [1280, 800, 400]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(URL); await page.goto(`${URL}#write/${id}`);
    for (const free of [false, true]) {
      await page.locator('.wmode label').nth(free ? 1 : 0).click();
      await page.waitForSelector(free ? '#pad canvas' : '#pad svg');
      const got = await pad(); const at = `${w}×${h} ${free ? 'Bebas' : 'Per goresan'}: ${JSON.stringify(got)}`;
      assert.ok(got.side >= least && got.side === got.height, at);
      assert.ok(got.left >= 24, `clear of the edge, where Android takes a stroke for its Back gesture: ${at}`);
      assert.ok(got.seen && got.scroll <= 0, `everything on the screen: ${at}`);
    }
  }
  // The other way of writing is picked while Bebas still loads its data: its pad must not turn up afterwards.
  await page.setViewportSize({ width: 420, height: 933 });
  let loaded = false;
  await page.route('**/hwr.txt', async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue(); loaded = true; });
  await page.goto(URL); await page.goto(`${URL}#write/${id}`);
  await page.locator('.wmode label').first().click();
  await page.waitForFunction(() => document.querySelector('#pad svg > g path'));
  for (let n = 0; n < 40 && !loaded; n++) await page.waitForTimeout(50);
  assert.ok(loaded, 'the data came after the choice');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#pad canvas').count(), 0);
  // Turned while 你 is being written: the square and its strokes take the new size, and writing goes on.
  const data = await page.evaluate(() => fetch('hanzi/4f60.json').then((r) => r.json()));
  const write = async (medians) => {
    for (const median of medians) {
      const pts = await page.evaluate((median) => {
        const ctm = document.querySelector('#pad svg > g path').getScreenCTM();
        return median.map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(ctm); return [p.x, p.y]; });
      }, median);
      await page.mouse.move(...pts[0]); await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(...p, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(120);
    }
  };
  await write(data.medians.slice(0, 3));
  await page.setViewportSize({ width: 860, height: 400 });
  await page.waitForFunction(() => { const p = document.querySelector('#pad'); const s = p.querySelector('svg'); return p.clientWidth < 320 && Number(s.getAttribute('width')) === p.clientWidth; });
  const side = await page.evaluate(() => ({ pad: document.querySelector('#pad').getBoundingClientRect().toJSON(), skip: document.querySelector('#skip').getBoundingClientRect().toJSON(), h: innerHeight }));
  assert.ok(side.pad.left > side.skip.right && side.pad.bottom <= side.h && side.skip.bottom <= side.h, 'in landscape the square stands beside the word and the buttons');
  await page.evaluate(() => { document.querySelector('#pad svg').dataset.used = '1'; });
  await write(data.medians.slice(3));
  await page.waitForSelector('#wdone .good >> text=你');
  // A hanzi that is left out is called that, not a wrong stroke.
  await freshPad(page);
  await page.locator('#skip').click();
  await textIs(page, '#fb .feedback', /^1 hanzi dilewati\. Silakan coba lagi nanti\./);
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('write: a stroke that the phone takes for its Back gesture is let go and the pad stays; a resting thumb does not write', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  const id = await deckId(page);
  await page.evaluate((id) => { // one hanzi of two strokes
    const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1'));
    const d = s.decks.find((x) => x.id === id);
    d.cards = [{ ...d.cards[0], h: '人', p: 'rén', m: 'orang' }];
    localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s));
  }, id);
  const medians = JSON.parse(await (await page.request.get(`${URL}hanzi/4eba.json`)).text()).medians;
  // Real touches, as Android sends them: `cut` breaks the stroke off after a few points, `thumb` is another finger that stays down.
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const stroke = async (pts, { cut = false, thumb = null } = {}) => {
    const rest = (k) => (thumb ? [[thumb[0] + (k % 2), thumb[1], 9]] : []);
    if (thumb) await send('touchStart', rest(0));
    await send('touchStart', [...rest(0), [...pts[0], 1]]);
    for (const [k, p] of pts.slice(1, cut ? 3 : undefined).entries()) await send('touchMove', [...rest(k), [...p, 1]]);
    if (cut) { // the phone sends its Back later, when the finger is lifted: the page has heard of the break by then
      await page.evaluate(() => { window.__broken = false; addEventListener('pointercancel', () => { window.__broken = true; }, { once: true }); });
      await send('touchCancel', []); await page.waitForFunction(() => window.__broken); return;
    }
    if (thumb) await send('touchMove', rest(1)); // the writing finger is lifted first
    await send('touchEnd', []);
  };
  const backed = () => page.evaluate(() => window.__androidBack());

  // Per goresan
  await page.goto(URL); await page.goto(`${URL}#write/${id}`);
  await page.waitForFunction(() => document.querySelector('#pad svg > g path'));
  await landed(page);
  const onSvg = (m) => page.evaluate((m) => { const ctm = document.querySelector('#pad svg > g path').getScreenCTM(); return m.map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(ctm); return [p.x, p.y]; }); }, m);
  await stroke(await onSvg(medians[0]));
  await stroke(await onSvg(medians[1]), { cut: true });
  assert.equal(await backed(), 'stroke');
  assert.ok(await page.locator('#pad svg').isVisible(), 'still writing');
  await stroke(await onSvg(medians[1]));
  await textIs(page, '#fb .feedback', /^Sempurna!/);
  assert.equal(await backed(), 'back', 'a Back that is meant goes back');

  // Bebas, with the thumb of the hand that holds the phone on the edge of the pad
  await page.goto(`${URL}#write/${id}`);
  await page.locator('.wmode label', { hasText: 'Bebas' }).click();
  await page.waitForSelector('#pad canvas');
  await landed(page);
  const onCanvas = async (sel, m, square) => { const b = await page.locator(sel).boundingBox(); const side = square ? b.width : b.height; const ox = b.x + (b.width - side) / 2; return m.map(([x, y]) => [ox + (x / 1024) * side, b.y + ((900 - y) / 1024) * side]); };
  const box = await page.locator('#pad canvas').boundingBox();
  const thumb = [box.x + 3, box.y + box.height * 0.7];
  await stroke(await onCanvas('#pad canvas', medians[0], true), { thumb });
  await stroke(await onCanvas('#pad canvas', medians[1], true), { cut: true });
  assert.equal(await backed(), 'stroke');
  await stroke(await onCanvas('#pad canvas', medians[1], true), { thumb });
  await shot(page, '71-tulis-jempol');
  await page.locator('#wcheck').click();
  await textIs(page, '#fb .feedback', /^Sempurna!/);

  // Cari Kata: Back closes the pad, but not when it comes from a stroke.
  await page.goto(`${URL}#search`);
  await page.waitForSelector('#hw-cands p:not(:has-text("Memuat"))', { timeout: 30000 });
  await landed(page);
  await stroke(await onCanvas('#hw-canvas', medians[0]));
  await stroke(await onCanvas('#hw-canvas', medians[1]), { cut: true });
  assert.equal(await backed(), 'stroke');
  assert.ok(await page.locator('#hw-canvas').isVisible());
  await page.locator('#hw-undo').click();
  assert.ok(await page.locator('#hw-undo').isDisabled(), 'the broken stroke was not kept');
  assert.equal(await backed(), 'pad');
  assert.ok(await page.locator('#hw').isHidden());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('susun kalimat per chapter, and answering aloud', async () => {
  const { page, errors } = await open();
  await fakeEar(page);
  await page.goto(`${URL}#readp/h1-02`);
  await page.locator('a[href="#susun/h1-02"]').click();
  await page.waitForSelector('#app .bank .wtile');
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
  const tiles = await page.locator('#app .bank .wtile').count();
  for (let k = 0; k < tiles; k++) await page.locator('#app .bank .wtile:not([disabled])').first().click();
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
  await page.waitForSelector('#app .bank .wtile');
  await shot(page, '21-susun');
  // Build the right order from the sentence the page is asking about.
  const right = await rightTiles(page);
  assert.ok(right, 'sentence found');
  for (const w of right) await page.locator('#app .bank .wtile:not([disabled])', { hasText: new RegExp(`^${w}$`) }).first().click();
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
    await page.locator('#app .opt').first().click();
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
  await page.locator('#app .opt').nth(1).click();
  assert.equal(await page.locator('#app .opt.picked').count(), 1);
  await page.locator('#app .opt').nth(0).click(); // change the answer
  assert.equal(await page.locator('#app .opt').nth(0).getAttribute('aria-pressed'), 'true');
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
  await page.locator('#app .bank .wtile').first().click();
  assert.equal(await page.locator('#build .wtile').count(), 1);
  await shot(page, '30-simulasi-menulis');
  await page.locator('#grid').click();
  await page.locator('.qgrid').nth(1).locator('.qn').nth(5).click();
  await page.waitForSelector('#app .prompt .label');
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
  for (let i = 0; i < 25 && !(await page.locator('#app .face.back .hzs', { hasText: '齿轮' }).count()); i++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); }
  await page.locator('#card').click();
  await page.waitForSelector('#card.flip');
  const img = page.locator('#app .face.back .cimg');
  assert.equal(await img.count(), 1);
  // offsetWidth: on screen the picture is a few pixels wide while the card is still turning.
  const st = await img.evaluate((e) => ({ mask: getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage, w: e.offsetWidth }));
  assert.match(st.mask, /img\/mesin\/.+\.svg/);
  assert.ok(st.w > 40);
  // The front shows only the hanzi: the picture would give the meaning away.
  assert.equal(await page.locator('#app .face.front .cimg').count(), 0);
  const ok = await page.evaluate(async () => (await fetch('img/mesin/齿轮.svg')).ok);
  assert.ok(ok);
  await page.waitForTimeout(800);
  await shot(page, '35-mesin-card');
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
  assert.equal(await page.locator('.gex .rtext').evaluateAll((els) => els.flatMap((e) => [...e.childNodes]).filter((n) => !n.classList?.contains('wg')).length), 0,
    'punctuation sticks to its word, so no line starts with it');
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
    await page.waitForSelector('#app .opt:not([disabled])');
    await page.locator('#app .opt').first().click();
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

test('kata penggolong: 一 ＿ noun, four choices, the phrase and the rule after the answer', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.locator('a[href="#latihan"]').click();
  await page.locator('a[href="#liang/1"]').click();
  await page.waitForSelector('.liangq');
  assert.equal(await page.locator('#app .opt').count(), 4);
  assert.match(await page.locator('.liangq').innerText(), /^一/);
  for (let k = 0; k < 10; k++) {
    await page.waitForSelector('#app .opt:not([disabled])');
    await page.locator('#app .opt').nth(k % 4).click();
    await page.waitForSelector('#cont');
    // The answer shown is the whole phrase, said aloud, with what the measure word counts.
    assert.match(await page.locator('#app .feedback .ans').innerText(), /^一\p{Script=Han}{2,}/u);
    assert.ok((await page.locator('#app .feedback .why').innerText()).length > 10);
    if (k === 0) { await noOverflow(page); await shot(page, '62-kata-penggolong'); }
    await page.locator('#cont').click();
  }
  await page.waitForSelector('.score');
  assert.ok(await page.evaluate(() => window.__said.some((h) => /^一/.test(h))));
  assert.deepEqual(errors, []);
  await page.close();
});
