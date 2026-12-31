// Shared by the browser tests: the real app in Chromium, on its own port for each test file, so the
// files run at the same time. SHOTS=dir saves screenshots there.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../scripts/serve.js';
import { dayOf } from '../web/lib/days.js';
import { schedule } from '../web/lib/srs.js';
import { deckFromFile } from '../web/lib/sync.js';
import { writeFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export let URL; // the address of the app, set before the first test
export let browser;
let server;
const shots = process.env.SHOTS;

before(async () => {
  server = serve(0);
  URL = `http://localhost:${server.address().port}/`;
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser?.close(); server?.close(); });

export async function open(width = 400) {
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
export async function skipWelcome(page) {
  await page.waitForSelector('.tile, [data-script]');
  if (await page.locator('[data-script="simp"]').count()) await page.locator('[data-script="simp"]').click();
  if (await page.locator('#ob-skip').count()) await page.locator('#ob-skip').click();
  await page.waitForSelector('.tile');
}
/** Records each word said (recording or device voice) in window.__said, without real sound. */
export const stubSpeech = (page) => page.evaluate(() => {
  window.__said = [];
  document.addEventListener('kartu:say', (e) => window.__said.push(e.detail.h));
  window.speechSynthesis.speak = (u) => { if (!window.__inSay) window.__said.push(u.text); u.onend?.(); };
  HTMLMediaElement.prototype.play = function play() { setTimeout(() => this.dispatchEvent(new Event('ended')), 0); return Promise.resolve(); };
});
/** A stand-in recognizer that "hears" the guesses in window.__say; window.__deaf is the error it gives instead. */
export const fakeEar = (page) => page.evaluate(() => {
  const F = class {
    start() {
      setTimeout(() => {
        if (window.__deaf) this.onerror?.({ error: window.__deaf });
        else if (window.__say?.length) this.onresult?.({ results: [window.__say.map((t) => ({ transcript: t }))] });
        this.onend?.();
      }, 30);
    }
    stop() {}
  };
  for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: F, configurable: true, writable: true });
});
/** Without motion, for a test that goes through many screens and does not look at how they move. */
export const still = (page) => page.emulateMedia({ reducedMotion: 'reduce' });
export const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
export const noOverflow = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'page scrolls sideways');
export const deckId = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks[0].id);
/** Waits until the text of the first element matching `sel` matches `re` (text can fill in after data loads). */
export const textIs = (page, sel, re) => page.waitForFunction(([s, src, fl]) => new RegExp(src, fl).test(document.querySelector(s)?.innerText || ''), [sel, re.source, re.flags], { timeout: 5000 });
/** Waits until the slide to a new screen is over. Before that a tap reaches the screen, but the start of a drawn line does not. */
export const landed = (page) => page.waitForFunction(() => !document.documentElement.dataset.way, null, { timeout: 3000 });
/** Opens a screen by its address and waits until it is drawn and stands still. (Setting the address alone draws it a moment later.) */
export const visit = async (page, hash) => {
  await page.evaluate((h) => new Promise((ok) => {
    const was = location.hash;
    addEventListener('hashchange', () => ok(), { once: true });
    location.hash = h;
    if (location.hash === was) ok(); // there already
  }), hash);
  await landed(page);
};
/** Waits until `sel` matches exactly `n` elements. */
export const countIsN = (page, sel, n) => page.waitForFunction(([s, k]) => document.querySelectorAll(s).length === k, [sel, n], { timeout: 5000 });
/** The answer button whose text (without its 1–4 key hint) is exactly `text`. */
export const exactOpt = async (page, text) => {
  const k = await page.locator('#app .opt').evaluateAll((els, t) => els.findIndex((e) => e.textContent.replace(/^\s*\d/, '').trim() === t), text);
  assert.ok(k >= 0, `no choice reads exactly ${text}`);
  return page.locator('#app .opt').nth(k);
};
/** Waits until the flashcard counter matches: a marked card first flies off (about half a second). */
export const countIs = (page, re) => page.waitForFunction(([src, fl]) => new RegExp(src, fl).test(document.querySelector('.count')?.innerText || ''), [re.source, re.flags], { timeout: 3000 })
  .catch(async () => assert.match(await page.locator('.count').innerText(), re));
export const card = (page, h) => page.evaluate((h) => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).decks.flatMap((d) => d.cards).find((c) => c.h === h), h);
/**
 * The visible texts of rows that are laid out only when they come into view (content-visibility in style.css): in the frame in
 * which they are put there they have none yet, so this waits until the first one is drawn.
 */
