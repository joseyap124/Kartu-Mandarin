// Checks every pinyin in the app against CC-CEDICT: card words, example sentences, and the
// graded readings, the grammar examples and the questions of the chapters (word by word, glossaries included). Prints
// what does not fit; exit code 1 if any.
//   node scripts/check-pinyin.js <cedict.json>          (cedict.json from the npm package cedict-json)
// A syllable fits a dictionary reading when the letters match and the tone matches, or one of
// them is neutral, or the hanzi is 不/一 (tone change). Sentences are split into the longest
// words CC-CEDICT knows; a word that fails is then tried hanzi by hanzi. Erhua (diǎnr) takes X儿.
// Known exceptions, checked by hand, are listed in ALLOW.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sylKeys } from '../web/lib/audio.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const cedPath = process.argv[2];
if (!cedPath) { console.error('Pemakaian: node scripts/check-pinyin.js <cedict.json>'); process.exit(2); }

// Checked by hand: "word|keys" → why it is right although CC-CEDICT disagrees. Each key names one
// reading, so any other reading of the same word is still reported.
export const ALLOW = {
  '联轴器|lian2 zhou2 qi4': '轴 is zhóu here (zhòu only in 压轴, 大轴子); CC-CEDICT has zhou4',
  '下载|xia4 zai4': 'Mainland standard (现代汉语词典); CC-CEDICT gives the older xia4 zai3',
  '谁|shui2': 'accepted variant of shéi',
  '熟|shou2': 'colloquial reading of shú',
  '嗯|ng4': 'interjection ǹg; CC-CEDICT only lists en',
  // Sentences: the longest CC-CEDICT word is not the word meant here.
  '到了|dao4 le5': '到 + 了 (arrived), not 到了 dàoliǎo (finally)',
  '穿着|chuan1 zhe5': '穿 + 着 (wearing), not 穿着 chuānzhuó (attire)',
  '花都|hua1 dou1': '花 + 都 (the flowers all …)',
  '和面|he2 mian4': '和 + 面包 / 面条',
  '都会|dou1 hui4': '都 + 会 (all will), not 都会 dūhuì (city)',
  '人参|ren2 can1': '一百人 + 参赛',
  '用量|yong4 liang2': '用 + 量筒 (with a measuring cylinder)',
  '水分|shui3 fen1': '水 + 分子 (water molecule)',
  '没收|mei2 shou1': '没 + 收到',
  '地面|de5 mian4': '勇敢地 + 面对',
  '看中|kan4 zhong1': '看 + 中医',
  '上都|shang5 dou1': '门上 / 路上 + 都',
  '了当|le5 dang1': '带动了 / 展示了 + 当地',
  '面的|mian4 de5': '方面 + 的',
  '当作|dang1 zuo4': '当 (become) + 作家',
  '中的|zhong1 de5': '中 + 的',
  '画卷|hua4 juan3': '画 + 卷起来',
  '的款|de5 kuan3': '的 + 款式',
  '结了|jie1 le5': '结 jiē (bear fruit) + 了',
  '了事|le5 shi4': '错了 / 还原了 + 事',
  '着花|zhe5 hua1': '散发着 + 花香',
  '地上|de5 shang4': '有序地 + 上车',
  '美的|mei3 de5': '美 + 的',
  '一二零|yao1 er4 ling2': 'nomor telepon 120: 一 dibaca yāo',
};


const ced = new Map();
for (const e of JSON.parse(readFileSync(cedPath, 'utf8'))) {
  const k = e.pinyin.toLowerCase().replace(/u:/g, 'v').split(/\s+/).map((s) => (/\d$/.test(s) ? s : `${s}5`))
    .join(' ').replace(/([a-z]+)(\d) r5\b/g, '$1r$2').split(' ');
  if (!ced.has(e.simplified)) ced.set(e.simplified, []);
  ced.get(e.simplified).push(k);
}

