// Browser tests: every screen can be read and fits. Contrast (WCAG AA) in light and dark, nothing past the
// edge on a narrow phone, and what a tap on the smaller controls does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { URL, KEY, device, landed, seed, state, studied, visit } from './helpers.js';
import { faint, outside } from './looks.js';

const localDay = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** Opens every screen in turn; `look(name)` is called on each, also halfway through an exercise. */
async function tour(page, look) {
  const ids = (await state(page)).decks.map((d) => d.id);
  const id = ids[1];
  const go = async (h, ready) => {
    await visit(page, h);
    if (ready) await page.waitForSelector(ready);
    await page.waitForTimeout(120); // data files and the redraw after them
  };
  const at = async (h, name, ready) => { await go(h, ready); await look(name); };
  await at('#', 'beranda', '.tile');
  await at('#mine', 'set saya', '.tile');
  await at('#library', 'pustaka', 'details[data-group]');
  await page.locator('details[data-group] summary').first().click(); await look('pustaka, grup terbuka');
  await at('#stats', 'statistik', '#bars');
  await at('#settings', 'pengaturan', '#dl');
  await page.locator('summary', { hasText: 'Cara lain' }).click(); await look('pengaturan, cadangan teks');
  await at('#read/1', 'bacaan', '.rcard'); await at('#read/saya', 'bacaan saya', '.rcard'); await at('#readnew', 'tambah bacaan', '#rx');
  await at('#readp/h1-01', 'bacaan terbuka', '.rtext .w');
  await page.locator('.rtext .w').nth(2).click(); await look('kotak arti kata');
  await at('#latihan/3', 'latihan', '.chip'); await at('#tb/3', 'tata bahasa', '#glist a'); await at('#simak/1', 'simak cerita', '#slist a');
  await at(`#deck/${id}`, 'set', '.terms li'); await at('#deck/sulit', 'sering salah', '.terms li'); await at(`#edit/${id}`, 'ubah set', '.erow');
  await at(`#flash/${id}`, 'kartu', '.card'); await at(`#flash/${ids[0]}`, 'kartu, set pertama', '.card');
  await at(`#learn/${id}`, 'belajar', '#stage .opt, #stage #ans');
  if (await page.locator('#app .opt').count()) { await page.locator('#app .opt').first().click(); await look('belajar, jawaban'); }
  await at(`#review/${id}`, 'ulasan', '#show'); await page.locator('#show').click(); await look('ulasan, jawaban');
  await at(`#test/${id}`, 'tes, pengaturan', '#cfg'); await page.locator('#cfg button.primary').click(); await look('tes');
  await page.locator('#test .btn.primary').click(); await page.locator('#dlg-yes').click(); await page.waitForSelector('.score'); await look('tes, nilai');
  await at(`#match/${id}`, 'cocokkan', '#stage'); await at(`#listen/${id}`, 'dengar', '#stage'); await at(`#tones/${id}`, 'nada', '#stage'); await at(`#write/${id}`, 'tulis', '#stage');
  for (const [h, n] of [['#susun/3', 'susun'], ['#dikte/3', 'dikte'], ['#artik/3', 'arti kalimat'], ['#pasnada/3', 'pasangan nada'], ['#sandhi/3', 'perubahan nada'], ['#liang/3', 'penggolong'], ['#tbq/3', 'kuis tata bahasa'], ['#dengarp/h1-01', 'cerita'], ['#ujian/3', 'kuis'], ['#simulasi/3', 'simulasi']]) await at(h, n);
  await page.locator('#go').click(); await page.waitForSelector('.mocknav'); await look('simulasi, soal');
  await at('#search', 'cari', '#q'); await page.fill('#q', 'belajar'); await page.waitForSelector('#res .terms li'); await page.waitForTimeout(300); await look('cari, hasil');
  await at(`#word/${encodeURIComponent('学习')}`, 'kata', '[data-keep]'); await page.locator('[data-keep]').first().click(); await page.waitForSelector('dialog[open]'); await look('menu simpan');
}

test('contrast: every screen can be read, light and dark', async () => {
  const look = async (colorScheme) => {
    const page = await device(null, { viewport: { width: 360, height: 780 }, colorScheme, reducedMotion: 'reduce', hasTouch: true });
    await seed(page, studied);
    const found = []; let n = 0;
    await tour(page, async (name) => { n++; found.push(...(await page.evaluate(faint)).map((x) => `${name}: ${x}`)); });
    assert.deepEqual(found, [], `${colorScheme}, ${n} screens`);
    assert.ok(n > 40, `screens seen: ${n}`);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  };
  await Promise.all([look('light'), look('dark')]);
});

