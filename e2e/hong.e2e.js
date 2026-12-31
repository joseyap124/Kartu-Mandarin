// Browser tests: Hong Hong, the red panda, and the movement of screens, cards and answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL, browser, open, seed, skipWelcome, stubSpeech, shot, noOverflow, deckId, countIs, exactOpt, lastSaid, landed, visit } from './helpers.js';

/** Every Hong Hong that can be seen now: its mood and where it is. */
const seen = (page) => page.evaluate(() => [...document.querySelectorAll('.hong')].map((el) => {
  const r = el.getBoundingClientRect();
  const over = (sel) => [...document.querySelectorAll(sel)].filter((o) => { const b = o.getBoundingClientRect(); return b.width && b.left < r.right && b.right > r.left && b.top < r.bottom - 14 && b.bottom > r.top + 8; }).length;
  return { mood: el.dataset.s, top: r.top, bottom: r.bottom, covers: over('#stage .opt, #stage .btn, #stage .prompt, #stage .bigm, #stage .icon'), hears: document.elementFromPoint((r.left + r.right) / 2, Math.min(innerHeight - 1, (r.top + r.bottom) / 2))?.closest('.hong') !== null, shown: r.width > 0 && r.top < innerHeight - 8 && r.bottom > 0 && !el.closest('[hidden]') };
}).filter((x) => x.shown));
/** Waits until one Hong Hong is in sight, in one of these moods and standing still, and returns it. */
const waitSeen = async (page, ...moods) => {
  let last = null;
  for (let k = 0; k < 60; k++) {
    const [now] = await seen(page);
    if (now && last && now.top === last.top && moods.includes(now.mood)) return now;
    last = now; await page.waitForTimeout(50);
  }
  return assert.fail(`no Hong Hong in the mood ${moods.join('/')}: ${JSON.stringify(await seen(page))}`);
};
const goTo = async (page, hash, ready) => { await visit(page, hash); await page.waitForSelector(ready); };

test('Hong Hong greets on Beranda, stands beside a question, jumps onto the edge of the answer; one switch turns it off', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  const id = await deckId(page);
  const [home] = await seen(page);
  assert.ok(home, 'on Beranda');
  const words = await page.locator('.hello .bubble b').innerText();
  await page.locator('.hello').click();
  assert.equal(`${await lastSaid(page)}！`, words, 'a tap says the greeting');
  const mood = (s) => page.waitForFunction((x) => document.querySelector('.hello .hong').dataset.s === x, s, { timeout: 3000 });
  await mood('sapa');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('kartu:say', { detail: { h: '' } }))); await mood('bicara');
  await page.evaluate(() => document.dispatchEvent(new CustomEvent('kartu:said'))); await mood('sapa');

  await goTo(page, `#listen/${id}`, '#app .opt');
  const ground = await waitSeen(page, 'diam', 'pikir', 'bicara');
  assert.equal(ground.covers, 0, 'it covers nothing'); assert.equal(ground.hears, false, 'and takes no taps');
  assert.equal(await page.locator('#hong').getAttribute('aria-hidden'), 'true');
  await (await exactOpt(page, await lastSaid(page))).click();
  const edge = () => page.evaluate(() => document.querySelector('#fb').getBoundingClientRect().top);
  const glad = await waitSeen(page, 'senang');
  assert.ok(Math.abs(glad.bottom - await edge()) < 22, 'on the edge of the sheet');
  assert.equal(glad.covers, 0);
  await shot(page, '60-hong-benar');
  await page.locator('#cont').click();
  await page.waitForSelector('#app .opt:not(.right)');
  const said = await lastSaid(page);
  const wrong = await page.locator('#app .opt').evaluateAll((els, t) => els.findIndex((e) => e.textContent.replace(/^\s*\d/, '').trim() !== t), said);
  await page.locator('#app .opt').nth(wrong).click();
  const sad = await waitSeen(page, 'salah');
  assert.ok(Math.abs(sad.bottom - await edge()) < 22);
  await shot(page, '61-hong-salah');

  await goTo(page, `#flash/${id}`, '#card');
  assert.equal((await seen(page)).length, 1, 'behind the card');
  await goTo(page, '#deck/sulit', '.empty');
  assert.equal((await seen(page)).length, 1, 'where there is nothing to do');

  await goTo(page, '#settings', '#maskot');
  await page.locator('label', { has: page.locator('#maskot') }).click();
  for (const [hash, ready] of [['#', '.daycard'], [`#listen/${id}`, '#app .opt'], [`#flash/${id}`, '#card'], ['#deck/sulit', '.empty']]) {
    await goTo(page, hash, ready); await page.waitForTimeout(350);
    assert.deepEqual(await seen(page), [], `switched off: ${hash}`);
  }
  assert.ok(await page.locator('.empty .tzg').count(), 'a hanzi in its place');
  await page.reload(); await page.waitForSelector('.empty');
  assert.deepEqual(await seen(page), [], 'also after a restart');
  assert.deepEqual(errors, []);
});

