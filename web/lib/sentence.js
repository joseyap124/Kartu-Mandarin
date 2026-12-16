// Sentence drills (Susun kalimat, Dikte) built from the graded readings in readings.json, where
// every sentence is [中文, [[word, pinyin], ...], terjemahan]. Pure, tested in test/sentence.test.js.

import { pinyinMatches } from './pinyin.js';

const HAN = /\p{Script=Han}/u;
/** A token that is a word, not punctuation. */
export const isWord = (t) => HAN.test(t[0]);

/** Sentences of one HSK level (or of chapter `id`) that are a good length for a drill (3 to 12 words, 16 from HSK 3). */
export function sentencesOf(readings, lv, id = '') {
  const out = [];
  // One chapter has few sentences, so its longer ones are kept too.
  const max = id ? 24 : lv <= 2 ? 12 : 16;
  for (const p of readings) {
    if (id ? p.id !== id : p.lv !== lv) continue;
    p.ps.forEach((para) => para.forEach(([zh, words, tr], k) => {
      const n = words.filter(isWord).length;
      // A sentence cut from the middle of a longer quotation has an unpaired quote mark: skip it.
      const paired = (zh.match(/“/g) || []).length === (zh.match(/”/g) || []).length;
      words.forEach(([w, py], j) => { if (j && /^[A-ZĀÁǍÀĒÉĚÈŌÓǑÒ]/u.test(py) && !words[j - 1][0].endsWith('“') && !/[节的]$/u.test(w)) NAMES.add(w); });
      if (n >= 3 && n <= max && paired) out.push({ id: `${p.id}:${out.length}:${k}`, zh, words, tr });
    }));
  }
  return out;
}

// Readings are split on the HSK word list, so a word outside it comes apart (每天 → 每 天,
// 村子 → 村 子). Ordering 每 and 天 is a puzzle about pieces of a word, not about sentence order,
// so the drill tiles join such pieces back together. Joining never changes the text, and order is
// checked as text, so a joined tile cannot turn a right answer wrong.
const NUM = /^[零一二三四五六七八九十百千万两]+$/u;
/** Measure words and units that go with a number or 每/这/那/几 in front (每天, 那天, 三次). */
const CL = new Set('个 天 年 次 种 家 句 口 块 本 张 件 只 条 位 点 岁 遍 号 月 周 层 份 双 杯 碗 辆 封 场 首 节 篇 把 片 群 间 斤 公斤 米 元 分钟 小时 下 眼 部分 类 套 项 倍 行'.split(' '));
const DET = new Set('每 这 那 哪 几 半 整 好几 另'.split(' '));
/** Grammar particles: never joined to the word before them. */
const PARTICLE = new Set('的 地 得 了 着 过 吗 呢 吧 啊 呀 嘛 啦 哦 嗯'.split(' '));
/** Words outside the HSK list that readings split, checked one by one against CC-CEDICT. */
const JOINED = new Set(`回家 吃饭 聊天 唱歌 吃药 下雪 看书 回国 喝茶 上楼 下楼 爬山 开门 关门 洗碗 有空 钱包 坐下 笑声 做菜 咖啡店
  北京人 中国人 外国人 西方人 年轻人 小孩子 老奶奶 明天见 上车 下车 坐车 写字 存钱 打字 骑车 洗手 出汗 扫地 开灯 问路 吸烟 脱鞋
  过生日 生日快乐 新年快乐 好久不见 等一下 包饺子 交朋友 天气预报 世界地图 地铁站 电视节目 高速公路 工作人员 面条 鸡汤 日本
  旅游团 炒鸡蛋 中国菜 咖啡豆 放鞭炮 世界各地 由此可见 小声 大声 头疼 那时候 有时候 什么时候 看起来 站起来 停下来 接下来 怎么了
  想起 上个月 下个月 上个星期 下个星期 上次 下次 下周 上周`.split(/\s+/).filter(Boolean));

