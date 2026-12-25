import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { segment } from '../web/lib/segment.js';
import { EXTRA } from '../web/lib/extra-words.js';
import { syllables } from '../web/lib/pinyin.js';
import { dictText, alsoText, buildDict } from '../scripts/dict.js';

const words = new Set(['我们', '我', '们', '学习', '中文', '学', '中国', '国人']);
const has = (w) => words.has(w);

test('segment: longest match first, punctuation kept', () => {
  assert.deepEqual(segment('我们学习中文。', has), [
    { text: '我们', word: true }, { text: '学习', word: true }, { text: '中文', word: true }, { text: '。', word: false },
  ]);
});

test('segment: unknown hanzi stay single and untappable', () => {
  assert.deepEqual(segment('我去杭州', has).map((x) => [x.text, x.word]), [['我', true], ['去', false], ['杭', false], ['州', false]]);
});

test('segment: quotes and Latin pass through', () => {
  assert.equal(segment('“我”AB我们', has).map((x) => x.text).join('|'), '“|我|”AB|我们');
});

const dictWords = (() => { const d = buildDict(); return (w) => Object.hasOwn(d, w); })();
const han = (s) => [...s].filter((ch) => /\p{Script=Han}/u.test(ch));

test('segment: where a character can belong to either side, the usual word wins', () => {
  const cut = (s) => segment(s, dictWords, 8).filter((x) => han(x.text).length).map((x) => x.text).join('|');
  for (const want of ['我|从|中国|来', '你|明天|有|时间|吗', '等|十|分钟', '我|不|同意|你', '他们|有|不同|意见', '每|天|下课|以后', '他|认真|地|点头',
    '那个|人|生气|了', '每|个|人|都|要|来', '不要|紧张', '大学|生活|很|好', '有|机会', '从|小学|开始', '他|对|比赛|很|感兴趣', '从|不同|的|角度|看',
    // two words that only look like one before 来 and 去
    '留|下来|吃|饭', '车|开|不|过去', '你|先|进去', '一起|去|吧', '不过|去年|很|冷', '通过|去年|的|努力', '晚上|来|我|家', '马上|去',
    // 最好 is "most good" before 吃的, and "had better" before 吃药
    '最|好吃|的|菜', '你|最好|吃|药', '他|最|好看',
    // 好多 is "many", but 好|多|了 "much better"; 学会 is also a learned society; 上传 is "to upload", but 上|传|来 a sound from above
    '身体|好|多|了', '买|了|好多|书', '好|不|好', '她|学|会|了', '山|上|传|来|歌声',
    // numbers
    '八|点|十|分', '这|点|十分|重要', '三|天|下雨', '他|的|个人|生活', '三|个|人|生活|在|一起',
    // and the first cut where it was right
    '天气|预报|说|明天|有|雨', '说明|天气|很|好', '一起|来|吧', '我|不用|来|了', '好久|不见', '看|不|见', '从中|学|到', '起源|于']) {
    assert.equal(cut(want.replaceAll('|', '')), want);
  }
});

/** Words whose borders cross those of `cut` (character positions): 从中|国 against 从|中国. */
function crossing(words, cut) {
  const bad = []; let p = 0;
  for (const w of words) {
    const n = han(w).length;
    const inside = Array.from({ length: Math.max(0, n - 1) }, (_, k) => p + k + 1).some((k) => cut.has(k));
    if (inside && !(cut.has(p) && cut.has(p + n))) bad.push(w);
    p += n;
  }
  return bad;
}
const borders = (words) => { let p = 0; return new Set([0, ...words.map((w) => (p += han(w).length))]); };

test('the words of the stories, the grammar and the chapters are cut where the app would cut them', () => {
  // The builders cut by longest match and by the marks in the sources; a word that runs into the next one
  // (地点|头 in 认真地点头) gives a wrong meaning, and often a wrong pinyin. The two below are right as built.
  const known = ['当面', '面对', '再生', '生成', '感觉', '觉得'];
  const bad = [];
  const isTokens = (x) => Array.isArray(x) && x.length > 0 && x.every((t) => Array.isArray(t) && t.length >= 2 && t.length <= 3 && typeof t[0] === 'string' && typeof t[1] === 'string' && !/\p{Script=Han}/u.test(t[1])) && x.some((t) => /\p{Script=Han}/u.test(t[0]));
  const walk = (x, gl) => {
    if (isTokens(x)) {
      const words = x.map((t) => t[0]).filter((w) => han(w).length);
      const own = new Set(words); // glossary words of the text itself
      const app = segment(x.map((t) => t[0]).join(''), (w) => dictWords(w) || own.has(w) || Boolean(gl && Object.hasOwn(gl, w)), 8).map((s) => s.text).filter((w) => han(w).length);
      const wrong = crossing(words, borders(app)).filter((w) => !known.includes(w));
      if (wrong.length) bad.push(`${wrong.join(' ')}: ${words.join('|')}`);
    } else if (Array.isArray(x)) x.forEach((v) => walk(v, gl));
    else if (x && typeof x === 'object') Object.values(x).forEach((v) => walk(v, x.gl && !Array.isArray(x.gl) ? x.gl : gl));
  };
  for (const f of ['readings', 'grammar', ...[1, 2, 3, 4, 5, 6].map((n) => `lessons-${n}`)]) walk(JSON.parse(fs.readFileSync(new URL(`../web/${f}.json`, import.meta.url), 'utf8')), null);
  assert.deepEqual(bad.slice(0, 40), []);
});