test('no Hong Hong beside a test, a game against the clock, or the writing square', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  const id = await deckId(page);
  for (const [hash, ready] of [[`#test/${id}`, '.page'], [`#match/${id}`, '.cell'], [`#write/${id}`, '#pad svg'], ['#ujian/1', '.page'], ['#simulasi/1', '.page']]) {
    await goTo(page, hash, ready);
    if (await page.locator('#start, #go').count()) await page.locator('#start, #go').first().click();
    await page.waitForTimeout(450);
    assert.deepEqual(await seen(page), [], hash);
    if (await page.locator('dialog[open] #dlg-yes').count()) await page.locator('#dlg-yes').click();
    await page.evaluate(() => { location.hash = '#'; });
    await page.waitForTimeout(80);
    if (await page.locator('dialog[open] #dlg-yes').count()) await page.locator('#dlg-yes').click();
    await page.waitForSelector('.daycard'); await landed(page);
  }
  assert.deepEqual(errors, []);
});

test('a finger moves the card: let go near it springs back, far or fast it is sorted; the page stays as wide as it is', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await goTo(page, `#flash/${await deckId(page)}`, '#card');
  const cdp = await ctx.newCDPSession(page);
  // Real touches, as Android sends them. The browser must not take the move for its own (it did, on a card that can scroll).
  // Each touch says when it was, so a fast finger is fast on a slow machine too.
  let clock = Date.now() / 1000;
  const touch = (type, x, ms = 8) => { clock += ms / 1000; return cdp.send('Input.dispatchTouchEvent', { type, timestamp: clock, touchPoints: x === undefined ? [] : [{ x, y: 500 }] }); };
  const drag = async (dx, { steps = 8, hold = 0, end = 'touchEnd' } = {}) => {
    clock = Math.max(clock, Date.now() / 1000);
    await touch('touchStart', 210);
    for (let k = 1; k <= steps; k++) { await touch('touchMove', 210 + (dx * k) / steps); await page.waitForTimeout(8); }
    if (hold) await page.waitForTimeout(hold);
    const mid = await page.evaluate(() => ({ x: new DOMMatrix(getComputedStyle(document.querySelector('#wrap')).transform).m41, stamp: document.querySelector('#wrap .stamp')?.textContent || '', wide: [innerWidth, document.documentElement.scrollWidth] }));
    await touch(end, undefined, 8 + hold);
    return mid;
  };
  const near = await drag(60, { hold: 200 });
  assert.ok(near.x > 40 && near.x <= 60, `the card is where the finger is: ${near.x}`); assert.match(near.stamp, /Sudah tahu/);
  assert.deepEqual(near.wide, [420, 420]);
  await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => document.querySelector('#wrap').style.transform), '', 'back in its place');
  await countIs(page, /1 \/ 30/);
  await drag(150, { hold: 200 });
  await countIs(page, /2 \/ 30[\s\S]*0 masih dipelajari[\s\S]*1 sudah tahu/);
  await drag(-56, { steps: 3 }); // short, but fast
  await countIs(page, /3 \/ 30[\s\S]*1 masih dipelajari[\s\S]*1 sudah tahu/);
  await drag(150, { end: 'touchCancel' }); // the phone took the finger for something else
  await page.waitForTimeout(100);
  await countIs(page, /3 \/ 30/);
  await page.touchscreen.tap(210, 500);
  await page.waitForSelector('#card.flip', { timeout: 2000 });
  await drag(-150, { hold: 200 }); // with its back up
  await countIs(page, /4 \/ 30[\s\S]*2 masih dipelajari/);
  for (let k = 0; k < 5; k++) await drag(150, { steps: 3 }); // one after the other, quicker than they fly
  await countIs(page, /9 \/ 30[\s\S]*2 masih dipelajari[\s\S]*6 sudah tahu/);
  await page.waitForFunction(() => !document.querySelector('.card-wrap.gone'), null, { timeout: 2000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('screens slide by direction, and a tap that is quicker than the slide is not lost', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  const id = await deckId(page);
  const wayOf = (hash) => page.evaluate((h) => new Promise((ok) => {
    addEventListener('hashchange', () => ok(document.documentElement.dataset.way), { once: true });
    if (h === 'back') history.back(); else location.hash = h;
  }), hash);
  const steps = [[`#deck/${id}`, 'maju'], [`#learn/${id}`, 'maju'], ['back', 'mundur'], ['back', 'mundur'], ['#latihan', 'ganti'], ['#read', 'ganti'], ['#settings', 'maju'], ['#', 'mundur']];
  for (const [to, way] of steps) { assert.equal(await wayOf(to), way, to); await landed(page); }
  await goTo(page, `#deck/${id}`, 'a.mode, .mode');
  const box = await page.locator(`a[href="#learn/${id}"]`).first().boundingBox();
  await goTo(page, '#', '.daycard');
  await page.evaluate((h) => { location.hash = h; }, `#deck/${id}`);
  await page.waitForFunction(() => document.querySelector('a[href^="#learn/"]') && document.documentElement.dataset.way);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForFunction((h) => location.hash === h, `#learn/${id}`, { timeout: 3000 });
  await page.waitForSelector('#stage .opt, #stage #ans');
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('with "Hapus animasi" on the phone nothing moves, and everything is there at once', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await stubSpeech(page);
  const id = await deckId(page);
  // A movement that is over at once (the rule in style.css) counts as none.
  const moving = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime > 1).map((a) => a.animationName || a.transitionProperty || 'move'));
  const still = async (what) => assert.deepEqual(await moving(), [], what);
  await still('Beranda');
  await page.evaluate((h) => { location.hash = h; }, `#listen/${id}`); await page.waitForSelector('#app .opt'); await still('a new screen');
  await waitSeen(page, 'diam', 'pikir'); // Hong Hong is there, only still
  for (let k = 0; k < 10; k++) {
    await (await exactOpt(page, await lastSaid(page))).click();
    if (!k) await still('an answer');
    await page.locator('#cont').click();
  }
  assert.match(await page.locator('.score').innerText(), /^100%/); await still('a result');
  assert.equal(await page.locator('.bits, .score [data-count]').count(), 0);
  await page.evaluate((h) => { location.hash = h; }, `#flash/${id}`); await page.waitForSelector('#card');
  await page.locator('#yes').click();
  assert.equal(await page.locator('.card-wrap.gone').count(), 0); await countIs(page, /2 \/ 30/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a good result: the number counts up but reads right from the start, with confetti that goes away', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  await goTo(page, `#listen/${await deckId(page)}`, '#app .opt');
  for (let k = 0; k < 10; k++) {
    await (await exactOpt(page, await lastSaid(page))).click();
    if (k < 9) await page.locator('#cont').click();
  }
  const first = await page.evaluate(() => { document.querySelector('#cont').click(); return new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => ok({ text: document.querySelector('.score b').textContent, count: document.querySelector('.score b').dataset.count, top: scrollY, mood: document.querySelector('.score .hong').dataset.s }))); }); });
  assert.equal(first.text, '100%'); assert.match(first.count, /^\d{1,2}%$/); assert.equal(first.top, 0); assert.equal(first.mood, 'selesai');
  await page.waitForFunction(() => document.querySelectorAll('.bits i').length > 20, null, { timeout: 2000 }); // once the result has slid in
  await page.waitForFunction(() => !document.querySelector('[data-count], .bits'), null, { timeout: 4000 });
  assert.deepEqual(errors, []);
});

