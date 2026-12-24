// Builds web/trad.json: the traditional form of the app's words, from CC-CEDICT.
//   node scripts/trad.js <cedict.json>          (cedict.json from the npm package cedict-json)
// A simplified hanzi can stand for several traditional ones (发 is 發 "send" or 髮 "hair";
// 干 is 乾, 幹 or 干), so words are looked up whole, by reading where it matters:
//   w:   word → traditional, or { "gan1": "乾", "gan4": "幹" } when the readings differ;
//        only words of dict.json and web/lib/extra-words.js whose traditional form differs from the simplified one
//   c:   hanzi → traditional, for hanzi with exactly one traditional form that differs
//        (used for words not in w, such as the user's own cards)
//   amb: hanzi with more than one traditional form; a word not in w that has one is not converted
//   r:   traditional → simplified for the forms of those hanzi (颱 → 台), for search and shared text
// Output is CC BY-SA 4.0, like CC-CEDICT.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sylKeys, sameReading } from '../web/lib/audio.js';
import { numToMark } from '../web/lib/pinyin.js';
import { EXTRA } from '../web/lib/extra-words.js';
import { tw } from './tw.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const cedPath = process.argv[2];
if (!cedPath) { console.error('Pemakaian: node scripts/trad.js <cedict.json>'); process.exit(2); }
const ced = JSON.parse(readFileSync(cedPath, 'utf8'));
const dict = { ...JSON.parse(readFileSync(join(root, 'web', 'dict.json'), 'utf8')), ...Object.fromEntries(EXTRA) };

// Variant spellings would only add noise. Proper nouns (capitalised pinyin) are kept apart: they
// count only for a word with no common entry (中国 Zhōngguó is one; 干 Gān the surname is not).
const VARIANT = /^(variant|old variant|archaic variant|Japanese variant) of /;
const entries = new Map(); // simplified → [{ keys, trad }]
const names = new Map(); // the same, for proper nouns
const perChar = new Map(); // simplified hanzi → Set of traditional
for (const e of ced) {
  const s = e.simplified; const t = e.traditional;
  if ([...s].length !== [...t].length) continue;
  if (e.english.every((d) => VARIANT.test(d))) continue;
  // An entry that is first of all a variant (嵗 "variant of 歲, year") or a sound word (噹 dāng
  // "dong") gives way to the usual form of the same reading.
  const minor = VARIANT.test(e.english[0]) || /^\(onom\.\)/.test(e.english[0]);
  const name = /^[A-Z]/.test(e.pinyin);
  const into = name ? names : entries;
  const list = into.get(s) || [];
  list.push({ keys: sylKeys(numToMark(e.pinyin.toLowerCase())), trad: tw(t), minor });
  into.set(s, list);
  if (name || VARIANT.test(e.english[0])) continue;
  [...s].forEach((ch, i) => { if (/\p{Script=Han}/u.test(ch)) (perChar.get(ch) || perChar.set(ch, new Set()).get(ch)).add([...t][i]); });
}

// The app's pinyin may show a changed tone (一样 yíyàng, CC-CEDICT yi1 yang4) or two readings
// (谁 shéi/shuí): when no entry has the same tones, entries with the same syllables count.
// Erhua is written apart in CC-CEDICT (yi1 dian3 r5) and joined in the app (yìdiǎnr), so r is left out.
const bare = (keys) => keys.map((k) => k.replace(/\d$/, '')).join('').replace(/r/g, '');
function formsFor(list, p) {
  for (const alt of p.split('/')) {
    const found = formsByKeys(list, sylKeys(alt));
    if (found.length) return found;
  }
  return [];
}
function formsByKeys(list, keys) {
  {
    let hits = list.filter((x) => sameReading(x.keys, keys));
    if (!hits.length) hits = list.filter((x) => bare(x.keys) === bare(keys));
    if (hits.some((x) => !x.minor)) hits = hits.filter((x) => !x.minor);
    if (hits.length) return [...new Set(hits.map((x) => x.trad))];
  }
  return [];
}
// A word CC-CEDICT lacks (蒸发皿) is put together from words it has (蒸发 + 皿), longest first,
// when every part has exactly one traditional form for its reading; otherwise it gets no entry.
function composed(h, p) {
  const chars = [...h]; const keys = sylKeys(p.split('/')[0]);
  if (keys.length !== chars.length) return null;
  let out = '';
  for (let i = 0; i < chars.length;) {
    let n = chars.length - i;
    for (; n >= 1; n--) {
      const list = entries.get(chars.slice(i, i + n).join(''));
      const forms = list ? formsByKeys(list, keys.slice(i, i + n)) : [];
      if (forms.length > 1) return null;
      if (forms.length === 1) { out += forms[0]; break; }
    }
    if (!n) return null;
    i += n;
  }
  return out;
}

