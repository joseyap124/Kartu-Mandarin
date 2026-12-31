// Browser tests: Cari Kata, the word page, handwriting, readings and stories.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { URL, browser, open, skipWelcome, stubSpeech, shot, noOverflow, deckId, textIs, countIsN, visit, landed, dictated, drawn } from './helpers.js';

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
  assert.match(await page.locator('#wpop').innerText(), /^学生\nxuésh\S+\n[^\n]*pelajar\nLihat detail kata$/);
  assert.ok(await page.locator('#card.flip').count(), 'the card stayed on its back');
  await shot(page, '4b-word');
  await page.locator('.count').click();
  assert.equal(await page.locator('#wpop').count(), 0);
  assert.deepEqual(errors, []);
});

test('the example on a card has its own button to hear it, and hearing does not turn the card', async () => {
  const { page, errors } = await open(360);
  await stubSpeech(page);
  const id = await deckId(page);
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('#card');
  await page.locator('#card .front [data-say]').click();
  await page.waitForFunction(() => window.__said.length > 0);
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#card.flip').count(), 0, 'the word was heard, the front stays');
  await page.locator('#card').click({ position: { x: 40, y: 200 } });
  await page.waitForSelector('#card.flip');
  await page.waitForTimeout(500);
  const hear = page.locator('#card .back .ex [data-say]');
  assert.equal(await hear.getAttribute('data-say'), '你好，我是学生。');
  const box = await hear.boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, 'large enough to tap');
  await hear.click();
  await page.waitForFunction(() => window.__said.some((x) => x.includes('学生')));
  assert.ok(await page.locator('#card.flip').count(), 'the back stays');
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('search finds words by hanzi, toneless pinyin and meaning, then opens the word page', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#search`);
  await page.fill('#q', 'xuexi');
  await page.waitForSelector('#res .terms li');
  assert.match((await drawn(page.locator('#res .terms li')))[0], /学习[\s\S]*xuéxí/);
  await page.fill('#q', 'perpustakaan');
  await page.waitForFunction(() => document.querySelector('#res .terms li')?.innerText.includes('图书馆'));
  assert.match((await drawn(page.locator('#res .terms li')))[0], /图书馆/);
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
  const tpRow = (await drawn(page.locator('#res .terms li', { hasText: '躺平' })))[0];
  assert.match(tpRow, /tǎngpíng[\s\S]*berbaring terlentang/);
  assert.doesNotMatch(tpRow, /\bEN\b/, 'Indonesian meaning, no English tag');
  // An Indonesian meaning finds the HSK word first, not a second dictionary row for it.
  await page.fill('#q', 'perpustakaan');
  await page.waitForFunction(() => document.querySelector('#res .terms li')?.innerText.includes('图书馆'));
  assert.match((await drawn(page.locator('#res .terms li')))[0], /HSK 3[\s\S]*perpustakaan/);
  assert.equal(await page.locator('#res .terms li .h', { hasText: /^图书馆$/ }).count(), 1);
  await page.fill('#q', '我今天想去图书馆看书');
  await page.waitForFunction(() => /Kata dalam teks ini/.test(document.querySelector('#res')?.innerText || ''));
  const parts = await drawn(page.locator('#res .terms').first().locator('.wrow .h'));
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

test('cari kata Indonesia: the main word first, a slip of typing put right, a sentence word by word, a phrase before its words', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#search`);
  const look = async (q, head, first) => {
    await page.fill('#q', q);
    await page.waitForFunction(([a, b]) => document.querySelector('#res h2')?.textContent.startsWith(a) && document.querySelector('#res .terms .h')?.innerText.replace(/\s/g, '') === b, [head, first], { timeout: 20000 });
  };
  await look('longgar', '60 hasil', '松');
  await look('nggak', '60 hasil', '不');
  await look('longar', 'Hasil untuk “longgar”', '松');
  await look('saya mau makan nasi', 'Kata per kata', '我');
  assert.deepEqual(await drawn(page.locator('#res .wrow .h')), ['我', '要', '吃', '米饭']);
  await look('几点了', '1 hasil', '几点了');
  assert.doesNotMatch((await drawn(page.locator('#res .terms li')))[0], /Set Anda/, 'a phrase of the dictionary is not the user’s own card');
  assert.equal(await page.locator('#res h2', { hasText: 'Kata dalam teks ini' }).count(), 1);
  // A meaning that the row of an HSK word does not show is written under it.
  await page.fill('#q', 'biasanya');
  await page.waitForSelector('#res .also');
  assert.match((await drawn(page.locator('#res .also')))[0], /^juga: biasanya/);
  await page.fill('#q', 'qwertyuiop');
  await page.waitForFunction(() => /Tidak ada kata yang cocok/.test(document.querySelector('#res')?.innerText || ''));
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('cari dalam bahasa Inggris: the words on top with their Indonesian meaning; a row of links when it is an Indonesian word too', async () => {
  const { page, errors } = await open(420);
  const there = page.waitForResponse((r) => r.url().endsWith('/inggris.txt'), { timeout: 30000 });
  await page.goto(`${URL}#search`); await there;
  await page.fill('#q', 'library');
  await page.waitForFunction(() => /Bahasa Inggris “library”/.test(document.querySelector('#res')?.innerText || ''), null, { timeout: 20000 });
  assert.match((await drawn(page.locator('#res .terms li')))[0], /图书馆[\s\S]*perpustakaan/);
  assert.equal(await page.locator('#res .wrow .h', { hasText: /^图书馆$/ }).count(), 1, 'listed once');
  await noOverflow(page);
  await page.fill('#q', 'air');
  await page.waitForSelector('#res .near.en');
  assert.match(await page.locator('#res .near.en').innerText(), /^Inggris\s+空气/);
  assert.match((await drawn(page.locator('#res .terms li')))[0], /^水/, 'air is water in Indonesian');
  await page.fill('#q', 'libary');
  await page.waitForFunction(() => /Bahasa Inggris “library”/.test(document.querySelector('#res')?.innerText || ''));
  await page.fill('#q', 'perpustakan');
  await page.waitForFunction(() => /Hasil untuk “perpustakaan”/.test(document.querySelector('#res')?.innerText || ''));
  await page.fill('#q', 'air');
  await page.locator('#res .near.en a').first().click();
  await page.waitForSelector('.worddet');
  assert.match(await page.locator('.worddet').innerText(), /空气/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('cari: the words of the sets are found while the big dictionary is still on its way; its words join in later', async () => {
  const { page, errors } = await open();
  let send;
  const held = new Promise((ok) => { send = ok; });
  await page.route('**/kamus.txt', async (r) => { await held; await r.continue(); });
  await visit(page, '#search');
  await page.fill('#q', 'belajar');
  const first = () => textIs(page, '#res .terms li', /^学\s*xué/);
  await first();
  assert.match(await page.locator('#res').innerText(), /Kamus lengkap sedang dimuat/);
  const before = await page.locator('#res .terms li').count();
  // A word of the dictionary only: not there yet, and the box stays usable.
  await page.fill('#q', '图书管理员');
  await page.waitForFunction(() => !document.querySelector('#res .terms .h')?.innerText.startsWith('图书管理员'));
  await page.fill('#q', 'belajar');
  send();
  await page.waitForFunction((n) => !/sedang dimuat/.test(document.querySelector('#res').innerText) && document.querySelectorAll('#res .terms li').length > n, before, { timeout: 20000 });
  await first(); // the first result stays the first
  await page.fill('#q', '图书管理员');
  await page.waitForFunction(() => document.querySelector('#res .terms .h')?.innerText.startsWith('图书管理员'), null, { timeout: 5000 });
  assert.deepEqual(errors, []);
  await page.close();
});

test('cari: what was typed stands out in the meaning; a dictionary that cannot be loaded says so and can be tried again', async () => {
  const { page, errors } = await open(360);
  let there = false;
  await page.route('**/kamus.txt', (r) => (there ? r.continue() : r.abort()));
  await visit(page, '#search');
  await page.fill('#q', 'belajar');
  await page.waitForSelector('#ced-again');
  assert.match(await page.locator('.cednote').innerText(), /^Kamus lengkap belum bisa dimuat\. Periksa koneksi internet\./);
  const row = (h) => page.locator('#res .terms li', { hasText: h }).first();
  assert.deepEqual(await row('读').locator('.m b').allTextContents(), ['belajar'], '读: membaca (bersuara), belajar');
  await noOverflow(page);
  // The word page says the same, and does not go round for ever.
  await visit(page, `#word/${encodeURIComponent('图书管理员')}`);
  await page.waitForFunction(() => /Kamus lengkap belum bisa dimuat/.test(document.querySelector('.page')?.innerText || ''));
  await visit(page, '#search');
  await page.fill('#q', 'belajar');
  await page.waitForSelector('#ced-again');
  there = true;
  await page.locator('#ced-again').click();
  await row('修习').waitFor({ state: 'attached', timeout: 20000 }); // a row off the screen has no innerText
  assert.equal(await page.locator('.cednote').count(), 0);
  assert.deepEqual(await row('修习').locator('.m b').allTextContents(), ['belajar']);
  // Found by its pinyin or hanzi: nothing to point at.
  for (const q of ['xuexi', '学习']) {
    await page.fill('#q', q);
    await textIs(page, '#res .terms li', /^学习/);
    assert.equal(await page.locator('#res .terms li').first().locator('.m b').count(), 0, q);
  }
  assert.deepEqual(errors.filter((e) => !/ERR_FAILED|Failed to load/.test(e)), []);
  await page.close();
});

test('bacaan: back from a word page, a long story stands at the same word', async () => {
  const { page, errors } = await open(420);
  await visit(page, '#readp/b6-24');
  await page.waitForSelector('.rtext .w');
  const all = await page.locator('.rtext .w').count();
  assert.ok(all > 900, 'a long story');
  // The word in the middle of the screen, and where it stands.
  const middle = () => page.evaluate(() => {
    const words = [...document.querySelectorAll('.rtext .w')];
    const k = words.findIndex((el) => { const r = el.getBoundingClientRect(); return r.top > 300 && r.bottom < 600; });
    return { k, top: Math.round(words[k].getBoundingClientRect().top) };
  });
  const still = () => page.waitForFunction(() => { // two looks in a row show the same place
    const now = `${Math.round(scrollY)} ${document.documentElement.scrollHeight}`;
    const same = window.__was === now; window.__was = now; return same;
  }, null, { polling: 120 });
  await page.evaluate(() => { const r = document.querySelector('.rtext').getBoundingClientRect(); scrollTo(0, scrollY + r.top + r.height / 2 - 400); });
  await still();
  const was = await middle();
  assert.ok(was.k > all / 4, 'well into the story');
  await page.locator('.rtext .w').nth(was.k).click();
  await page.locator('#wpop .wmore').click();
  await page.waitForSelector('.worddet');
  await landed(page);
  await page.goBack();
  await page.waitForSelector('.rtext .w');
  await landed(page);
  await still();
  const now = await page.locator('.rtext .w').nth(was.k).evaluate((el) => Math.round(el.getBoundingClientRect().top));
  assert.ok(Math.abs(now - was.top) <= 4, `word ${was.k} stood at ${was.top}, now at ${now}`);
  assert.deepEqual(errors, []);
  await page.close();
});

test('reading: graded text with pinyin, tap a word, translation, questions and a deck', async () => {
  const { page, errors } = await open(360);
  await page.locator('a[href="#read"]').click();
  await countIsN(page, '.rcard', 39); // 15 chapter stories and 24 extra readings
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
  // Going down to the questions lays out the words above them. The answers must not move under the finger then.
  const moved = await page.evaluate(() => new Promise((ok) => {
    const el = document.querySelector('.rq .opt'); el.scrollIntoView({ block: 'center' });
    const at = el.getBoundingClientRect().top;
    setTimeout(() => ok(Math.round(el.getBoundingClientRect().top - at)), 250);
  }));
  assert.ok(Math.abs(moved) <= 12, `the answers moved by ${moved} px`);
  const answers = ['Dokter', 'Di Beijing', 'Empat'];
  for (const [k, a] of answers.entries()) await page.locator(`.rq[data-k="${k}"] .opt`, { hasText: a }).first().click();
  await textIs(page, '#rres', /3\/3/);
  assert.deepEqual(await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('kartu-mandarin.v1')).reads['h1-01']; return [r.score, r.n]; }), [3, 3]);
  await page.locator('#rdeck').click();
  await page.waitForFunction(() => /^Bacaan\s+我的家$/i.test(document.querySelector('h1')?.innerText), null, { timeout: 3000 });
  assert.ok(await page.locator('.terms li').count() > 5);
  assert.deepEqual(errors, []);
});

test('reading: an own text is saved on the device and split into words', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#readnew`);
  await page.fill('#rt', 'Pelajaran 1');
  await page.fill('#rx', '我是学生。\n我喜欢猫。\n北京的乐队来了。');
  await page.locator('#rsave').click();
  await page.waitForSelector('.rtext .w');
  assert.deepEqual(await page.locator('.rtext .w').evaluateAll((els) => els.map((e) => e.dataset.w)), ['我', '是', '学生', '我', '喜欢', '猫', '北京', '的', '乐队', '来', '了']);
  // Names and everyday words that are in no set are whole words too, not 北 "utara" and 乐 "gembira".
  for (const [w, re] of [['北京', /Běijīng[\s\S]*Beijing/], ['乐队', /yuèduì[\s\S]*band/]]) {
    await page.locator(`.rtext .w[data-w="${w}"]`).click();
    await textIs(page, '#wpop', re);
    await page.locator(`.rtext .w[data-w="${w}"]`).click();
  }
  await page.locator('#rdone').click();
  await page.goto(`${URL}#read/saya`);
  assert.match(await page.locator('.rcard').innerText(), /Pelajaran 1[\s\S]*Sudah dibaca/);
  assert.deepEqual(errors, []);
});

test('cerita bab: each HSK 1 chapter has a story with its topic, next goes to the next chapter', async () => {
  const { page, errors } = await open();
  await page.goto(`${URL}#read/1`);
  await page.waitForSelector('#rlist .rcard');
  const nums = await page.locator('#rlist .rcard.num .rno').allInnerTexts();
  assert.deepEqual(nums, Array.from({ length: 15 }, (_, k) => String(k + 1)));
  assert.match(await page.locator('#rlist .rcard.num').nth(2).innerText(), /我的同学[^]*Asal dan teman · \d+ hanzi · 6 soal/);
  assert.equal(await page.locator('#rlist .mockcta[href="#readp/b1-41"]').count(), 1, 'a start button points at chapter 1');
  assert.match(await page.locator('#rlist .rprog').innerText(), /0 dari 15 bab/);
  assert.equal(await page.locator('#rlist .rcard').count(), 39, '15 chapter stories and 24 extra readings');
  assert.equal(await page.locator('#rlist .meta', { hasText: 'HSK 1 ·' }).count(), 0, 'no level label in a level list');
  await shot(page, '37-cerita-bab');
  await page.goto(`${URL}#readp/b1-44`);
  await page.waitForSelector('a.btn.wide[href="#readp/b1-45"]');
  assert.match(await page.locator('.top, header').first().innerText(), /Bab 4/i);
  assert.deepEqual(errors, []);
  await page.close();
});

test('simak cerita: plays sentence by sentence, pauses, shows text, saves the quiz; arti kalimat scores', async () => {
  const { page, errors } = await open();
  await stubSpeech(page);
  await page.goto(`${URL}#latihan/1`);
  await page.locator('a[href="#simak/1"]').click();
  await page.waitForSelector('#slist a[href="#dengarp/b1-41"]');
  assert.equal(await page.locator('#slist .rcard.num').count(), 15);
  await page.locator('#slist a[href="#dengarp/b1-41"]').click();
  await page.waitForSelector('#lplay');
  // Text starts hidden: only numbered rows.
  const all = await page.evaluate(async () => (await (await fetch('readings.json')).json()).find((p) => p.id === 'b1-41').ps.flat().map((s) => s[0]));
  assert.equal(await page.locator('#ltrans .lhide').count(), all.length);
  assert.equal(await page.locator('#ltrans .sent').count(), 0);
  // Stop after each sentence: one press plays exactly one sentence, the next press the next one.
  await page.locator('label[for=lstepc]').click();
  await page.locator('#lplay').click();
  await page.waitForFunction(() => new Set(window.__said).size === 1 && document.querySelector('#lplay').getAttribute('aria-pressed') === 'false');
  await page.locator('#lplay').click();
  await page.waitForFunction(() => new Set(window.__said).size === 2);
  // The stub hears both the app's say event and the speech call, so count distinct sentences.
  const said = await page.evaluate(() => [...new Set(window.__said)]);
  assert.deepEqual(said, all.slice(0, 2));
  await page.waitForFunction((n) => document.querySelector('#lpos').textContent === `Kalimat 2 dari ${n}`, all.length);
  // Show hanzi + pinyin + meaning; the current sentence is marked.
  await page.locator('input[name=lshow][value=tr]').check({ force: true });
  assert.equal(await page.locator('#ltrans .sent').count(), all.length);
  assert.equal(await page.locator('#ltrans .lrow.now').getAttribute('data-i'), '1');
  await shot(page, '39-simak');
  // Tapping a row plays it.
  await page.locator('#ltrans .lrow[data-i="5"]').click();
  await page.waitForFunction((t) => window.__said.at(-1) === t, all[5]);
  // Quiz: the right answers are saved for this story.
  const qs = await page.evaluate(async () => (await (await fetch('readings.json')).json()).find((p) => p.id === 'b1-41').q);
  for (let k = 0; k < qs.length; k++) await page.locator(`.rq[data-k="${k}"] .opt[data-o="${qs[k].a}"]`).click();
  assert.match(await page.locator('#lres').innerText(), new RegExp(`${qs.length}/${qs.length}`));
  const log = await page.evaluate(() => JSON.parse(localStorage.getItem('kartu-mandarin.v1')).listens['b1-41']);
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
  await page.waitForSelector('#app .feedback.ok');
  assert.match(await page.locator('.count, .drill-head, #stage').first().innerText(), /1/);
  assert.deepEqual(errors, []);
  await page.close();
});

test('bentuk hanzi: simplified by default; Tradisional shows traditional hanzi in place, and search takes either', async () => {
  const { page, errors } = await open();
  const id = await deckId(page);
  await page.goto(`${URL}#deck/${id}`);
  await page.waitForSelector('.terms .h');
  let terms = (await drawn(page.locator('.terms .h'))).join(' ');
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
  terms = (await drawn(page.locator('.terms .h'))).join(' ');
  assert.doesNotMatch(terms, /我们/);
  assert.match(terms, /你好/); // written the same in both
  await noOverflow(page);
  await shot(page, '63-tradisional');
  // The big hanzi on the front of a flashcard too, not only the list
  await page.goto(`${URL}#flash/${id}`);
  await page.waitForSelector('.card .tzg');
  let front = '';
  for (let k = 0; k < 60 && !/們/.test(front); k++) {
    front = (await page.locator('.card .front .tzg, .card .face .tzg').allInnerTexts()).join('');
    assert.doesNotMatch(front, /们/);
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(60);
  }
  assert.match(front, /們/);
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
  assert.match((await drawn(page.locator('.terms .h'))).join(' '), /我们/);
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
  await page.locator('#dmode').click();
  await textIs(page, '#dmode', /Jawab: tulis hanzi/);
  assert.equal(await page.locator('#hw-toggle').getAttribute('aria-expanded'), 'false', 'with a mouse the keyboard comes first');
  const han = [...(await dictated(page)).map((t) => t[0]).join('')];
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
  for (const w of ['学习', '朋友', '学习']) { await visit(page, `#word/${encodeURIComponent(w)}`); await page.waitForSelector('.top h1'); }
  await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1')); s.lastQuery = ''; localStorage.setItem('kartu-mandarin.v1', JSON.stringify(s)); });
  await visit(page, '#search');
  await page.fill('#q', '');
  await page.waitForSelector('.hist-head');
  // newest first, each word once
  assert.deepEqual(await drawn(page.locator('#res .wrow .h')), ['学习', '朋友']);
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
