import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { validateDeckFile, deckFromFile, mergeDeck, plan } from '../web/lib/sync.js';
import { pinyinMatches, tonePieces } from '../web/lib/pinyin.js';

const DECKS = new URL('../web/decks/', import.meta.url);
const read = (name) => JSON.parse(readFileSync(new URL(name, DECKS), 'utf8'));

const file = {
  id: 'contoh', title: 'Contoh', rev: 1,
  cards: [{ id: 'a', h: '你好', p: 'nǐ hǎo', m: 'halo' }, { id: 'b', h: '谢谢', p: 'xièxie', m: 'terima kasih' }],
};

test('set files are checked before they are used', () => {
  assert.deepEqual(validateDeckFile(file), []);
  assert.ok(validateDeckFile({ ...file, id: 'Bad Id' }).length);
  assert.ok(validateDeckFile({ ...file, cards: [] }).length);
  assert.ok(validateDeckFile({ ...file, cards: [file.cards[0], file.cards[0]] }).some((e) => e.includes('dua kali')));
  assert.ok(validateDeckFile({ ...file, cards: [{ id: 'x', h: '好', p: 'hao3', m: '' }] }).some((e) => e.includes('arti')));
});

test('a set file becomes a deck with stable card ids', () => {
  const d = deckFromFile(file);
  assert.equal(d.src, 'contoh');
  assert.deepEqual(d.cards.map((c) => c.id), ['contoh:a', 'contoh:b']);
  assert.equal(d.cards[0].p, 'nǐ hǎo');
  assert.ok(d.cards.every((c) => c.src));
});

test('updating a set keeps progress and the person’s own cards', () => {
  const local = deckFromFile(file);
  local.cards[0].lv = 2; local.cards[0].ivl = 9; local.cards[0].star = true;
  local.cards.push({ ...local.cards[1], id: 'mine', h: '我', src: false });
  const next = { ...file, rev: 2, cards: [{ ...file.cards[0], m: 'halo, apa kabar' }, { id: 'c', h: '再见', p: 'zàijiàn', m: 'sampai jumpa' }] };
  const merged = mergeDeck(local, next);
  assert.equal(merged.rev, 2);
  assert.deepEqual(merged.cards.map((c) => c.id), ['contoh:a', 'contoh:c', 'mine']);
  const a = merged.cards[0];
  assert.equal(a.m, 'halo, apa kabar');
  assert.equal(a.lv, 2); assert.equal(a.ivl, 9); assert.equal(a.star, true);
  assert.equal(merged.cards[1].lv, 0);
});

test('only auto sets are added, deleted ones stay deleted, changed ones update', () => {
  const index = { decks: [
    { id: 'baru', auto: true, rev: 1 }, { id: 'hsk1-01', auto: false, rev: 1 },
    { id: 'dihapus', auto: true, rev: 1 }, { id: 'contoh', auto: true, rev: 2 },
  ] };
  const { add, update } = plan(index, [deckFromFile(file)], ['dihapus']);
  assert.deepEqual(add.map((e) => e.id), ['baru']);
  assert.deepEqual(update.map((e) => e.id), ['contoh']);
});

test('pinyin with two readings accepts either one', () => {
  assert.ok(pinyinMatches('shei2', 'shéi/shuí'));
  assert.ok(pinyinMatches('shuí', 'shéi/shuí'));
  assert.ok(!pinyinMatches('shui3', 'shéi/shuí'));
  assert.deepEqual(tonePieces('谁', 'hanzi', 'shéi/shuí'), [{ text: '谁', tone: 2 }]);
});

test('erhua and the interjection ǹg are read correctly', () => {
  assert.deepEqual(tonePieces('一点儿', 'hanzi', 'yìdiǎnr').map((x) => x.tone), [4, 3, 3]);
  assert.deepEqual(tonePieces('儿子', 'hanzi', 'érzi').map((x) => x.tone), [2, 5]);
  assert.ok(pinyinMatches('yi4dian3r', 'yìdiǎnr'));
  assert.ok(pinyinMatches('yi4dianr3', 'yìdiǎnr'));
  assert.ok(pinyinMatches('yìdiǎn', 'yìdiǎnr'));
  assert.ok(!pinyinMatches('yi4dian4', 'yìdiǎnr'));
  assert.ok(pinyinMatches('ng4', 'ǹg'));
  assert.ok(!pinyinMatches('ng2', 'ǹg'));
  assert.deepEqual(tonePieces('嗯', 'hanzi', 'ǹg'), [{ text: '嗯', tone: 4 }]);
});

