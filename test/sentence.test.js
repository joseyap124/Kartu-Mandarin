import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sentencesOf, tilesFor, chunksOf, tileCount, answersOf, knowNames, numberHan, heardWords, spokenMatch, orderOk, sentencePinyin, dictationScore, pinyinSentenceOk } from '../web/lib/sentence.js';

const READ = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url)));
const words = [['我', 'Wǒ'], ['叫', 'jiào'], ['小明', 'Xiǎo Míng'], ['，', ','], ['我', 'wǒ'], ['是', 'shì'], ['中学生', 'zhōngxuéshēng'], ['。', '.']];

test('every level has enough sentences for a round', () => {
  for (let lv = 1; lv <= 6; lv++) assert.ok(sentencesOf(READ, lv).length >= 15, `HSK ${lv}`);
});

test('tiles leave out punctuation and are shuffled', () => {
  const t = tilesFor(words, () => 0.1);
  assert.equal(t.length, 6);
  assert.notEqual(t.map((x) => x.w).join(''), '我叫小明我是中学生');
  assert.deepEqual(t.map((x) => x.w).sort(), ['中学生', '小明', '我', '我', '是', '叫'].sort());
});

test('order is checked as text, so equal words may swap', () => {
  assert.ok(orderOk(['我', '叫', '小明', '我', '是', '中学生'], words));
  assert.ok(!orderOk(['叫', '我', '小明', '我', '是', '中学生'], words));
});

test('pinyin dictation ignores punctuation and capitals, checks tones when asked', () => {
  assert.equal(sentencePinyin(words), 'Wǒ jiào Xiǎo Míng wǒ shì zhōngxuéshēng');
  assert.ok(pinyinSentenceOk('wo3 jiao4 xiao3ming2, wo3 shi4 zhong1xue2sheng1.', words, true));
  assert.ok(pinyinSentenceOk('wo jiao xiao ming wo shi zhong xue sheng', words, false));
  assert.ok(!pinyinSentenceOk('wo jiao xiao ming wo shi zhong xue sheng', words, true));
  assert.ok(!pinyinSentenceOk('wo3 jiao4 xiao3ming2', words, false));
});

test('hanzi dictation counts the characters in the right order', () => {
  assert.deepEqual(dictationScore('我叫小明，我是中学生。', '我叫小明，我是中学生。'), { ok: true, right: 9, total: 9 });
  assert.deepEqual(dictationScore('我叫小名我是学生', '我叫小明，我是中学生。'), { ok: false, right: 7, total: 9 });
  assert.equal(dictationScore('', '我是').right, 0);
});

const W = (s) => s.split(' ').map((w) => [w, w === '子' ? 'zi' : 'x']);

test('tiles join pieces of one word that the readings split', () => {
  const tiles = (s) => chunksOf(W(s)).map((t) => t.w);
  assert.deepEqual(tiles('她 每 天 照顾 老人'), ['她', '每天', '照顾', '老人']);
  assert.deepEqual(tiles('第 二 天 我 六 点 半 起床'), ['第二天', '我', '六点半', '起床']);
  assert.deepEqual(tiles('已经 十 一点 了 孩子 们 回 家'), ['已经', '十一点', '了', '孩子们', '回家']);
  assert.deepEqual(tiles('今天 班 里 来 了 新 同学'), ['今天', '班里', '来', '了', '新', '同学']);
  assert.deepEqual(tiles('村 子 很 小 他 慢 慢 走'), ['村子', '很', '小', '他', '慢慢', '走']);
  assert.deepEqual(tiles('我 看 了 了 解'), ['我', '看', '了', '了', '解'], 'particles are never joined');
  assert.deepEqual(tiles('每 天'), ['每', '天'], 'a sentence keeps at least three tiles');
  const t = chunksOf(W('他 每 天 跑步'))[1];
  assert.deepEqual(t.parts.map((p) => p[0]), ['每', '天']);
});

test('the common other orders are right too, and nothing else', () => {
  const words = W('我 每 天 早上 六 点 起床');
  assert.ok(orderOk(['我', '每天', '早上', '六点', '起床'], words));
  assert.ok(orderOk(['每天', '早上', '六点', '我', '起床'], words), 'time phrase before the subject');
  assert.ok(orderOk(['每天', '我', '早上', '六点', '起床'], words), 'the subject between two time phrases');
  assert.ok(!orderOk(['六点', '我', '每天', '早上', '起床'], words), 'the larger time comes first');
  assert.ok(!orderOk(['我', '起床', '每天', '早上', '六点'], words));
  const two = W('星期五 晚上 我 和 爸爸 去 饭店');
  for (const a of ['我和爸爸星期五晚上去饭店', '爸爸和我星期五晚上去饭店', '星期五晚上爸爸和我去饭店']) assert.ok(answersOf(two).includes(a), a);
  assert.equal(answersOf(W('我 星期一 到 星期五 上课')).length, 1, 'a range of days is not a time phrase to move');
  assert.equal(answersOf(W('下午 姥姥 姥爷 一起 来')).length, 1, 'no move inside a longer subject');
  assert.equal(answersOf(W('我 今天 的 作业 很 多')).length, 1, 'a time word before 的 describes a noun');
});