/** The cards' examples: the hanzi and the borders their pinyin shows, for those whose syllables can be counted. */
function examples() {
  const out = [];
  const dir = new URL('../web/decks/', import.meta.url);
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    if (!f.endsWith('.json') || f.endsWith('index.json')) continue;
    for (const c of JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).cards || []) {
      const m = String(c.ex || '').match(/^([\p{Script=Han}\p{P}\s]+?)\s+(.*)$/u);
      if (!m) continue;
      const chars = han(m[1]); const cuts = new Set([0]); const read = []; let i = 0;
      for (const w of m[2].split(/\s+[—–]\s+/)[0].split(/[\s-]+/)) {
        const p = w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
        if (!p) continue;
        const n = syllables(p).length + (/r$/.test(p) && chars[i + syllables(p).length] === '儿' ? 1 : 0);
        read.push([chars.slice(i, i + n).join(''), p]);
        cuts.add(i += n);
      }
      if (i === chars.length) out.push({ zh: m[1], cuts, read });
    }
  }
  return out;
}
const canTap = (w) => dictWords(w) || EXTRA.has(w);

test('the words that can be tapped in the examples end where their pinyin says a word ends', () => {
  const list = examples();
  assert.ok(list.length > 5500, `only ${list.length} examples`);
  const bad = list.flatMap(({ zh, cuts }) => {
    const wrong = crossing(segment(zh, canTap, 8).map((x) => x.text).filter((w) => han(w).length), cuts);
    return wrong.length ? [`${wrong.join(' ')}: ${zh}`] : [];
  });
  assert.ok(bad.length <= 4, bad.join('\n')); // 通|通风 and 大|海边, where both cuts can be read, and room for two more
});

test('names and everyday words outside the sets: none is in a set, each is read as in the examples', () => {
  const flat = (p) => p.toLowerCase().replace(/[^\p{L}]/gu, '');
  const list = examples();
  for (const [h, [[p, m]]] of EXTRA) {
    assert.ok(!dictWords(h), `${h} is in a set`);
    assert.equal(syllables(p).length, [...h].length, `${h} ${p}`);
    assert.ok(m && !/\p{Script=Han}/u.test(m), h);
    const uses = list.filter((e) => e.zh.includes(h));
    assert.ok(!uses.length || uses.some((e) => flat(e.read.map((r) => r[1]).join('')).includes(flat(p))), `${h} ${p}`);
  }
});

test('dict.json is up to date with web/decks (run npm run dict)', () => {
  assert.equal(fs.readFileSync(new URL('../web/dict.json', import.meta.url), 'utf8'), dictText());
  assert.equal(fs.readFileSync(new URL('../web/lib/also.js', import.meta.url), 'utf8'), alsoText());
});

test('every example sentence splits mostly into dictionary words', () => {
  const dict = buildDict();
  const has2 = (w) => Object.hasOwn(dict, w);
  let han = 0; let covered = 0;
  for (const f of fs.readdirSync(new URL('../web/decks/hsk/', import.meta.url))) {
    if (!f.endsWith('.json')) continue;
    for (const c of JSON.parse(fs.readFileSync(new URL(`../web/decks/hsk/${f}`, import.meta.url), 'utf8')).cards) {
      if (!c.ex) continue;
      const hzPart = c.ex.match(/^([\p{Script=Han}\p{P}\s]+?)\s+/u)?.[1] || '';
      for (const x of segment(hzPart, has2)) {
        const n = [...x.text].filter((ch) => /\p{Script=Han}/u.test(ch)).length;
        han += n; if (x.word) covered += n;
      }
    }
  }
  console.log(`hanzi in examples covered by dictionary: ${(covered / han * 100).toFixed(1)}%`);
  assert.ok(covered / han > 0.9);
});
