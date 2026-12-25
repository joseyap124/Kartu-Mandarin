// Splits a Chinese sentence into words by forward longest match against a dictionary, with a second look
// where the last character of a word also starts one: 从中|国 or 从|中国, 有时|间 or 有|时间, 明天|下 or 明|天下.
// Runs of non-Han text (punctuation, digits, Latin) are kept as plain pieces.

// The characters that most often stand alone as a word in the app's stories, the most usual first. Of two
// cuts that take in the same characters, the better one leaves the more usual character alone: 从 rather than 国.
// 一 is left out: before a noun it needs a measure word, so 一起|来 and 一直|到 are not 一|起来 and 一|直到.
const ALONE = new Map([...('的了说个在是很她不有我都人里也他多你看着到上就天还来好要想这去给家十和得小那大每把两第年做几月次会地又二笑最吃'
  + '能用三跟问写过太下让从走新对听坐放老拿买事只回们越带五张比种钱出再慢才点找百住手山请开位讲快先完件它条少起前学站被送饭更像跑树块喝吗店四村'
  + '叫高打六却岁真书早长吧花包八帮等字画卖水声七久菜教当连进读发谁路车拍门句楼全累别九墙半怕哭您刚而雨信见忙停远王旧满懂刘本红聊猫段接头变成'
  + '睡难晚边穿抱搬千算坏疼试拉错呢热轻棵座周课玩分挂改唱往纸茶面份台河片忘国动遍修交换掉黑办为雪船万行哪脸场啊外药名白词考口歌杯倒封选留亮园'
  + '鱼记寄班跳向流响摸指爱离急篇干爬敢城底抓碗中冷笔火后批病飞风闻靠冲腿灯页排贴布骑床步陪')].map((c, i) => [c, i]));
const lone = (c) => ALONE.get(c) ?? 999;

// Where that rule goes wrong: the first word of these is one character shorter (看|病人), or stays as it is (从中|学到).
const CUT = new Set('看病人 片面包 手指了 当作家 不适用 上升起 线下个 要不要 要好好 请客人 你好好 说明天下 一下雨 一下午 一下班 一下课 一下车 就算了 多样本 全家人 双手套 日语文 甲方案 乙方案 再说一 通通风 播种子 正面临 好多了 好不好 学会了 上传来'.split(' '));
const KEEP = new Set('从中学 多少年 天空中 打造成 起源于 忍受不 承受不 排球队 篮球队 足球队 考试题 飞机票 家乡下 不用来 好好吃 上面试 老人才 别人才 男人才 女人才'.split(' '));
const COUNTS = '一二三四五六七八九十百千两几多每半';

/** @returns {{text: string, word: boolean}[]} word=true when the piece is in the dictionary. */
export function segment(text, has, maxLen = 6) {
  const chars = [...String(text)];
  const out = [];
  const isHan = (ch) => ch !== undefined && /\p{Script=Han}/u.test(ch);
  const at = (i, n) => chars.slice(i, i + n).join('');
  /** Length of the longest dictionary word that starts at i, or 1. */
  const longest = (i) => {
    let n = 1;
    while (n < maxLen && isHan(chars[i + n])) n++;
    while (n > 1 && !has(at(i, n))) n--;
    return n;
  };
  /** Whether the word of n characters at i should lose its last one to what follows. */
  const cutShort = (i, n) => {
    const w = at(i, n);
    const next = chars[i + n];
    if (COUNTS.includes(chars[i - 1]) && ['个人', '个别', '天上', '天下', '十分'].includes(w)) return true; // 三个|人, 每天|上班, 八十|分
    if (w === '十分' && chars[i - 1] === '点' && COUNTS.includes(chars[i - 2])) return true; // 八点|十|分
    if (w === '不见' && '看听'.includes(chars[i - 1])) return true; // 看不见: cannot see, not gone
    if (!isHan(next)) return false;
    if (w === '最好' && '吃看喝听玩用'.includes(next)) return !isHan(chars[i + 3]) || '的了'.includes(chars[i + 3]); // 最|好吃的, but 最好|吃药
    if (n > 2 && !has(at(i, n - 1))) return false;
    if (CUT.has(at(i, n + 1)) || CUT.has(at(i, n + 2))) return true;
    if (KEEP.has(at(i, n + 1))) return false;
    const other = longest(i + n - 1);
    if (other === 1) return false;
    const far = longest(i + n);
    if (far === 1 && '来去'.includes(next) && /[进出回过起下]$/.test(w) && w !== '一起') return true; // 留|下来, 开不|过去
    if (n - 1 + other !== n + far) return n - 1 + other > n + far;
    return (n === 2 ? lone(chars[i]) : -1) < (far === 1 ? lone(next) : -1);
  };
  let i = 0;
  while (i < chars.length) {
    let n = 1;
    if (isHan(chars[i])) {
      n = longest(i);
      if (n > 1 && cutShort(i, n)) n--;
    } else while (i + n < chars.length && !isHan(chars[i + n])) n++;
    const w = at(i, n);
    out.push({ text: w, word: isHan(chars[i]) && has(w) });
    i += n;
  }
  return out;
}
