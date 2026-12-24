import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchWords, prepareSearch, idRoots, wordsWithChar, plainPy, levelOf } from '../web/lib/search.js';

const W = [
  { h: '学习', p: 'xuéxí', m: 'belajar', deck: 'hsk1-10' },
  { h: '学生', p: 'xuésheng', m: 'murid, pelajar', deck: 'hsk1-02' },
  { h: '学', p: 'xué', m: 'belajar, mempelajari', deck: 'hsk1-10' },
  { h: '图书馆', p: 'túshūguǎn', m: 'perpustakaan', deck: 'hsk3-07' },
  { h: '女儿', p: 'nǚ’ér', m: 'anak perempuan', deck: 'hsk1-02' },
  { h: '需要', p: 'xūyào', m: 'perlu, membutuhkan', deck: 'hsk2-01' },
];
const hs = (q) => searchWords(W, q).map((w) => w.h);

test('plainPy strips tones, spaces and apostrophes; ü becomes v', () => {
  assert.equal(plainPy('Nǚ’ér'), 'nver');
  assert.equal(plainPy('xue2 xi2'), 'xuexi');
});

test('search by hanzi: exact first, then words containing it', () => {
  assert.deepEqual(hs('学'), ['学', '学习', '学生']);
});

test('search by pinyin without tones, with tone numbers, and with tone marks', () => {
  assert.equal(hs('xuexi')[0], '学习');
  assert.deepEqual(hs('xue2xi2'), ['学习']);
  assert.deepEqual(hs('xué'), ['学', '学习', '学生']);
  assert.deepEqual(hs('xu4'), []);
  assert.deepEqual(hs('nver'), ['女儿']);
});

test('search by Indonesian meaning: whole meaning before a word inside it', () => {
  assert.deepEqual(hs('belajar'), ['学习', '学', '学生'], 'pelajar shares the root ajar, after the exact matches');
  assert.deepEqual(hs('perpus'), ['图书馆']);
  assert.deepEqual(hs('perempuan'), ['女儿']);
  assert.deepEqual(hs('  '), []);
});

test('wordsWithChar lists other words with the hanzi, easy levels first', () => {
  assert.deepEqual(wordsWithChar(W, '学', '学习').map((w) => w.h), ['学', '学生']);
  assert.equal(levelOf('hsk3-07'), 'HSK 3');
  assert.equal(levelOf('abc'), '');
});

test('one row per word and reading: HSK first, then topic sets, then own sets', () => {
  const words = [
    { h: '中国', p: 'Zhōngguó', m: 'Tiongkok (kartu saya)', deck: 'abc123', own: true },
    { h: '冷却', p: 'lěngquè', m: 'mendinginkan', deck: 'mesin-04' },
    { h: '冷却', p: 'lěngquè', m: 'pendinginan', deck: 'lab-05' },
    { h: '中国', p: 'Zhōngguó', m: 'Tiongkok, China', deck: 'hsk1-01' },
    { h: '只', p: 'zhī', m: 'ekor', deck: 'hsk2-01' },
    { h: '只', p: 'zhǐ', m: 'hanya', deck: 'hsk1-05' },
  ];
  assert.deepEqual(searchWords(words, 'zhongguo').map((w) => w.deck), ['hsk1-01']);
  assert.deepEqual(searchWords(words, '冷却').map((w) => w.m), ['mendinginkan']);
  // Different tones are different words.
  assert.deepEqual(searchWords(words, '只').map((w) => w.m).sort(), ['ekor', 'hanya']);
});

test('a name the query spells out comes before a common word with that meaning', () => {
  const W = [{ h: '形势', p: 'xíngshì', m: 'situasi / medan', deck: 'hsk5-01' }];
  const X = [{ h: '棉兰', p: 'Miánlán', m: 'Medan, kota di Provinsi Sumatera Utara, Indonesia', ced: true, i: 0 },
    { h: '巴黎', p: 'Bālí', m: 'Paris, ibu kota Prancis', ced: true, i: 1 },
    { h: '巴厘', p: 'Bālí', m: 'Bali, provinsi di Indonesia', ced: true, i: 2 }];
  assert.deepEqual(searchWords(W, 'medan', 5, X).map((w) => w.h), ['棉兰', '形势']);
  assert.deepEqual(searchWords(W, 'bali', 5, X).map((w) => w.h), ['巴厘', '巴黎']);
});

