// Browser tests: everything that is heard or spoken. Recordings, device voice, tones, the microphone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syllables, baseOf, toneOf } from '../web/lib/pinyin.js';
import { toneTargets } from '../web/lib/drill.js';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { serve } from '../scripts/serve.js';
import { URL, browser, open, skipWelcome, stubSpeech, shot, noOverflow, deckId, textIs, exactOpt, card, lastSaid, toneWav } from './helpers.js';

test('listen: hear a word and pick it, then type its pinyin', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#listen/${id}`);
  await page.waitForSelector('#app .opt');
  await shot(page, '10-listen');
  for (let k = 0; k < 10; k++) {
    const h = await lastSaid(page);
    // Choices show plain hanzi with no tone colours or pinyin, so only the ear can tell.
    assert.equal(await page.locator('#app .opt .t1, #app .opt .t2, #app .opt .t3, #app .opt .t4, #app .opt .pyb').count(), 0);
    await (await exactOpt(page, h)).click();
    assert.ok(await page.locator('#app .feedback.ok').count(), `picked ${h}`);
    await page.locator('#cont').click();
  }
  assert.match(await page.locator('.score').innerText(), /100%/);
  await page.locator('#again').click();
  await page.locator('#lmode').click();
  await page.waitForSelector('#ans');
  const h = await lastSaid(page);
  const c = await card(page, h);
  await page.fill('#ans', syllables(c.p).map((x) => baseOf(x.text) + toneOf(x.text)).join(' '));
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#app .feedback.ok').count(), `typed ${c.p}`);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).set.listenMode), 'py');
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('tones: mark each syllable, wrong tones are shown', async () => {
  const { page, errors } = await open(360);
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#tones/${id}`);
  await page.waitForSelector('#app .tone-col');
  for (let k = 0; k < 10; k++) {
    const c = await card(page, await lastSaid(page));
    const tones = syllables(c.p.split('/')[0]).map((x) => toneOf(x.text));
    assert.equal(await page.locator('#app .tone-col').count(), tones.length, c.p);
    assert.ok(await page.locator('#check').isDisabled());
    if (k === 0) {
      // Get the first one wrong on purpose: every syllable one tone off.
      for (const [n, t] of toneTargets(c.p, c.h).entries()) await page.locator(`.tone-col[data-k="${n}"] [data-t="${[1, 2, 3, 4, 5].find((x) => !t.accept.includes(x))}"]`).click();
      await shot(page, '11-tones');
      await page.locator('#check').click();
      assert.ok(await page.locator('#app .feedback.bad').count());
      assert.ok(await page.locator('#app .tone-col.wrong').count());
    } else {
      for (const t of tones) await page.keyboard.press(String(t));
      await page.locator('#check').click();
      assert.ok(await page.locator('#app .feedback.ok').count(), c.p);
    }
    await page.locator('#cont').click();
  }
  assert.match(await page.locator('.score').innerText(), /90%/);
  await noOverflow(page);
  assert.deepEqual(errors, []);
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

test('suara: a recording heard once plays again without the network', async () => {
  // Its own server, stopped halfway, and its own context: page.route (used by open()) keeps
  // requests away from the service worker.
  const own = serve(0);
  const base = `http://localhost:${own.address().port}/`;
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
    cached = await page.evaluate(async (u) => Boolean(await (await caches.open('kartu-mandarin-audio-v3')).match(u)), u);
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

test('suara perangkat (web): the most natural voice by itself, another one by choice, a working one when the internet fails', async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 } });
  await ctx.addInitScript(() => {
    // As in Edge: the old voice is listed first. A voice whose name is in __broken fails like one without internet.
    const v = (name, lang, localService) => ({ name, lang, localService, voiceURI: name, default: false });
    const list = [v('Microsoft Huihui - Chinese (Simplified, PRC)', 'zh-CN', true), v('Microsoft HiuGaai Online (Natural) - Chinese (Cantonese Traditional)', 'zh-HK', false),
      v('Microsoft Xiaoxiao Online (Natural) - Chinese (Mainland)', 'zh-CN', false), v('Microsoft David - English (United States)', 'en-US', true)];
    window.__read = []; window.__broken = '';
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    Object.defineProperty(window, 'speechSynthesis', { value: {
      getVoices: () => (window.__late ? [] : list), cancel() {}, addEventListener: (_, f) => { window.__voices = f; },
      speak: (u) => { window.__read.push([u.voice?.name.split(' ')[1], u.text]); if (window.__broken && u.voice?.name.includes(window.__broken)) u.onerror({ error: 'network' }); else u.onend(); },
    } });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  const sentence = () => page.evaluate(async () => {
    window.__read.length = 0;
    const b = document.createElement('button'); b.dataset.say = '你好吗？'; document.getElementById('app').append(b); b.click(); b.remove();
    await new Promise((ok) => setTimeout(ok, 100));
    return window.__read.map((x) => x[0]);
  });
  assert.deepEqual(await sentence(), ['Xiaoxiao']);
  await page.evaluate(() => { window.__broken = 'Online'; });
  assert.deepEqual(await sentence(), ['Xiaoxiao', 'Huihui'], 'the online voice failed: read again by the device itself');
  await page.evaluate(() => { window.__broken = ''; });
  await page.goto(`${URL}#settings`);
  const box = page.locator('#dev-voice');
  await page.waitForFunction(() => document.querySelectorAll('#dev-voice input').length === 3);
  assert.match(await box.locator('summary').innerText(), /Suara perangkat\s+Otomatis/);
  await box.locator('summary').click();
  assert.deepEqual(await box.locator('label').allInnerTexts(), ['Otomatis\nXiaoxiao (Natural)', 'Xiaoxiao (Natural)\nPerlu internet', 'Huihui']);
  assert.ok((await box.locator('label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))).every((h) => h >= 44), 'room for a finger');
  await shot(page, '60-suara-perangkat');
  await page.evaluate(() => { window.__read.length = 0; });
  await box.locator('label', { hasText: 'Huihui' }).click();
  await page.waitForFunction(() => window.__read.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__read[0]), ['Huihui', '你好，很高兴认识你。'], 'a picked voice is heard at once');
  assert.match(await box.locator('summary').innerText(), /Huihui/);
  assert.equal(await page.evaluate(() => localStorage.getItem('kartu-mandarin.v1').includes('Huihui')), false, 'for this device only: not in the synced data');
  await page.reload();
  assert.deepEqual(await sentence(), ['Huihui']);
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('suara perangkat (Android): the plugin is asked for the voice by its place in the whole list; the phone\'s own voice when it fails', async () => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    const v = (voiceURI, lang, localService) => ({ voiceURI, name: 'Tionghoa Tiongkok', lang, localService, default: false });
    const voices = [v('cmn-cn-x-ccc-local', 'zh-CN', true), v('cmn-cn-x-ccc-network', 'zh-CN', false), v('cmn-tw-x-ctc-local', 'zh-TW', true), v('en-us-x-iob-local', 'en-US', true), v('zh-CN-x-abc-local', 'zh-CN', true)];
    window.__read = []; window.__broken = null;
    const own = {
      TextToSpeech: { getSupportedVoices: () => Promise.resolve({ voices }), stop: () => Promise.resolve(), speak: (o) => { window.__read.push(o.voice ?? 'bawaan'); return o.voice !== undefined && o.voice === window.__broken ? Promise.reject(new Error('Failed to read text.')) : Promise.resolve(); } },
      KartuVoice: { settings: () => { window.__opened = true; return Promise.resolve(); } },
    };
    const stub = (name) => own[name] || new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => Promise.resolve({ remove() {} }) : k === 'getInfo' ? () => Promise.resolve({ version: '1.0.171' }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.route('https://api.github.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await page.goto(`${URL}#settings`);
  const box = page.locator('#dev-voice');
  assert.match(await box.locator('summary').innerText(), /Suara perangkat\s+Bawaan ponsel/);
  await box.locator('summary').click();
  assert.deepEqual(await box.locator('label').allInnerTexts(), ['Bawaan ponsel', 'Suara 1\nTanpa internet', 'Suara 1\nPerlu internet', 'Suara 2']);
  await shot(page, '61-suara-ponsel');
  await box.locator('label').nth(3).click();
  await page.waitForFunction(() => window.__read.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__read), [4]);
  await page.evaluate(() => { window.__broken = 1; window.__read.length = 0; });
  await box.locator('label').nth(2).click();
  await page.waitForFunction(() => window.__read.length === 2);
  assert.deepEqual(await page.evaluate(() => window.__read), [1, 'bawaan']);
  await page.locator('#tts-set').click();
  assert.equal(await page.evaluate(() => window.__opened), true);
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('suara perangkat (Android): one voice listed twice is no choice; another speech engine is followed without a restart', async () => {
  const ctx = await browser.newContext({ viewport: { width: 420, height: 933 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    const v = (voiceURI, lang) => ({ voiceURI, name: 'Tionghoa', lang, localService: true, default: false });
    const notYet = () => Promise.reject(Object.assign(new Error('Not yet initialized or not available on this device.'), { code: 'UNAVAILABLE' }));
    const engines = { ponsel: [v('en-US', 'en-US'), v('zh-CN', 'zh-CN'), v('zh-CN', 'zh-Hans-CN')], lain: [v('cmn-cn-x-ccc-local', 'zh-CN'), v('cmn-cn-x-ssa-local', 'zh-CN')] };
    window.__chosen = 'ponsel'; window.__read = [];
    let engine = 'ponsel'; let wait = 2; // answers "not yet" twice after each connection, as the plugin does
    const own = {
      App: { addListener: (what, fn) => { if (what === 'resume') window.__resume = fn; return Promise.resolve({ remove() {} }); }, getInfo: () => Promise.resolve({ version: '1.0.180' }) },
      TextToSpeech: {
        getSupportedVoices: () => (wait-- > 0 ? notYet() : Promise.resolve({ voices: engines[engine] })),
        stop: () => (wait > 0 ? notYet() : Promise.resolve()),
        speak: (o) => { if (wait-- > 0) return notYet(); window.__read.push(engines[engine][o.voice]?.voiceURI ?? 'bawaan'); return Promise.resolve(); },
      },
      KartuVoice: { settings: () => Promise.resolve(), reconnect: () => { if (engine !== window.__chosen) { engine = window.__chosen; wait = 2; } return Promise.resolve(); } },
    };
    window.__notYet = () => { wait = 2; };
    const stub = (name) => own[name] || new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => Promise.resolve({ remove() {} }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.route('https://api.github.com/**', (r) => r.abort());
  await page.goto(URL);
  await skipWelcome(page);
  await page.goto(`${URL}#settings`);
  const box = page.locator('#dev-voice');
  await box.locator('summary').click();
  await textIs(page, '#dev-voice p', /hanya punya satu suara Mandarin/);
  assert.equal(await box.locator('label').count(), 0, 'nothing to pick');
  const note = await box.locator('p').boundingBox(); const btn = await page.locator('#tts-set').boundingBox();
  assert.ok(btn.y - note.y - note.height >= 8, 'the note stands clear of the button');
  await shot(page, '62-suara-satu');
  // Another engine is chosen in the phone's settings; back in the app its voices are there, each to be picked.
  await page.evaluate(() => { window.__chosen = 'lain'; window.__resume(); });
  await page.waitForFunction(() => document.querySelectorAll('#dev-voice label').length === 3);
  assert.deepEqual(await box.locator('label').allInnerTexts(), ['Bawaan ponsel', 'Suara 1', 'Suara 2']);
  assert.ok(await box.locator('p').isHidden());
  for (const [n, id] of [[1, 'cmn-cn-x-ccc-local'], [2, 'cmn-cn-x-ssa-local'], [0, 'bawaan']]) {
    await box.locator('label').nth(n).click();
    await page.waitForFunction((id) => window.__read.at(-1) === id, id);
    assert.deepEqual(await box.locator('input').evaluateAll((els) => els.map((e) => e.checked)), [0, 1, 2].map((k) => k === n), 'the row that was tapped is the one picked');
  }
  // Speaking before the engine is connected waits for it, without a message that there is no voice.
  await page.evaluate(() => { window.__read.length = 0; window.__notYet(); });
  await box.locator('label').nth(2).click();
  await page.waitForFunction(() => window.__read.length === 1);
  assert.deepEqual(await page.evaluate(() => window.__read), ['cmn-cn-x-ssa-local']);
  assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /belum terpasang/);
  await noOverflow(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

/** For a page that is loaded after this: notes what the recordings of the dialogues play, which words they come to, and what the device voice reads. */
const noteVoices = () => {
  Object.assign(window, { __words: [], __device: [], __played: [], __ended: 0, __mic: 0 });
  navigator.mediaDevices.getUserMedia = () => { window.__mic++; return Promise.reject(new Error('denied')); };
  document.addEventListener('kartu:word', (e) => window.__words.push(e.detail.at));
  document.addEventListener('kartu:said', () => { window.__ended++; });
  window.speechSynthesis.speak = (u) => { window.__device.push([u.text, u.pitch]); u.onend?.(); };
  const { play } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function begin() { window.__played.push(this); return play.call(this); };
};
/** Presses the listen button of a paragraph of the dialogue on the screen, waits until it has been said, and tells what was heard. */
async function hearLine(page, k) {
  await page.waitForSelector('.rp [data-spoken]');
  await page.evaluate(() => { Object.assign(window, { __words: [], __device: [], __played: [], __ended: 0 }); });
  await page.locator('.rp [data-spoken]').nth(k).click();
  await page.waitForFunction(() => window.__ended, null, { timeout: 40000 });
  assert.equal(await page.evaluate(() => window.__mic), 0, 'a button that says a sentence opens no microphone');
  return page.evaluate(() => ({ words: window.__words, device: window.__device, played: window.__played.map((a) => [a.playbackRate, a.duration]) }));
}
const fromWeb = (name) => JSON.parse(readFileSync(new globalThis.URL(`../web/${name}`, import.meta.url)));
const READINGS = fromWeb('readings.json');
/** At which character of a sentence each of its words begins. */
const startsOf = (words) => { let at = 0; const starts = []; for (const [h] of words) { if (/[\p{L}\p{N}]/u.test(h)) starts.push(at); at += h.length; } return starts; };
/** A paragraph of the story `id`: its text, and at which character each word begins. */
const paragraph = (k, id = 'b1-41') => {
  const para = READINGS.find((p) => p.id === id).ps[k];
  return { text: para.map((s) => s[0]).join(''), starts: startsOf(para.flatMap(([, w]) => w)) };
};

test('suara dialog: everyone has a recorded voice, word by word; once opened also without internet, and the device voice where there is none', async () => {
  const { page, errors } = await open();
  const asked = [];
  page.on('request', (r) => { const m = /\/voice\/(.+)\.bin/.exec(r.url()); if (m) asked.push(m[1]); });
  await page.addInitScript(noteVoices);
  await page.goto(`${URL}?#readp/b1-41`);
  for (const k of [0, 1]) {
    const { text, starts } = paragraph(k);
    const got = await hearLine(page, k);
    assert.deepEqual([got.device, got.words], [[], starts], text);
    assert.equal(got.played.length, 1);
    const [rate, sec] = got.played[0];
    assert.equal(rate, 0.9, 'Kecepatan: Sedang');
    assert.ok(sec > 0.3 + text.length * 0.1 && sec < 1.5 + text.length * 0.6, `${text} ${sec} s`);
  }
  assert.deepEqual(asked, ['b1-41'], 'fetched once, when the story was opened');
  // A drill makes do with the recordings that are there.
  await page.goto(`${URL}#artik/2`);
  await page.waitForSelector('#play');
  await page.waitForTimeout(300);
  assert.deepEqual(asked, ['b1-41']);
  assert.deepEqual(errors, []);
  // Without internet: from the store of this device.
  await page.route('**/voice/*.bin*', (r) => r.abort());
  await page.goto(`${URL}?2#readp/b1-41`);
  const again = await hearLine(page, 1);
  assert.deepEqual([again.device, again.played.length], [[], 1]);
  // And never opened before.
  await page.evaluate(() => caches.delete('kartu-mandarin-voice-v1'));
  await page.goto(`${URL}?3#readp/b1-41`);
  const alone = await hearLine(page, 1);
  assert.deepEqual([alone.device.map((d) => d[0]), alone.played], [[paragraph(1).text], []]);
  await page.close();
});

test('suara bacaan: a story is told by a recorded voice, and so are the examples of the grammar, the sentences on the page of a word and those on the cards', async () => {
  const { page, errors } = await open();
  const asked = [];
  page.on('request', (r) => { const m = /\/voice\/(.+)\.bin/.exec(r.url()); if (m) asked.push(m[1]); });
  await page.addInitScript(noteVoices);
  await page.goto(`${URL}?#readp/h1-04`);
  const { text, starts } = paragraph(1, 'h1-04');
  const got = await hearLine(page, 1);
  assert.deepEqual([got.device, got.words, got.played.length], [[], starts, 1], text);
  // So is a long one of HSK 5 (its shortest paragraph takes a quarter of a minute).
  await page.goto(`${URL}?#readp/b5-29`);
  const long = paragraph(0, 'b5-29'); const last = await hearLine(page, 0);
  assert.deepEqual([last.device, last.words, last.played.length], [[], long.starts, 1], long.text);
  /** Presses the listen button of what `sel` finds first; what was heard: by the device voice, and how many recordings. */
  const hear = async (sel) => {
    const from = page.locator(sel).first(); await from.waitFor();
    await page.evaluate(() => { Object.assign(window, { __device: [], __played: [], __ended: 0 }); });
    await from.locator('[data-spoken]').click();
    await page.waitForFunction(() => window.__ended, null, { timeout: 20000 });
    return page.evaluate(() => [window.__device, window.__played.length]);
  };
  const [point] = fromWeb('grammar.json').pts;
  await page.goto(`${URL}#tbp/${point.id}`);
  assert.deepEqual(await hear('.gex li'), [[], 1]);
  assert.deepEqual([...asked].sort(), ['b5-29', 'b5-29t', point.id, 'h1-04t'].sort());
  // A drill would do without, but this one sentence was chosen: its story is fetched.
  await page.goto(`${URL}#word/${encodeURIComponent('出租车')}`);
  await page.click('[data-tab=sents]');
  assert.deepEqual(await hear('.sents li'), [[], 1]);
  // On a card: one file holds the sentences of a whole set, and it is fetched as soon as a card of the set is there.
  await page.goto(`${URL}#library`);
  await page.locator('summary', { hasText: 'HSK 1' }).first().click();
  await page.locator('[data-add="hsk1-01"]').click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.some((d) => d.src === 'hsk1-01'));
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.find((d) => d.src === 'hsk1-01').id);
  const fetched = page.waitForResponse(/\/voice\/hsk1-01\.bin/);
  await page.goto(`${URL}#flash/${id}`);
  await fetched;
  await page.locator('#card').click({ position: { x: 40, y: 200 } });
  await page.waitForSelector('#card.flip');
  assert.deepEqual(await hear('#card .back .ex'), [[], 1]);
  // The page of a word shows the sentence of the card in the learner's own set.
  await page.goto(`${URL}#word/${encodeURIComponent('对不起')}`);
  await page.locator('.worddet .ex').first().waitFor();
  await page.evaluate(() => { window.__lit = new Set(); new MutationObserver((l) => l.forEach((m) => { if (m.target.classList.contains('lit')) window.__lit.add(m.target.textContent); })).observe(document.querySelector('.worddet .ex'), { subtree: true, attributeFilter: ['class'] }); });
  assert.deepEqual(await hear('.worddet .ex'), [[], 1]);
  assert.ok(await page.evaluate(() => window.__lit.size) > 2, 'the words light up as they are said');
  assert.equal(asked.filter((x) => x === 'hsk1-01').length, 1, 'fetched once');
  assert.deepEqual(errors, []);
  await page.close();
});

test('suara dialog (Android): fetched from GitHub when a chapter is opened, the next chapter along with it, and kept', async () => {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => {
    window.__read = [];
    const own = { TextToSpeech: { getSupportedVoices: () => Promise.resolve({ voices: [{ voiceURI: 'cmn-cn-x-ccc-local', name: 'Tionghoa', lang: 'zh-CN', localService: true, default: true }] }), stop: () => Promise.resolve(), speak: (o) => { window.__read.push(o.text); return Promise.resolve(); } } };
    const stub = (name) => own[name] || new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => Promise.resolve({ remove() {} }) : k === 'getInfo' ? () => Promise.resolve({ version: '2.0.24' }) : () => Promise.resolve({})) });
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
  });
  await ctx.addInitScript(noteVoices);
  const page = await ctx.newPage();
  const errors = []; const asked = []; let net = true;
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://api.github.com/**', (r) => r.abort());
  await page.route('https://raw.githubusercontent.com/**', (r) => {
    const m = /^https:\/\/raw\.githubusercontent\.com\/joseyap124\/Kartu-Mandarin\/main\/web\/voice\/([\w-]+)\.bin$/.exec(r.request().url());
    if (!m || !net) return r.abort();
    asked.push(m[1]);
    return r.fulfill({ path: new globalThis.URL(`../web/voice/${m[1]}.bin`, import.meta.url).pathname, headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(URL);
  await skipWelcome(page);
  await page.goto(`${URL}#langkah/hsk1-41-teks-1`);
  await page.waitForSelector('#stage');
  // With the examples of their grammar, which are found by the grammar point.
  const [one, two] = fromWeb('lessons-1.json').map((ch) => [ch.r, ...ch.g.map((g) => g.p)]);
  const want = [...new Set([...one, ...two])];
  for (let i = 0; i < 50 && asked.length < want.length; i++) await page.waitForTimeout(100);
  assert.deepEqual([asked.slice(0, one.length), [...asked].sort()], [one, [...want].sort()]);
  net = false;
  await page.goto(`${URL}?2#readp/b1-41`);
  const got = await hearLine(page, 0);
  assert.deepEqual([got.played.length, await page.evaluate(() => window.__read)], [1, []]);
  await page.evaluate(() => caches.delete('kartu-mandarin-voice-v1'));
  await page.goto(`${URL}?3#readp/b1-41`);
  await hearLine(page, 0);
  assert.deepEqual(await page.evaluate(() => window.__read), [paragraph(0).text], 'the voice of the phone');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('nada: tone pairs are heard and picked, missed pairs are counted; sandhi asks how 不, 一 and 3 + 3 are said', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.locator('a[href="#latihan"]').click();
  await page.locator('a[href="#pasnada/1"]').click();
  await page.waitForSelector('#app .opt');
  assert.equal(await page.locator('#app .opt').count(), 4);
  assert.equal(await page.locator('#app .prompt .hz').count(), 0, 'the word is hidden until answered');
  await page.waitForFunction(() => window.__said.length > 0);
  // Ten answers, right or wrong: each is counted under its tone pair.
  for (let k = 0; k < 10; k++) {
    await page.waitForSelector('#app .opt:not([disabled])');
    await page.locator('#app .opt').nth(k % 2 ? 0 : 1).click();
    await page.waitForSelector('#cont');
    if (k === 0) { await noOverflow(page); await shot(page, '60-pasangan-nada'); }
    await page.locator('#cont').click();
  }
  await page.waitForSelector('.score');
  const pairs = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).tonePairs);
  assert.equal(Object.values(pairs).reduce((n, [, t]) => n + t, 0), 10);
  await page.goto(`${URL}#sandhi/1`);
  await page.waitForSelector('.pyopt');
  const label = await page.locator('#app .prompt .label').innerText();
  assert.match(label, /不|一|Ditulis/);
  await page.locator('#app .opt').first().click();
  await page.waitForSelector('#app .feedback .why');
  assert.match(await page.locator('#app .feedback .why').innerText(), /nada|ringan|akhir/);
  await noOverflow(page);
  await shot(page, '61-perubahan-nada');
  assert.deepEqual(errors, []);
  await page.close();
});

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
