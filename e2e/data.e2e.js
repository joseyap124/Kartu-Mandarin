// Browser tests: what must never be lost. Sync, backup, leaving a screen by accident, and updates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { build } from '../scripts/build.js';
import { URL, browser, shot, KEY, state, seed, question, fakeDrive, device, sync, makeSet, visit as go } from './helpers.js';

const titles = async (page) => (await state(page)).decks.map((d) => d.title);
const cardsOf = async (page, title) => (await state(page)).decks.find((d) => d.title === title).cards;
const words = async (page, title) => (await cardsOf(page, title)).map((c) => c.h).sort().join('');
/** Android puts the app in the background. */
const hide = (page) => page.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
const back = (page) => page.evaluate(() => window.__androidBack());

test('sync: two devices merge through Google Drive (Google and Drive are simulated)', async () => {
  const drive = fakeDrive();
  // Device A: stars a card and makes its own set.
  const A = await device(drive);
  await seed(A, (S) => { Object.assign(S.decks[0].cards[0], { star: true, reps: 3 }); });
  await makeSet(A, 'Set dari HP', '猫 | mao1 | kucing');
  assert.equal(await sync(A), 'ok');
  assert.match(await A.locator('#sync-box').innerText(), /anda@example\.com[\s\S]*Terakhir disinkronkan hari ini/);
  await shot(A, '20-sync');
  // Reopening within the hour syncs on its own, without a tap.
  const lastA = (await state(A)).sync.last;
  await A.goto(URL); await A.reload(); await A.waitForSelector('.tile');
  await A.waitForFunction(([k, t]) => JSON.parse(localStorage.getItem(k)).sync.last > t, [KEY, lastA]);
  assert.ok(drive.data().decks.some((d) => d.title === 'Set dari HP'));
  // Device B: fresh, then signs in: it gets A's set and star, and keeps its own log.
  const B = await device(drive);
  assert.equal(await sync(B), 'ok');
  await go(B, ''); await B.waitForSelector('.tile');
  const shown = await B.locator('.tile h3').allInnerTexts();
  assert.equal(new Set(shown).size, shown.length, 'no set is duplicated');
  assert.ok(shown.some((t) => /Set dari HP/.test(t)));
  const [first] = (await state(B)).decks[0].cards;
  assert.deepEqual([first.star, first.reps], [true, 3]);
  // Sign out keeps the data.
  await go(B, '#settings');
  await B.locator('#sync-out').click();
  await B.locator('#dlg-yes').click();
  await B.waitForSelector('#sync-in');
  assert.deepEqual([A.errors, B.errors], [[], []]);
  await A.context().close(); await B.context().close();
});

test('sync: a call that fails never costs data; a cut-off, damaged or second file is put right', async () => {
  const drive = fakeDrive();
  const old = await device(drive);
  await makeSet(old, 'Set lama', '猫 | mao1 | kucing');
  await sync(old);
  const saved = drive.data();
  const [id] = drive.files.keys();

  // The new phone cannot read the file: it says so and leaves the copy in Drive alone.
  const phone = await device(drive);
  await makeSet(phone, 'Set baru', '狗 | gou3 | anjing');
  for (const how of [500, 403, 'drop', 'empty']) {
    drive.fail = (m, p) => (m === 'GET' && p.endsWith(`/${id}`) ? how : null);
    assert.match(await sync(phone), /Google Drive/, String(how));
    assert.deepEqual(drive.data(), saved, `the copy in Drive is untouched (${how})`);
  }
  drive.fail = () => null;
  assert.equal(await sync(phone), 'ok');
  assert.deepEqual((await titles(phone)).filter((t) => t.startsWith('Set ')).sort(), ['Set baru', 'Set lama']);
  assert.ok(drive.data().decks.some((d) => d.title === 'Set baru') && drive.data().decks.some((d) => d.title === 'Set lama'));

  // The very first upload was cut off and left an empty file behind.
  drive.files.get(id).text = '';
  assert.equal(await sync(phone), 'ok');
  assert.equal(drive.data().decks.length, (await titles(phone)).length);

  // Damaged, or not a sync file: put aside, not thrown away, and syncing goes on with a new file.
  for (const junk of ['{"app":"kartu-man', '[1,2]', 'null', '{"app":"lain","decks":[]}']) {
    for (const f of drive.files.values()) if (f.name === 'kartu-mandarin-sync.json') f.text = junk;
    assert.equal(await sync(phone), 'ok', junk);
    assert.ok([...drive.files.values()].some((f) => f.name.startsWith('rusak-') && f.text === junk));
    assert.ok(drive.data().decks.some((d) => d.title === 'Set lama'));
  }

  // Two devices each made a file at the same moment: both are read, one stays.
  drive.files.clear();
  const make = (title, h) => JSON.stringify({ ...saved, decks: [{ id: title, title, mt: 5, cards: [{ id: h, h, p: '', m: 'x' }] }] });
  drive.add(make('Dari A', '一')); drive.add(make('Dari B', '二'));
  assert.equal(await sync(phone), 'ok');
  assert.ok(['Dari A', 'Dari B', 'Set lama'].every((t) => drive.data().decks.some((d) => d.title === t)));
  assert.equal(drive.files.size, 1);
  assert.deepEqual([old.errors, phone.errors], [[], []]);
  await old.context().close(); await phone.context().close();
});

