import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCedict, indexCedict, pinyinWord, plainDefs } from '../web/lib/cedict.js';
import { searchWords, wordsContaining, sentencesWith } from '../web/lib/search.js';

test('pinyinWord: tone marks, one word, apostrophes, erhua, names', () => {
  assert.equal(pinyinWord('tu2 shu1 guan3'), 'túshūguǎn');
  assert.equal(pinyinWord('Xi1 an1'), "Xī'ān");
  assert.equal(pinyinWord('yi1 dian3 r5'), 'yīdiǎnr');
  assert.equal(pinyinWord('nu:3 er2'), "nǚ'ér");
  assert.equal(pinyinWord('Zhong1 guo2 Gong4 chan3 dang3'), 'Zhōngguó Gòngchǎndǎng');
  assert.equal(pinyinWord('ma5'), 'ma');
  assert.equal(pinyinWord('ji3 dian3 | le5'), 'jǐdiǎn le', '"|" is a space between the words of a phrase');
  assert.equal(pinyinWord('wo3 | ai4 | ni3'), 'wǒ ài nǐ', 'and needs no apostrophe');
  assert.equal(pinyinWord('T xing2 cao2'), 'T xíngcáo');
  assert.equal(pinyinWord('ka3 la1 O K'), 'kǎlā OK');
  assert.equal(pinyinWord('san1 D da3 yin4'), 'sān D dǎyìn');
});

test('plainDefs: cross references and measure words read plainly', () => {
  assert.equal(plainDefs('computer / CL:臺|台[tai2]'), 'computer / kata penggolong: 台 tái');
  assert.equal(plainDefs('library / CL:家[jia1],個|个[ge4]'), 'library / kata penggolong: 家 jiā, 个 gè');
  assert.equal(plainDefs('1,000 people'), '1,000 people');
  assert.equal(plainDefs('mentimun / KP:條|条[tiao2]'), 'mentimun / kata penggolong: 条 tiáo');
  assert.equal(plainDefs('dan (Taiwan dibaca [han4])'), 'dan (Taiwan dibaca hàn)');
});

const TEXT = `# header line
躺平\t\ttang3 ping2\tto lie stretched out / (neologism c. 2021) to opt out of the rat race
图书馆\t圖書館\ttu2 shu1 guan3\tlibrary / CL:家[jia1]
图书馆员\t圖書館員\ttu2 shu1 guan3 yuan2\tlibrarian
烫平\t燙平\ttang4 ping2\tto press (clothes) / to iron out
磁盘\t磁盤\tci2 pan2\t(computer) disk
电脑\t電腦\tdian4 nao3\tcomputer
躺椅\t\ttang3 yi3\tkursi malas\ten
`;
const CED = parseCedict(TEXT);
const W = [{ h: '图书馆', p: 'túshūguǎn', m: 'perpustakaan', deck: 'hsk3-07' }, { h: '电脑', p: 'diànnǎo', m: 'komputer', deck: 'hsk1-05' }];
const hs = (q) => searchWords(W, q, 60, CED).map((w) => `${w.h}${w.ced ? '*' : ''}`);

test('parseCedict skips the header and keeps the order (most common first)', () => {
  assert.equal(CED.length, 7);
  assert.deepEqual(CED[1], { h: '图书馆', t: '圖書館', p: 'túshūguǎn', m: 'library / kata penggolong: 家 jiā', ced: true, en: false, xk: false, i: 1 });
  assert.equal(CED[6].en, true, 'a fifth column "en" marks English meanings');
  assert.equal(parseCedict('明古鲁市\t明古魯市\tMing2 gu3 lu3 shi4\tBengkulu\txk\n')[0].xk, true, '"xk": translated for this app');
  assert.equal(indexCedict(CED).get('圖書館')[0].h, '图书馆');
});

test('search reaches words outside HSK by pinyin, hanzi and English', () => {
  assert.deepEqual(hs('tangping'), ['躺平*', '烫平*']);
  assert.deepEqual(hs('tang3ping2'), ['躺平*']);
  assert.deepEqual(hs('躺平'), ['躺平*']);
  assert.deepEqual(hs('librarian'), ['图书馆员*']);
});

test('a CEDICT entry for an HSK word stands for the HSK word, never twice', () => {
  assert.deepEqual(hs('library'), ['图书馆']);
  assert.deepEqual(hs('tushuguan'), ['图书馆', '图书馆员*']);
  // "(computer) disk" is a disk, not a computer.
  assert.deepEqual(hs('computer'), ['电脑', '磁盘*']);
});

