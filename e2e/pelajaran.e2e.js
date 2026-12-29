// Browser tests: the lessons of a chapter, from the first scene to the test, played by a learner who answers right and wrong.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { device, fakeEar, landed, noOverflow, open, question, seed, shot, state, still, stubSpeech, textIs, visit as go } from './helpers.js';
import { answer, begun, cardsIn, chapter, LESSONS, look, of, play, read, writing } from './lesson.js';

const HSK1 = LESSONS.filter((c) => c.lv === 1);
const primary = (page) => page.locator('#app .btn.primary');
/** The map, drawn. */
const map = async (page, hash) => { await go(page, hash); await page.waitForSelector('.map .stop'); };
const sheet = async (page, id) => { await map(page, `#bab/${id}`); await page.waitForSelector('#sheet[open] .lstep'); };
/** The lessons in the sheet: title, stars or v when finished, and < for the one to go on with. */
const rows = (page) => page.locator('#sheet .lstep').evaluateAll((l) => l.map((e) => `${e.querySelector('b').textContent}${e.querySelector('.stars3') ? ` *${e.querySelectorAll('.stars3 .on').length}` : e.querySelector('.vh') ? ' v' : ''}${e.classList.contains('now') ? ' <' : ''}`));
const at = (page) => page.evaluate(() => location.hash);

