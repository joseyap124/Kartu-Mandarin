// All screens of the app one after the other, for the tests that look at each of them.
import { fakeEar, state, visit } from './helpers.js';
import { answer, chapter, look as screen, read, writing } from './lesson.js';

/** Opens every screen in turn; `look(name)` is called on each, also halfway through an exercise. */
export async function tour(page, look) {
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

const WRITING = read('writing.json');
/** The map and the lessons, answered now right and now wrong until each kind of screen has been seen: its first one, and its answer. */
export async function chapters(page, at, look) {
  await fakeEar(page);
  await page.evaluate(() => { window.__said = []; document.addEventListener('kartu:say', (e) => window.__said.push(e.detail.h)); });
  const kinds = new Set();
  /** Plays a lesson. `see` are the kinds to look at again although they were seen in another lesson. */
  const go = async (id, name, see = []) => {
    const x = chapter(id); let k = 0;
    see.forEach((kind) => kinds.delete(kind));
    await at(`#langkah/${id}-${name}`, `${id} ${name}`, '#stage[data-key]');
    for (let s = await screen(page); s.kind !== 'akhir'; s = await screen(page)) {
      const fresh = !kinds.has(s.kind); kinds.add(s.kind);
      if (fresh) await look(s.kind);
      await answer(page, x, k++ % 3 !== 1, fresh ? () => look(`${s.kind}, dijawab`) : undefined);
    }
    await look(`${id} ${name}, selesai`);
  };
  await at('#bab/1', 'peta HSK 1', '.stop.passed'); await at('#bab/hsk1-43', 'lembar bab', '#sheet[open] .lstep');
  await at('#bab/2', 'peta HSK 2', '.stop.now'); await page.locator('#levels').click(); await page.waitForSelector('#sheet[open] .lstep'); await look('pilih tingkat');
  await go('hsk1-46', 'teks-2'); await go('hsk1-43', 'kalimat'); await go('hsk1-43', 'tes', ['arti', 'suara', 'hanzi', 'isi']);
  await at('#bab/hsk4-31', 'lembar bab, empat teks', '#sheet[open] .lstep');
  await go('hsk5-14', 'teks-1', ['simak']);
  for (const lv of [3, 4, 5, 6]) await at(`#bab/${lv}`, `peta HSK ${lv}`, '.map .stop');
  // The lessons about pinyin and hanzi: those that together have every kind of screen.
  for (const [id, list] of Object.entries(WRITING)) for (const [key, name] of [['py', 'pinyin'], ['hz', 'hanzi']]) {
    if (!list[key]?.q.some((q) => !kinds.has(`${key} ${q.t}`))) continue;
    await at(`#langkah/${id}-${name}`, `${id} ${name}`, '#stage[data-key]');
    for (const q of list[key].q) {
      const kind = `${key} ${q.t}`; const fresh = !kinds.has(kind); kinds.add(kind);
      if (fresh) await look(kind);
      await writing(page, q);
      if (fresh && await page.locator('#fb .feedback').count()) await look(`${kind}, dijawab`);
      await page.locator('#cont').click();
    }
    await page.waitForSelector('.finish');
  }
}