export async function drawn(rows) {
  await rows.page().waitForFunction((el) => el.innerText.trim(), await rows.first().elementHandle(), { timeout: 5000 });
  return rows.allInnerTexts();
}
/** The last word that was said. */
export const lastSaid = (page) => page.evaluate(() => window.__said.at(-1));
/** The tiles of the sentence a Susun kalimat page asks about, in the reading's order. */
export const rightTiles = (page) => page.evaluate(async () => {
  const m = await import('./lib/sentence.js');
  const tr = document.querySelector('.trq').textContent;
  const bank = [...document.querySelectorAll('#app .bank .wtile')].map((b) => b.textContent.trim());
  const all = await (await fetch('readings.json')).json();
  // Two sentences may mean the same (老师好 and 老师，您好): the one asked is the one whose tiles lie there.
  for (const p of all) for (const para of p.ps) for (const s of para) {
    const tiles = s[2] === tr ? m.chunksOf(s[1]).map((t) => t.w) : [];
    if (tiles.length && tiles.every((w) => bank.includes(w))) return tiles;
  }
  return null;
});
/**
 * The words of the sentence that a Dikte page reads aloud, [[hanzi, pinyin], …], looked up by its translation. When
 * another sentence means the same, the page is loaded again for another question.
 */
export async function dictated(page) {
  for (let n = 0; n < 20; n++) {
    await page.locator('#ans').first().waitFor({ state: 'attached' });
    const found = await page.evaluate(async () => {
      const hint = document.querySelector('#hinttext').textContent;
      const all = await (await fetch('readings.json')).json();
      return [...new Map(all.flatMap((p) => p.ps.flat()).filter((s) => s[2] === hint).map((s) => [s[0], s[1]])).values()];
    });
    if (found.length === 1) return found[0].filter((t) => /\p{Script=Han}/u.test(t[0]));
    await page.reload();
  }
  throw new Error('no question whose sentence can be told by its translation');
}
/** A WAV file of a voice-like sound: a level syllable, a pause, a falling one (医院 yīyuàn, tones 1 + 4). */
export function toneWav() {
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

export const KEY = 'kartu-mandarin.v1';
export const state = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
/** Changes the saved data of the app with fn(S) and starts it again with that. */
export async function seed(page, fn) {
  const S = await state(page);
  fn(S);
  await page.goto(`${URL}manifest.webmanifest`); // same storage, but no app that could save over it
  await page.evaluate(([k, text]) => localStorage.setItem(k, text), [KEY, JSON.stringify(S)]);
  await page.goto(URL);
  await page.waitForFunction(() => !document.querySelector('.loading'));
}
/** Someone who has studied for a while: sets of several kinds, reviews due, words often missed, own texts. */
export function studied(S) {
  const web = new globalThis.URL('../web/', import.meta.url);
  const index = JSON.parse(readFileSync(new globalThis.URL('decks/index.json', web), 'utf8'));
  const DAY = 864e5;
  const pick = ['hsk1-01', 'hsk1-02', 'hsk2-01', 'hsk4-01', 'lab-01', 'mesin-01', 'cy-01'];
  const decks = index.decks.filter((e) => pick.includes(e.id)).map((e) => deckFromFile(JSON.parse(readFileSync(new globalThis.URL(`decks/${e.file}`, web), 'utf8'))));
  assert.ok(decks.length >= 4, `sets of the library: ${decks.map((d) => d.src)}`);
  decks.forEach((d, i) => d.cards.forEach((c, j) => {
    if (j % 3 < 2) Object.assign(c, schedule(c, 2, Date.now() - (i + 2) * DAY));
    if (j % 5 === 0) c.miss = 3;
    if (j === 2) c.star = true;
    if (j % 4 === 0) c.lv = 2;
  }));
  S.decks = [...decks, ...S.decks];
  const day = (n) => dayOf(new Date(Date.now() - n * DAY));
  S.log = Object.fromEntries(Array.from({ length: 25 }, (_, i) => [day(i), i === 5 ? [0, 0] : [20 + i, 10 + (i % 9)]]));
  S.streak = { last: day(0), n: 25, best: 40 };
  S.reads = { 'h1-01': { at: 1, score: 2, n: 3 } };
  S.path = { 'hsk1-41': { va: 1, ca: 1, ga: 1, k: 1, t: 90, d: Date.now() - 3 * DAY, at: Date.now() - 3 * DAY }, 'hsk1-43': { va: 1, ca: 1, ga: 1, vb: 1, cb: 1, at: Date.now() - DAY } };
  S.myReads = [{ id: 'u-1', t: '我的一天', text: '我每天早上六点起床。\n我喜欢喝茶。', tr: '', at: 1 }];
}
/**
 * The app as it runs on Android: every plugin of Capacitor answers something, those in `own()` what they say. `own` runs
 * in the page, before the app.
 */
export const asAndroid = (target, own) => target.addInitScript(`(() => {
  const own = (${own})();
  const stub = (name) => own[name] || new Proxy({}, { get: (_, k) => (k === 'addListener' ? () => Promise.resolve({ remove() {} }) : k === 'getInfo' ? () => Promise.resolve({ version: '2.0.1' }) : () => Promise.resolve({})) });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: (_, n) => stub(String(n)) }) };
})()`);
/** The question on screen, or null. */
export const question = (page) => page.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? d.querySelector('#dlg-msg').textContent : null; });