test('every file in web/decks is valid and listed in index.json', () => {
  const index = read('index.json');
  const files = [
    ...readdirSync(DECKS).filter((f) => f.endsWith('.json') && f !== 'index.json'),
    ...readdirSync(DECKS, { withFileTypes: true }).filter((d) => d.isDirectory())
      .flatMap((d) => readdirSync(new URL(`${d.name}/`, DECKS)).map((f) => `${d.name}/${f}`)),
  ].sort();
  assert.deepEqual(index.decks.map((e) => e.file).sort(), files);
  const ids = new Set();
  for (const e of index.decks) {
    assert.ok(!ids.has(e.id), `id ${e.id} dua kali`);
    ids.add(e.id);
    const f = read(e.file);
    assert.deepEqual(validateDeckFile(f), [], e.file);
    assert.equal(f.id, e.id, `${e.file}: id berbeda dengan index`);
    assert.equal(f.cards.length, e.count, `${e.file}: count di index salah`);
    assert.equal(f.rev || 1, e.rev || 1, `${e.file}: rev berbeda dengan index`);
  }
});

test('HSK 3.0 levels 1–6 hold the full syllabus, by theme, at most 50 words a chapter', () => {
  const index = read('index.json');
  const want = { 1: 300, 2: 200, 3: 500, 4: 1000, 5: 1600, 6: 1800 };
  const seen = new Set();
  let order = 0;
  for (const [lv, n] of Object.entries(want)) {
    const sets = index.decks.filter((e) => e.group === `HSK ${lv}`);
    assert.ok(sets.length, `HSK ${lv} kosong`);
    // Levels come in order: every HSK 1 chapter before HSK 2, and so on.
    const first = index.decks.indexOf(sets[0]);
    assert.ok(first >= order, `HSK ${lv} tidak berurutan`);
    order = index.decks.indexOf(sets.at(-1));
    let words = 0;
    for (const e of sets) {
      const f = read(e.file);
      assert.ok(f.cards.length <= 50, `${e.file}: ${f.cards.length} kata`);
      words += f.cards.length;
      for (const c of f.cards) {
        assert.ok(!seen.has(c.id), `kartu ${c.id} muncul dua kali`);
        seen.add(c.id);
        // Pinyin syllables must line up with the characters (erhua 儿 included), so every
        // hanzi gets its tone colour.
        const pieces = tonePieces(c.h, 'hanzi', c.p);
        assert.ok(pieces.length === [...c.h].length && pieces.every((x) => x.tone), `${e.file}: ${c.h} ${c.p}`);
      }
    }
    assert.equal(words, n, `HSK ${lv}: ${words} kata`);
  }
});

test('a picture (img) of a set card is kept, and updated with the set', () => {
  const file = { id: 'm', title: 'M', rev: 1, cards: [{ id: '1', h: '齿轮', p: 'chǐlún', m: 'roda gigi', img: 'img/mesin/齿轮.svg' }, { id: '2', h: '公差', p: 'gōngchā', m: 'toleransi' }] };
  const d = deckFromFile(file);
  assert.equal(d.cards[0].img, 'img/mesin/齿轮.svg');
  assert.ok(!('img' in d.cards[1]));
  d.cards[1].reps = 3;
  const up = mergeDeck(d, { ...file, rev: 2, cards: [file.cards[0], { ...file.cards[1], img: 'img/mesin/x.svg' }] });
  assert.equal(up.cards[1].img, 'img/mesin/x.svg');
  assert.equal(up.cards[1].reps, 3);
});

test('every card picture in web/decks exists', () => {
  const index = JSON.parse(readFileSync(new URL('../web/decks/index.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const e of index.decks) {
    const f = JSON.parse(readFileSync(new URL(`../web/decks/${e.file}`, import.meta.url), 'utf8'));
    for (const c of f.cards) if (c.img) { n++; assert.match(c.img, /^img\/[\w/一-鿿-]+\.svg$/u); assert.ok(readFileSync(new URL(`../web/${c.img}`, import.meta.url), 'utf8').startsWith('<svg'), c.img); }
  }
  assert.ok(n >= 50);
});
