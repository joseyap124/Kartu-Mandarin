import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { numToMark, syllables, toneOf, pinyinMatches, tonePieces } from '../web/lib/pinyin.js';
import { schedule, nextInterval, reviewQueue, intervalLabel, isMastered } from '../web/lib/srs.js';
import { meaningMatches, normalize } from '../web/lib/answer.js';
import { parseImport, exportText, readBackup, starterDecks, makeCard } from '../web/lib/decks.js';

test('tone numbers become tone marks on the right vowel', () => {
  assert.equal(numToMark('ni3 hao3'), 'nǐ hǎo');
  assert.equal(numToMark('xie4xie5'), 'xièxie');
  assert.equal(numToMark('Zhong1guo2'), 'Zhōngguó');
  assert.equal(numToMark('dou1'), 'dōu'); // ou: mark on o
  assert.equal(numToMark('gui4'), 'guì'); // iu/ui: last vowel
  assert.equal(numToMark('liu4'), 'liù');
  assert.equal(numToMark('lv4'), 'lǜ');
  assert.equal(numToMark('nu:3'), 'nǚ');
  assert.equal(numToMark('lüe4'), 'lüè');
  assert.equal(numToMark('er4'), 'èr');
  assert.equal(numToMark('nǐ hǎo'), 'nǐ hǎo'); // already marked
});

test('pinyin splits into syllables without spaces', () => {
  const s = (t) => syllables(t).map((x) => x.text);
  assert.deepEqual(s('Zhōngguó'), ['Zhōng', 'guó']);
  assert.deepEqual(s('péngyou'), ['péng', 'you']);
  assert.deepEqual(s('Hànyǔ'), ['Hàn', 'yǔ']);
  assert.deepEqual(s('jīntiān'), ['jīn', 'tiān']);
  assert.deepEqual(s('duìbuqǐ'), ['duì', 'bu', 'qǐ']);
  assert.deepEqual(s('xuésheng'), ['xué', 'sheng']);
  assert.deepEqual(s('èr'), ['èr']);
  assert.deepEqual(s('nǚ\'ér'), ['nǚ', 'ér']);
});

test('tones are read from marks, digits, or neutral', () => {
  assert.deepEqual(['mā', 'má', 'mǎ', 'mà', 'ma', 'ma3', 'ma0'].map(toneOf), [1, 2, 3, 4, 5, 3, 5]);
});

test('typed pinyin is compared syllable by syllable', () => {
  assert.ok(pinyinMatches('ni3 hao3', 'nǐ hǎo'));
  assert.ok(pinyinMatches('ni3hao3', 'nǐ hǎo'));
  assert.ok(pinyinMatches('nǐhǎo', 'nǐ hǎo'));
  assert.ok(pinyinMatches('xie4xie', 'xièxie'));
  assert.ok(pinyinMatches('xie4xie5', 'xièxie'));
  assert.ok(!pinyinMatches('ni2 hao3', 'nǐ hǎo'));
  assert.ok(!pinyinMatches('ni hao', 'nǐ hǎo'));
  assert.ok(pinyinMatches('ni hao', 'nǐ hǎo', { strictTones: false }));
  assert.ok(!pinyinMatches('ni', 'nǐ hǎo', { strictTones: false }));
  assert.ok(pinyinMatches('lv4', 'lǜ'));
  // 不 and 一 change tone in context; both spellings count.
  assert.ok(pinyinMatches('bu4 ke4qi', 'bú kèqi'));
  assert.ok(!pinyinMatches('bu3 ke4qi', 'bú kèqi'));
});

test('hanzi are coloured by tone only when syllables and characters line up', () => {
  assert.deepEqual(tonePieces('你好', 'hanzi', 'nǐ hǎo').map((p) => p.tone), [3, 3]);
  assert.deepEqual(tonePieces('不客气', 'hanzi', 'bú kèqi').map((p) => p.tone), [2, 4, 5]);
  assert.deepEqual(tonePieces('你好', 'hanzi', 'nǐ'), [{ text: '你好', tone: 0 }]);
  assert.equal(tonePieces('nǐ hǎo', 'pinyin').map((p) => p.text).join(''), 'nǐ hǎo');
});