// Each test has its own page and storage, so three of them run at the same time.
describe('pelajaran', { concurrency: 3 }, () => {
  test('a chapter from the first scene to the test: what is missed comes back, every stage is kept, and each lesson leads to the next', async () => {
    const x = chapter('hsk1-43');
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page); await fakeEar(page);
    // Whoever has not begun is shown the first chapter.
    await textIs(page, '#pathcard', /HSK 1 · Bab 1 dari 15\s+Semua bab\s+Sapaan[^]*Mulai: Pinyin/);
    assert.equal(await primary(page).count(), 1);
    await page.locator('#tabbar a[href="#bab"]').click();
    await page.waitForSelector('.map .stop');
    await landed(page);
    assert.equal(await page.locator('.map .stop').count(), HSK1.length);
    assert.match(await page.locator('.stop.now').innerText(), /Bab 1[^]*Sapaan/);
    assert.match(await page.locator('.goon').innerText(), /Bab 1 · 1 dari 6\s+Pinyin/);
    assert.equal(await page.locator('#tabbar a[aria-current="page"]').innerText(), 'Belajar');
    await noOverflow(page);
    await shot(page, 'belajar-peta');
    // No chapter is locked. A tap opens its sheet over the map.
    await page.locator('.map .stop').nth(2).click();
    await page.waitForSelector('#sheet[open]');
    assert.equal(await at(page), '#bab/hsk1-43');
    assert.match(await page.locator('#sheet').innerText(), /Asal dan teman\s+我的同学 · \d+ kata\s+Setelah bab ini, Anda bisa .+\./);
    assert.deepEqual(await rows(page), ['Pinyin <', ...x.story.tx.map((t) => t.ti), 'Susun dan ucapkan', 'Tes bab']);
    assert.equal(await page.locator('#sheet h3', { hasText: 'Latihan lain' }).count(), 0, 'no cards yet');
    await shot(page, 'belajar-lembar');

    await page.locator('#sheet .lstep').nth(1).click(); // the first text
    await begun(page);
    assert.equal(await at(page), '#langkah/hsk1-43-teks-1');
    assert.equal((await look(page)).kind, 'judul');
    await page.locator('#cont').click();
    assert.equal(await page.evaluate(() => window.__said.at(-1)), x.lines[0].zh, 'the first line is said');
    assert.match(await page.locator('.l-bub').innerText(), new RegExp(x.lines[0].tr.slice(0, 12)));
    // Pinyin and translation can be hidden, here and in every lesson after it.
    const hidden = () => page.locator('.l-bub rt, .l-bub .rtr').evaluateAll((l) => l.filter((e) => e.offsetParent).length);
    assert.ok(await hidden() > 0);
    await page.locator('[data-lesson="readPy"]').click(); await page.locator('[data-lesson="babTr"]').click();
    assert.equal(await hidden(), 0);
    await page.locator('[data-lesson="readPy"]').click(); await page.locator('[data-lesson="babTr"]').click();
    await shot(page, 'belajar-adegan');
    // The scene, its questions and a sentence to understand by ear; then the first words. One of each is missed.
    let asked = ''; let missed = '';
    const wrong = (s) => (s.kind === 'adegan-soal' && !asked && (asked = s.ask)) || (['arti', 'suara'].includes(s.kind) && !missed && (missed = s.word || s.said));
    let seen = await play(page, x, { wrong, until: (s) => s.kind === 'jodoh' });
    const n = x.ch.cq[0].length;
    assert.deepEqual([of(seen, 'adegan-soal').length, of(seen, 'simak').length], [n, 1], 'a question about the scene is asked once');
    const words = of(seen, 'kartu').map((s) => s.cards);
    assert.equal(words.length, x.ch.tx[0].w, 'a card for each new word of this text');
    const about = of(seen, 'arti', 'suara', 'gambar');
    assert.equal(about.length, words.length + 1, 'each word is asked, and the one that was missed once more');
    assert.ok(missed && about.filter((s) => (s.word || s.said) === missed).length === 2, `${missed} comes back`);
    let S = await state(page);
    assert.deepEqual([S.path['hsk1-43'].ca, S.path['hsk1-43'].ra, S.path['hsk1-43'].va], [1, n - 1, undefined], 'the scene is finished, the words are not');
    const hsk = S.decks.filter((d) => /^hsk1-/.test(d.src));
    assert.deepEqual([hsk.length, hsk.reduce((sum, d) => sum + d.cards.length, 0)], [19, 300], 'with none of its sets there, the whole level was added');

    let gap = ''; let changed = '';
    seen = await play(page, x, { wrong: (s) => (s.kind === 'isi' && !gap && (gap = s.tr)) || (s.kind === 'rangkai' && !changed && (changed = s.goal)) || (s.kind === 'peran-pilih' && s.key && !seen.length) });
    assert.ok(of(seen, 'jodoh').length >= 1 && of(seen, 'tata').length === 1 && of(seen, 'peran-pilih').length >= 1);
    assert.equal(of(seen, 'isi').filter((s) => s.tr === gap).length, 2, 'a gap that was missed is asked once more');
    assert.equal(of(seen, 'rangkai').filter((s) => s.goal === changed).length, 2, 'and so is a sentence to change');
    S = await state(page);
    const p = S.path['hsk1-43'];
    assert.deepEqual([p.ca, p.va, p.ga, p.pa], [1, 1, 1, 1]);
    assert.ok(p.sa >= 1 && p.sa <= 3);
    assert.ok(S.grams[x.ch.g[0].p].at, 'the pattern counts as opened in Tata bahasa');
    const met = () => cardsIn(S, x.ch).filter((c) => c.reps);
    assert.equal(met().length, words.length);
    assert.ok(met().every((c) => c.reps === 1 && c.lv === 1 && c.due > Date.now()), 'the words come back in Ulasan');
    await textIs(page, '.finish', new RegExp(`${words.length} kata baru · \\d+ dari \\d+ langsung benar`));
    assert.equal(await page.locator('.finish .stars .on').count(), p.sa);
    assert.equal(await page.locator('.finish .got .hz').count(), Math.min(12, words.length));
    await noOverflow(page);
    await shot(page, 'belajar-selesai');

    // The next lesson takes the place of this one: Back leads to the map, not into this lesson again.
    await page.locator('#go').click();
    await begun(page);
    assert.equal(await at(page), '#langkah/hsk1-43-teks-2');
    await page.goBack();
    await page.waitForSelector('.map .stop');
    // By way of Beranda: what was finished since gets its tick there, once, and the button leads on.
    await go(page, '#');
    await textIs(page, '#pathcard', new RegExp(`Bab 3 dari 15[^]*Lanjut: ${x.story.tx[1].ti.slice(0, 12)}`));
    assert.equal(await page.locator('.steps .ok').count(), 1);
    await primary(page).click();
    // Left among the words, the lesson asks first; later it goes on with those that were not learned yet.
    seen = await play(page, x, { until: (s) => ['arti', 'suara', 'gambar'].includes(s.kind) });
    const first = of(seen, 'kartu').length;
    for (let k = 0; k < first; k++) await answer(page, x);
    await page.locator('header.top a.icon').click();
    await page.waitForFunction(() => document.getElementById('dlg').open);
    assert.match(await question(page), /Keluar dari pelajaran ini\?/);
    await page.locator('#dlg-yes').click();
    await page.waitForSelector('.map .stop');
    await landed(page);
    await go(page, '#langkah/hsk1-43-teks-2');
    seen = await play(page, x);
    assert.deepEqual([seen[0].kind, of(seen, 'kartu').length], ['kartu', x.ch.tx[1].w - first], 'neither the scene nor the cards of the words that were asked come again');
    await page.locator('#go').click();
    await page.waitForFunction(() => location.hash === '#langkah/hsk1-43-teks-3');
    await play(page, x);
    await go(page, '#');
    await page.waitForSelector('.steps .ok');
    assert.deepEqual([await page.locator('.steps .ok').count(), await page.locator('.steps .new').count()], [3, 2], 'the two just finished get their tick');
    await map(page, '#bab/1'); await go(page, '#');
    await page.waitForSelector('.steps .ok');
    assert.equal(await page.locator('.steps .new').count(), 0, 'only once');
    S = await state(page);
    assert.deepEqual([met().length, S.path['hsk1-43'].sb, S.path['hsk1-43'].sc], [x.ch.w, 3, 3]);
    assert.deepEqual([S.reads['b1-43'].score, S.reads['b1-43'].n], [x.story.q.length - 1, x.story.q.length], 'all texts read: the story counts as read');

    await primary(page).click(); // the sentences
    await page.waitForSelector('#app .bank');
    let hard = '';
    seen = await play(page, x, { wrong: (s) => s.kind === 'susun' && !hard && (hard = s.tr) });
    assert.equal(of(seen, 'susun').filter((s) => s.tr === hard).length, 2);
    assert.equal(seen.slice(-3).every((s) => s.kind === 'ucap'), true, 'three sentences to say at the end');
    await textIs(page, '.finish', /Kalimat selesai\s+4 dari 5 kalimat langsung benar/);
    S = await state(page);
    assert.deepEqual([S.path['hsk1-43'].k, S.path['hsk1-43'].sk], [1, 2]);

    await page.locator('#go').click();
    seen = await play(page, x);
    assert.ok(seen.length >= 10 && new Set(seen.map((s) => s.kind)).size >= 6, seen.map((s) => s.kind).join());
    await textIs(page, '.finish', /Bab 3 selesai!\s+Nilai 100%/);
    assert.equal(await page.locator('.finish .seal').textContent(), '合格');
    await shot(page, 'belajar-lulus');
    S = await state(page);
    assert.ok(S.path['hsk1-43'].t === 100 && S.path['hsk1-43'].d > 0);
    assert.match(await page.locator('#go').innerText(), /Bab berikutnya: Keluarga dan umur/);
    await page.locator('#go').click();
    await textIs(page, '#sheet h2', /Keluarga dan umur/);
    await page.locator('#sheet button.shut').click();
    await page.waitForFunction(() => location.hash === '#bab/1' && !document.querySelector('#sheet'));
    assert.match(await page.locator('.stop.passed').innerText(), /Bab 3/);
    assert.equal(await page.locator('.stop.passed .seal2').count(), 1);
    assert.match(await page.locator('.stop.now').innerText(), /Bab 4/);
    await sheet(page, 'hsk1-43');
    assert.deepEqual(await rows(page), ['Pinyin <', `${x.story.tx[0].ti} *${p.sa}`, `${x.story.tx[1].ti} *3`, `${x.story.tx[2].ti} *3`, 'Susun dan ucapkan *2', 'Tes bab *3'], 'the Pinyin lesson can still be done');
    await go(page, '#');
    await textIs(page, '#pathcard', /Bab 4 dari 15[^]*Keluarga dan umur[^]*Mulai: Pinyin/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the end of a lesson: Hong Hong is as glad as the answers were good, and a lesson done before is played whole', async () => {
    const x = chapter('hsk1-41');
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page); await fakeEar(page);
    const end = async (wrong, text, stars) => {
      await go(page, '#langkah/hsk1-41-kalimat');
      const seen = await play(page, x, { wrong });
      await textIs(page, '.finish', text);
      assert.equal(await page.locator('.finish .stars .on').count(), stars);
      assert.equal(await page.locator('.finish .hong').getAttribute('data-s'), 'selesai');
      return seen;
    };
    await end((s) => s.kind === 'susun', /Kalimat selesai\s+0 dari 5 kalimat langsung benar/, 1);
    assert.equal((await state(page)).path['hsk1-41'].sk, 1);
    await go(page, '#bab/hsk1-41');
    await end(() => false, /Kalimat selesai\s+5 dari 5 kalimat langsung benar/, 3);
    assert.equal((await state(page)).path['hsk1-41'].sk, 3, 'the better one is kept');
    // The first text: finished, its lesson has all stages again, without cards for the words that are known.
    for (const cards of [true, false]) {
      await go(page, '#langkah/hsk1-41-teks-1');
      const seen = await play(page, x);
      assert.equal(of(seen, 'kartu').length > 0, cards);
      assert.ok(of(seen, 'adegan').length === x.ch.c[0] && of(seen, 'jodoh').length && of(seen, 'tata').length && of(seen, 'peran-pilih').length);
      await go(page, '#bab/hsk1-41');
    }
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a chapter of one long story: its parts have a scene, words and patterns, and go on where an older version stopped', async () => {
    const x = chapter('hsk5-02');
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page);
    const parts = x.ch.tx.length;
    await sheet(page, 'hsk5-02');
    assert.deepEqual((await rows(page)).slice(0, parts), x.ch.tx.map((_, k) => `Bagian ${k + 1}${k ? '' : ' <'}`));
    await page.locator('#sheet .lstep').first().click();
    await begun(page);
    assert.equal(await page.locator('.l-vista').count(), 1, 'a picture of where it takes place');
    // A word known already is not asked, only matched at the end, and comes back later than the others.
    let seen = await play(page, x, { until: (s) => s.kind === 'kartu' });
    assert.deepEqual([of(seen, 'baca').length, of(seen, 'paham').length, of(seen, 'simak').length], [x.ch.c[0], x.ch.cq[0].length, 1]);
    const sure = (await look(page)).cards;
    await page.locator('#sure').click();
    seen = await play(page, x);
    const w = x.ch.tx[0].w;
    assert.equal(of(seen, 'kartu').length, w - 1);
    assert.equal(seen.some((s) => ['arti', 'suara'].includes(s.kind) && (s.word === sure || s.said === sure)), false, `${sure} is not asked`);
    let S = await state(page);
    const cards = () => cardsIn(S, x.ch).filter((c) => c.reps);
    assert.equal(cards().length, w);
    assert.equal(new Set(cards().map((c) => c.ivl)).size, 2, 'the word known already comes back later than the others');
    await textIs(page, '#go', /Lanjut: Bagian 2/);
    await page.locator('#go').click();
    await begun(page);
    assert.equal(await page.evaluate(() => window.__said.at(-1)), x.lines[x.ch.c[0]].zh, 'the first line of part 2 is played');
    seen = await play(page, x);
    assert.equal(of(seen, 'baca').length, x.ch.c[1]);
    for (let k = 2; k < parts; k++) { await page.locator('#go').click(); await page.waitForFunction((h) => location.hash === h, `#langkah/hsk5-02-teks-${k + 1}`); seen = await play(page, x); }
    assert.equal(of(seen, 'peran-pilih').length, x.role.filter((l) => l.me).length, 'the last part ends with a conversation to play');
    S = await state(page);
    const p = S.path['hsk5-02']; const all = x.ch.cq.flat().length;
    assert.deepEqual([p.c, p.g, S.reads[x.story.id].score, S.reads[x.story.id].n], [parts, 1, Math.min(all, x.story.q.length), x.story.q.length]);
    assert.ok(p.v > 0, 'an older version on another device sees the words as learned');
    assert.equal(cards().length, x.ch.w);

    // Until 2.0.14 the words, the story and the grammar were steps of their own: here the story was read as far as part 2.
    await seed(page, (s) => { s.path = { 'hsk5-03': { v: 1, c: 2, at: 5 } }; s.reads = {}; for (const d of s.decks) for (const c of d.cards) { delete c.reps; c.lv = 0; } });
    await stubSpeech(page);
    const y = chapter('hsk5-03');
    await go(page, '#langkah/hsk5-03-teks-1');
    await begun(page);
    assert.notEqual((await look(page)).kind, 'baca', 'the part that was read is not read again');
    await go(page, '#bab/hsk5-03');
    await go(page, '#langkah/hsk5-03-teks-3');
    await begun(page);
    assert.equal((await look(page)).kind, 'baca');
    assert.ok(y.ch.tx.length >= 3);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('saying a sentence: the words not heard are named; without a recognizer it is recorded instead', async () => {
    const x = chapter('hsk1-48');
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page); await fakeEar(page);
    const toSpeaking = () => play(page, x, { until: (s) => s.kind === 'ucap' });
    await go(page, '#langkah/hsk1-48-kalimat');
    await toSpeaking();
    const { line, said } = await look(page);
    assert.equal(said, line, 'the sentence is played first');
    const words = x.sentences.find((s) => s.zh === line).words.map((w) => w[0]);
    const miss = words.find((w) => /\p{Script=Han}/u.test(w) && words.indexOf(w) === words.lastIndexOf(w));
    await page.evaluate((t) => { window.__say = [t]; }, line.replace(miss, ''));
    await page.locator('#speak').click();
    await textIs(page, '#heard', new RegExp(`Belum terdengar: ${miss}$`));
    assert.equal(await page.locator('#line .unheard').count(), 1);
    assert.equal(await primary(page).count(), 1, 'Lanjut is the main button now');
    await page.evaluate((t) => { window.__say = [t]; }, line);
    await page.locator('#speak').click();
    await textIs(page, '#heard', /Semua kata terdengar/);
    await page.locator('#cont').click();
    // Nothing is lost when the microphone is refused: the sentence can be skipped.
    await page.evaluate(() => { window.__deaf = 'not-allowed'; });
    await page.locator('#speak').click();
    await textIs(page, '#toast, .toast', /Izin mikrofon ditolak/);
    assert.match(await page.locator('#cont').innerText(), /Lewati/);
    await page.locator('#cont').click();
    assert.equal((await look(page)).kind, 'ucap');
    await page.locator('#cont').click();
    await textIs(page, '.finish', /Kalimat selesai/);
    // The same on the cards of new words and in a role.
    await page.evaluate(() => { window.__deaf = ''; });
    await go(page, '#langkah/hsk1-48-teks-1');
    await play(page, x, { until: (s) => s.kind === 'kartu' });
    const card = (await look(page)).cards;
    for (const [say, text] of [['嗯', /Belum terdengar sebagai/], [card, /Terdengar jelas/]]) {
      await page.evaluate((t) => { window.__say = [t]; }, say);
      await page.locator('#mic').click();
      await textIs(page, '#heard', text);
    }
    await play(page, x, { until: (s) => s.kind === 'peran-ucap' });
    const mine = await page.locator('.l-bub .rtext').evaluate((e) => { const c = e.cloneNode(true); c.querySelectorAll('rt').forEach((r) => r.remove()); return c.textContent; });
    await page.evaluate((t) => { window.__say = [t]; }, mine);
    await page.locator('#mic').click();
    await textIs(page, '#heard', /Semua kata terdengar/);
    // A browser without speech recognition
    await page.evaluate(() => { for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); });
    await play(page, x);
    await go(page, '#langkah/hsk1-48-kalimat');
    await toSpeaking();
    assert.equal(await page.locator('#speak').count(), 0);
    assert.equal(await page.locator('#aloud [data-rec]').count(), 1);
    assert.match(await page.locator('#cont').innerText(), /Lanjut/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('new words: a tap turns a card, a swipe or the button brings the next, and a word is found among pictures', async () => {
    const x = chapter('hsk1-46');
    const page = await device(null, { hasTouch: true });
    await stubSpeech(page);
    await go(page, '#langkah/hsk1-46-teks-2');
    const seen = await play(page, x, { until: (s) => s.kind === 'kartu' });
    assert.ok(seen.length);
    const face = () => page.locator('#stage .l-card:not(.gone)').evaluate((e) => [e.classList.contains('over'), e.querySelector('.back').getAttribute('aria-hidden')]);
    assert.deepEqual(await face(), [false, 'true']);
    await page.locator('#stage .l-card:not(.gone)').click();
    assert.deepEqual(await face(), [true, 'false']);
    const first = await look(page);
    assert.match(await page.locator('.l-mean').innerText(), new RegExp(x.cards.find((c) => c.h === first.cards).m.slice(0, 6)));
    const swipe = (dx) => page.evaluate(async (d) => {
      const el = document.querySelector('.l-card'); const r = el.getBoundingClientRect(); const y = r.top + r.height / 2; const from = r.left + r.width / 2;
      const ev = (type, px) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: px, clientY: y, button: 0, buttons: 1 }));
      ev('pointerdown', from); for (let k = 1; k <= 6; k++) { ev('pointermove', from + (d * k) / 6); await new Promise((ok) => setTimeout(ok, 12)); } ev('pointerup', from + d);
    }, dx);
    await swipe(-170);
    await page.waitForFunction((h) => { const c = document.querySelector('#stage .l-card:not(.gone) .l-big')?.cloneNode(true); c?.querySelectorAll('rt').forEach((r) => r.remove()); return c && c.textContent.trim() !== h; }, first.cards);
    assert.deepEqual(await face(), [false, 'true'], 'the next one shows its hanzi');
    await textIs(page, '#nth', /Kata baru 2 dari/);
    const rest = await play(page, x, { until: (s) => s.kind === 'jodoh' });
    const pictures = of(rest, 'gambar');
    assert.ok(pictures.length >= 5 && pictures.every((s) => s.opts.length === 4), 'milk and dumplings have a picture');
    await shot(page, 'belajar-jodoh');
    await answer(page, x, false);
    assert.deepEqual(page.errors, []);
    await page.context().close();
  });

  test('the Pinyin lesson: every kind of question, with the sounds from recordings', async () => {
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page); await fakeEar(page);
    const DATA = read('writing.json');
    const failed = [];
    page.on('response', (r) => { if (/audio\//.test(r.url()) && !r.ok()) failed.push(r.url()); });
    const kinds = new Set();
    for (const id of ['hsk1-41', 'hsk1-49', 'hsk1-54']) {
      const { q } = DATA[id].py;
      await go(page, `#langkah/${id}-pinyin`); await begun(page);
      let k = -1;
      for (const s of q) {
        await page.waitForFunction((was) => document.querySelector('#stage').dataset.key !== was, String(k));
        k = await page.locator('#stage').getAttribute('data-key');
        kinds.add(s.t);
        assert.ok(await page.locator('#stage .q').count(), `${id} ${s.t}`);
        await writing(page, s);
        if (await page.locator('#fb .feedback').count()) assert.match(await page.locator('#fb .feedback').innerText(), /^(Benar|Bagus)/, `${id} ${JSON.stringify(s)}`);
        await page.locator('#cont').click();
      }
      await textIs(page, '.finish', /Pinyin selesai\s+(\d+) dari \1 soal langsung benar/);
      assert.equal((await state(page)).path[id].y, 3);
    }
    assert.ok(kinds.size >= 7, [...kinds].join());
    assert.deepEqual(failed, []);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the Hanzi lesson: strokes to write, parts to recognize, and it is one of the steps of the chapter', async () => {
    const { page, errors } = await open(); await still(page);
    await stubSpeech(page);
    const DATA = read('writing.json');
    const kinds = new Set();
    for (const id of ['hsk1-48', 'hsk2-28', 'hsk3-42']) {
      const { q } = DATA[id].hz;
      await go(page, `#langkah/${id}-hanzi`); await begun(page);
      let k = -1;
      for (const s of q) {
        await page.waitForFunction((was) => document.querySelector('#stage').dataset.key !== was, String(k));
        k = await page.locator('#stage').getAttribute('data-key');
        kinds.add(s.t);
        await writing(page, s);
        if (await page.locator('#fb .feedback').count()) assert.match(await page.locator('#fb .feedback').innerText(), /^(Benar|Bagus|Selesai)/, `${id} ${JSON.stringify(s)}`);
        await page.locator('#cont').click();
      }
      await textIs(page, '.finish', /Hanzi selesai/);
      assert.equal((await state(page)).path[id].z, 3);
    }
    assert.ok(kinds.size >= 7, [...kinds].join());
    await sheet(page, 'hsk1-48');
    assert.ok((await rows(page)).includes('Hanzi *3'));
    assert.deepEqual(errors, []);
    await page.close();
  });
});