test('size: nothing sticks out on a phone 320 px wide', async () => {
  const page = await device(null, { viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', hasTouch: true, isMobile: true });
  await seed(page, studied);
  const found = [];
  await tour(page, async (name) => { found.push(...(await page.evaluate(outside)).map((x) => `${name}: ${x}`)); });
  assert.deepEqual(found, []);
  // Counting to ten: the marks between the words are where such a line is broken, also when it is to be spoken.
  await visit(page, '#dengarp/b1-07'); await page.locator('input[name=lshow][value=tr]').check({ force: true });
  assert.deepEqual(await page.evaluate(outside), []);
  assert.ok(await page.evaluate(() => { // the speaking screen draws its line larger, in the same way
    const line = [...document.querySelectorAll('#ltrans .sent')].find((e) => e.querySelectorAll('ruby').length > 12);
    line.className = 'sent hz gq'; line.style.width = '260px';
    return line.scrollWidth <= line.clientWidth + 1;
  }));
  await page.context().close();
});

test('level tabs: six fit beside each other on a common phone, and the picked one is always in sight', async () => {
  for (const width of [320, 360]) {
    const page = await device(null, { viewport: { width, height: 700 }, hasTouch: true, isMobile: true });
    await seed(page, studied);
    for (const hash of ['tb/6', 'latihan/6', 'simak/6', 'read/6', 'latihan/1']) {
      await visit(page, hash);
      await page.waitForSelector('.tools.levels [aria-current=page]');
      const row = await page.evaluate(() => {
        const el = document.querySelector('.tools.levels'); const [a, b] = [el, el.querySelector('[aria-current=page]')].map((x) => x.getBoundingClientRect());
        return { more: el.scrollWidth - el.clientWidth, seen: b.left >= a.left && b.right <= a.right + 0.5 };
      });
      assert.ok(row.seen, `#${hash} at ${width} px`);
      if (width === 360) assert.equal(row.more, 0, `#${hash} does not scroll sideways`);
    }
    await page.context().close();
  }
});

test('the title of a set stands whole in the header, also the longest ones on a narrow phone', async () => {
  const page = await device(null, { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  const all = await page.evaluate(async () => (await (await fetch('decks/index.json')).json()).decks.map((d) => d.title));
  const titles = [...new Set(all)].sort((x, y) => y.length - x.length).slice(0, 5);
  await seed(page, (S) => { studied(S); titles.forEach((t, k) => { S.decks[k].title = t; }); });
  const ids = (await state(page)).decks.map((d) => d.id); const a = ids[0];
  const modes = ['deck', 'flash', 'learn', 'test', 'match', 'listen', 'tones', 'write', 'review'];
  for (const [k, title] of titles.entries()) for (const mode of k ? modes.slice(0, 2) : modes) {
    await visit(page, `#${mode}/${ids[k]}`);
    await page.waitForSelector('.top h1 > span');
    const h = await page.evaluate(() => { const el = document.querySelector('.top h1 > span'); return { text: el.textContent, cut: el.scrollHeight - el.clientHeight, wide: el.scrollWidth - el.clientWidth }; });
    assert.ok(title.endsWith(h.text) && h.text.length > 10, `${title}: ${h.text}`);
    assert.deepEqual([h.cut, h.wide], [0, 0], `#${mode}: ${title}`);
  }
  // What stands under the header takes its height into account: Kartu fits the screen, the player sticks right below.
  await visit(page, `#flash/${a}`); await page.waitForSelector('.card');
  assert.match(await page.locator('.top h1').innerText(), /^Kartu · [^\n]+\n+\S/i);
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'Kartu does not scroll');
  await visit(page, '#dengarp/b1-07'); await page.waitForSelector('.lplayer');
  await page.evaluate(() => scrollTo(0, 400));
  const gap = await page.evaluate(() => document.querySelector('.lplayer').getBoundingClientRect().top - document.querySelector('.top').getBoundingClientRect().bottom);
  assert.ok(Math.abs(gap) < 2, `the player is ${gap} px away from the header`);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('a notice in a study mode covers neither ✕ nor the progress nor the question', async () => {
  const page = await device(null, { viewport: { width: 360, height: 780 }, hasTouch: true, isMobile: true });
  await seed(page, studied);
  const id = (await state(page)).decks[1].id;
  const covered = () => page.evaluate(() => {
    const t = document.querySelector('#toast'); const box = t.getBoundingClientRect(); const hit = [];
    for (const el of document.querySelectorAll('header.top .icon, .page.study *, .page.cards *')) {
      const r = el.getBoundingClientRect();
      if (r.width && r.height && !el.matches('#stage, #app .q, #app .card-wrap, .deck, svg *') && r.left < box.right - 1 && r.right > box.left + 1 && r.top < box.bottom - 1 && r.bottom > box.top + 1) hit.push(`${el.tagName} ${el.className} ${(el.innerText || '').slice(0, 30)}`);
    }
    return { shown: !t.hidden, text: t.textContent, right: box.right <= innerWidth, hit };
  });
  const seen = async (re) => {
    await page.waitForFunction((src) => { const t = document.querySelector('#toast'); return !t.hidden && new RegExp(src).test(t.textContent); }, re.source);
    await landed(page); await page.waitForTimeout(300); // it has come in
    const now = await covered();
    assert.deepEqual([now.shown, now.right, now.hit], [true, true, []], now.text);
  };
  await visit(page, '#langkah/hsk1-43-teks-1'); await page.waitForSelector('#stage[data-key]'); await seen(/\d+ kata masuk ke Set saya/);
  await visit(page, `#flash/${id}`); await page.waitForSelector('.card');
  await page.locator('#track').click(); await seen(/Lacak kemajuan/);
  await page.locator('#autosay').click(); await seen(/dibacakan|Suara otomatis/); await page.locator('#autosay').click(); await seen(/dibacakan|Suara otomatis/);
  // The longest ones there are, in a mode with a bar of progress.
  const said = fs.readFileSync(new globalThis.URL('../web/app.js', import.meta.url), 'utf8').match(/(?:toast|noVoice)\((?:[^']{0,60})'[^']+'/g).map((x) => x.match(/'([^']+)'$/)[1]);
  const long = said.filter((x) => /suara|mikrofon/i.test(x)).sort((x, y) => y.length - x.length)[0];
  await visit(page, `#listen/${id}`); await page.waitForSelector('#app .opt');
  await page.evaluate((x) => { const t = document.querySelector('#toast'); t.textContent = x; t.hidden = false; }, long); await seen(/./);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('statistik: touching the chart, or the arrow keys, shows the numbers of a day', async () => {
  const page = await device(null, { hasTouch: true });
  await seed(page, studied);
  await page.goto(`${URL}#stats`);
  assert.match(await page.locator('#dayline').innerText(), /^Hari ini: 20 jawaban, 50% benar$/);
  await landed(page);
  const box = await page.locator('#bars').boundingBox();
  const tap = (k) => page.touchscreen.tap(box.x + ((k + 0.5) / 30) * box.width, box.y + 40);
  await tap(24);
  assert.match(await page.locator('#dayline').innerText(), /^\d+ \S+: tidak ada jawaban$/);
  await tap(27);
  assert.match(await page.locator('#dayline').innerText(), /: 22 jawaban, 55% benar$/);
  await page.locator('#bars').press('ArrowRight');
  assert.match(await page.locator('#bars').getAttribute('aria-valuetext'), /: 21 jawaban, 52% benar$/);
  await page.locator('#bars').press('End'); await page.locator('#bars').press('ArrowRight');
  assert.match(await page.locator('#dayline').innerText(), /^Hari ini/);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('iPhone: Safari is told to put the app on the Home Screen, until closed; not elsewhere', async () => {
  const userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
  const [phone, other] = await Promise.all([device(null, { userAgent }), device(null)]);
  assert.equal(await other.locator('#ios').count(), 0);
  assert.match(await phone.locator('#ios').innerText(), /Layar Utama/);
  assert.doesNotMatch(await phone.locator('#ios').innerText(), /cadangan/, 'nothing to lose yet');
  await seed(phone, studied);
  await phone.locator('#ios a', { hasText: 'simpan cadangan' }).click();
  await phone.waitForSelector('#dl');
  await phone.goto(URL);
  await phone.locator('#ios-x').click();
  assert.equal(await phone.locator('#ios').count(), 0);
  await phone.reload(); await phone.waitForSelector('.tile');
  assert.equal(await phone.locator('#ios').count(), 0);
  assert.deepEqual([phone.errors, other.errors], [[], []]);
  await phone.context().close(); await other.context().close();
});

test('kartu: Batalkan also takes the answer out of the day; two quick taps on record make one recording', async () => {
  const page = await device(null);
  await page.context().grantPermissions(['microphone']);
  const { id } = (await state(page)).decks[0];
  const today = localDay();
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('.card');
  const count = () => page.evaluate(([k, d]) => JSON.parse(localStorage.getItem(k)).log?.[d] || [0, 0], [KEY, today]);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
  const one = await count();
  assert.equal(one[0], 1, 'one card marked');
  await page.locator('#undo').click();
  assert.deepEqual(await count(), [0, 0]);
  // The microphone takes a moment to open; the second tap must not start a second recording.
  await page.evaluate(() => {
    window.__opened = 0;
    navigator.mediaDevices.getUserMedia = () => new Promise((ok) => { setTimeout(() => { window.__opened++; const ac = new AudioContext(); ok(ac.createMediaStreamDestination().stream); }, 250); });
  });
  await page.evaluate(() => { location.hash = `#word/${encodeURIComponent('你好')}`; });
  const rec = page.locator('[data-rec]').first();
  await rec.waitFor(); await rec.evaluate((b) => { b.click(); b.click(); }); // at once: on a busy computer two clicks from here can lie further apart than the 250 ms
  await page.waitForFunction(() => document.querySelector('.recording'));
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__opened), 1);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});