const base = (s) => s.slice(0, -1); const tone = (s) => +s.slice(-1);
const fits = (ch, s, r) => base(s) === base(r) && (tone(s) === tone(r) || tone(s) === 5 || tone(r) === 5 || ch === '不' || ch === '一');
const isEr = (k) => /r$/.test(base(k)) && base(k) !== 'er';
const allowed = (w, ks) => Boolean(ALLOW[`${w}|${ks.join(' ')}`]);
const show = (w) => (ced.get(w) || []).map((r) => r.join(' ')).join(' | ') || '—';

/** Splits hanzi `chars` into units matching `keys` (X儿 is one unit for an erhua key); null if counts differ. */
function units(chars, keys) {
  const out = []; let i = 0;
  for (const k of keys) {
    if (i >= chars.length) return null;
    if (isEr(k) && chars[i + 1] === '儿') { out.push(chars[i] + '儿'); i += 2; } else out.push(chars[i++]);
  }
  return i === chars.length ? out : null;
}
const wordFits = (w, ks) => (ced.get(w) || []).some((r) => r.length === ks.length && r.every((x, i) => fits([...w][i] || w, ks[i], x)));
/** Erhua unit X儿 + key "dianr3": X must fit "dian3". */
const unitFits = (u, k) => (u.length > 1 && u.endsWith('儿') && isEr(k)
  ? wordFits(u, [k]) || wordFits(u[0], [`${base(k).slice(0, -1)}${tone(k)}`])
  : wordFits(u, [k]));

const problems = [];
const bad = (where, msg) => problems.push(`${where}: ${msg}`);
const HAN = /\p{Script=Han}/u;

/** Checks hanzi `h` read as `p`, as one word if CC-CEDICT knows it, else hanzi by hanzi. */
function checkWord(where, h, p) {
  const ks = sylKeys(p);
  if (allowed(h, ks)) return;
  const chars = [...h].filter((c) => HAN.test(c));
  const us = units(chars, ks);
  if (!us) return bad(where, `${h} ${p}: ${chars.length} hanzi, ${ks.length} suku kata`);
  if (ced.has(h) && wordFits(h, ks)) return;
  if (ced.has(h) && !us.every((u, i) => unitFits(u, ks[i]))) return bad(where, `${h} ${ks.join(' ')} — CC-CEDICT ${show(h)}`);
  if (ced.has(h)) return bad(where, `${h} ${ks.join(' ')} cocok per hanzi, tetapi CC-CEDICT kata: ${show(h)}`);
  us.forEach((u, i) => { if (!unitFits(u, ks[i])) bad(where, `${h}: ${u} ${ks[i]} — CC-CEDICT ${show(u)}`); });
}

/** Checks a sentence: hanzi `hz` against pinyin `py`, split greedily into CC-CEDICT words. */
function checkSentence(where, hz, py) {
  const chars = [...hz].filter((c) => HAN.test(c));
  const ks = py.toLowerCase().replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹḿ'’\s]/g, ' ').split(/\s+/).filter(Boolean).flatMap((w) => sylKeys(w));
  const us = units(chars, ks);
  if (!us) return bad(where, `${hz} — ${chars.length} hanzi, ${ks.length} suku kata (${ks.join(' ')})`);
  for (let i = 0; i < us.length;) {
    let n = Math.min(6, us.length - i);
    while (n > 1 && !ced.has(us.slice(i, i + n).join(''))) n--;
    const w = us.slice(i, i + n).join(''); const k = ks.slice(i, i + n);
    if (!allowed(w, k) && !wordFits(w, k) && !(n === 1 && unitFits(w, k[0]))) bad(where, `[${hz}] ${w} ${k.join(' ')} — CC-CEDICT ${show(w)}`);
    i += n;
  }
}