/** The word tokens of a sentence in drill tiles: [{ k, w, parts }], k the first token's index. */
export function chunksOf(words) {
  const out = [];
  const last = () => out[out.length - 1];
  const join = (k) => { const c = last(); c.w += words[k][0]; c.parts.push(words[k]); };
  words.forEach((t, k) => {
    if (!isWord(t)) { out.push(null); return; }
    const w = t[0];
    const c = k && last();
    const prev = c ? c.w : '';
    const prevTok = c ? c.parts[c.parts.length - 1][0] : '';
    const numHead = NUM.test(prev) || /^第[零一二三四五六七八九十百千万两]+$/u.test(prev);
    const glue = c && !PARTICLE.has(prevTok) && (
      (NUM.test(prev) && NUM.test(w)) // 二 十 → 二十
      || (prev === '第' && NUM.test(w)) // 第 一 → 第一
      || ((numHead || DET.has(prev)) && CL.has(w)) // 每 天, 三 次, 第二 天
      || (NUM.test(prev) && /^[一二三四五六七八九两]/u.test(w) && CL.has(w.slice(1))) // 十 一点 → 十一点
      || (NUM.test(prev) && w === '月') // 一 月 → 一月
      || (w === '半' && /^[零一二三四五六七八九十两]+点$/u.test(prev)) // 六点 半
      || (prev === '星期' && /^[一二三四五六日天]$/u.test(w)) // 星期 六
      || ((prev === '上' || prev === '下') && (w === '个' || w === '次' || w === '周'))
      || w === '们' || (w === '子' && t[1] === 'zi') // 孩子 们, 村 子, 一下 子
      || (w === '里' && !PRON.has(prevTok) && !DET.has(prevTok)) // 班 里, 家 里: 里 after a place word
      || (w.length === 1 && w === prevTok && !PARTICLE.has(w) && c.parts.length === 1) // 慢 慢
      || JOINED.has(prev + w));
    if (glue) join(k);
    else out.push({ k, w, parts: [t] });
  });
  const tiles = out.filter(Boolean);
  // A drill needs at least three tiles; keep the plain words for a sentence that would lose that.
  return tiles.length >= 3 ? tiles : words.map((t, k) => ({ k, w: t[0], parts: [t] })).filter((x, k) => isWord(words[k]));
}

/** The words of a sentence in a shuffled order that differs from the sentence whenever it can. */
export function tilesFor(words, rand = Math.random) {
  const list = chunksOf(words);
  const right = list.map((x) => x.w).join('');
  for (let tries = 0; tries < 8; tries++) {
    const b = [...list];
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    if (b.map((x) => x.w).join('') !== right || new Set(list.map((x) => x.w)).size < 2) return b;
  }
  return [...list].reverse();
}

// Other orders that are also right. Chinese word order is mostly fixed, but two moves are common and
// safe: a time phrase may stand before or after the subject (我每天六点起床 = 每天六点我起床), and
// people joined by 和 may swap (我和爸爸 = 爸爸和我). Anything else must match the reading.
const PRON = new Set('我 你 您 他 她 它 我们 你们 他们 她们 咱们 大家'.split(' '));
const KIN = new Set('爸爸 妈妈 哥哥 姐姐 弟弟 妹妹 爷爷 奶奶 姥姥 姥爷 丈夫 妻子 朋友 同学 同事 老师 儿子 女儿'.split(' '));
const TIME = new Set(`今天 明天 昨天 后天 前天 今年 明年 去年 现在 早上 上午 中午 下午 晚上 傍晚 夜里 每天 每年 每周 那天 这天
  当天 周末 最近 刚才 平时 那时候 有时候 下次 上次 下周 上周 第二天 第二年`.split(/\s+/).filter(Boolean));
const isTime = (w) => TIME.has(w)
  || /^[零一二三四五六七八九十两半]+点(半|钟)?$/u.test(w) || /^星期[一二三四五六日天]$/u.test(w)
  || /^[零一二三四五六七八九十]+[月号]$/u.test(w) || /^[上下]个(月|星期)$/u.test(w) || /^第.+天$/u.test(w);
/** Names in the readings: words written with a capital in pinyin away from the start of a sentence. */
const NAMES = new Set();
const isPerson = (w) => PRON.has(w) || KIN.has(w) || NAMES.has(w);
/** Words that keep a name inside a longer subject (刘教授, 大文公司的…): no move there. */
const TITLE = new Set('教授 老师 先生 女士 小姐 阿姨 叔叔 经理 总 医生 大夫 师傅 同学 家 公司 一家 们'.split(' '));
/** Does the predicate start at chunk i, so the subject before it is whole? */
const predAt = (c, i) => i < c.length && !isPerson(c[i]) && !['的', '和', '跟着', '到', '至'].includes(c[i]) && !TITLE.has(c[i])
  && c[i + 1] !== '的' && c[i + 2] !== '的';

