import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { meaningMatches, meaningWords, meanings, splitMeaning, partsOf, normalize, alike, cardChoices, apart } from '../web/lib/answer.js';
import { parseCedict } from '../web/lib/cedict.js';
import { deckFromFile } from '../web/lib/sync.js';
import { buildExam } from '../web/lib/exam.js';
import { buildMock } from '../web/lib/mock.js';
import { buildLevelQuiz, shortMeaning } from '../web/lib/placement.js';

const web = new URL('../web/', import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(f, web), 'utf8'));
const decks = json('decks/index.json').decks.map((e) => deckFromFile(json(`decks/${e.file}`)));
const words = Object.entries(json('dict.json')).flatMap(([h, l]) => l.map(([p, m, deck]) => ({ h, p, m, deck })));
/** A repeatable random number source, so a failure can be looked at again. */
const seeded = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

test('typed meanings: a slip is forgiven, another word is not', () => {
  const all = meaningWords(words);
  const known = (w) => all.has(w);
  for (const [typed, answer] of [['terima kasi', 'terima kasih'], ['kuching', 'kucing'], ['makann malam', 'makan malam'], ['terimakasih', 'terima kasih']]) assert.ok(meaningMatches(typed, answer, known), `${typed} for ${answer}`);
  // Each of these is one letter away from the answer, and a word with its own meaning.
  for (const [typed, answer] of [['benar', 'besar'], ['malam', 'malas'], ['makan malas', 'makan malam'], ['pasar', 'kasar'], ['belajar', 'pelajar']]) {
    assert.ok(known(typed.split(' ').pop()), `${typed} is in the word list`);
    assert.ok(!meaningMatches(typed, answer, known), `${typed} for ${answer}`);
  }
});

test('typed meanings: separators inside a note do not split it; a meaning that is only a note counts', () => {
  assert.deepEqual(meanings('sepenuh perhatian, sangat fokus (harfiah: memusatkan hati, mencurahkan tekad)'), ['sepenuh perhatian', 'sangat fokus']);
  assert.ok(meaningMatches('sangat fokus', 'sepenuh perhatian, sangat fokus (harfiah: memusatkan hati, mencurahkan tekad)'));
  assert.ok(!meaningMatches('mencurahkan tekad', 'sepenuh perhatian, sangat fokus (harfiah: memusatkan hati, mencurahkan tekad)'));
  for (const t of ['sudah', 'telah', 'partikel']) assert.ok(meaningMatches(t, '(partikel: sudah, telah)'), t);
  assert.ok(!meaningMatches('sudah', ''));
  assert.deepEqual(splitMeaning('memperhatikan, mengikuti (berita, akun); peduli'), ['memperhatikan', 'mengikuti (berita, akun)', 'peduli']);
  for (const w of words) { const m = shortMeaning(w.m); assert.equal(m.split('(').length, m.split(')').length, `${w.h}: ${m}`); }
});

test('alike: the same hanzi, a shared meaning or two forms of one word; notes tell two words apart', () => {
  const w = (h, m) => ({ h, m });
  assert.ok(alike(w('看', 'melihat, menonton'), w('见', 'bertemu, melihat')));
  assert.ok(alike(w('等', 'menunggu'), w('候', 'tunggu')));
  assert.ok(alike(w('只', 'hanya'), w('只', 'ekor')));
  assert.ok(alike(w('见', 'melihat (bertemu)'), w('看', 'melihat')));
  assert.ok(!alike(w('他', 'dia (laki-laki)'), w('她', 'dia (perempuan)')));
  assert.ok(!alike(w('猫', 'kucing'), w('狗', 'anjing')));
  assert.ok(!alike(w('猫', ''), w('狗', '')));
  assert.ok(!alike(w('了', '(partikel: sudah, telah)'), w('吗', '(partikel tanya)')));
});