test('wordsContaining: app words first, then CEDICT; not the word itself', () => {
  assert.deepEqual(wordsContaining(W, CED, '图书').map((w) => w.h), ['图书馆', '图书馆员']);
  assert.deepEqual(wordsContaining(W, CED, '图书馆').map((w) => w.h), ['图书馆员']);
});

test('sentencesWith: sentences from the readers that use the word, easiest level first', () => {
  const R = [
    { id: 'h3-01', lv: 3, t: 'B', ps: [[['他在图书馆看书。', [['他', 'tā'], ['在', 'zài'], ['图书馆', 'túshūguǎn'], ['看书', 'kànshū'], ['。', '.']], 'Dia membaca di perpustakaan.']]] },
    { id: 'h1-01', lv: 1, t: 'A', ps: [[['我去图书馆。', [['我', 'wǒ'], ['去', 'qù'], ['图书馆', 'túshūguǎn'], ['。', '.']], 'Saya ke perpustakaan.'], ['我看书。', [['我', 'wǒ'], ['看书', 'kànshū'], ['。', '.']], 'Saya membaca.']]] },
  ];
  assert.deepEqual(sentencesWith(R, '图书馆').map((x) => x.id), ['h1-01', 'h3-01']);
  // A one-hanzi word must be a word of the sentence, not just a hanzi in it (书 in 看书).
  assert.deepEqual(sentencesWith(R, '书'), []);
});

test('web/cedict.txt: CC-CIDICT with its licence line, Indonesian, one line per word, common words first', () => {
  const text = readFileSync(new URL('../web/cedict.txt', import.meta.url), 'utf8');
  assert.match(text.split('\n')[0], /^# CC-CIDICT .*CC-CEDICT.*CC BY-SA 4\.0/);
  const all = parseCedict(text);
  assert.ok(all.length > 100000);
  // Every meaning is Indonesian: words CC-CIDICT lacks are translated in scripts/cedict-id.tsv.
  assert.deepEqual(all.filter((e) => e.en).map((e) => e.h), []);
  const get = (h) => all.filter((e) => e.h === h);
  assert.match(get('明古鲁市')[0].m, /^Bengkulu/);
  assert.equal(get('明古鲁市')[0].xk, true);
  assert.ok(!get('图书馆')[0].xk);
  assert.match(get('摸石头过河')[0].m, /menyeberangi sungai/);
  assert.match(get('图书馆')[0].m, /perpustakaan/);
  // English left in CC-CIDICT is corrected (scripts/cedict-fix.tsv and the rules in scripts/cedict.js).
  assert.equal(get('从而')[0].m, 'dengan demikian; sehingga');
  assert.equal(get('电影')[0].m, 'film / kata penggolong: 部 bù');
  assert.equal(get('县')[0].m, 'kabupaten / (Jepang) prefektur');
  const abbr = /(?<![\p{L}\p{N}.'’$-])(Tw|sb|sth|bound form|esp|abbr|PRC|see(?= \p{Script=Han})|county(?! di Inggris)|the following)(?![\p{L}\p{N}'’-])/u;
  assert.deepEqual(all.filter((e) => abbr.test(e.m)).map((e) => `${e.h}: ${e.m.slice(0, 80)}`), []);
  // No word twice with the same reading: 梅 méi (plum, then the surname) is one line.
  const seen = new Set();
  for (const e of all) { const k = `${e.h}|${e.p.toLowerCase()}`; assert.ok(!seen.has(k), k); seen.add(k); }
  assert.match(get('梅')[0].m, /^plum.*marga Mei/);
  // Places in Indonesia: the city by its name, the meaning about Indonesia first.
  const top = (q) => searchWords([], q, 3, all).map((w) => w.h);
  assert.equal(top('surabaya')[0], '泗水');
  assert.match(get('泗水')[0].m, /^Surabaya/);
  assert.equal(top('semarang')[0], '三宝垄');
  assert.equal(top('medan')[0], '棉兰');
  assert.equal(top('bali')[0], '巴厘岛');
  assert.equal(top('nusantara')[0], '努山塔拉');
  const rank = (h) => all.findIndex((e) => e.h === h);
  assert.ok(rank('是') < rank('躺平') && rank('躺平') > 0);
  const hits = searchWords([], 'shi', 5, all).map((w) => w.h);
  assert.ok(hits.includes('是'), hits.join(' '));
});
