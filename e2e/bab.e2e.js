// Browser tests: Belajar per bab. The list of chapters, a chapter, and its five steps from the first word to the test.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { examplesOf, linesOf, partCount, piecesOf, textCards } from '../web/lib/lesson.js';
import { shortMeaning } from '../web/lib/placement.js';
import { chunksOf } from '../web/lib/sentence.js';
import { URL, device, fakeDrive, fakeEar, noOverflow, open, question, seed, shot, state, stubSpeech, sync, textIs, visit as go } from './helpers.js';

const file = (f) => new globalThis.URL(`../web/${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(file(f), 'utf8'));
const LEVELS = [1, 2, 3, 4, 5, 6].filter((lv) => existsSync(file(`lessons-${lv}.json`)));
const HSK1 = read('lessons-1.json');
const LESSONS = LEVELS.flatMap((lv) => read(`lessons-${lv}.json`));
const STORIES = read('readings.json');
/** What the screens of a chapter ask about: its cards, its story, and the sentences of the story and of the cards. */
function chapter(id) {
  const ch = LESSONS.find((c) => c.id === id);
  const story = STORIES.find((p) => p.id === ch.r);
  const lines = linesOf(story);
  const cards = Object.entries(ch.k).flatMap(([set, ns]) => read(`decks/hsk/${set}.json`).cards.filter((c) => ns.includes(Number(c.id))).map((c) => ({ ...c, id: `${set}:${c.id}` })));
  return { ch, story, lines, cards, sentences: [...piecesOf(lines, ch.lv), ...examplesOf(cards)] };
}
/** The learner's cards of a chapter's words. */
const cardsIn = (S, ch) => Object.entries(ch.k).flatMap(([set, ns]) => (S.decks.find((d) => d.src === set)?.cards || []).filter((c) => ns.some((n) => c.id === `${set}:${n}`)));
const primary = (page) => page.locator('#app .btn.primary');
/** What is on the screen of a step: its kind, and the texts an answer is worked out from (without pinyin and key hints). */
const screen = (page) => page.evaluate(() => {
  const has = (s) => Boolean(document.querySelector(`#stage ${s}`));
  const plain = (e) => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('rt, kbd').forEach((x) => x.remove()); return c.textContent.trim(); };
  const text = (s) => plain(document.querySelector(`#stage ${s}`));
  const kind = has('.pend') ? 'akhir' : has('#tale') ? 'baca' : has('#sure') ? 'baru' : has('.bank') ? 'susun' : has('#aloud') ? 'ucap' : has('.gexp') ? 'tata'
    : has('.gramq') ? 'isi' : has('.ask') ? 'paham' : has('#slow') ? (has('.opts.one') ? 'simak' : 'suara') : has('.mean') ? 'hanzi' : 'arti';
  return {
    kind, opts: [...document.querySelectorAll('#stage .opt')].map(plain), said: window.__said?.at(-1),
    word: text('.prompt .tzgs, .prompt .bigm'), mean: text('.mean'), ask: text('.ask'), tr: text('.trq'), line: text('#line'),
  };
});
/** The option that is right on this screen. */
function rightOption(s, { ch, story, cards, sentences }) {
  if (s.kind === 'arti') return shortMeaning(cards.find((c) => c.h === s.word).m);
  if (s.kind === 'hanzi') return cards.find((c) => c.m === s.mean && s.opts.includes(c.h)).h; // 星期天 and 星期日 mean the same
  if (s.kind === 'suara') return s.said;
  if (s.kind === 'paham') { const q = [...story.q, ...(ch.cq || []).flat().map((x) => x[0])].find((x) => x.q === s.ask); return q.o[q.a]; }
  if (s.kind === 'tata') return ch.g.find((g) => g.q[0] === s.ask).q[1][0][0];
  if (s.kind === 'isi') {
    const right = (ex) => ex[5][0].map((w) => w[0]).join('');
    return right(ch.g.flatMap((g) => g.x).find((ex) => ex[2] === s.tr && s.opts.includes(right(ex))));
  }
  return sentences.find((x) => x.zh === s.said && s.opts.includes(x.tr))?.tr; // simak; the story and a card may translate a sentence differently
}
/** Answers the screen that is open, right or wrong, and goes on; says what it was. */
async function answer(page, x, ok = true) {
  const s = await screen(page);
  if (s.kind === 'ucap' && await page.locator('#speak').count()) {
    await page.evaluate((t) => { window.__say = [t]; }, ok ? s.line : '嗯');
    await page.locator('#speak').click();
    await textIs(page, '#heard', ok ? /Semua kata terdengar/ : /Belum terdengar/);
  } else if (s.kind === 'susun') {
    const words = sentenceBy(x, s.tr).words;
    if (ok) for (const t of chunksOf(words)) await page.locator('#app .bank .wtile:not([disabled])').getByText(t.w, { exact: true }).first().click();
    await page.locator(ok ? '#check' : '#idk').click();
  } else if (s.opts.length) {
    const right = rightOption(s, x);
    const k = s.opts.indexOf(right);
    assert.ok(k >= 0, `${s.kind}: "${right}" among ${s.opts.join(' | ')}`);
    await page.locator('#stage .opt').nth(ok ? k : (k + 1) % s.opts.length).click();
  }
  if (s.opts.length || s.kind === 'susun') assert.match(await page.locator('#fb .feedback').innerText(), ok ? /^Benar/ : /^Belum tepat/, `${s.kind} ${JSON.stringify(s)}`);
  await page.locator('#cont').click();
  return s;
}
const sentenceBy = (x, tr) => x.sentences.find((s) => s.tr === tr);
/** Plays a step to its last screen; `wrong(s, k)` says which screens are answered wrong. Returns the screens. */
async function play(page, x, wrong = () => false) {
  await page.waitForSelector('#stage [role="progressbar"]');
  const seen = [];
  while (seen.length < 150) {
    const s = await screen(page);
    if (s.kind === 'akhir') return seen;
    seen.push(await answer(page, x, !wrong(s, seen.length)));
  }
  throw new Error('the step does not end');
}
const of = (seen, kind) => seen.filter((s) => s.kind === kind);