/**
 * Google Drive's folder of this app, in memory. Answers the calls the app makes the way Google does.
 * `drive.fail = (method, path) => status` makes a call fail ('drop': no answer at all, 'empty': one without content).
 */
export function fakeDrive(name = 'kartu-mandarin-sync.json') {
  let n = 0;
  const files = new Map(); // id → { name, text }, oldest first
  const drive = {
    files, fail: () => null,
    add(text, as = name) { files.set(`f${++n}`, { name: as, text }); return `f${n}`; },
    data: () => JSON.parse([...files.values()].find((f) => f.name === name).text),
  };
  drive.attach = async (page) => {
    await page.addInitScript(() => { window.__KARTU_TEST_GOOGLE_ID = 'test.apps.googleusercontent.com'; });
    await page.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: 'window.google = { accounts: { oauth2: { initTokenClient: (o) => ({ requestAccessToken: () => setTimeout(() => o.callback({ access_token: "tok", expires_in: 3600 }), 10) }), revoke: () => {} } } };' }));
    await page.route('https://www.googleapis.com/**', async (r) => {
      const req = r.request(); const url = new globalThis.URL(req.url()); const m = req.method();
      const bad = drive.fail(m, url.pathname);
      if (bad === 'drop') return r.abort();
      if (bad === 'empty') return r.fulfill({ body: '' });
      if (bad) return r.fulfill({ status: bad, json: { error: {} } });
      assert.equal(req.headers().authorization, 'Bearer tok');
      if (url.pathname === '/drive/v3/about') return r.fulfill({ json: { user: { emailAddress: 'anda@example.com' } } });
      if (url.pathname === '/drive/v3/files' && m === 'GET') {
        assert.equal(url.searchParams.get('spaces'), 'appDataFolder');
        const list = [...files].filter(([, f]) => url.searchParams.get('q') === `name='${f.name}'`).map(([id, f]) => ({ id, size: String(Buffer.byteLength(f.text)) }));
        return r.fulfill({ json: { files: url.searchParams.get('orderBy') === 'createdTime' ? list : list.reverse() } });
      }
      if (url.pathname === '/drive/v3/files' && m === 'POST') {
        const meta = JSON.parse(req.postData());
        assert.deepEqual(meta.parents, ['appDataFolder']);
        return r.fulfill({ json: { id: drive.add('', meta.name) } });
      }
      const id = url.pathname.split('/').pop(); const file = files.get(id);
      if (!file) return r.fulfill({ status: 404, json: { error: {} } });
      if (m === 'GET') return r.fulfill({ body: file.text, contentType: 'application/json' });
      if (m === 'DELETE') { files.delete(id); return r.fulfill({ status: 204, body: '' }); }
      if (m === 'PATCH' && url.pathname.startsWith('/upload/')) { file.text = req.postData(); return r.fulfill({ json: { id } }); }
      if (m === 'PATCH') { Object.assign(file, JSON.parse(req.postData())); return r.fulfill({ json: { id } }); }
      return r.fulfill({ status: 400, body: '' });
    });
  };
  return drive;
}
/** A device with its own storage, past the welcome screen; with `drive` it can sign in to Google. */
export async function device(drive, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, ...opts });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/.test(m.text())) page.errors.push(m.text()); });
  await page.route('https://raw.githubusercontent.com/**', (r) => r.abort());
  await page.route('https://api.github.com/**', (r) => r.abort());
  if (drive) await drive.attach(page);
  await page.goto(URL);
  await skipWelcome(page);
  return page;
}
/** Signs in on Pengaturan, or syncs by hand when signed in already, and waits until that is done. */
export async function sync(page) {
  await page.evaluate(() => { location.hash = '#settings'; });
  const button = page.locator('#sync-in, #sync-now').first();
  await button.waitFor();
  await button.evaluate((b) => { b.dataset.old = '1'; });
  await button.click();
  // Drawn anew once the sync is over, whichever way it ended.
  await page.waitForFunction(() => document.querySelector('#sync-in, #sync-now') && !document.querySelector('[data-old]'));
  return (await state(page)).sync.err || 'ok';
}
/** Makes a set in the editor; `lines` as in "Impor dari teks". */
export async function makeSet(page, title, lines) {
  await page.evaluate(() => { location.hash = '#new'; });
  await page.waitForSelector('#bulk');
  await page.fill('#title', title);
  await page.fill('#bulk', lines);
  await page.locator('#add-bulk').click();
  await page.locator('#save').click();
  await page.waitForFunction(() => location.hash.startsWith('#deck/'));
  await page.waitForSelector('.terms'); // drawn: the address changes a moment earlier, and what is opened next would be drawn twice
  return page.evaluate(() => location.hash.split('/')[1]);
}