/** Every right answer for a sentence, as text: the reading's own order first. */
export function answersOf(words) {
  const c = chunksOf(words).map((t) => t.w);
  const own = c.join('');
  const out = new Set([own]);
  // The subject at the front: one person, or people joined by 和 (我和爸爸).
  let n = 0;
  if (isPerson(c[0])) { n = 1; while (c[n] === '和' && isPerson(c[n + 1])) n += 2; }
  const subj = c.slice(0, n);
  const subjOrders = [subj];
  if (n === 3) subjOrders.push([subj[2], '和', subj[0]]);
  let t = n;
  while (t < c.length && isTime(c[t])) t++;
  const time = c.slice(n, t);
  const rest = c.slice(t);
  if (n && time.length && predAt(c, t)) {
    for (const so of subjOrders) { out.add([...so, ...time, ...rest].join('')); out.add([...time, ...so, ...rest].join('')); }
  } else if (n) {
    for (const so of subjOrders) out.add([...so, ...c.slice(n)].join(''));
  } else {
    // A time phrase first, then the subject: the subject may come first instead.
    let m = 0;
    while (m < c.length && isTime(c[m])) m++;
    let e = m;
    if (m && isPerson(c[e])) { e++; while (c[e] === '和' && isPerson(c[e + 1])) e += 2; }
    if (e > m && predAt(c, e)) {
      const sj = c.slice(m, e);
      const sos = e - m === 3 ? [sj, [sj[2], '和', sj[0]]] : [sj];
      for (const so of sos) { out.add([...c.slice(0, m), ...so, ...c.slice(e)].join('')); out.add([...so, ...c.slice(0, m), ...c.slice(e)].join('')); }
    }
  }
  return [...out];
}

/** Is the picked order right? Compared as text, so two identical words can swap places. */
export const orderOk = (picked, words) => answersOf(words).includes(picked.join(''));

/** The sentence's pinyin without punctuation, one word per space. */
export const sentencePinyin = (words) => words.filter(isWord).map((t) => t[1]).join(' ');

export const hanziOnly = (s) => [...String(s ?? '')].filter((ch) => HAN.test(ch)).join('');

/** Typed hanzi against the sentence: how many characters are right (longest common subsequence). */
export function dictationScore(typed, zh) {
  const a = [...hanziOnly(typed)];
  const b = [...hanziOnly(zh)];
  const row = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diag = 0;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = a[i - 1] === b[j - 1] ? diag + 1 : Math.max(row[j], row[j - 1]);
      diag = tmp;
    }
  }
  const right = row[b.length];
  return { ok: a.join('') === b.join(''), right, total: b.length };
}

/** Typed pinyin of a whole sentence; punctuation and capitals do not matter. */
export const pinyinSentenceOk = (typed, words, strictTones) =>
  pinyinMatches(String(typed ?? '').replace(/[,.!?;:，。！？；：、"“”'‘’()（）-]/g, ' ').toLowerCase(), sentencePinyin(words).toLowerCase(), { strictTones });

// Answering a drill aloud. A speech recognizer returns text, so the check is on characters, not on
// sound: a recognizer may write a word that sounds the same (他/她, 在/再), and that is not the
// learner's mistake, so two characters count as equal when they share a reading.
const DIG = '零一二三四五六七八九';
/** 0–9999 in Chinese numerals: 6 → 六, 12 → 十二, 105 → 一百零五. */
export function numberHan(n) {
  n = Number(n);
  if (!Number.isInteger(n) || n < 0 || n > 9999) return String(n);
  if (n < 10) return DIG[n];
  if (n < 20) return `十${n % 10 ? DIG[n % 10] : ''}`;
  const units = [[1000, '千'], [100, '百'], [10, '十']];
  let out = ''; let zero = false; let rest = n;
  for (const [u, name] of units) {
    const d = Math.floor(rest / u); rest %= u;
    if (d) { if (zero) out += '零'; out += DIG[d] + name; zero = false; } else if (out) zero = true;
  }
  if (rest) out += (zero ? '零' : '') + DIG[rest];
  return out;
}
/** What a recognizer wrote, as bare hanzi: digits to numerals, punctuation and spaces out. */
export const heardHan = (text) => hanziOnly(String(text ?? '').replace(/\d+/g, (d) => numberHan(d)));

/**
 * The right answer that the heard text matches, or ''. `readings(ch)` gives a character's
 * readings (toned pinyin, lowercase); characters equal when they are the same or share one.
 */
export function spokenMatch(heard, words, readings = () => []) {
  const h = [...heardHan(heard)];
  const same = (a, b) => a === b || (a === '二' && b === '两') || (a === '两' && b === '二')
    || readings(a).some((r) => readings(b).includes(r));
  for (const ans of answersOf(words)) {
    const a = [...hanziOnly(ans)];
    if (a.length === h.length && a.every((ch, k) => same(ch, h[k]))) return ans;
  }
  return '';
}