// Each test has its own page and storage, so three of them run at the same time.
describe('belajar per bab', { concurrency: 3 }, () => {
  test('a chapter from the first word to the test: what is missed comes back, and each step leads to the next', async () => {
    const x = chapter('hsk1-43');
    const { page, errors } = await open();
    await stubSpeech(page); await fakeEar(page);
    // Whoever has not begun is shown the first chapter.
    await textIs(page, '#pathcard', /HSK 1 · Bab 1 dari 15\s+Semua bab\s+Sapaan[^]*Mulai: Kata baru · Teks 1/);
    assert.equal(await primary(page).count(), 1);
    await page.locator('#pathcard a[href="#bab/1"]').click();
    await page.waitForSelector('.path');
    assert.equal(await page.locator('.path > li').count(), HSK1.length);
    assert.match(await page.locator('.psum').innerText(), /0 dari 15 bab selesai/);
    assert.equal(await primary(page).count(), 1);
    assert.match(await page.locator('.path .cur').innerText(), /Sapaan[^]*Mulai: Kata baru · Teks 1/);
    await noOverflow(page);
    // No chapter is locked. The whole card opens it.
    await page.locator('.path > li').nth(2).locator('.chap').click();
    await page.waitForSelector('.psteps');
    assert.match(await page.locator('.scene').innerText(), /我的同学\s+Teman sekelasku[^]*Setelah bab ini, Anda bisa .+\.$/);
    assert.equal(await page.locator('h2', { hasText: 'Latihan lain' }).count(), 0, 'no cards yet');

    await primary(page).click(); // Mulai: the words of text 1
    let missed = null;
    let seen = await play(page, x, (s) => s.kind === 'arti' && !missed && (missed = s.word));
    const first = textCards(x.ch, 0, x.cards);
    assert.ok(first.length >= 5 && partCount(first.length) === 1);
    assert.equal(of(seen, 'baru').length, first.length);
    assert.equal(seen.filter((s) => s.kind === 'arti' && s.word === missed).length, 2, `${missed} comes back`);
    assert.equal(of(seen, 'hanzi').length, first.length, 'every word once more at the end');
    await textIs(page, '.score', new RegExp(`Kata baru selesai\\s+${2 * first.length - 1} dari ${2 * first.length} soal langsung benar`));
    let S = await state(page);
    const hsk = S.decks.filter((d) => /^hsk1-/.test(d.src));
    assert.deepEqual([hsk.length, hsk.reduce((n, d) => n + d.cards.length, 0)], [19, 300], 'with none of its sets there, the whole level was added');
    const met = () => cardsIn(S, x.ch).filter((c) => c.reps);
    assert.equal(met().length, first.length);
    assert.ok(met().every((c) => c.reps === 1 && c.lv === 1 && c.due > Date.now()), 'the words come back in Ulasan');
    assert.equal(met().find((c) => c.h === missed).miss, 1);
    assert.equal(S.path['hsk1-43'].va, 1);

    // The next step takes the place of this one: Back leads to the chapter, not into the step again.
    await page.locator('#go').click();
    await page.waitForSelector('#tale');
    assert.match(page.url(), /#langkah\/hsk1-43-cerita-1$/);
    await page.goBack();
    await page.waitForSelector('.psteps');
    assert.equal(await page.locator('.ptext').first().locator('.btn').first().getAttribute('aria-label'), 'Kata baru · Teks 1, selesai');
    assert.match(await primary(page).innerText(), /Lanjutkan: Dialog · Teks 1/);
    await go(page, '#');
    await textIs(page, '#pathcard', /Bab 3 dari 15[^]*Lanjut: Dialog · Teks 1/);
    assert.equal(await page.locator('.steps .new').count(), 0, 'the first look at this chapter');
    await primary(page).click();
    await page.waitForSelector('#tale');
    assert.equal(await page.locator('#tale .line').count(), 1, 'line by line');
    await page.locator('#cont').click(); await page.locator('#cont').click();
    assert.match(await page.locator('#tale .line').first().innerText(), /^文?\s*Da Wen/);
    assert.equal(await page.locator('#tale .line.me').count(), 1, 'Ani speaks on the right');
    assert.equal(await page.evaluate(() => window.__said.at(-1)), x.lines[2].zh);
    await page.locator('[data-lesson="readPy"]').click(); await page.locator('[data-lesson="babTr"]').click();
    assert.equal(await page.locator('#tale rt, #tale .rtr').evaluateAll((l) => l.filter((e) => e.offsetParent).length), 0, 'pinyin and translation hidden');
    await page.locator('[data-lesson="readPy"]').click(); await page.locator('[data-lesson="babTr"]').click();
    await shot(page, 'bab-cerita');
    let asked = null;
    seen = await play(page, x, (s) => s.kind === 'paham' && !asked && (asked = s.ask));
    const n = x.ch.cq[0].length + 1; // and the sentence to understand by ear
    assert.deepEqual([of(seen, 'paham').length, of(seen, 'simak').length], [n - 1, 1], 'a question about the text is asked once');
    await textIs(page, '.score', new RegExp(`Dialog selesai\\s+${n - 1} dari ${n} soal benar`));
    S = await state(page);
    assert.deepEqual([S.path['hsk1-43'].ca, S.path['hsk1-43'].ra], [1, n - 2]);

    await page.locator('#go').click();
    await page.waitForSelector('.gexp');
    await page.locator('#full summary').click();
    await page.waitForSelector('#full .gex li');
    await shot(page, 'bab-tata');
    let gap = null;
    seen = await play(page, x, (s) => s.kind === 'isi' && !gap && (gap = s.tr));
    assert.equal(of(seen, 'isi').filter((s) => s.tr === gap).length, 2, 'a gap that was missed is asked once more');
    S = await state(page);
    assert.equal(S.path['hsk1-43'].ga, 1);
    assert.ok(S.grams[x.ch.g[0].p].at, 'the pattern counts as opened in Tata bahasa');

    // By way of Beranda: what was finished since gets its tick there, once, and the button leads on.
    await go(page, '#');
    await textIs(page, '#pathcard', /Lanjut: Kata baru · Teks 2/);
    assert.deepEqual(await page.locator('.steps .new a').evaluateAll((els) => els.map((e) => e.getAttribute('href'))), ['#langkah/hsk1-43-kata-1']);
    await go(page, '#bab/1'); await page.waitForSelector('.path'); await go(page, '#');
    await textIs(page, '#pathcard', /Lanjut: Kata baru · Teks 2/);
    assert.equal(await page.locator('.steps .new').count(), 0, 'only once');
    // The other two texts, each step from the button at the end of the one before.
    await primary(page).click();
    for (const step of ['kata-2', 'cerita-2', 'tata-2', 'kata-3', 'cerita-3', 'tata-3']) {
      await page.waitForFunction((h) => location.hash === h, `#langkah/hsk1-43-${step}`);
      await play(page, x);
      await page.locator('#go').click();
    }
    S = await state(page);
    assert.deepEqual([met().length, S.path['hsk1-43'].vb, S.path['hsk1-43'].vc], [x.ch.w, 1, 1]);
    assert.deepEqual([S.reads['b1-43'].score, S.reads['b1-43'].n], [x.story.q.length - 1, x.story.q.length], 'all texts read: the story counts as read');
    await page.waitForSelector('#app .bank');
    let hard = null;
    seen = await play(page, x, (s) => s.kind === 'susun' && !hard && (hard = s.tr));
    assert.equal(of(seen, 'susun').filter((s) => s.tr === hard).length, 2);
    assert.equal(seen.slice(-3).every((s) => s.kind === 'ucap'), true, 'three sentences to say at the end');
    assert.equal((await state(page)).path['hsk1-43'].k, 1);

    await page.locator('#go').click();
    await page.waitForSelector('#stage [role="progressbar"]');
    seen = await play(page, x);
    assert.ok(seen.length >= 10 && new Set(seen.map((s) => s.kind)).size >= 6, seen.map((s) => s.kind).join());
    await textIs(page, '.score', /100%\s+Bab 3 selesai!/);
    assert.equal(await page.locator('.score .seal').textContent(), '合格');
    await shot(page, 'bab-selesai');
    S = await state(page);
    assert.ok(S.path['hsk1-43'].t === 100 && S.path['hsk1-43'].d > 0);
    assert.match(await page.locator('#go').innerText(), /Bab berikutnya: Keluarga dan umur/);
    await page.locator('#go').click();
    await textIs(page, 'header.top h1', /Keluarga dan umur/);

    await go(page, '#bab/1');
    await page.waitForSelector('.path .done');
    assert.equal(await page.locator('.path .done.new').count(), 1, 'passed since the list was last seen: its tick comes in');
    assert.match(await page.locator('.psum').innerText(), new RegExp(`1 dari 15 bab selesai\\s+${x.ch.w} kata dipelajari`));
    assert.match(await page.locator('.path .cur').innerText(), /Keluarga dan umur/);
    await go(page, '#');
    await textIs(page, '#pathcard', /Bab 4 dari 15[^]*Keluarga dan umur[^]*Mulai: Kata baru · Teks 1/);
    await go(page, '#bab/1'); await page.waitForSelector('.path .done');
    assert.equal(await page.locator('.path .done.new').count(), 0, 'only once');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the end of a step: Hong Hong is as glad as the answers were good', async () => {
    const x = chapter('hsk1-41');
    const { page, errors } = await open();
    await stubSpeech(page);
    const end = async (wrong, text, mood) => {
      await go(page, '#langkah/hsk1-41-cerita-3');
      await play(page, x, wrong);
      await textIs(page, '.score', text);
      assert.equal(await page.locator('.score .hong').getAttribute('data-s'), mood);
      await go(page, '#bab/hsk1-41');
    };
    await end((s) => s.kind === 'paham' || s.kind === 'simak', /Dialog selesai\s+0 dari 2 soal benar/, 'salah');
    await end(() => false, /Dialog selesai\s+Semua soal tentang teks ini benar/, 'senang');
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the test of a chapter: leaving asks once something was answered, and below 80% the chapter stays open', async () => {
    const x = chapter('hsk1-41');
    const { page, errors } = await open();
    await stubSpeech(page);
    await go(page, '#bab/hsk1-41');
    await page.locator('.psteps a', { hasText: 'Tes bab' }).click();
    await page.waitForSelector('#stage [role="progressbar"]');
    await page.locator('header.top a.icon').click(); // nothing answered yet
    await page.waitForSelector('.psteps');
    await page.locator('.psteps a', { hasText: 'Tes bab' }).click();
    await page.waitForSelector('#stage [role="progressbar"]');
    await answer(page, x, false);
    const before = await screen(page);
    await page.locator('header.top a.icon').click();
    await page.waitForFunction(() => document.getElementById('dlg').open);
    assert.match(await question(page), /Langkah ini belum selesai/);
    await page.locator('#dlg button', { hasText: 'Batal' }).click();
    assert.deepEqual((await screen(page)).opts, before.opts, 'still the same question');
    const seen = await play(page, x, () => true);
    await textIs(page, '.score', /^0%\s+Belum lulus/);
    assert.equal(await page.locator('.seal').count(), 0);
    assert.match(await page.locator('.sec h2').innerText(), new RegExp(`Perlu diulang \\(${seen.length + 1}\\)`));
    let S = await state(page);
    assert.ok(!S.path['hsk1-41'].d);
    await page.locator('#go').click(); // Coba lagi
    await play(page, x);
    await textIs(page, '.score', /Bab 1 selesai!/);
    S = await state(page);
    assert.equal(S.path['hsk1-41'].t, 100);
    // The chapter is finished, its other steps can still be done.
    await go(page, '#bab/hsk1-41');
    await page.waitForSelector('.psteps');
    assert.equal(await page.locator('.psteps .st svg').count(), 1);
    assert.match(await page.locator('.psteps').innerText(), /Nilai terbaik 100%/);
    assert.match(await primary(page).innerText(), /Bab berikutnya: Berkenalan/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a long chapter teaches its words in parts; words known already are left out', async () => {
    const x = chapter('hsk5-01');
    const { page, errors } = await open();
    await stubSpeech(page);
    await go(page, '#langkah/hsk5-01-kata');
    await page.waitForSelector('#sure');
    await page.locator('#sure').click(); // known already: only asked at the end of this part
    const seen = await play(page, x);
    await textIs(page, '.score', /Bagian 1 dari 3 selesai/);
    const n = of(seen, 'baru').length + 1;
    assert.deepEqual([of(seen, 'arti').length + of(seen, 'suara').length, of(seen, 'hanzi').length], [n - 1, n]);
    let S = await state(page);
    const cards = () => cardsIn(S, x.ch);
    assert.equal(cards().length, x.ch.w);
    assert.equal(cards().filter((c) => c.reps).length, n);
    assert.equal(new Set(cards().filter((c) => c.reps).map((c) => c.ivl)).size, 2, 'the word known already comes back later than the others');
    await go(page, '#bab/hsk5-01');
    await textIs(page, '.psteps', new RegExp(`${x.ch.w} kata · bagian 2 dari 3`));
    await primary(page).click();
    const second = await play(page, x);
    assert.equal(of(second, 'baru').some((s) => of(seen, 'baru').some((o) => o.word === s.word)), false, 'part 2 brings other words');
    await page.locator('#go').click(); // Lanjut: bagian 3
    await play(page, x);
    await textIs(page, '.score', /Kata baru selesai/);
    S = await state(page);
    assert.ok(cards().every((c) => c.reps === 1));
    assert.equal(S.path['hsk5-01'].v, 3);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a long story comes in parts: each has its questions and a sentence to understand by ear, and is kept', async () => {
    const x = chapter('hsk5-02');
    const { page, errors } = await open();
    await stubSpeech(page);
    await go(page, '#bab/hsk5-02');
    const parts = x.ch.c.length;
    assert.equal(parts, 4);
    await textIs(page, '.psteps', /Dengar dan baca · 4 bagian/);
    const asks = x.ch.cq.map((l) => l.length + 1); // and the sentence to understand by ear
    const kept = async () => { const { c, cr, cn } = (await state(page)).path['hsk5-02']; return [c, cr, cn]; };
    await go(page, '#langkah/hsk5-02-cerita');
    await textIs(page, 'header.top h1', /Cerita · bagian 1 dari 4/);
    let missed = '';
    let seen = await play(page, x, (s) => s.kind === 'paham' && !missed && (missed = s.ask));
    assert.deepEqual([of(seen, 'baca').length, of(seen, 'paham').length, of(seen, 'simak').length], [x.ch.c[0], asks[0] - 1, 1]);
    await textIs(page, '.score', new RegExp(`Bagian 1 dari 4 selesai\\s+${asks[0] - 1} dari ${asks[0]} soal benar`));
    assert.deepEqual(await kept(), [1, asks[0] - 1, asks[0]]);
    // Closed here, the story goes on with part 2.
    await page.locator('header.top a.icon').click();
    await textIs(page, '.psteps', /Dengar dan baca · bagian 2 dari 4/);
    await primary(page).click(); // Mulai: Kata baru stays the first step
    await page.waitForSelector('#sure');
    await go(page, '#langkah/hsk5-02-cerita');
    await textIs(page, 'header.top h1', /Cerita · bagian 2 dari 4/);
    assert.equal(await page.locator('#tale .line').count(), 1);
    assert.equal(await page.evaluate(() => window.__said.at(-1)), x.lines[x.ch.c[0]].zh, 'the first line of part 2 is played');
    await play(page, x);
    for (let k = 2; k < parts; k++) {
      await page.locator('#go').click(); // Lanjut: the next part
      await textIs(page, 'header.top h1', new RegExp(`Cerita · bagian ${k + 1} dari 4`));
      seen = await play(page, x);
      assert.equal(of(seen, 'baca').length, x.ch.c[k]);
    }
    const sum = asks.reduce((a, b) => a + b);
    await textIs(page, '.score', new RegExp(`Cerita selesai\\s+${sum - 1} dari ${sum} soal benar`));
    const S = await state(page);
    assert.deepEqual([S.path['hsk5-02'].c, S.reads[x.story.id].score, S.reads[x.story.id].n], [parts, sum - 1, sum]);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('a chapter of four texts: words, text, and pattern of each, every speaker with a voice, and Beranda leads on', async () => {
    const x = chapter('hsk4-31');
    const { page, errors } = await open();
    await stubSpeech(page); await fakeEar(page);
    await go(page, '#bab/hsk4-31');
    await page.waitForSelector('.psteps');
    assert.equal(await page.locator('.ptext').count(), 4);
    assert.match(await page.locator('.ptext').first().innerText(), new RegExp(`${x.ch.tx[0].w} kata · pola`));
    assert.deepEqual(await page.locator('.ptext').evaluateAll((l) => l.map((e) => [...e.querySelectorAll('.btn')].map((b) => b.textContent.trim()).join(' '))), ['Kata Dialog Pola', 'Kata Dialog Pola', 'Kata Bacaan Pola', 'Kata Bacaan Pola']);
    await noOverflow(page);
    await shot(page, 'bab-teks');
    await primary(page).click(); // Mulai: the words of text 1
    await textIs(page, 'header.top h1', /Bab 1 · Teks 1/i);
    const words = [];
    for (;;) {
      words.push(...of(await play(page, x), 'baru').map((s) => s.word));
      if (/Kata baru selesai/.test(await page.locator('.score').innerText())) break;
      await page.locator('#go').click();
    }
    assert.equal(words.length, x.ch.tx[0].w, 'only the words of this text');
    assert.ok(words.every((h) => x.story.ps.slice(0, x.story.tx[0].p).flat().map((l) => l[0]).join('').includes(h)));
    // The dialogue: who speaks stands above the line, and is heard.
    await page.locator('#go').click();
    await page.waitForSelector('#tale');
    assert.match(page.url(), /#langkah\/hsk4-31-cerita-1$/);
    assert.match(await page.locator('.scene').innerText(), /\S/, 'where and when it takes place');
    await page.evaluate(() => { window.__voices = []; const one = window.speechSynthesis.speak; window.speechSynthesis.speak = (u) => { window.__voices.push([u.text, u.pitch]); return one.call(window.speechSynthesis, u); }; });
    const seen = await play(page, x);
    assert.deepEqual([of(seen, 'baca').length, of(seen, 'paham').length, of(seen, 'simak').length], [x.ch.c[0], 2, 1]);
    const voices = new Map(await page.evaluate(() => window.__voices));
    const [ani, miko] = ['安妮', '美子'].map((hz) => x.lines.slice(1, x.ch.c[0]).filter((l) => l.who.hz === hz).map((l) => voices.get(l.zh)).filter((v) => v !== undefined));
    assert.ok(ani.length && miko.length && new Set(ani).size === 1 && new Set(miko).size === 1 && ani[0] !== miko[0], `Ani ${ani} · Miko ${miko}`);
    let S = await state(page);
    assert.deepEqual([S.path['hsk4-31'].ca, S.path['hsk4-31'].ra, S.reads[x.story.id]], [1, 2, undefined], 'one text is not yet the whole story');
    await page.locator('#go').click();
    await page.waitForSelector('.gexp');
    assert.equal(of(await play(page, x), 'tata').length, 1, 'the one pattern of this text');
    await textIs(page, '#go', /Teks 2/);
    // Beranda: four texts and the two steps after them; the first has its tick.
    await go(page, '#');
    await textIs(page, '#pathcard', /Lanjut: [^]*Teks 2/i);
    assert.equal(await page.locator('.steps.six > li').count(), 6);
    assert.equal(await page.locator('.steps.six .ok, .steps.six .done').count(), 1);
    await shot(page, 'beranda-teks');
    for (const k of [2, 3, 4]) { await go(page, `#langkah/hsk4-31-cerita-${k}`); await play(page, x); await go(page, '#bab/hsk4-31'); await page.waitForSelector('.psteps'); }
    S = await state(page);
    assert.deepEqual([S.reads[x.story.id].score, S.reads[x.story.id].n], [8, 8], 'all four read: the story counts as read');
    // An address that this chapter does not have leads to its page.
    await go(page, '#langkah/hsk4-31-kata'); await page.waitForSelector('.psteps');
    // In Bacaan each text has its heading, and in Simak cerita the speaker stands above the sentence.
    await go(page, `#readp/${x.story.id}`); await page.waitForSelector('.rtext');
    assert.equal(await page.locator('.tno').count(), 4);
    assert.ok(await page.locator('.by').count() >= 10);
    await go(page, `#dengarp/${x.story.id}`); await page.waitForSelector('.lrow');
    assert.equal(await page.locator('.thead').count(), 4);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('two patterns in one text, and the Tata bahasa menu in the order of the chapters with a way back to them', async () => {
    const x = chapter('hsk1-44'); const [, first, second] = x.ch.g;
    const { page, errors } = await open();
    await stubSpeech(page);
    await go(page, '#bab/hsk1-44');
    await textIs(page, '.ptext:nth-child(2) small', new RegExp(`${first.w} dan ${second.w}`.replace(/[?？]/g, '.')));
    await go(page, '#langkah/hsk1-44-tata-2'); await page.waitForSelector('.gexp');
    const seen = await play(page, x);
    assert.deepEqual([of(seen, 'tata').length, of(seen, 'isi').length >= first.x.length + second.x.length], [2, true]);
    const S = await state(page);
    assert.ok(S.path['hsk1-44'].gb && S.grams[first.p] && S.grams[second.p], 'both are noted');
    // The menu: the points of the first chapter first, those of no chapter under their own heading, and each leads to its chapters.
    await go(page, '#tb/1'); await page.waitForSelector('#glist .rcard');
    const labels = await page.locator('#glist .rcard .meta').allInnerTexts();
    const numbers = labels.map((t) => Number(t.match(/^Bab (\d+)/)[1]));
    assert.ok(numbers[0] === 1 && numbers.every((n, k) => !k || n >= numbers[k - 1]), numbers.join(' '));
    await textIs(page, '#glist h2.sub', /Di luar bab/);
    assert.equal(await page.locator('#glist h2.sub + .rlist .meta').count(), 0);
    await go(page, `#tbp/${second.p}`);
    await page.locator('.tools.more .chip', { hasText: /^\s*Bab 4$/ }).click();
    await page.waitForSelector('.psteps');
    assert.match(page.url(), /#bab\/hsk1-44$/);
    await noOverflow(page);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('saying a sentence: the words not heard are named; without a recognizer it is recorded instead', async () => {
    const x = chapter('hsk1-48');
    const { page, errors } = await open();
    await stubSpeech(page); await fakeEar(page);
    const toSpeaking = async () => { while ((await screen(page)).kind === 'susun') await answer(page, x); };
    await go(page, '#langkah/hsk1-48-kalimat');
    await page.waitForSelector('#app .bank');
    await toSpeaking();
    const { line, said } = await screen(page);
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
    assert.equal((await screen(page)).kind, 'ucap');
    await page.locator('#cont').click();
    await textIs(page, '.score', /Kalimat selesai/);
    // A browser without speech recognition
    await page.evaluate(() => { for (const k of ['webkitSpeechRecognition', 'SpeechRecognition']) Object.defineProperty(window, k, { value: undefined, configurable: true, writable: true }); });
    await go(page, '#bab/hsk1-48'); await page.waitForSelector('.psteps');
    await go(page, '#langkah/hsk1-48-kalimat');
    await page.waitForSelector('#app .bank');
    await toSpeaking();
    assert.equal(await page.locator('#speak').count(), 0);
    assert.equal(await page.locator('#aloud [data-rec]').count(), 1);
    assert.match(await page.locator('#cont').innerText(), /Lanjut/);
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the words of a chapter come from several sets: those missing are added, and its other exercises have just these words', async () => {
    const { page, errors } = await open();
    await stubSpeech(page);
    const { ch, cards } = chapter('hsk1-44');
    const sets = Object.keys(ch.k);
    assert.ok(sets.length > 1);
    // Sentences with these words need no set.
    await go(page, '#langkah/hsk1-44-kalimat');
    await page.waitForSelector('#app .bank');
    assert.equal((await state(page)).decks.some((d) => /^hsk/.test(d.src)), false);
    await go(page, '#langkah/hsk1-44-kata-1');
    await page.waitForSelector('#sure');
    let S = await state(page);
    const id = S.decks.find((d) => d.src === sets[0]).id;
    // A set that was deleted comes back alone, and the steps wait for it: what is left of the words does not count as all.
    await seed(page, (s) => { s.decks = s.decks.filter((d) => d.src !== sets[1]); for (const c of cardsIn(s, ch)) c.lv = 1; });
    await go(page, '#bab/hsk1-44');
    await textIs(page, '.psteps', new RegExp(`${ch.tx[0].w} kata`));
    assert.equal(await page.locator('.ptext .btn[aria-label$="selesai"]').count(), 0);
    await stubSpeech(page);
    await go(page, '#langkah/hsk1-44-kata-1');
    await page.waitForSelector('#sure');
    S = await state(page);
    assert.deepEqual([cardsIn(S, ch).length, S.decks.filter((d) => /^hsk1-/.test(d.src)).length], [ch.w, 19]);
    await go(page, `#deck/${id}`);
    await page.locator('a.pathrow[href="#bab/1"]').click();
    await page.waitForSelector('.path');
    await go(page, '#bab/hsk1-44');
    await page.waitForSelector('.psteps');
    await page.locator('.more .chip', { hasText: 'Kartu' }).click();
    await page.waitForSelector('.card');
    assert.match(await page.locator('header.top h1').innerText(), /^Kartu · HSK 1 · Bab 4\s+Keluarga dan umur$/i);
    assert.equal(await page.locator('header.top a.icon').first().getAttribute('href'), '#bab/hsk1-44');
    // Opened anew there, before the lessons are loaded, it is the same.
    await page.reload(); await page.waitForSelector('.card');
    assert.match(await page.locator('#app').innerText(), new RegExp(`1 / ${ch.w}\\b`));
    await page.locator('header.top a.icon').first().click();
    await page.waitForSelector('.psteps');
    await go(page, '#match/bab-hsk1-44');
    await page.waitForSelector('.mtile, .match, #app button');
    assert.ok(cards.some((c) => c.h === '爸爸'));
    await go(page, '#deck/bab-hsk1-44');
    await page.waitForSelector('.psteps');
    await go(page, `#deck/${id}`);
    await page.locator('.modes a', { hasText: 'Kartu' }).click();
    await page.waitForSelector('.card');
    assert.equal(await page.locator('header.top a.icon').first().getAttribute('href'), `#deck/${id}`);
    // Addresses that do not exist
    for (const bad of ['#bab/hsk1-99', '#bab/hsk1-23', '#flash/bab-hsk1-99', '#langkah/hsk1-44-apa', '#langkah/x']) {
      await go(page, '#'); await page.waitForSelector('.daycard');
      await go(page, bad);
      await page.waitForSelector('.path');
    }
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('each level has its own list of chapters, and the one looked at last opens again', async () => {
    const { page, errors } = await open();
    await stubSpeech(page);
    await go(page, '#bab/1');
    await page.waitForSelector('.path');
    const chips = page.locator('.levels .chip');
    assert.deepEqual(await chips.allInnerTexts(), LEVELS.map((lv) => `HSK ${lv}`));
    await chips.nth(1).click();
    await textIs(page, '.levels [aria-current="page"]', /^HSK 2$/);
    await textIs(page, '.psum', /0 dari 15 bab selesai/);
    assert.equal(await primary(page).count(), 1);
    await noOverflow(page);
    await page.locator('.path > li').nth(4).locator('.chap').click();
    await page.waitForSelector('.psteps');
    assert.match(await page.locator('header.top h1').innerText(), /^HSK 2 · Bab 5/i);
    assert.equal(await page.locator('header.top a.icon').first().getAttribute('href'), '#bab/2');
    await go(page, '#');
    await textIs(page, '#pathcard', /HSK 2 · Bab 1 dari 15/);
    await page.locator('#pathcard a[href="#bab/2"]').click();
    await textIs(page, '.psum', /15 bab/);
    // A chapter begun in a level makes that level the one to go on with.
    await go(page, '#langkah/hsk3-32-kata-1');
    await page.waitForSelector('#sure');
    await go(page, '#');
    await textIs(page, '#pathcard', /HSK 3 · Bab 1 dari 18/);
    // One answer is enough to be asked to go on with the chapter it was given in.
    await go(page, '#langkah/hsk3-32-kata-1');
    await page.waitForSelector('#sure');
    while (await page.locator('#sure').count()) await page.locator('#cont').click();
    await page.locator('#stage .opt').first().click();
    await go(page, '#'); await page.locator('#dlg-yes').click();
    await textIs(page, '#pathcard', /HSK 3 · Bab 2 dari 18[^]*Mulai: Kata baru · Teks 1/);
    // A chapter or a story of an earlier version, bookmarked or left open: the list, not an error.
    for (const [old, now] of [['#langkah/hsk1-23-kata', '#bab/1'], ['#bab/hsk2-05', '#bab/2'], ['#susun/b1-21', '#latihan/1']]) {
      await go(page, old);
      await page.waitForFunction((h) => location.hash === h, now);
    }
    assert.deepEqual(errors, []);
    await page.close();
  });

  test('the chapter to go on with: on the home page, on another device after syncing, and gone after the last one', async () => {
    const drive = fakeDrive();
    const [a, b] = await Promise.all([device(drive), device(drive)]);
    const old = Date.now() - 5000;
    await seed(a, (S) => { S.path = { 'hsk1-47': { va: 1, ca: 1, at: old } }; });
    await textIs(a, '#pathcard', /Bab 7 dari 15[^]*Jam dan jadwal[^]*Lanjut: Tata bahasa · Teks 1/);
    assert.deepEqual(await a.locator('.steps li').evaluateAll((els) => els.map((e) => `${e.className} ${e.innerText.replace(/\s+/g, ' ').trim()}`.trim())),
      ['now 1 Teks 1', '2 Teks 2', '3 Teks 3', 'Kalimat', 'Tes']);
    assert.equal(await a.locator('.steps [aria-current="step"]').getAttribute('href'), '#langkah/hsk1-47-tata-1');
    assert.equal(await primary(a).getAttribute('href'), '#langkah/hsk1-47-tata-1');
    await a.locator('#pathcard a[href="#bab/1"]').click();
    await a.waitForSelector('.path .cur');
    assert.ok(await a.locator('.path .cur .btn').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'the list opens at that chapter');
    assert.equal(await sync(a), 'ok');
    assert.equal(await sync(b), 'ok');
    assert.deepEqual((await state(b)).path, { 'hsk1-47': { va: 1, ca: 1, at: old } });
    await go(b, '#');
    await textIs(b, '#pathcard', /Bab 7/);
    // All of HSK 1 is finished: HSK 2 is next. After the last level there is nothing to go on with.
    // Finished before 2.0.6, when HSK 1 had other chapters, it counts as well.
    const finish = (list) => seed(b, (S) => { for (const c of list) S.path[c.id] = { t: 90, d: old, at: old }; });
    await finish([...new Set(HSK1.flatMap((c) => Object.keys(c.k)))].map((id) => ({ id })));
    await textIs(b, '#pathcard', /HSK 2 · Bab 1 dari 15[^]*Mulai: Kata baru/);
    await go(b, '#bab/1');
    await textIs(b, '.psum', /15 dari 15 bab selesai/);
    assert.equal(await primary(b).count(), 0);
    await b.locator('.path > li').last().locator('.chap').click();
    await b.waitForSelector('.psteps');
    assert.equal(await primary(b).innerText(), 'Lanjut ke HSK 2');
    await finish(LESSONS);
    await textIs(b, '#pathcard', /^Belajar per bab\s+HSK 6 selesai\s+Semua bab$/);
    assert.equal(await primary(b).count(), 0);
    assert.deepEqual([...a.errors, ...b.errors], []);
    await Promise.all([a.context().close(), b.context().close()]);
  });
});