const sentenceKeys = (py) => py.toLowerCase().replace(/[^a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňǹḿ'’\s]/g, ' ').split(/\s+/).filter(Boolean).flatMap((w) => sylKeys(w));

/** The card's own word must be read in its example sentence as the card reads it (倒车 dǎochē, not dàochē). */
function checkCardInSentence(where, c, hz, py) {
  const chars = [...hz].filter((x) => HAN.test(x)); const ks = sentenceKeys(py); const us = units(chars, ks);
  const word = [...c.h].filter((x) => HAN.test(x)).join('');
  if (!us || !word || word.includes('儿')) return;
  const readings = String(c.p).split('/').map((p) => sylKeys(p.trim()));
  const n = [...word].length; const seen = [];
  for (let i = 0; i + n <= us.length; i++) if (us.slice(i, i + n).join('') === word) seen.push(ks.slice(i, i + n));
  // 扇扇子 shān shànzi: the word may appear more than once with other readings; one must match.
  if (seen.length && !seen.some((got) => readings.some((r) => r.length === n && r.every((k, j) => fits([...word][j], got[j], k))))) {
    bad(where, `kartu ${word} ${readings.map((r) => r.join(' ')).join('/')}, di kalimat ${seen.map((g) => g.join(' ')).join(', ')}: ${hz}`);
  }
}

const deckDir = join(root, 'web', 'decks');
const files = [];
const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const f = join(d, e.name);
  if (e.isDirectory()) walk(f); else if (e.name.endsWith('.json') && e.name !== 'index.json') files.push(f);
});
walk(deckDir);
let cards = 0; let sentences = 0; let words = 0;
for (const f of files.sort()) {
  const deck = JSON.parse(readFileSync(f, 'utf8'));
  for (const c of deck.cards) {
    cards++;
    for (const p of String(c.p).split('/').map((s) => s.trim()).filter(Boolean)) checkWord(`${deck.id}#${c.id}`, c.h, p);
    if (!c.ex) continue;
    const m = c.ex.match(/^(.*?[\p{Script=Han}][^A-Za-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]*?)\s+(.+?)\s+—\s+/u);
    if (!m) { bad(`${deck.id}#${c.id}`, `contoh tidak terbaca: ${c.ex}`); continue; }
    sentences++;
    checkSentence(`${deck.id}#${c.id} contoh`, m[1], m[2]);
    checkCardInSentence(`${deck.id}#${c.id} contoh`, c, m[1], m[2]);
  }
}
for (const r of JSON.parse(readFileSync(join(root, 'web', 'readings.json'), 'utf8'))) {
  for (const [h, [p]] of Object.entries(r.gl || {})) { words++; checkWord(`${r.id} glosarium`, h, p); }
  r.ps.flat().forEach(([, toks], j) => (toks || []).forEach(([h, p]) => {
    if (!HAN.test(h)) return;
    words++;
    checkWord(`${r.id} kalimat ${j + 1}`, h, p);
  }));
}
let gwords = 0;
for (const g of JSON.parse(readFileSync(join(root, 'web', 'grammar.json'), 'utf8')).pts) {
  for (const [h, [p]] of Object.entries(g.gl || {})) { gwords++; checkWord(`${g.id} glosarium`, h, p); }
  g.ex.forEach(([, toks, , , , opts], j) => [toks, ...opts].flat().forEach(([h, p]) => {
    if (!HAN.test(h)) return;
    gwords++;
    checkWord(`${g.id} contoh ${j + 1}`, h, p);
  }));
}
let lwords = 0;
for (const c of readdirSync(join(root, 'web')).filter((f) => /^lessons-\d\.json$/.test(f)).flatMap((f) => JSON.parse(readFileSync(join(root, 'web', f), 'utf8')))) {
  // The sentence from the story, the options of the first question, and the sentences with a gap and their options
  c.g.flatMap((g) => [g.ex, ...g.q[1], ...g.x]).forEach(([zh, toks, , , , opts = []]) => [toks, ...opts].flat().forEach(([h, p]) => {
    if (!HAN.test(h)) return;
    lwords++;
    checkWord(`${c.id} ${zh}`, h, p);
  }));
}
problems.forEach((p) => console.log(p));
console.log(`\n${cards} kartu, ${sentences} kalimat contoh, ${words} kata bacaan, ${gwords} kata tata bahasa, ${lwords} kata soal bab diperiksa; ${problems.length} masalah.`);
process.exit(problems.length ? 1 : 0);