test('alike: words that change nothing do not make another meaning, words that do still make a fair choice', () => {
  const w = (h, m) => ({ h, m });
  for (const [a, b] of [['penyakit, sakit', 'jatuh sakit'], ['anak', 'anak-anak'], ['pagi, awal', 'pagi hari'], ['utara', 'daerah utara'], ['langit', 'di langit'],
    ['lama', 'lama sekali'], ['berubah', 'berubah menjadi'], ['bertanggung jawab', 'tanggung jawab'], ['rakyat', 'rakyat banyak'], ['menunda', 'menunda-nunda']]) {
    assert.ok(alike(w('A', a), w('B', b)), `${a} / ${b}`);
    assert.ok(alike(w('B', b), w('A', a)), `${b} / ${a}`);
  }
  for (const [a, b] of [['udara', 'suhu udara'], ['tahun', 'tahun depan'], ['harga', 'menurunkan harga'], ['menarik', 'tidak menarik'], ['baja', 'pelat baja'], ['tidur', 'bangun tidur'],
    ['kakak laki-laki', 'adik laki-laki'], ['karena', 'oleh karena itu'], ['naik (ke sana)', 'naik (ke sini)'], ['percaya', 'percaya diri']]) assert.ok(!alike(w('A', a), w('B', b)), `${a} / ${b}`);
  // Other words, the same thing: known from the dictionary (web/lib/also.js).
  for (const [a, b] of [['却', '然而'], ['妇女', '女子'], ['过分', '过度'], ['财产', '财物'], ['民众', '群众'], ['监督', '监测'], ['特意', '特地'], ['实行', '执行']]) {
    assert.ok(alike(words.find((x) => x.h === a), words.find((x) => x.h === b)), `${a} / ${b}`);
  }
});

test('choices: in every set of the library exactly one is right, and four are offered', () => {
  const rand = seeded(7);
  for (const d of decks) {
    for (const c of d.cards) {
      for (const f of ['m', 'h']) {
        const opts = cardChoices(c, d.cards, f, 4, rand);
        assert.equal(opts.length, 4, `${d.title}: ${c.h}`);
        assert.equal(opts.filter((o) => alike(o, c)).length, 1, `${d.title}: ${c.h} ${c.m} / ${opts.map((o) => o.m)}`);
        assert.equal(new Set(opts.map((o) => o[f])).size, 4);
      }
    }
    const six = apart(d.cards, 6, rand);
    assert.ok(six.length === 6 || (d.cards.length < 10 && six.length >= 4), `${d.title}: ${six.length} of ${d.cards.length}`);
    assert.ok(six.every((a, i) => six.every((b, j) => i === j || !alike(a, b))), d.title);
  }
  // A set in which all words mean the same offers no choice at all.
  const same = [{ id: '1', h: '看', m: 'melihat' }, { id: '2', h: '见', m: 'melihat' }];
  assert.equal(cardChoices(same[0], same, 'm').length, 1);
  assert.equal(apart(same, 6).length, 1);
  // Two others that mean the same are both used only when the set has nothing else.
  const few = [...same, { id: '3', h: '猫', m: 'kucing' }];
  assert.equal(cardChoices(few[2], few, 'h').length, 3);
});

test('choices: a wrong option is never what the dictionary says the word means', () => {
  const inLibrary = new Set(decks.flatMap((d) => d.cards.map((c) => c.h)));
  const says = new Map();
  for (const e of parseCedict(readFileSync(new URL('kamus.txt', web), 'utf8'))) {
    if (inLibrary.has(e.h)) partsOf(e.m).forEach((x) => (says.get(e.h) || says.set(e.h, new Set()).get(e.h)).add(normalize(x)));
  }
  const parts = (c) => new Set(partsOf(c.m).map(normalize).filter(Boolean));
  const rand = seeded(11);
  const bad = [];
  for (const d of decks) for (const c of d.cards) {
    const own = parts(c);
    for (const o of cardChoices(c, d.cards, 'm', 4, rand)) {
      if (o === c) continue;
      // The same word with another note, turun (ke sana) and turun (ke sini), is a fair question.
      const hit = [...parts(o)].find((x) => !own.has(x) && says.get(c.h)?.has(x));
      if (hit) bad.push(`${d.title}: ${c.h} "${c.m}" / ${o.h} "${o.m}" (${hit})`);
    }
  }
  assert.deepEqual(bad, []);
});

test('choices: vocabulary quiz, mock exam and placement test never offer a second right meaning', () => {
  const readings = json('readings.json');
  for (let lv = 1; lv <= 6; lv++) {
    const rand = seeded(lv);
    for (let k = 0; k < 12; k++) {
      for (const q of buildExam(words, lv, rand)) assert.equal(q.opts.filter((o) => alike(o, q.w)).length, 1, `HSK ${lv}: ${q.w.h} ${q.w.m} / ${q.opts.map((o) => o.m)}`);
      for (const q of buildLevelQuiz(words, lv, 8, rand)) assert.equal(q.opts.filter((m) => alike({ h: '', m }, { h: q.h, m: words.find((w) => w.h === q.h && String(w.deck).startsWith(`hsk${lv}-`)).m })).length, 1, `${q.h} ${q.answer} / ${q.opts}`);
    }
    if (lv <= 2) {
      const mock = buildMock({ words, readings, lv, rand });
      for (const q of mock.qs.filter((x) => x.type === 'rvoc')) assert.equal(q.opts.filter((m) => alike({ h: '', m }, q.w)).length, 1);
    }
  }
});