// Readings with several traditional forms, decided by the meaning on the app's card (后 "belakang" is 後, not 后
// "empress"). Not here: words whose two meanings are written differently (面 "muka; mi", 松 "pinus; longgar").
const MEANT = {
  丑: '醜', 于: '於', 云: '雲', 伙: '夥', 伞: '傘', 准: '準', 刮: '颳', 制: '製', 占: '佔', 后: '後', 周: '週',
  咸: '鹹', 团: '團', 困: '睏', 夸: '誇', 尝: '嘗', 并: '並', 录: '錄', 愿: '願', 摆: '擺', 汇: '匯', 烟: '煙', 签: '簽', 药: '藥',
  证: '證', 里: '裡', 闲: '閒', 鲜: '鮮', 仿佛: '彷彿', 刚才: '剛才', 历年: '歷年', 台风: '颱風', 汇报: '匯報', 机制: '機制', 纪录: '紀錄',
  不锈钢: '不鏽鋼', 压力表: '壓力表', 铁架台: '鐵架台',
};
const MEANT_BY = { 干: { gan1: '乾' }, 只: { zhi1: '隻' }, 卷: { juan3: '捲' }, 冲: { chong1: '衝' } };

const w = {};
for (const [h, readings] of Object.entries(dict)) {
  if (MEANT[h] && readings.length === 1) { w[h] = MEANT[h]; continue; }
  const list = entries.get(h) || names.get(h);
  if (!list) {
    const t = readings.length === 1 ? composed(h, readings[0][0]) : null;
    if (t && t !== h) w[h] = t;
    continue;
  }
  // A reading with two traditional forms (面 miàn: 面 "face" or 麵 "noodles") depends on the
  // meaning: unless MEANT says which, it gets no entry, and the app shows the simplified form.
  const byReading = {};
  let unsure = false;
  for (const [p] of readings) {
    const keys = sylKeys(p);
    const meant = MEANT_BY[h]?.[keys.join(' ')];
    const trads = meant ? [meant] : formsFor(list, p);
    if (trads.length === 1) byReading[keys.join(' ')] = trads[0];
    else unsure = true;
  }
  const forms = [...new Set(Object.values(byReading))];
  if (!forms.some((t) => t !== h)) continue;
  w[h] = forms.length === 1 && !unsure ? forms[0] : byReading;
}

const c = {};
const amb = [];
for (const [ch, set] of perChar) {
  if (set.size > 1) amb.push(ch);
  else { const t = [...set][0]; if (t !== ch) c[ch] = t; }
}
amb.sort();
// r: traditional → simplified for the hanzi above with more than one form (颱, 臺, 檯 → 台), which c
// cannot hold. Going back is certain when a traditional hanzi has one simplified form.
const back = new Map();
for (const ch of amb) for (const t of perChar.get(ch)) if (t !== ch) (back.get(t) || back.set(t, new Set()).get(t)).add(ch);
const r = {};
for (const [t, set] of back) if (set.size === 1 && /^[\u4e00-\u9fff]$/.test([...set][0])) r[t] = [...set][0];
const out = { source: 'CC-CEDICT (https://cc-cedict.org/), CC BY-SA 4.0', w, c, r, amb: amb.join('') };
writeFileSync(join(root, 'web', 'trad.json'), `${JSON.stringify(out)}\n`);
const split = Object.values(w).filter((x) => typeof x === 'object').length;
console.log(`trad.json: ${Object.keys(w).length} kata (${split} berbeda menurut bacaan), ${Object.keys(c).length} hanzi pasti, ${amb.length} hanzi dengan lebih dari satu bentuk, ${Object.keys(r).length} balik`);