test('sync: cards, corrections, reviews and deletions made on two devices all survive', async () => {
  const drive = fakeDrive();
  const phone = await device(drive);
  const id = await makeSet(phone, 'Hewan', '猫 | mao1 | kucng\n狗 | gou3 | anjing\n鸟 | niao3 | burung');
  await sync(phone);
  const laptop = await device(drive);
  await sync(laptop);
  const edit = async (page, fn) => { await go(page, `#edit/${id}`); await page.waitForSelector('.erow'); await fn(page); await page.locator('#save').click(); await page.waitForSelector('.terms li'); };
  const add = (h, p, m) => async (page) => {
    await page.locator('#add').click();
    const row = page.locator('.erow').last();
    await row.locator('[data-f=h]').fill(h); await row.locator('[data-f=p]').fill(p); await row.locator('[data-f=m]').fill(m);
  };
  // Phone: corrects 猫, adds 鱼. Laptop: reviews 猫, deletes 鸟, adds 马, later than the phone.
  await edit(phone, async (page) => { await page.locator('.erow').first().locator('[data-f=m]').fill('kucing'); await add('鱼', 'yu2', 'ikan')(page); });
  await edit(laptop, async (page) => { await page.locator('.erow').nth(2).locator('[data-del]').click(); await add('马', 'ma3', 'kuda')(page); });
  await go(laptop, `#flash/${id}`);
  await laptop.waitForSelector('.card');
  await laptop.keyboard.press('s'); // stars the card on top
  assert.equal(await laptop.evaluate((k) => JSON.parse(localStorage.getItem(k)).decks.find((d) => d.title === 'Hewan').cards.filter((c) => c.star).length, KEY), 1);
  await sync(laptop); await sync(phone); await sync(laptop);
  for (const page of [phone, laptop]) {
    assert.equal(await words(page, 'Hewan'), [...'猫狗鱼马'].sort().join(''));
    const cards = await cardsOf(page, 'Hewan');
    assert.equal(cards.find((c) => c.h === '猫').m, 'kucing');
    assert.equal(cards.filter((c) => c.star).length, 1);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('sync: answers given while a sync comes in are kept', async () => {
  const drive = fakeDrive();
  const phone = await device(drive);
  const id = await makeSet(phone, 'Hewan', '猫 | mao1 | kucing\n狗 | gou3 | anjing\n鸟 | niao3 | burung\n鱼 | yu2 | ikan\n马 | ma3 | kuda');
  await sync(phone);
  // Another device adds a card, so the merge has something to bring.
  const theirs = drive.data();
  const deck = theirs.decks.find((d) => d.title === 'Hewan');
  Object.assign(deck, { mt: Date.now() + 1000, cards: [...deck.cards, { ...deck.cards[0], id: 'baru', h: '牛', p: 'niú', m: 'sapi', tt: Date.now() }] });
  drive.files.get('f1').text = JSON.stringify(theirs);
  await go(phone, `#learn/${id}`);
  await phone.waitForSelector('#app .opt');
  const answer = async () => {
    const h = (await phone.locator('#app .prompt .tzgs').innerText()).trim();
    const m = { 猫: 'kucing', 狗: 'anjing', 鸟: 'burung', 鱼: 'ikan', 马: 'kuda' }[h];
    await phone.locator('#app .opt', { hasText: m }).click();
    await phone.locator('#cont').click();
    return h;
  };
  const done = [await answer()];
  await hide(phone); // puts the app away: that syncs, with the study screen still open
  await phone.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).decks.some((d) => d.cards.some((c) => c.h === '牛')), KEY);
  done.push(await answer(), await answer());
  const cards = await cardsOf(phone, 'Hewan');
  assert.equal(cards.length, 6);
  assert.deepEqual(cards.filter((c) => c.lv === 1).map((c) => c.h).sort(), done.sort(), 'every answer is saved');
  assert.deepEqual(phone.errors, []);
  await phone.context().close();
});

test('leaving: the editor asks first, Batal keeps everything, and typing survives a closed app', async () => {
  const page = await device(null);
  await go(page, '#new');
  await back(page);
  await page.waitForSelector('.tile');
  assert.equal(await question(page), null, 'nothing typed, no question');
  await go(page, '#new');
  await page.fill('#title', 'Set panjang');
  await page.fill('#bulk', '猫 | mao1 | kucing\n狗 | gou3 | anjing');
  await page.locator('#add-bulk').click();
  for (const out of [() => page.locator('header.top a.icon').click(), () => back(page), () => page.goBack()]) {
    await out();
    await page.waitForFunction(() => document.getElementById('dlg').open);
    assert.match(await question(page), /tanpa menyimpan/);
    await page.locator('#dlg-no').click();
    await page.waitForFunction(() => location.hash === '#new' && !document.getElementById('dlg').open);
    assert.equal(await page.inputValue('#title'), 'Set panjang');
    assert.equal(await page.locator('.erow').count(), 2);
  }
  // Android closes the app in the background: the typing is there again at the next visit of the form.
  await hide(page);
  await page.goto(URL); await page.reload(); await page.waitForSelector('.tile');
  await go(page, '#new');
  assert.equal(await page.inputValue('#title'), 'Set panjang');
  assert.deepEqual(await page.locator('.erow [data-f=h]').evaluateAll((l) => l.map((x) => x.value)), ['猫', '狗']);
  await page.locator('#save').click();
  await page.waitForSelector('.terms li');
  assert.equal(await page.evaluate(() => localStorage.getItem('kartu-mandarin.draft')), null, 'saved: no draft left');
  await go(page, '#new');
  assert.equal(await page.inputValue('#title'), '');
  // Leaving on purpose throws the typing away.
  await page.fill('#title', 'Batal');
  await back(page);
  await page.locator('#dlg-yes').click();
  await page.waitForSelector('.tile');
  // The same for an own reading.
  await go(page, '#readnew');
  await page.fill('#rx', '我是学生。');
  await back(page);
  assert.match(await question(page), /tanpa menyimpan/);
  await back(page); // Android's back closes the question: Batal
  await page.waitForFunction(() => location.hash === '#readnew');
  assert.equal(await page.inputValue('#rx'), '我是学生。');
  await page.locator('#rsave').click();
  await page.waitForSelector('.rtext .w');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('leaving: a draft saved later, or an open editor, does not undo what another device did meanwhile', async () => {
  const drive = fakeDrive();
  const phone = await device(drive);
  const id = await makeSet(phone, 'Hewan', '猫 | mao1 | kucng\n狗 | gou3 | anjing');
  await sync(phone);
  const laptop = await device(drive);
  await sync(laptop);
  // Phone: a word is being changed when Android closes the app.
  await go(phone, `#edit/${id}`);
  await phone.locator('.erow').nth(1).locator('[data-f=m]').fill('anjing kecil');
  await hide(phone);
  // Opened again it syncs by itself a moment later. The laptop's part comes after that, not in the middle of it.
  await phone.goto(`${URL}manifest.webmanifest`); const closed = Date.now();
  await phone.goto(URL); await phone.waitForSelector('.tile');
  await phone.waitForFunction(([k, t]) => JSON.parse(localStorage.getItem(k)).sync.last > t, [KEY, closed]);
  // Laptop meanwhile: another name, the other word put right, a new card.
  await go(laptop, `#edit/${id}`);
  await laptop.fill('#title', 'Hewan rumah');
  await laptop.locator('.erow').first().locator('[data-f=m]').fill('kucing');
  await laptop.locator('#add').click();
  const row = laptop.locator('.erow').last();
  await row.locator('[data-f=h]').fill('鱼'); await row.locator('[data-f=p]').fill('yu2'); await row.locator('[data-f=m]').fill('ikan');
  await laptop.locator('#save').click();
  await laptop.waitForSelector('.terms li');
  await sync(laptop); await sync(phone);
  // The draft is finished on the phone.
  await go(phone, `#edit/${id}`);
  assert.equal(await phone.locator('.erow').nth(1).locator('[data-f=m]').inputValue(), 'anjing kecil');
  await phone.locator('#save').click();
  await phone.waitForSelector('.terms li');
  await sync(phone); await sync(laptop);
  for (const page of [phone, laptop]) {
    const deck = (await state(page)).decks.find((d) => d.id === id);
    assert.equal(deck.title, 'Hewan rumah');
    assert.deepEqual(deck.cards.map((c) => `${c.h} ${c.m}`).sort(), ['狗 anjing kecil', '猫 kucing', '鱼 ikan'].sort());
    assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('leaving: a text shared from another app does not take the place of an own reading not saved yet', async () => {
  const page = await device(null);
  await go(page, '#readnew');
  await page.fill('#rx', '我是学生。');
  await hide(page);
  await page.goto(`${URL}?text=${encodeURIComponent('今天天气很好，我们去公园玩。')}`);
  await page.waitForSelector('#rshared');
  assert.match(await page.inputValue('#rx'), /今天天气/);
  await page.locator('#rsave').click();
  await page.waitForSelector('.rtext .w');
  await go(page, '#readnew');
  assert.equal(await page.inputValue('#rx'), '我是学生。');
  await page.locator('#rsave').click();
  await page.waitForSelector('.rtext .w');
  assert.equal((await state(page)).myReads.length, 2);
  assert.equal(await page.evaluate(() => localStorage.getItem('kartu-mandarin.draft')), null, 'saved: no draft left');
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('leaving: Tes and Kuis kosakata ask when answers would be lost, and only then', async () => {
  const page = await device(null);
  const { id } = (await state(page)).decks[0];
  await go(page, `#test/${id}`);
  await page.locator('#cfg button.primary').click();
  await page.waitForSelector('#test');
  await back(page);
  await page.waitForFunction((h) => location.hash === h, `#deck/${id}`); // nothing answered yet
  await go(page, `#test/${id}`);
  await page.locator('#cfg button.primary').click();
  await page.locator('#test input[type=radio]').first().check();
  await back(page);
  assert.match(await question(page), /belum dinilai/);
  await page.locator('#dlg-no').click();
  await page.waitForFunction((h) => location.hash === h, `#test/${id}`);
  assert.equal(await page.locator('#test input[type=radio]:checked').count(), 1);
  await page.locator('#test .btn.primary').click();
  await page.locator('#dlg-yes').click(); // some are blank: hand in all the same
  await page.waitForSelector('.score');
  await back(page);
  await page.waitForFunction((h) => location.hash === h, `#deck/${id}`); // marked: no question
  await go(page, '#ujian/1');
  await page.locator('#go').click();
  await page.locator('#app .opt').first().click();
  await back(page);
  assert.match(await question(page), /belum dinilai/);
  await page.locator('#dlg-yes').click();
  await page.waitForFunction(() => location.hash === '#latihan/1');
  assert.equal(await question(page), null);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('Pustaka: a word changed or deleted by hand stays so when the set gets a newer edition', async () => {
  const page = await device(null);
  const dir = new globalThis.URL('../web/decks/', import.meta.url);
  const index = JSON.parse(fs.readFileSync(new globalThis.URL('index.json', dir), 'utf8'));
  const entry = index.decks.find((e) => e.id === 'hsk1-01');
  const file = JSON.parse(fs.readFileSync(new globalThis.URL(entry.file, dir), 'utf8'));
  await page.unroute('https://raw.githubusercontent.com/**');
  await page.route('https://raw.githubusercontent.com/**', (r) => {
    const name = r.request().url().split('/web/decks/')[1].split('?')[0];
    return name === 'index.json' ? r.fulfill({ json: index }) : name === entry.file ? r.fulfill({ json: file }) : r.abort();
  });
  await page.reload(); await page.waitForSelector('.tile');
  await go(page, '#library');
  await page.locator('summary', { hasText: 'HSK 1' }).first().click();
  await page.locator('[data-add="hsk1-01"]').click();
  await page.waitForFunction((k) => JSON.parse(localStorage.getItem(k)).decks.some((d) => d.src === 'hsk1-01'), KEY);
  const deck = async () => (await state(page)).decks.find((d) => d.src === 'hsk1-01');
  const [first, second, third] = (await deck()).cards;
  await go(page, `#edit/${(await deck()).id}`);
  await page.locator('.erow').nth(0).locator('[data-f=m]').fill('arti saya');
  await page.locator('.erow').nth(1).locator('[data-del]').click();
  await page.locator('#save').click();
  await page.waitForSelector('.terms li');
  // A newer edition of the set: every meaning changed, one card more.
  entry.rev = (entry.rev || 1) + 1;
  Object.assign(file, { rev: entry.rev, cards: [...file.cards.map((c) => ({ ...c, m: `${c.m} (baru)` })), { id: '999', h: '新', p: 'xīn', m: 'baru' }] });
  await go(page, '#library');
  await page.locator('#sync').click();
  await page.waitForFunction(([k, rev]) => JSON.parse(localStorage.getItem(k)).decks.find((d) => d.src === 'hsk1-01').rev === rev, [KEY, entry.rev]);
  const by = new Map((await deck()).cards.map((c) => [c.id, c.m]));
  assert.deepEqual([by.get(first.id), by.has(second.id), by.get(third.id), by.get('hsk1-01:999')], ['arti saya', false, `${third.m} (baru)`, 'baru']);
  assert.deepEqual(page.errors, []);
  await page.context().close();
});

test('cadangan: a file with everything, restored on another device; Android writes it through its file picker', async () => {
  const page = await device(null);
  await makeSet(page, 'Hewan', '猫 | mao1 | kucing');
  await seed(page, (S) => {
    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10); // the statistics are those of 30 days
    Object.assign(S, { log: { [yesterday]: [40, 30] }, exams: { 2: { best: 75, last: 70, at: 1 } }, tonePairs: { 33: [1, 4] }, mocks: { 2: [{ at: 1, total: 150, max: 200, pass: true, secs: { L: 75, R: 75 } }] } });
    S.set.goal = 35; S.decks[0].cards[0].reps = 6;
  });
  const before = await state(page);
  await go(page, '#settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#dl').click()]);
  assert.match(dl.suggestedFilename(), /^xiaoka-cadangan-\d{4}-\d\d-\d\d\.json$/);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cadangan-')), 'c.json');
  await dl.saveAs(file);

  const phone = await device(null);
  await go(phone, '#settings');
  await phone.setInputFiles('#file', file);
  await phone.waitForFunction(() => document.getElementById('dlg').open);
  assert.match(await question(phone), /cadangan tanggal \d+ \S+ 20\d\d \(3 set\)/);
  await phone.locator('#dlg-yes').click();
  await phone.waitForSelector('.tile');
  const after = await state(phone);
  for (const k of ['decks', 'exams', 'mocks', 'tonePairs', 'streak']) assert.deepEqual(after[k], before[k], k);
  assert.equal(after.set.goal, 35);
  await go(phone, '#stats');
  assert.match(await phone.locator('#app').innerText(), /40/, 'answers of the other device are counted');
  assert.deepEqual([page.errors, phone.errors], [[], []]);
  await page.context().close(); await phone.context().close();

  // Android: the text goes to the KartuFile plugin.
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 } });
  await ctx.addInitScript(() => {
    const stub = new Proxy({}, { get: () => () => Promise.resolve({}) });
    window.Capacitor = { isNativePlatform: () => true, Plugins: new Proxy({}, { get: (_, n) => (n === 'KartuFile' ? { save: (o) => { window.__file = o; return Promise.resolve({ saved: true }); } } : stub) }) };
  });
  const app = await ctx.newPage();
  await app.route(/^https:/, (r) => r.abort());
  await app.goto(URL);
  await app.locator('[data-script="simp"]').click();
  await app.locator('#ob-skip').click();
  await app.waitForSelector('.tile');
  await go(app, '#settings');
  await app.locator('#dl').click();
  await app.waitForFunction(() => /Cadangan tersimpan/.test(document.getElementById('toast').textContent));
  const { name, text } = await app.evaluate(() => window.__file);
  assert.match(name, /^xiaoka-cadangan-/);
  assert.equal(JSON.parse(text).decks.length, 2);
  await ctx.close();
});

test('cadangan: a file made by somebody else cannot run code on any screen', async () => {
  const x = '"><img src=x onerror="window.__evil=1">';
  const card = { id: x, h: `我${x}`, p: x, m: x, ex: x, ease: x, due: x, reps: x, lv: x, miss: 9, img: x };
  const evil = JSON.stringify({
    app: 'kartu-mandarin', saved: x, decks: [{ id: x, title: x, desc: x, src: x, best: x, cards: [card, { ...card, id: 'b', miss: x }] }, { id: 'aa', title: x, cards: Array.from({ length: 5 }, (_, k) => ({ ...card, id: `k${k}`, h: `好${k}${x}`, miss: 3 })) }],
    streak: { last: '2026-12-21', n: x, best: x }, reads: { 'h1-01': { at: 1, score: x, n: x } }, listens: { 'h1-01': { at: 1, score: x, n: x } }, exams: { 1: { best: x, last: x } },
    grams: { q1: { best: x, n: x } }, mocks: { 1: [{ at: 1, total: x, max: x, pass: x, secs: { L: x } }] }, logs: { [x]: { '2026-12-20': [x, x] } }, myReads: [{ id: x, t: x, text: `我是${x}`, tr: x, at: x }], set: { theme: x, front: x, readPy: x },
  });
  // Twice: with the page's own script policy, and without it, so the check of the data stands on its own.
  for (const bypassCSP of [false, true]) {
    const page = await device(null, { bypassCSP });
    await go(page, '#settings');
    await page.locator('summary', { hasText: 'Cara lain' }).click();
    await page.fill('#paste', evil);
    await page.locator('#restore').click();
    await page.locator('#dlg-yes').click();
    await page.waitForSelector('.tile');
    const ids = (await state(page)).decks.map((d) => d.id);
    const own = (await state(page)).myReads[0].id;
    for (const h of ['', '#mine', '#stats', '#settings', '#read/1', '#read/saya', `#readp/${own}`, '#readp/h1-01', '#latihan/1', '#ujian/1', '#simulasi/1', '#simak/1', '#dengarp/h1-01', '#tb/1', '#deck/sulit', ...ids.flatMap((id) => [`#deck/${id}`, `#flash/${id}`, `#learn/${id}`, `#edit/${id}`, `#listen/${id}`, `#tones/${id}`, `#write/${id}`])]) {
      await page.evaluate((v) => { location.hash = v; }, h);
      await page.waitForTimeout(90);
    }
    assert.equal(await page.evaluate(() => window.__evil), undefined);
    if (!bypassCSP) {
      // And the policy itself: markup that slipped through all the same would not run.
      page.errors.length = 0;
      await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<img src="x" onerror="window.__evil=1">'; document.body.append(d); });
      await page.waitForTimeout(300);
      assert.equal(await page.evaluate(() => window.__evil), undefined);
      assert.ok(page.errors.some((e) => /Content Security Policy/.test(e)));
    } else assert.deepEqual(page.errors, []);
    await page.context().close();
  }
});

test('web: an update arrives whole or not at all, and only changed files are fetched', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'xiaoka-'));
  const [v1, v2] = ['v1', 'v2'].map((v) => path.join(root, v));
  build(v1); fs.cpSync(v1, v2, { recursive: true });
  // Version 2 is a normal release: search.js gains an export that the new app.js needs.
  const { stampSw } = await import('../scripts/build.js');
  fs.copyFileSync(new globalThis.URL('../web/sw.js', import.meta.url), path.join(v2, 'sw.js'));
  fs.appendFileSync(path.join(v2, 'lib/search.js'), '\nexport const newThing = 2;\n');
  fs.writeFileSync(path.join(v2, 'app.js'), `import { newThing } from './lib/search.js';\nwindow.__version = newThing;\n${fs.readFileSync(path.join(v2, 'app.js'), 'utf8')}`);
  stampSw(v2);
  let pick = () => v1; let asked = [];
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain' };
  const srv = http.createServer((q, r) => {
    const rel = decodeURIComponent(new globalThis.URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    asked.push(rel);
    fs.readFile(path.join(pick(rel), rel), (e, d) => (e ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': types[path.extname(rel)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(d)));
  }).listen(0);
  const base = `http://localhost:${srv.address().port}/`;
  const ctx = await browser.newContext();
  await ctx.addInitScript(() => { window.__KARTU_TEST_SW = true; });
  await ctx.route((u) => u.origin !== new globalThis.URL(base).origin, (r) => r.abort());
  const errors = [];
  const visit = async () => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForFunction(() => !document.querySelector('.loading'));
    return page;
  };
  const version = (page) => page.evaluate(() => window.__version || 1);
  const caches = (page) => page.evaluate(() => window.caches.keys().then((l) => l.filter((k) => k.includes('-app-')).length));
  /** Waits until the browser has looked at sw.js again and is done with what it found there. */
  const settled = (page) => page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; const w = reg.installing || reg.waiting; if (w) await new Promise((ok) => { w.onstatechange = () => { if (['activated', 'redundant'].includes(w.state)) ok(); }; }); });
  /** Looks for a new version and waits until that attempt is over, so that none is left for the next step. */
  const check = async (page) => { await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()).catch(() => {})); await settled(page); };
  let page = await visit();
  await settled(page);
  await skipOnboarding(page);
  await page.close();

  // The deployment is still spreading: sw.js and app.js are new, one library file is not.
  pick = (rel) => (rel === '/lib/search.js' ? v1 : v2);
  page = await visit();
  assert.equal(await version(page), 1);
  await check(page);
  await page.close();
  page = await visit();
  assert.equal(await version(page), 1, 'the version before keeps working');
  await check(page);

  // Now it is complete: the open page goes over to it at the next screen, and nothing unchanged is fetched.
  pick = () => v2; asked = [];
  await check(page);
  assert.equal(await version(page), 1, 'what is on screen stays');
  await page.evaluate(() => { location.hash = '#mine'; });
  await page.waitForFunction(() => window.__version === 2);
  await page.waitForSelector('.tabbar a[aria-current=page]');
  assert.equal(await page.evaluate(() => location.hash), '#mine');
  assert.equal(await caches(page), 1, 'the files of the version before are gone');
  const fetched = [...new Set(asked)].filter((f) => f !== '/sw.js' && !f.startsWith('/decks/') && !f.startsWith('/img/')).sort();
  assert.deepEqual(fetched, ['/app.js', '/lib/search.js']);
  await page.close();
  // Offline.
  await ctx.setOffline(true);
  page = await visit();
  assert.equal(await version(page), 2);
  assert.ok(await page.locator('.tile').count());
  assert.deepEqual(errors, []);
  await ctx.close(); srv.close(); srv.closeAllConnections?.();
  fs.rmSync(root, { recursive: true, force: true });
});