test('spaced repetition grows intervals and resets on again', () => {
  const now = new Date(2026, 11, 11, 10).getTime();
  let c = makeCard({ h: '你', p: 'nǐ', m: 'kamu' });
  assert.equal(nextInterval(c, 2), 1);
  assert.equal(nextInterval(c, 3), 4);
  c = { ...c, ...schedule(c, 2, now) };
  assert.equal(c.ivl, 1);
  assert.equal(c.due, new Date(2026, 11, 12).getTime());
  c = { ...c, ...schedule(c, 2, now) };
  assert.ok(c.ivl >= 2);
  const before = c.ease;
  c = { ...c, ...schedule(c, 0, now) };
  assert.equal(c.ivl, 0);
  assert.equal(c.lapses, 1);
  assert.ok(c.ease < before && c.ease >= 1.3);
  assert.equal(c.due, now + 60000);
  assert.equal(intervalLabel(0), '1 mnt');
  assert.equal(intervalLabel(4), '4 hr');
  assert.equal(intervalLabel(60), '2 bln');
});

test('review queue puts due cards first and limits new ones', () => {
  const now = Date.now();
  const due = { ...makeCard({ h: 'a' }), reps: 2, ivl: 3, due: now - 1000 };
  const later = { ...makeCard({ h: 'b' }), reps: 2, ivl: 3, due: now + 86400000 };
  const fresh = Array.from({ length: 30 }, (_, i) => makeCard({ h: String(i) }));
  const q = reviewQueue([later, ...fresh, due], { now, newLimit: 5 });
  assert.equal(q[0], due);
  assert.equal(q.length, 6);
  assert.ok(!q.includes(later));
  assert.ok(isMastered({ lv: 2 }) && isMastered({ lv: 0, ivl: 21 }) && !isMastered({ lv: 1, ivl: 3 }));
});

test('typed meanings forgive case, notes, one typo and accept any listed meaning', () => {
  assert.ok(meaningMatches('Halo', 'halo'));
  assert.ok(meaningMatches('aku', 'saya, aku'));
  assert.ok(meaningMatches('dia', 'dia (laki-laki)'));
  assert.ok(meaningMatches('terima kasi', 'terima kasih'));
  assert.ok(!meaningMatches('teh', 'air'));
  assert.ok(!meaningMatches('', 'air'));
  assert.equal(normalize('  Sama-Sama! '), 'sama-sama');
});

test('pasted lists import with tabs or bars and export back', () => {
  const { cards, skipped } = parseImport('你好\tni3 hao3\thalo\n谢谢 | xie4xie | terima kasih | contoh\n猫\tkucing\nrusak\n');
  assert.equal(cards.length, 3);
  assert.equal(cards[0].p, 'nǐ hǎo');
  assert.equal(cards[1].ex, 'contoh');
  assert.equal(cards[2].m, 'kucing');
  assert.equal(cards[2].p, '');
  assert.deepEqual(skipped, ['rusak']);
  assert.equal(exportText({ cards: cards.slice(0, 1) }), '你好\tnǐ hǎo\thalo');
});

test('backups are checked before they replace anything', () => {
  assert.throws(() => readBackup('nope'), /JSON/);
  assert.throws(() => readBackup('{"x":1}'), /set/);
  const decks = readBackup(JSON.stringify({ decks: [{ id: 'd1', title: 'A', cards: [{ h: '我', p: 'wǒ', m: 'saya' }, { p: 'x' }] }] }));
  assert.equal(decks[0].cards.length, 1);
  assert.equal(decks[0].cards[0].ease, 2.5);
});

test('starter decks have pinyin whose syllables match the characters', () => {
  for (const deck of starterDecks()) {
    for (const c of deck.cards) {
      const pieces = tonePieces(c.h, 'hanzi', c.p);
      assert.ok(pieces.length > 1 || [...c.h].length === 1, `${c.h} ${c.p}`);
      assert.ok(pieces.every((p) => p.tone), `${c.h} ${c.p}`);
    }
  }
});

test('Chengyu sets: 100 different four-hanzi idioms, pinyin lined up, each in its sentence', () => {
  const dir = new URL('../web/decks/chengyu/', import.meta.url);
  const all = readdirSync(dir).flatMap((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).cards);
  assert.equal(all.length, 100);
  assert.equal(new Set(all.map((c) => c.h)).size, 100);
  for (const c of all) {
    const pieces = tonePieces(c.h, 'hanzi', c.p);
    assert.equal(pieces.length, 4, `${c.h} ${c.p}`);
    assert.ok(pieces.every((p) => p.tone), `${c.h} ${c.p}`);
    assert.ok(c.ex.startsWith(c.ex.split(' ')[0]) && c.ex.split(' ')[0].includes(c.h), `${c.h}: contoh memuat chengyu`);
    assert.match(c.m, /\S/);
  }
});