test('numbers a recognizer writes in digits become numerals', () => {
  assert.deepEqual([0, 6, 10, 12, 20, 42, 100, 105, 110, 2026].map(numberHan), ['零', '六', '十', '十二', '二十', '四十二', '一百', '一百零五', '一百一十', '二千零二十六']);
});

test('a spoken answer matches any right order, homophones and digits included', () => {
  const words = W('我 每 天 早上 六 点 起床');
  const py = { 我: ['wǒ'], 窝: ['wō'], 在: ['zài'], 再: ['zài'] };
  const readings = (ch) => py[ch] || [];
  assert.equal(spokenMatch('我每天早上6点起床。', words, readings), '我每天早上六点起床');
  assert.equal(spokenMatch('每天早上6点，我起床', words, readings), '每天早上六点我起床');
  assert.equal(spokenMatch('我每天早上七点起床', words, readings), '');
  assert.equal(spokenMatch('窝每天早上六点起床', words, readings), '', 'a different tone is a different reading');
  assert.equal(spokenMatch('我再家', W('我 在 家'), readings), '我在家', 'same reading, other character');
});

test('a family name and a title are one tile before any story made the name known', () => {
  const tiles = (s) => chunksOf(s.split(' ').map((w) => [w, ''])).map((t) => t.w).join('|');
  assert.equal(tiles('下面 请 李 老师 发言'), '下面|请|李老师|发言');
  assert.equal(tiles('我 想 向 老师 请假'), '我|想|向|老师|请假');
  assert.equal(tiles('墙上 有 一 张 老师 的 照片'), '墙上|有|一张|老师|的|照片');
});

test('A不A, 看一看, 后边 and a surname with its title are one tile', () => {
  const tiles = (s) => chunksOf(W(s)).map((c) => c.w).join('|');
  knowNames(['王', '安妮']);
  assert.equal(tiles('是 不 是 太 大 了'), '是不是|太|大|了');
  assert.equal(tiles('你 要 不要 喝 茶'), '你|要不要|喝茶');
  assert.equal(tiles('你 来 看 一 看 吧'), '你|来|看一看|吧');
  assert.equal(tiles('他 一 个 一 个 地 写'), '他|一个|一个|地|写');
  assert.equal(tiles('书店 在 商店 后 边'), '书店|在|商店|后边');
  assert.equal(tiles('晚上 王 先生 不 做饭'), '晚上|王先生|不|做饭');
  assert.equal(tileCount(W('王 先生 做饭')), 2);
});

test('the subject may stand anywhere among the time phrases', () => {
  knowNames(['王', '安妮']);
  assert.deepEqual(answersOf(W('星期天 安妮 七点 起床')).sort(), ['安妮星期天七点起床', '星期天七点安妮起床', '星期天安妮七点起床'].sort());
  assert.ok(answersOf(W('晚上 王 先生 做饭')).includes('王先生晚上做饭'));
  assert.ok(answersOf(W('我 和 爸爸 去 医院')).includes('爸爸和我去医院'));
  assert.deepEqual(answersOf(W('我 和 爸爸 的 朋友 去 医院')), ['我和爸爸的朋友去医院']);
  // Whoever is called may stand at either end; the time phrase moves inside the rest, never between them.
  const C = (x) => x.split(' ').map((w) => [w, /[，。！？]/.test(w) ? w : 'x']);
  assert.deepEqual(answersOf(C('王 老师 ， 您 好 ！')), ['王老师您好', '您好王老师']);
  assert.deepEqual(answersOf(C('你们 好 ， 同学 们 ！')), ['你们好同学们', '同学们你们好']);
  assert.deepEqual(answersOf(C('安妮 ， 今天 你 去 吗 ？')).sort(), ['安妮今天你去吗', '安妮你今天去吗', '今天你去吗安妮', '你今天去吗安妮'].sort());
  assert.deepEqual(answersOf(C('他 是 老师 ， 很 忙 。')), ['他是老师很忙'], 'nobody is called');
  assert.deepEqual(answersOf(C('你 ， 去 吧 ！')), ['你去吧'], 'a pronoun is no name');
  assert.deepEqual(answersOf(C('今天 我们 班 踢 足球 了 ！')), ['今天我们班踢足球了'], '我们班 stays together');
});

test('which words a recognizer heard', () => {
  const s = [['你', 'nǐ'], ['生病', 'shēngbìng'], ['了', 'le'], ['，', ','], ['我们', 'wǒmen'], ['去', 'qù'], ['医院', 'yīyuàn'], ['吧', 'ba'], ['。', '.']];
  const read = (ch) => ({ 他: ['tā'], 她: ['tā'], 八: ['bā'], 吧: ['ba'] }[ch] || []);
  assert.ok(heardWords('你生病了我们去医院吧', s, read).every(Boolean));
  assert.deepEqual(heardWords('你病了我去医院', s, read), [true, false, true, true, false, true, true, false, true]);
  assert.deepEqual(heardWords('', [['她', 'tā'], ['好', 'hǎo']], read), [false, false]);
  assert.deepEqual(heardWords('他好', [['她', 'tā'], ['好', 'hǎo']], read), [true, true]);
  assert.deepEqual(heardWords('你去去', [['去', 'qù'], ['吧', 'ba']], read), [true, false]);
});