test('Indonesian root words: menunggu, tunggu and penantian-style forms find each other', () => {
  const r = (w) => [...idRoots(w)];
  assert.ok(r('menunggu').includes('tunggu'));
  assert.ok(r('mengirim').includes('kirim'));
  assert.ok(r('memukul').includes('pukul'));
  assert.ok(r('menyapu').includes('sapu'));
  assert.ok(r('pertemuan').includes('temu'));
  assert.ok(r('mendengarkan').includes('dengar'));
  assert.ok(r('makanan').includes('makan'));
  assert.ok(r('belajar').includes('ajar') && r('pelajaran').includes('pelajar'));
  assert.ok(!r('merah').some((x) => x.length >= 4 && x !== 'merah'), 'merah is a root, not me- + rah');
  const W = [
    { h: '等', p: 'děng', m: 'menunggu', deck: 'hsk2-01' },
    { h: '等候', p: 'děnghòu', m: 'tunggu', deck: 'hsk5-01' },
    { h: '寄', p: 'jì', m: 'mengirim (surat, paket)', deck: 'hsk3-01' },
    { h: '红', p: 'hóng', m: 'merah', deck: 'hsk1-01' },
  ];
  const hs = (q) => searchWords(W, q).map((w) => w.h);
  // The same verb counts as the word typed, so the easier one comes first.
  assert.deepEqual(hs('tunggu'), ['等', '等候']);
  assert.deepEqual(hs('menunggu'), ['等', '等候']);
  assert.deepEqual(hs('kirim'), ['寄']);
  assert.deepEqual(hs('rah'), []);
});

test('hanzi and text indexes find exactly what a full scan finds', () => {
  const words = [
    { h: '学习', p: 'xuéxí', m: 'belajar', deck: 'hsk1-01' },
    { h: '谢谢', p: 'xièxie', m: 'terima kasih', deck: 'hsk1-01' },
  ];
  const extra = [
    { h: '学', p: 'xué', m: 'to study', i: 0 },
    { h: '学习', p: 'xué xí', m: 'to learn', i: 1 },
    { h: '大学', t: '大學', p: 'dà xué', m: 'university', i: 2 },
    { h: '谢', t: '謝', p: 'xiè', m: 'to thank', i: 3 },
    { h: '书', t: '書', p: 'shū', m: 'book', i: 4 },
  ];
  const before = ['学', '学习', '谢', '學', 'xue', 'book', 'thank', 'univ', 'xie', 'da xue', 'xué', 'learn', 'to', 'zzz'].map((q) => searchWords(words, q, 60, extra).map((w) => w.h));
  for (const _ of prepareSearch(words, extra)); // eslint-disable-line no-unused-vars
  const after = ['学', '学习', '谢', '學', 'xue', 'book', 'thank', 'univ', 'xie', 'da xue', 'xué', 'learn', 'to', 'zzz'].map((q) => searchWords(words, q, 60, extra).map((w) => w.h));
  assert.deepEqual(after, before);
  assert.deepEqual(after[0], ['学', '学习', '大学']);
  assert.deepEqual(after[2], ['谢', '谢谢'], 'a word with the hanzi twice is listed once');
  assert.deepEqual(after[3], ['大学'], 'traditional hanzi are indexed too');
});

test('searchWords: a meaning spelled out exactly by a rare dictionary word does not come before the HSK word', () => {
  const words = [{ h: '大', p: 'dà', m: 'besar, agung', deck: 'hsk1-04' }, { h: '我', p: 'wǒ', m: 'saya, aku', deck: 'hsk1-02' }];
  const extra = [{ h: '硕', p: 'shuò', m: 'besar', i: 0 }, { h: '哀家', p: 'āijiā', m: 'Saya (sebutan diri seorang janda)', i: 1 }, { h: '棉兰', p: 'Miánlán', m: 'Medan, kota di Indonesia', i: 2 }, { h: '地形', p: 'dìxíng', m: 'medan', i: 3 }];
  assert.deepEqual(searchWords(words, 'besar', 9, extra).map((w) => w.h), ['大', '硕']);
  assert.deepEqual(searchWords(words, 'saya', 9, extra).map((w) => w.h), ['我', '哀家']);
  assert.deepEqual(searchWords(words, 'medan', 9, extra).map((w) => w.h), ['棉兰', '地形'], 'a place still comes first');
});