test('web: a version that changes while a page is loading does not leave it with files of two versions', async () => {
  const page = await device(null);
  // In place of the browser's service worker: it changes once, when the page has come and the app not yet.
  await page.addInitScript(() => {
    const sw = Object.assign(new EventTarget(), { controller: {}, register: async () => {} });
    Object.defineProperty(navigator, 'serviceWorker', { value: sw });
    sessionStorage.loads = Number(sessionStorage.loads || 0) + 1;
    if (sessionStorage.loads === '1') document.addEventListener('readystatechange', () => { if (document.readyState === 'interactive') sw.dispatchEvent(new Event('controllerchange')); });
  });
  const loads = () => page.evaluate(() => Number(sessionStorage.loads));
  // The files fit together: the page is loaded again before the app draws its first screen, and only once.
  await go(page, '#mine'); await page.reload();
  await page.waitForFunction(() => sessionStorage.loads === '2' && document.querySelector('.tabbar a[aria-current=page]'), null, { timeout: 8000 });
  await go(page, '#stats'); await page.waitForSelector('main h1');
  await go(page, ''); await page.waitForSelector('.tile');
  assert.equal(await loads(), 2);
  assert.deepEqual(page.errors, []);
  // They do not: the app cannot start, and the page is loaded again all the same.
  let old = true;
  await page.route('**/lib/search.js', (r) => { if (!old) return r.fallback(); old = false; return r.fulfill({ contentType: 'text/javascript', body: 'export const before = 1;' }); });
  await page.evaluate(() => sessionStorage.clear());
  await page.reload(); await page.waitForSelector('.tile');
  assert.equal(await loads(), 2);
  assert.ok(page.errors.length === 1 && /search\.js/.test(page.errors[0]), page.errors.join());
  await page.context().close();
});
async function skipOnboarding(page) {
  await page.locator('[data-script="simp"]').click();
  await page.locator('#ob-skip').click();
  await page.waitForSelector('.tile');
}
