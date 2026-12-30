// Cari Kata from English: web/inggris.txt (scripts/inggris.js) and its lookup (web/lib/english.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { english, engKey, stems } from '../web/lib/english.js';
import { entryOf, isJust, prepareSearch, rarity, searchWords, tonedPy } from '../web/lib/search.js';
import { parseCedict } from '../web/lib/cedict.js';

const read = (p) => readFileSync(new URL(`../web/${p}`, import.meta.url), 'utf8');
const text = read('inggris.txt');
const words = JSON.parse(read('decks/index.json')).decks.flatMap((d) => JSON.parse(read(`decks/${d.file}`)).cards.map((c) => ({ ...c, deck: d.id })));
const all = parseCedict(read('kamus.txt'));
for (const _ of prepareSearch(words, all)); // eslint-disable-line no-unused-vars
const rank = (id) => rarity(entryOf(id, words, all));
const of = (q, opt) => english(text, q, { rank, ...opt });

test('web/inggris.txt: its licence, one line per word in order, every entry one the app has', () => {
  const [head, ...lines] = text.trimEnd().split('\n');
  assert.match(head, /^# .*CC-CEDICT.*CC BY-SA 4\.0/);
  assert.ok(lines.length > 90000);
  assert.ok(text.length < 3e6, 'it is downloaded on a phone');
  const known = new Set(); for (const w of [...words, ...all]) { known.add(w.h); for (const p of w.p.split('/')) known.add(`${w.h}|${tonedPy(p)}`); }
  const wrong = []; let before = '';
  for (const l of lines) {
    const [k, ids, more] = l.split('\t');
    if (more !== undefined || !ids || engKey(k) !== k || !(before < k)) wrong.push(l);
    for (const id of ids.split(' ')) { const [h, p] = id.split('|'); if (!known.has(p ? `${h}|${tonedPy(p)}` : h)) wrong.push(`${k}: ${id}`); }
    before = k;
  }
  assert.deepEqual(wrong, []);
});

test('stems: the word a form comes from', () => {
  for (const [w, x] of [['studies', 'study'], ['running', 'run'], ['baked', 'bake'], ['knives', 'knife'], ['boxes', 'box'], ['stopped', 'stop'], ['falling', 'fall'], ["teacher's", 'teacher'], ['heaviest', 'heavy']]) assert.ok(stems(w).includes(x), `${w}: ${stems(w)}`);
  assert.deepEqual(stems('glass'), []);
});

test('english: everyday, machine and laboratory words lead to their usual Mandarin word first', () => {
  const first = { library: '图书馆', hospital: '医院', eat: '吃', water: '水', phone: '电话', sun: '太阳', he: '他', she: '她', go: '去', beautiful: '漂亮', book: '书', car: '车', teacher: '老师', 'washing machine': '洗衣机', 'thank you': '谢谢', 'good morning': '早上好', 'how much is it': '多少钱', "I don't know": '我不知道', deadline: '截止日期', bearing: '轴承', 'vernier caliper': '游标卡尺', 'separatory funnel': '分液漏斗', centrifuge: '离心机' };
  assert.deepEqual(Object.fromEntries(Object.keys(first).map((q) => [q, of(q).ids[0]?.split('|')[0]])), first);
});

test('english: capitals, articles, "to", hyphens, plurals and past forms make no difference', () => {
  for (const [a, b] of [['Library', 'library'], ['the hospital', 'hospital'], ['to eat!', 'eat'], ['T-shirt', 't shirt'], ['x-ray', 'x ray']]) assert.deepEqual(of(a), of(b), a);
  for (const [a, h] of [['children', '孩子'], ['libraries', '图书馆'], ['went', '去'], ['ate', '吃'], ['tests', '考试'], ['friends', '朋友'], ['bearings', '轴承']]) assert.equal(of(a).ids[0], h, a);
});

test('english: British spellings, comparisons, -ly, -ness and -ing lead to the word meant', () => {
  for (const [uk, us] of [['favourite', 'favorite'], ['neighbour', 'neighbor'], ['metre', 'meter'], ['organise', 'organize'], ['grey', 'gray']]) assert.equal(of(uk).ids[0], of(us).ids[0], `${uk} = ${us}`);
  for (const [q, h] of [['neighbour', '邻居'], ['metre', '米'], ['taller', '更高'], ['oldest', '最老'], ['seriously', '严重'], ['kindness', '善良'], ['discussing', '讨论'], ['matched', '匹配']]) assert.equal(of(q, { exact: true }).ids[0], h, q);
});

test('english: a word half typed or with a slip is a guess, the most common word it can be; exact takes none', () => {
  for (const [q, w] of [['librar', 'library'], ['libary', 'library'], ['beautifull', 'beautiful'], ['hosp', 'hospital'], ['compu', 'computer'], ['adress', 'address'], ['tommorow', 'tomorrow']]) {
    const r = of(q); assert.equal(r.word, w); assert.equal(r.guess, true);
    assert.deepEqual(of(q, { exact: true }).ids, []);
  }
  assert.ok(!of('library').guess);
  for (const q of ['', ' ', 'x', 'qwertyzxcv', '图书馆']) assert.deepEqual(of(q).ids, [], q);
});

test('isJust: air, main and sun are Indonesian words or pinyin themselves, library and water are not', () => {
  const is = (q) => searchWords(words, q, 60, all).slice(0, 5).some((w) => isJust(w, q));
  assert.deepEqual(['air', 'main', 'sun', 'he', 'library', 'water', 'children'].map(is), [true, true, true, true, false, false, false]);
});

test('one letter: only words said so, and as quick as any word', () => {
  assert.equal(searchWords(words, 'a', 5, all)[0].h, '啊');
  assert.ok(searchWords(words, 'm', 60, all).every((w) => !w.ced || /^m/.test(w.p.normalize('NFD'))));
});

test('a proverb is found with and without its comma', () => {
  const l = all.filter((e) => /，/.test(e.h));
  assert.ok(l.length > 100);
  for (const e of l.filter((_, k) => k % 97 === 0)) assert.ok(searchWords(words, e.h.replace(/，/g, ''), 5, all).some((x) => x.h === e.h), e.h);
});