/** Every group of words that lit up from now on, in order, and whether the button showed that it plays. */
const watchLit = (page) => page.evaluate(() => {
  window.__lit = []; window.__waves = new Set();
  const look = () => {
    const now = [...document.querySelectorAll('.lit')].map((el) => { const c = el.cloneNode(true); c.querySelectorAll('rt').forEach((r) => r.remove()); return c.textContent.trim(); }).join('+');
    if (now && now !== window.__lit.at(-1)) window.__lit.push(now);
    document.querySelectorAll('.sounding').forEach((el) => window.__waves.add(el.id || el.getAttribute('aria-label')));
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
});
const quiet = (page) => page.waitForFunction(() => !document.querySelector('.lit, .sounding'), null, { timeout: 4000 });

/** The words of these texts are learned and they were heard: their lessons open with the text itself. */
const heard = (page) => seed(page, (S) => { S.path = { 'hsk1-44': { va: 9, la: 1, vb: 9, lb: 1 }, 'hsk2-31': { vd: 9, ld: 1 } }; });

test('the words of a sentence light up as they are said, and the button that was pressed shows that it plays', async () => {
  const { page, errors } = await open(420);
  await page.route('**/voice/*.bin*', (r) => r.fulfill({ body: '' })); // no recorded voices here: suara.e2e.js has them
  await heard(page);
  // The voice of the browser tells where it is, word by word; recordings last a moment.
  await page.evaluate(() => {
    window.speechSynthesis.cancel = () => {};
    window.speechSynthesis.speak = (u) => {
      window.__voice = u.text;
      const words = [...new Intl.Segmenter('zh', { granularity: 'word' }).segment(u.text)].filter((w) => w.isWordLike);
      words.forEach((w, k) => setTimeout(() => u.onboundary?.({ name: 'word', charIndex: w.index, charLength: w.segment.length }), 30 + k * 40));
      setTimeout(() => u.onend?.(), 60 + words.length * 40);
    };
    HTMLMediaElement.prototype.play = function play() { setTimeout(() => this.dispatchEvent(new Event('ended')), 30); return Promise.resolve(); };
  });
  await watchLit(page);
  const bare = (t) => t.replace(/[^\p{Script=Han}]/gu, '');
  const lineOf = (n) => page.evaluate((k) => { const c = document.querySelectorAll('#stage #tale .rtext, #stage .l-bub .rtext')[k].cloneNode(true); c.querySelectorAll('rt').forEach((r) => r.remove()); return c.textContent; }, n);
  const play = async (n) => {
    await quiet(page);
    await page.evaluate(() => { window.__lit.length = 0; window.__waves.clear(); });
    await page.locator('#stage .line [data-say], #stage .l-bub [data-say]').nth(n).click();
    await page.waitForFunction(() => window.__lit.length > 3); await quiet(page);
    return page.evaluate(() => ({ lit: window.__lit, waves: [...window.__waves] }));
  };
  for (const voice of ['tts', 'rec']) {
    if (voice === 'rec') { await goTo(page, '#settings', '#sentVoice'); await page.locator('#sentVoice input[value=rec]').check(); }
    // In a scene: what someone says is heard by itself, and again with the button in the bubble.
    await page.evaluate(() => { window.__lit.length = 0; });
    await goTo(page, '#langkah/hsk1-44-teks-1', '.l-bub'); await page.waitForFunction(() => window.__lit.length > 3); await quiet(page);
    const scene = await play(0);
    assert.equal(scene.lit.join('').replace(/\+/g, ''), bare(await lineOf(0))); assert.deepEqual(scene.waves, ['Dengarkan kalimat']);
    // In a story: a new line is said by itself.
    await page.evaluate(() => { window.__lit.length = 0; });
    await goTo(page, '#langkah/hsk2-31-teks-4', '#tale .line');
    await page.waitForFunction(() => window.__lit.length > 3); await quiet(page);
    await page.evaluate(() => { window.__lit.length = 0; });
    await page.locator('#cont').click(); await page.waitForFunction(() => window.__lit.length > 3);
    for (const n of [1, 0]) {
      const { lit, waves } = await play(n);
      assert.equal(lit.join('').replace(/\+/g, ''), bare(await lineOf(n)), `${voice}: every word of the line that was pressed, in its order`);
      assert.deepEqual(waves, ['Dengarkan kalimat']);
    }
  }
  // In traditional hanzi the voice still reads the simplified sentence.
  await page.evaluate(() => { const k = 'kartu-mandarin.v1'; const s = JSON.parse(localStorage.getItem(k)); s.set.script = 'trad'; localStorage.setItem(k, JSON.stringify(s)); });
  await page.goto(`${URL}?trad#langkah/hsk1-44-teks-2`); await page.waitForSelector('.l-bub');
  await page.evaluate(() => { HTMLMediaElement.prototype.play = function play() { setTimeout(() => this.dispatchEvent(new Event('ended')), 30); return Promise.resolve(); }; });
  await watchLit(page); await landed(page); await page.waitForTimeout(200);
  const { lit } = await play(0);
  assert.equal(lit.join(''), bare(await lineOf(0))); assert.match(lit.join(''), /老師/);
  assert.deepEqual(errors, []);
});

test('Android: the phone\'s voice says which word it is at, and the word lights up', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    const heard = [];
    const own = { TextToSpeech: {
      addListener: (what, fn) => { heard.push([what, fn]); return Promise.resolve({ remove() {} }); }, stop: () => Promise.resolve(), getSupportedVoices: () => Promise.resolve({ voices: [] }),
      speak: async ({ text }) => {
        window.__listeners = heard.length;
        for (let k = 0; k < text.length; k++) { await new Promise((ok) => setTimeout(ok, 25)); heard.forEach(([what, fn]) => { if (what === 'onRangeStart') fn({ start: k, end: k + 1, spokenWord: text[k] }); }); }
      } } };
    const stub = (name) => own[name] || new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => Promise.resolve({ remove() {} }) : k === 'getInfo' ? () => Promise.resolve({ version: '1.0.185' }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort()); await page.route('https://api.github.com/**', (r) => r.abort());
  await page.goto(URL); await skipWelcome(page); await heard(page); await watchLit(page);
  await goTo(page, '#langkah/hsk1-44-teks-2', '.l-bub');
  await page.waitForFunction(() => window.__lit.length > 3); await quiet(page);
  assert.deepEqual(await page.evaluate(() => window.__lit), ['王', '老师', '他', '是', '谁'], 'a word once, however many characters it has');
  await page.locator('#cont').click(); await page.waitForFunction(() => window.__lit.length > 8);
  assert.equal(await page.evaluate(() => window.__listeners), 1, 'asked once');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('nothing lights up in the answers while there is still something to choose', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  await goTo(page, '#tbq/1', '#app .opt ruby');
  const says = () => page.evaluate(() => {
    const el = [...document.querySelectorAll('#app .opt')].find((o) => o.querySelector('ruby')).cloneNode(true); el.querySelectorAll('rt, kbd').forEach((r) => r.remove());
    const h = el.textContent.trim();
    document.dispatchEvent(new CustomEvent('kartu:say', { detail: { h, sentence: true } }));
    document.dispatchEvent(new CustomEvent('kartu:word', { detail: { at: 0, to: 1 } }));
    const n = document.querySelectorAll('.lit').length;
    document.dispatchEvent(new CustomEvent('kartu:said'));
    return [n, document.querySelectorAll('.lit').length];
  });
  assert.deepEqual(await says(), [0, 0]);
  await page.locator('#app .opt').first().click(); await page.waitForSelector('#fb .feedback');
  assert.deepEqual(await says(), [1, 0], 'after the answer the words may');
  assert.deepEqual(errors, []);
});

test('three right answers in a row: Hong Hong says so in a bubble that covers nothing, and a wrong one starts anew', async () => {
  const { page, errors } = await open(420);
  await stubSpeech(page);
  await goTo(page, `#listen/${await deckId(page)}`, '#app .opt');
  const bubble = page.locator('#hong .bubble');
  const answer = async (right) => {
    const said = await lastSaid(page);
    if (right) await (await exactOpt(page, said)).click();
    else await page.locator('#app .opt').nth(await page.locator('#app .opt').evaluateAll((els, t) => els.findIndex((e) => e.textContent.replace(/^\s*\d/, '').trim() !== t), said)).click();
    await page.waitForSelector('#cont');
  };
  const on = async () => { await page.locator('#cont').click(); await page.waitForSelector('#app .opt:not(:disabled)'); };
  for (let k = 0; k < 2; k++) { await answer(true); assert.equal(await bubble.count(), 0); await on(); }
  await answer(true);
  assert.match(await bubble.innerText(), /^很好！\s+hěn hǎo · 3 benar beruntun$/);
  await waitSeen(page, 'senang');
  const over = await page.evaluate(() => { const r = document.querySelector('#hong .bubble').getBoundingClientRect(); return [r.left >= 0, [...document.querySelectorAll('#stage .opt, #fb .feedback, #stage .lvl')].filter((o) => { const b = o.getBoundingClientRect(); return b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; }).length]; });
  assert.deepEqual(over, [true, 0]);
  await shot(page, '63-hong-beruntun');
  await on(); assert.equal(await bubble.count(), 0, 'gone with the next question');
  await answer(false); assert.equal(await bubble.count(), 0); await on();
  await answer(true); await on(); await answer(true); assert.equal(await bubble.count(), 0, 'two after a wrong one'); await on();
  await answer(true); assert.match(await bubble.innerText(), /3 benar beruntun/);
  assert.deepEqual(errors, []);
});

test('the first result of a day shows the days in a row, once', async () => {
  const { page, errors } = await open(420);
  await page.evaluate(() => {
    const k = 'kartu-mandarin.v1'; const s = JSON.parse(localStorage.getItem(k));
    const day = (n) => { const t = new Date(); t.setDate(t.getDate() - n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
    s.streak = { last: day(1), n: 3, best: 9 }; s.log = { [day(1)]: [12, 10], [day(2)]: [4, 4], [day(3)]: [9, 9], [day(6)]: [2, 1] };
    localStorage.setItem(k, JSON.stringify(s));
  });
  await page.reload(); await page.waitForSelector('.daycard');
  await stubSpeech(page);
  const round = async () => {
    await goTo(page, `#listen/${await deckId(page)}`, '#app .opt');
    for (let k = 0; k < 10; k++) { await (await exactOpt(page, await lastSaid(page))).evaluate((el) => el.click()); await page.evaluate(() => document.querySelector('#cont').click()); }
    await page.waitForSelector('.score');
  };
  await round();
  assert.match(await page.locator('.week p').innerText(), /^4\s+hari beruntun$/);
  assert.deepEqual(await page.locator('.week li').evaluateAll((els) => els.map((e) => e.classList.contains('ok'))), [true, false, false, true, true, true, true], 'the days that were learned on');
  await noOverflow(page); await shot(page, '64-hari-beruntun');
  await goTo(page, '#', '.daycard'); await round();
  assert.equal(await page.locator('.week').count(), 0, 'not again today');
  assert.deepEqual(errors, []);
});

test('Hong Hong falls asleep when nothing is touched for a while, and wakes at a touch', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page); await stubSpeech(page);
  await goTo(page, `#listen/${await deckId(page)}`, '#app .opt');
  await waitSeen(page, 'diam', 'pikir');
  await page.clock.install();
  await page.touchscreen.tap(30, 700); // the clock of the wait starts at a touch
  await page.clock.runFor(39000); assert.notEqual(await page.locator('#hong .hong').getAttribute('data-s'), 'tidur');
  await page.clock.runFor(2000); assert.equal(await page.locator('#hong .hong').getAttribute('data-s'), 'tidur');
  await page.touchscreen.tap(30, 700); assert.equal(await page.locator('#hong .hong').getAttribute('data-s'), 'pikir');
  assert.match(await page.locator('#hong .face').getAttribute('style'), /translate\(-\d/, 'it looks at the finger');
  await page.clock.runFor(3000); assert.equal(await page.locator('#hong .hong').getAttribute('data-s'), 'diam');
  assert.equal(await page.locator('#hong .face').getAttribute('style'), '');
  assert.deepEqual(errors, []);
  await ctx.close();
});
