// Browser tests: practice. Writing, sentences, exams, grammar, measure words, sets with pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL, open, stubSpeech, shot, noOverflow, deckId, textIs, card, rightTiles } from './helpers.js';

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
  // offsetWidth: on screen the picture is a few pixels wide while the card is still turning.
  const st = await img.evaluate((e) => ({ mask: getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage, w: e.offsetWidth }));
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
