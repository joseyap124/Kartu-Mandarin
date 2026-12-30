// Builds web/inggris.txt: English words and the dictionary entries they stand for, so that Cari Kata also finds a
// word typed in English ("library" → 图书馆). The meanings on the screen stay Indonesian.
//   node scripts/inggris.js <cedict.json>
// cedict.json comes from the npm package cedict-json (CC-CEDICT, CC BY-SA 4.0; so is the output). Terms and phrases
// written for the app (scripts/cedict-tambah.tsv) get their English from scripts/inggris-tambah.tsv: "hanzi \t english;
// english", which also puts right what the ranking gets wrong: "= english, english \t 汉字 汉字|pinyin", best first.
// One line per key, in alphabetical order: "library \t 图书馆 文库", best first; "行|háng" where a word has two readings.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinyinWord } from './cedict-text.js';
import { tonedPy } from '../web/lib/search.js';
import { american, engKey, stems } from '../web/lib/english.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const [cedPath] = process.argv.slice(2);
if (!cedPath) { console.error('Pemakaian: node scripts/inggris.js <cedict.json>'); process.exit(2); }
const web = (p) => readFileSync(join(root, 'web', p), 'utf8');
// Forms with a meaning of their own that must not be mixed with the word they look like.
const FORMS_APART = new Set('bearing milling turning grinding welding casting forging drawing painting saw found left felt ground wound better best further people building meeting during evening morning ceiling clothing wedding feeling something nothing anything everything king ring sing bring string spring wing thing news glasses physics politics economics mathematics series species united customs goods arms towards besides always perhaps yes gas bus this his us its need seed speed feed bleed indeed hundred red bed led lies bound rose lay bore shed sales clothes stairs lens christmas tennis pants trousers scissors chess process address business princess success access progress congress stress dress press glass class grass mass pass boss loss cross kiss miss less unless happiness hers yours ours theirs mine sting cling fling wring sling stocking pudding warning earring interesting boring exciting tired bored interested excited king ping ming being darling duckling sibling sterling viking'.split(' '));
const MAX = 6; // entries per key, of which rare words only when there is nothing much better
const WORSE = 2.8;

// What the app has: the cards of a word (lowest HSK level first), and its entries in kamus.txt with their place in the
// file (most common first).
const cards = new Map(); const rows = new Map();
for (const d of JSON.parse(web('decks/index.json')).decks) {
  const lv = Number(/^hsk(\d)/.exec(d.id)?.[1] || 7);
  for (const c of JSON.parse(web(`decks/${d.file}`)).cards) (cards.get(c.h) || cards.set(c.h, []).get(c.h)).push({ lv, p: c.p, tps: c.p.split('/').map(tonedPy) });
}
for (const l of cards.values()) l.sort((a, b) => a.lv - b.lv);
web('kamus.txt').split('\n').forEach((l, i) => {
  if (!l || l[0] === '#') return;
  const [h, , p] = l.split('\t');
  (rows.get(h) || rows.set(h, []).get(h)).push({ i, p, tps: [tonedPy(p)] });
});
/** The same word said with a light last syllable or a changed 一/不: 后面 hòumiàn, hòumian. */
function sameSaid(h, a, b) {
  if (a === b) return true;
  const cut = (x) => [...x.normalize('NFD')].reduce((o, c) => { if (/[\u0300\u0301\u0304\u030c]/.test(c)) o.tone[o.s.length] = c; else o.s += c; return o; }, { s: '', tone: {} });
  const [x, y] = [cut(a), cut(b)];
  if (x.s !== y.s) return false;
  return [...new Set([...Object.keys(x.tone), ...Object.keys(y.tone)])].every((k) => !x.tone[k] || !y.tone[k] || x.tone[k] === y.tone[k] || /[一不]/.test(h));
}
const all = (h) => [...(cards.get(h) || []), ...(rows.get(h) || [])];
/** The entry the app shows for a word with this reading (any reading: the one it takes by itself, see entryOf in search.js). */
const entry = (h, tp) => (tp ? all(h).find((e) => e.tps.includes(tp) && e.lv) || all(h).find((e) => e.lv && e.tps.some((x) => sameSaid(h, x, tp))) || all(h).find((e) => e.tps.includes(tp)) : all(h)[0]);
const idOf = (h, e) => (e.p === all(h)[0].p ? h : `${h}|${e.p.replace(/[\s'’-]/g, '')}`);

const SKIP = /^(CL:|see |see also|also |variant |old variant|archaic variant|erhua variant|Japanese variant|used in|surname|abbr\.|abbreviation|same as|equivalent of|equivalent to|interjection|particle|suffix|prefix|classifier|measure word|name of|one of|refers|short for|Taiwan pr|also pr|contraction|lit\.|radical|Kangxi|phonetic|transliteration|pr\. |=|pertaining to)/i;
const RARE = /\((?:[^)]*\b)?(literary|old|archaic|dialect|classical|Tw|Taiwan|Cantonese|slang|vulgar|Internet|obsolete|Japanese|HK|loanword|neologism|derog|pejorative|ancient|arch|Buddhism|TCM|coll|topolect|dated|bound form|computing|math|physics|chemistry|botany|zoology)\b/i;
/** The keys in one gloss: "to eat (a meal)" → eat. */
function keysOf(gloss) {
  let x = gloss.replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ').replace(/[!?."“”]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  x = x.replace(/ (sb|sth|sb else|sb or sth|sth or sb|sb's|oneself|etc)$/, '').replace(/^(to be|to|a|an|the|one's|be) (?=.)/, '').replace(/^(a|an|the) (?=.)/, '').trim();
  x = engKey(x);
  return /^[a-z0-9][a-z0-9 '&+]*$/.test(x) && x.split(' ').length <= 4 && x.length > 1 && x.length <= 40 && !/\b(sb|sth)\b|\b(township|county|district|prefecture|province|city|town) (in|of|and|or)\b/.test(x) ? x : '';
}
const index = new Map();
const verbs = new Map(); // the same, only of the meanings that are verbs ("to match")
const verb = (k, id, cost) => { const m = verbs.get(k) || verbs.set(k, new Map()).get(k); if (!(m.get(id) <= cost)) m.set(id, cost); };
const put = (k, id, cost) => { const m = index.get(k) || index.set(k, new Map()).get(k); if (!(m.get(id) <= cost)) m.set(id, cost); };
for (const e of JSON.parse(readFileSync(cedPath, 'utf8'))) {
  const h = e.simplified; const p = pinyinWord(e.pinyin); const tp = tonedPy(p);
  const own = entry(h, tp);
  if (!own) continue;
  const at = rows.get(h)?.find((r) => r.tps[0] === tp)?.i; const { lv } = own; const id = idOf(h, own);
  const common = 0.42 * Math.log2((at ?? 3000) + 40) - (lv ? 0.9 + (7 - lv) * 0.35 : 0) + ([...h].length > 4 ? 0.6 : 0);
  let n = 0;
  const name = /^\p{Lu}/u.test(p) && !/^\p{Lu}/u.test(e.english[0] || '') ? 1 : 0;
  for (const def of e.english) {
    if (SKIP.test(def.trim())) continue;
    const parts = def.replace(/\([^)]*\)/g, (m) => m.replace(/[;,]/g, ' ')).split(';').flatMap((x) => (/^\s*\p{Lu}/u.test(x) ? [x.split(',')[0]] : /,/.test(x) && x.split(',').every((y) => y.trim().split(' ').length <= 3) ? x.split(',') : [x])); // "Kyoto, Japan" is only Kyoto
    for (const g of parts) {
      if (SKIP.test(g.trim())) continue;
      const k = keysOf(g);
      const cost = common + Math.min(3, n * 0.55) + (RARE.test(def) ? 2 : /\(/.test(g) ? 0.5 : 0) + name;
      if (k) put(k, id, cost);
      if (k && /^\s*(\([^)]*\) *)?to [a-z]/.test(def)) verb(k, id, cost);
      n++;
    }
  }
}
// Written for the app.
const bad = []; const seen = new Set();
for (const line of readFileSync(join(root, 'scripts', 'inggris-tambah.tsv'), 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue;
  const [a, b] = line.split('\t');
  if (a.startsWith('= ')) {
    for (const k of a.slice(2).split(', ').map(engKey)) { if (seen.has(k)) bad.push(`${k} dua kali`); seen.add(k); }
    b.split(' ').forEach((id, i) => {
      const [h, p] = id.split('|'); const e = entry(h, p && tonedPy(p));
      if (!e) { bad.push(`${a}: ${id} tidak ada`); return; }
      if (process.env.LIHAT && !p && !e.lv && all(h).some((x) => !sameSaid(h, x.tps[0], e.tps[0]))) console.log(`${a}: ${h} → ${e.p} (${all(h).map((x) => x.p).join(', ')})`);
      if (process.env.LIHAT && !p && e.lv && cards.get(h).some((x) => !sameSaid(h, x.tps[0], e.tps[0]))) console.log(`${a}: ${h} → ${e.p} (${cards.get(h).map((x) => x.p).join(', ')})`);
      for (const k of a.slice(2).split(', ').map(engKey)) put(k, idOf(h, e), -50 + i);
    });
    continue;
  }
  if (!entry(a)) { bad.push(`${a} tidak ada di kamus`); continue; }
  b.split(';').map((x) => engKey(x)).filter(Boolean).forEach((k, i) => put(k, a, 2.5 + i * 0.3));
}
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
// "friends" also gets the words for "friend", "went" those for "go"; a line of its own only where the form has one already
// or cannot be worked out by stems().
const IRREGULAR = 'go went gone goes; eat ate eaten; be was were been am is are being; have had has having; do did done does doing; say said; make made; take took taken; come came; see saw seen; get got gotten; know knew known; give gave given; find found; think thought; tell told; become became; leave left; feel felt; bring brought; begin began begun; keep kept; hold held; write wrote written; stand stood; hear heard; mean meant; meet met; run ran; pay paid; sit sat; speak spoke spoken; lead led; grow grew grown; lose lost; fall fell fallen; send sent; build built; understand understood; draw drew drawn; break broke broken; spend spent; drive drove driven; buy bought; wear wore worn; choose chose chosen; sleep slept; win won; fight fought; teach taught; catch caught; sell sold; forget forgot forgotten; sing sang sung; swim swam swum; drink drank drunk; fly flew flown; throw threw thrown; steal stole stolen; hide hid hidden; ride rode ridden; rise rose risen; shake shook shaken; wake woke woken; bite bit bitten; blow blew blown; freeze froze frozen; tear tore torn; swear swore sworn; ring rang rung; sink sank sunk; lend lent; lie lay lain lying; die dying; tie tying; hang hung; dig dug; feed fed; shoot shot; stick stuck; sweep swept; weep wept; bend bent; bind bound; seek sought; shine shone; slide slid; strike struck; child children; man men; woman women; foot feet; tooth teeth; mouse mice; goose geese; person persons people; wife wives; knife knives; life lives; leaf leaves; wolf wolves; half halves; shelf shelves; self selves; good better best; bad worse worst; far farther farthest further; big bigger biggest; hot hotter hottest; fat fatter fattest; thin thinner thinnest; i me my mine; we us our; he him his; she her; they them their; you your; analysis analyses; crisis crises';
const spare = new Map([...index].map(([k, m]) => [k, new Map(m)]));
const firstOf = (m) => [...m].reduce((a, b) => (b[1] < a[1] ? b : a))[0];
/** The entries of a word as a verb, when its line begins with a thing: "to match" for matched, not 比赛 "a match". */
function asVerb(k) {
  const v = verbs.get(k); const m = spare.get(k);
  if (!v || !m || v.has(firstOf(m))) return null;
  return new Map([...v].map(([id, cost]) => [id, Math.min(cost, m.get(id) ?? cost)]));
}
const VERBS = IRREGULAR.split('; ').findIndex((x) => x.startsWith('child ')); // up to there they are verbs
IRREGULAR.split('; ').forEach((set, i) => {
  const [base, ...forms] = set.split(' ');
  for (const f of forms) if (spare.has(base) && !FORMS_APART.has(f) && !seen.has(f)) for (const [id, cost] of (i < VERBS && asVerb(base)) || spare.get(base)) put(f, id, cost + 0.4);
});
for (const k of spare.keys()) {
  if (!/^[a-z]{4,}$/.test(k) || FORMS_APART.has(k) || seen.has(k)) continue;
  const s = [american(k), ...stems(k), ...stems(american(k))].find((x) => x !== k && x.length > 2 && x !== 'and' && spare.has(x));
  if (s) for (const [id, cost] of (/(ed|ing)$/.test(k) && asVerb(s)) || spare.get(s)) put(k, id, cost + 0.6);
}
// "matched", "matching": lines of their own where the word by itself is first of all a thing.
const irregular = new Set(IRREGULAR.split('; ').map((x) => x.split(' ')[0]));
for (const k of spare.keys()) {
  const m = /^[a-z]{3,}$/.test(k) && !FORMS_APART.has(k) && asVerb(k);
  if (!m) continue;
  const stem = /[^aeou]e$|ue$/.test(k) ? k.slice(0, -1) : /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(k) ? k + k.at(-1) : k;
  const past = /[^aeiou]y$/.test(k) ? `${k.slice(0, -1)}ied` : /ee$/.test(k) ? `${k}d` : `${stem}ed`;
  for (const f of [...(irregular.has(k) ? [] : [past]), /ie$/.test(k) ? '' : `${stem}ing`]) if (f && !index.has(f) && !FORMS_APART.has(f)) for (const [id, cost] of m) put(f, id, cost);
}
// "taller", "tallest": 更高 and 最高 where the dictionary has them, then what stands for "tall".
const ADJECTIVES = 'tall wide old young small large cold warm cool long short strong weak fast slow quick soft hard deep high low cheap rich poor light dark bright clean dirty sweet sour thick loud quiet safe strange simple easy happy busy heavy early late pretty ugly lazy healthy funny angry hungry tasty noisy dry wet new smart clever kind nice near close full calm sharp clear dense fresh brave tough rough smooth narrow great fair fine sick smelly shiny crazy lucky wise rare tight loose mild steep plain neat bold harsh strict firm sad mad dim slim tiny lonely friendly tidy messy spicy salty oily windy cloudy rainy cute stupid dull hot big thin fat good bad'.split(' ');
for (const k of new Set(ADJECTIVES)) {
  const m = spare.get(k);
  if (!m) { console.error(`${k}: tidak ada`); continue; }
  const stem = /e$/.test(k) ? k.slice(0, -1) : /[^aeiou]y$/.test(k) ? `${k.slice(0, -1)}i` : /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(k) ? k + k.at(-1) : k;
  for (const [f, w] of k === 'good' ? [['better', '更'], ['best', '最']] : k === 'bad' ? [['worse', '更'], ['worst', '最']] : [[`${stem}er`, '更'], [`${stem}est`, '最']]) {
    if (seen.has(f) || (spare.has(f) && /er$/.test(f))) continue; // cooler, dryer: things; closer, longer stand in the list of corrections
    const top = [...m].sort((a, b) => a[1] - b[1]);
    const more = top.slice(0, 4).map(([id]) => `${w}${id.split('|')[0]}`).filter((h) => rows.has(h));
    more.forEach((h, i) => put(f, h, -60 + i));
    top.slice(0, 6).forEach(([id, cost]) => put(f, id, cost + 1));
  }
}
const best = (m) => {
  const l = [...m].sort((a, b) => a[1] - b[1]); const top = l.find((x) => x[1] > -40)?.[1] ?? 0;
  return l.filter((x, i) => i < 2 || x[1] < top + WORSE).slice(0, MAX).map((x) => x[0]).join(' ');
};
const lines = [...index].map(([k, m]) => `${k}\t${best(m)}`).sort((a, b) => (a < b ? -1 : 1));
writeFileSync(join(root, 'web', 'inggris.txt'), `# English words of CC-CEDICT (https://cc-cedict.org/), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)\n${lines.join('\n')}\n`);
console.log(`web/inggris.txt: ${lines.length} kata Inggris`);
