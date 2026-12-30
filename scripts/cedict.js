// Builds web/kamus.txt: the full dictionary for the Cari screen, so words outside the HSK list can
// be found too. Meanings in Indonesian from CC-CIDICT, corrected by scripts/cedict-fix.tsv; a word
// CC-CIDICT lacks gets the translation in scripts/cedict-id.tsv, or else keeps its English meaning
// from CC-CEDICT and is marked "en". scripts/cedict-tambah.tsv holds what neither has: everyday
// phrases, machining and laboratory terms.
//   node scripts/cedict.js <cedict.json> <jieba.dict.utf8> <cidict_ts.u8>
// cedict.json comes from the npm package cedict-json; jieba.dict.utf8 (word frequencies, MIT) from
// the npm package nodejieba (submodules/cppjieba/dict); cidict_ts.u8 from https://cidict.org/ (an
// archive copy is at github.com/cloned-doy/cc-cidict). The frequencies only set the order of the
// lines, most common word first, which the app uses to rank results; they are not shipped.
// One entry per line: simplified \t traditional (empty when the same) \t pinyin with tone marks
// \t meanings joined by " / " [\t "en" when the meanings are English, "xk" when translated for this app,
// "xt" for a term and "xf" for a phrase written for it]. Entries that are only a variant spelling of another are left out.
// Output is CC BY-SA 4.0, like CC-CEDICT and CC-CIDICT (the first lines of the file say so).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tw } from './tw.js';
import { pinyinWord, plainDefs } from './cedict-text.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const [cedPath, freqPath, cidPath] = process.argv.slice(2);
if (!cedPath || !freqPath || !cidPath) {
  console.error('Pemakaian: node scripts/cedict.js <cedict.json> <jieba.dict.utf8> <cidict_ts.u8>');
  process.exit(2);
}
const freq = new Map();
for (const line of readFileSync(freqPath, 'utf8').split('\n')) {
  const [w, n] = line.split(' ');
  if (w && n) freq.set(w, Math.max(freq.get(w) || 0, Number(n)));
}
const VARIANT = /^(variant|old variant|archaic variant|Japanese variant|erhua variant) of |^(varian( lama| kuno| erhua| Taiwan| yang kurang umum| tidak resmi)?|bentuk erhua|variasi) dari /;
// A traditional form that CC-CEDICT gives first of all as another spelling (毬 beside 球) or a sound word (噹 beside 當).
const MINOR = /^\(?(old |archaic |erhua |Japanese )?variant of |^\(onom\.\)/;
const clean = (s) => String(s).replace(/[\t\n\r]/g, ' ').trim();
const key = (t, s, p) => `${t}|${s}|${clean(p).replace(/u:/g, 'v').replace(/\s+/g, ' ')}`;

// CC-CIDICT, in the CC-CEDICT text format: "trad simp [pin yin] /meaning/meaning/".
const cid = new Map();
const byLoose = new Map();
const loose = (s, p, tones) => `${s}|${clean(p).replace(/u:/g, 'v').replace(tones ? /5/g : /\d/g, '').replace(/\s+/g, '')}`;
for (const line of readFileSync(cidPath, 'utf8').split('\n')) {
  const m = /^(\S+) \|?(\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(line); // one line has a stray "|"
  if (!m) continue;
  const e = { t: m[1], s: m[2], p: m[3], defs: m[4].split('/').map(clean).filter(Boolean) };
  cid.set(key(m[1], m[2], m[3]), e);
  for (const k of [loose(m[2], m[3], true), loose(m[2], m[3], false)]) (byLoose.get(k) || byLoose.set(k, []).get(k)).push(e);
}
// When the exact form differs (another traditional spelling, 不 bu4/bu5), match by simplified and
// pinyin, then by simplified and toneless pinyin, but only when that leaves a single entry.
const looseMatch = (s, p) => {
  for (const tones of [true, false]) {
    const l = byLoose.get(loose(s, p, tones));
    if (l?.length === 1) return l[0];
  }
  return null;
};

// Common words that CC-CIDICT lacks, translated for this app (simplified|pinyin → meanings).
const OWN = {
  '浜|bin1': ['varian Jepang dari 濱|滨[bin1]', 'dipakai dalam nama tempat di Jepang seperti Yokohama 橫浜|横浜[Heng2 bin1], dibaca hama'],
  '夹|jia4': ['bacaan Taiwan dalam 夾生|夹生[jia1 sheng1] dan 夾竹桃|夹竹桃[jia1 zhu2 tao2]'],
  '向东|xiang4 dong1': ['ke arah timur'],
  '匾|pian2': ['alas tidur di dalam peti mati (kuno)'],
  '仿|fang3': ['dipakai dalam 彷彿|仿佛[fang3 fu2] (seolah-olah)'],
  '第二位|di4 er4 wei4': ['tempat kedua; posisi kedua'],
  '肾功能|shen4 gong1 neng2': ['fungsi ginjal'],
  '第三位|di4 san1 wei4': ['tempat ketiga; posisi ketiga'],
  '新港|Xin1 gang3': ['Xingang, kota kecil di Kabupaten Chiayi 嘉義縣|嘉义县[Jia1 yi4 Xian4], Taiwan barat'],
  '大湖|Da4 hu2': ['Dahu, kota kecil di Kabupaten Miaoli 苗栗縣|苗栗县[Miao2 li4 xian4], Taiwan barat laut'],
  '湖西|Hu2 xi1': ['Huxi, kota kecil di Kabupaten Penghu 澎湖縣|澎湖县[Peng2 hu2 xian4], Taiwan'],
  '明末清初|Ming2 mo4 Qing1 chu1': ['akhir Dinasti Ming dan awal Dinasti Qing', 'sekitar pertengahan abad ke-17'],
  '第一级|di4 yi1 ji2': ['tingkat pertama'],
  '君主立宪制|jun1 zhu3 li4 xian4 zhi4': ['monarki konstitusional'],
  '伺服|si4 fu2': ['servo (motor listrik kecil)', 'server komputer'],
  '购买者|gou4 mai3 zhe3': ['pembeli'],
  '车驾|ju1 jia4': ['kereta (kendaraan raja)'],
  '百花园|Bai3 hua1 yuan2': ['Taman Seribu Bunga (nama)'],
  '车城|Che1 cheng2': ['Checheng, kota kecil di Kabupaten Pingtung 屏東縣|屏东县[Ping2 dong1 Xian4], Taiwan'],
  '可行性研究|ke3 xing2 xing4 yan2 jiu1': ['studi kelayakan'],
  '荆楚网|jing1 chu3 wang3': ['Jingchu Net (jaringan media di Hubei, Tiongkok)'],
  '第三十|di4 san1 shi2': ['ketiga puluh'],
  '唱喏|chang4 nuo4': ['menjawab "ya" dengan hormat'],
  '密切相关|mi4 qie4 xiang1 guan1': ['sangat berkaitan; berhubungan erat'],
  '北塘|Bei3 tang2': ['lihat 北塘區|北塘区[Bei3 tang2 Qu1]'],
  '国姓|Guo2 xing4': ['Guoxing, kota kecil di Kabupaten Nantou 南投縣|南投县[Nan2 tou2 Xian4], Taiwan tengah'],
  '佛罗里达|Fu2 luo2 li3 da2': ['Florida'],
  '埃弗顿|Ai1 fu2 dun4': ['Everton (kota di barat laut Inggris)', 'klub sepak bola Everton'],
  '第一例|di4 yi1 li4': ['kasus pertama; contoh pertama', 'pertama kali (sesuatu dilakukan)'],
  '安第斯山|An1 di4 si1 shan1': ['Pegunungan Andes'],
};

// Places in Indonesia that CC-CIDICT lacks as a short name (it has 三宝垄市, 玛琅县 …), so that a
// search for the city finds its usual name. Only names in common use; checked by hand.
const PLACES = [
  ['三宝垄', 'San1 bao3 long3', 'Semarang, ibu kota Provinsi Jawa Tengah, Indonesia'],
  ['玛琅', 'Ma3 lang2', 'Malang, kota di Provinsi Jawa Timur, Indonesia'],
  ['梭罗', 'Suo1 luo2', 'Solo (Surakarta), kota di Provinsi Jawa Tengah, Indonesia'],
  ['帕卢', 'Pa4 lu2', 'Palu, ibu kota Provinsi Sulawesi Tengah, Indonesia'],
  ['万鸦老', 'Wan4 ya1 lao3', 'Manado, ibu kota Provinsi Sulawesi Utara, Indonesia'],
  ['巴淡岛', 'Ba1 dan4 Dao3', 'Batam, pulau dan kota di Provinsi Kepulauan Riau, Indonesia'],
  ['巴厘巴板', 'Ba1 li2 ba1 ban3', 'Balikpapan, kota di Provinsi Kalimantan Timur, Indonesia'],
  ['马都拉岛', 'Ma3 du1 la1 Dao3', 'Madura, pulau di Provinsi Jawa Timur, Indonesia'],
  ['科莫多岛', 'Ke1 mo4 duo1 Dao3', 'Komodo, pulau di Provinsi Nusa Tenggara Timur, Indonesia'],
  ['多巴湖', 'Duo1 ba1 Hu2', 'Toba, danau di Provinsi Sumatera Utara, Indonesia'],
  ['努山塔拉', 'Nu3 shan1 ta3 la1', 'Nusantara, ibu kota baru Indonesia di Kalimantan Timur (IKN)'],
];

// One line per word and reading: entries with the same simplified form and the same pinyin (a
// name and a common word, or two traditional spellings such as 簽/籤) are merged, meanings joined.
const words = new Map();
const add = (s, trad, p, defs, en, least = 0, xk = false, minor = false) => {
  const t = tw(trad);
  if (!defs.length || defs.every((d) => VARIANT.test(d))) return;
  // Proper nouns (capitalised pinyin) count less: 王 wáng "king" before 王 Wáng the surname.
  const rank = Math.max(least, (freq.get(s) || 0) / (/^[A-Z]/.test(p) ? 4 : 1));
  const k = `${s}|${clean(p).replace(/\b([A-Z]) (?=[A-Z]\b)/g, '$1').toLowerCase().replace(/u:/g, 'v').replace(/\s+/g, ' ')}`; // "N G" is "NG"
  const w = words.get(k);
  const keep = defs.filter((d) => !VARIANT.test(d));
  const name = /^[A-Z]/.test(clean(p));
  const form = { t, name, minor };
  if (!w) { words.set(k, { s, t, p: clean(p), defs: keep, en, rank, n: words.size, name, xk, forms: [form] }); return; }
  w.forms.push(form);
  if (xk) w.xk = true;
  // An Indonesian meaning wins over an English one.
  if (w.en && !en) { w.defs = []; w.en = false; }
  if (en && !w.en) return;
  w.rank = Math.max(w.rank, rank);
  const add = keep.filter((d) => !w.defs.includes(d));
  // The common word comes first (梅 méi "plum", then the surname Méi), with its pinyin.
  if (w.name && !name) { w.defs = [...add, ...w.defs]; w.p = clean(p); w.name = false; } else w.defs.push(...add);
};
const seen = new Set();
for (const e of JSON.parse(readFileSync(cedPath, 'utf8'))) {
  const k = key(e.traditional, e.simplified, e.pinyin);
  const id = cid.get(k) || looseMatch(e.simplified, e.pinyin);
  seen.add(k);
  if (id) seen.add(key(id.t, id.s, id.p));
  const minor = MINOR.test(e.english[0]);
  if (id) { add(clean(e.simplified), clean(e.traditional), e.pinyin, id.defs, false, 0, false, minor); continue; }
  const own = OWN[`${clean(e.simplified)}|${clean(e.pinyin)}`];
  if (own) { add(clean(e.simplified), clean(e.traditional), e.pinyin, own, false, 0, true, minor); continue; }
  add(clean(e.simplified), clean(e.traditional), e.pinyin, e.english.map(clean).filter(Boolean), true, 0, false, minor);
}
// Words only CC-CIDICT has (it follows CC-CEDICT's newer edits).
for (const [k, e] of cid) if (!seen.has(k)) add(e.s, e.t, e.p, e.defs, false);
// Before the other rare names (rank 0): 玛琅 Malang the city before 玛琅县 the regency.
for (const [h, p, m] of PLACES) add(h, h, p, [m], false, 0.5);
// The traditional form to show when an entry has several: a common word's before a name's, not a mere
// variant spelling, and for a single hanzi the one most used in words with that reading (後 before 后).
const used = new Map();
for (const w of words.values()) {
  const s = [...w.s]; const t = [...w.t]; const p = w.p.toLowerCase().replace(/u:/g, 'v').split(' ');
  if (s.length < 2 || s.length !== t.length || p.length !== s.length) continue;
  s.forEach((c, i) => { const k = `${c}|${p[i]}|${t[i]}`; used.set(k, (used.get(k) || 0) + w.rank); });
}
const FORM = { '干|gan1': '乾', '岳|yue4': '岳', '复合|fu4 he2': '複合' }; // by meaning: "dry", the family word, "composite"
for (const [k, w] of words) {
  let f = w.forms;
  for (const ok of [(x) => !x.name, (x) => !x.minor]) if (f.some(ok)) f = f.filter(ok);
  const count = (t) => ([...w.s].length === 1 ? used.get(`${k}|${t}`) || 0 : 0);
  w.t = FORM[k] || f.map((x) => x.t).reduce((a, b) => (count(b) > count(a) ? b : a));
}
// The app's own additions (scripts/cedict-tambah.tsv). The traditional form is put together from the
// longest known words with the same reading, so 面 in 印尼炒面 becomes 麵 and in 表面质量 stays 面.
const at = (s, p) => words.get(`${s}|${p.toLowerCase().replace(/u:/g, 'v')}`);
const tradOf = (h, p) => {
  const hs = [...h].filter((c) => !/[，·]/.test(c)); const syl = p.split(' ').filter((x) => !/^[|,·]$/.test(x));
  if (hs.length !== syl.length) throw new Error(`cedict-tambah.tsv: ${h} punya ${hs.length} hanzi, pinyinnya ${syl.length} suku kata`);
  let out = '';
  for (let i = 0; i < hs.length;) {
    let n = Math.min(8, hs.length - i); let w = null;
    for (; n > 0; n--) {
      const part = hs.slice(i, i + n).join(''); const py = syl.slice(i, i + n).join(' ');
      w = at(part, py) || (n === 1 ? [...words.values()].filter((x) => x.s === part).sort((a, b) => b.rank - a.rank)[0] : null);
      if (w) break;
    }
    out += w ? w.t : hs[i];
    i += Math.max(1, n);
  }
  // The commas back where they were.
  const got = [...out];
  return [...h].map((c) => (/[，·]/.test(c) ? c : got.shift())).join('');
};
const extra = []; let twice = 0; let phrase = false;
for (const line of readFileSync(join(root, 'scripts', 'cedict-tambah.tsv'), 'utf8').split('\n')) {
  if (line.startsWith('#')) { phrase = line.startsWith('# Sehari-hari'); continue; }
  const [h, p, m, t] = line.split('\t');
  if (!h) continue;
  if (at(h, p.replace(/ \|/g, '')) || extra.some((x) => x.h === h && x.p === p)) { twice++; console.error(`cedict-tambah.tsv: ${h} sudah ada di kamus`); continue; }
  extra.push({ h, p, t: t || tradOf(h, p), defs: m.split(' / ').map(clean), phrase });
}
if (twice) process.exit(1);
for (const x of extra) {
  add(x.h, x.t, x.p, x.defs, false, x.phrase ? 300 : 3);
  at(x.h, x.p).mark = x.phrase && x.p.includes('|') ? 'xf' : 'xt';
}
if (process.env.LIHAT) for (const x of extra) if (x.t !== x.h) console.log(x.h, x.t);
// Words that are still English get the app's own translation (scripts/cedict-id.tsv).
const ownId = new Map();
for (const line of readFileSync(join(root, 'scripts', 'cedict-id.tsv'), 'utf8').split('\n')) {
  const [k, defs] = line.split('\t');
  if (k && defs && !k.startsWith('#')) ownId.set(k, defs.split(' / ').map(clean).filter(Boolean));
}
for (const w of words.values()) {
  const defs = w.en && ownId.get(`${w.s}|${w.p}`);
  if (defs) { w.defs = defs; w.en = false; w.xk = true; }
}
// English or a wrong translation left in CC-CIDICT: scripts/cedict-fix.tsv, one line per correction.
// The old text must be there exactly once, so a newer CC-CIDICT cannot make a line useless unnoticed.
const byHanzi = new Map();
for (const w of words.values()) (byHanzi.get(w.s) || byHanzi.set(w.s, []).get(w.s)).push(w);
let stale = 0;
for (const line of readFileSync(join(root, 'scripts', 'cedict-fix.tsv'), 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [k, old, now] = line.split('\t');
  const [h, p] = k.split('|');
  let done = 0;
  for (const w of (byHanzi.get(h) || []).filter((x) => !p || x.p === p)) {
    const m = w.defs.join(' / ');
    let next = m;
    if (old === '*') next = now;
    else if (now) { if (m.split(old).length === 2) next = m.replace(old, () => now); }
    // Dropped: one meaning, or one part of a meaning ("mesin cuci; washer").
    else next = m.split(' / ').map((x) => x.split('; ').filter((y) => y !== old).join('; ')).filter(Boolean).join(' / ');
    if (next !== m && next) { w.defs = [...new Set(next.split(' / '))]; done++; }
  }
  if (done !== 1) { stale++; console.error(`cedict-fix.tsv: ${k} "${old}" cocok ${done} kali; teksnya: ${(byHanzi.get(h) || []).map((x) => `${x.p}: ${x.defs.join(' / ')}`).join(' || ')}`); }
}
if (stale) process.exit(1);
// Labels and abbreviations that many entries still have in English.
const LABEL = { computing: 'komputasi', gaming: 'gim', baseball: 'bisbol', military: 'militer', medicine: 'kedokteran', chemistry: 'kimia', physics: 'fisika', 'particle physics': 'fisika partikel', pharmacology: 'farmakologi', optics: 'optik', botany: 'botani', literary: 'sastra', loanword: 'kata serapan', honorific: 'sebutan hormat', 'fig.': 'kiasan', 'lit.': 'harfiah', saying: 'peribahasa', 'onom.': 'tiruan bunyi', historical: 'sejarah', cinema: 'film', astronomy: 'astronomi', economics: 'ekonomi', geometry: 'geometri', palmistry: 'ramal tangan', psychology: 'psikologi', med: 'kedokteran', metonym: 'metonimia' };
const RULES = [
  [/\bTw\b/g, 'Taiwan'], [/\bHK\b(?!\$)/g, 'Hong Kong'], [/\bSg\b/g, 'Singapura'], [/\bPRC\b/g, 'RRT'],
  [/\(([a-z. ]+)\)/g, (m, x) => (LABEL[x] ? `(${LABEL[x]})` : m)],
  [/\(baseball dll\)/g, '(bisbol dll)'], [/\bbound form\b/g, 'bentuk terikat'],
  [/(?<![\w.])sb(?![\w.])/g, 'seseorang'], [/(?<![\w.])sth(?![\w.])/g, 'sesuatu'],
  [/^see (?=\p{Script=Han})/u, 'lihat '],
  // "(coll.)" and "(literary)" that were translated as something else.
  [/\((?:pengucapan|cakapan|kependekan)\)/g, '(percakapan)'], [/\(literasi\)/g, '(sastra)'],
  // A measure word ("classifier") is a kata penggolong, not a klasifikasi.
  [/(?<!kata )\b(?:pengklasifikasi|klasifikasi|klasifier|penggolong) untuk\b/g, 'kata penggolong untuk'],
  [/(?<!kata )\bklasifi(?:er|kator)\b(?= ?untuk)/g, 'kata penggolong'], [/\(?\bklasif(?:ier|ikator)\)?: ?(?=\p{Script=Han}|sejumput|segenggam)/gu, 'kata penggolong: '],
  [/\bklasifier: (?=kelompok)/g, 'kata penggolong: '], [/\bB:(?=\p{Script=Han})/gu, 'kata penggolong: '],
  // "untuk menunggu" for the English "to wait": the verb alone.
  [/(^|; )((?:\((?!tiruan bunyi)[^)]*\) )*)untuk (?=(?:me[lmnrwy]|ber(?!jaga-jaga))\p{L}|(?:terlibat|pindah|singgah|pulih|hidup|kembali|bangkit|mulai|saling|terus|tidak|gagal|maju|keluar|masuk|percaya|diam|tetap|belajar|pecah|muncul|stabil|rontok|lepas landas)(?!\p{L}))/gu, '$1$2'],
  // "mendinginkan atau mendinginkan" for "to chill or cool".
  [/(?<![\p{L}-])(\p{L}{4,})(?:, \1)* atau \1(?![\p{L}-])/gu, '$1'],
  [/\b(\p{Lu}[\p{L}'’]+) City (?=\p{Script=Han})/gu, 'Kota $1 '],
  // Counties in Tiongkok are kabupaten; the English ones stay.
  [/\bkota tingkat county\b/g, 'kota setingkat kabupaten'], [/\bcounty(?= Inggris)/g, 'county di'],
  [/\bCounty ([A-Z][\p{L}'’-]*)/gu, 'Kabupaten $1'], [/([A-Z][\p{L}'’-]*) County\b/gu, 'Kabupaten $1'],
  [/\bcounty(?! di (Inggris|Irlandia|AS|Amerika))/g, 'kabupaten'],
];
// Spellings that are not standard (KBBI), so that a search for the usual word finds the entry too.
const BAKU = {
  coklat: 'cokelat', hutang: 'utang', mempesona: 'memesona', terlantar: 'telantar', karir: 'karier', pengrajin: 'perajin', mempengaruhi: 'memengaruhi',
  elit: 'elite', nafas: 'napas', sutera: 'sutra', kwitansi: 'kuitansi', ekstrim: 'ekstrem', respon: 'respons', perangko: 'prangko', kaos: 'kaus',
  seksama: 'saksama', satay: 'sate', mengkomunikasikan: 'mengomunikasikan', walikota: 'wali kota', teoritis: 'teoretis', sendal: 'sandal',
  rejeki: 'rezeki', kadaluarsa: 'kedaluwarsa', goncangan: 'guncangan', Perancis: 'Prancis', mentolerir: 'menoleransi',
  personil: 'personel', hirarki: 'hierarki', kadaluwarsa: 'kedaluwarsa', termasyur: 'termasyhur', khidmad: 'khidmat', eunuk: 'kasim',
  // Typing mistakes and foreign spellings of CC-CIDICT.
  garisun: 'garnisun', teralahkan: 'terkalahkan', mengkrtik: 'mengkritik', eupemistik: 'eufemistik', semapor: 'semafor', sinekdoki: 'sinekdoke',
  transseksual: 'transeksual', encing: 'kencing', kriting: 'keriting', dublikat: 'duplikat', materai: 'meterai', sangggul: 'sanggul',
  kameli: 'kamelia', rumbutan: 'rambutan', flaminggo: 'flamingo', kepudang: 'kepodang', sardin: 'sarden', hyena: 'hiena', ensembel: 'ansambel',
  hareem: 'harem', kelasik: 'klasik', sadle: 'sadel', varians: 'varian', ellipsoid: 'elipsoid', aberrasi: 'aberasi', irradiasi: 'iradiasi',
  macerasi: 'maserasi', tinctur: 'tingtur', menthol: 'mentol', gabbro: 'gabro', trifthong: 'triftong', mammografi: 'mamografi', musicolog: 'musikolog',
  palaeontologi: 'paleontologi', dacron: 'dakron', millibar: 'milibar', tartarat: 'tartrat', nitrogiliserin: 'nitrogliserin', koloptil: 'koleoptil',
  kuininn: 'kuinin', bismuth: 'bismut', molybdenum: 'molibdenum', cesium: 'sesium', francium: 'fransium', lanthanum: 'lantanum', neodymium: 'neodimium',
  thorium: 'torium', rhodium: 'rodium', rhenium: 'renium', californium: 'kalifornium', candela: 'kandela', azimuth: 'azimut', bizar: 'aneh',
};
RULES.push([new RegExp(`(?<![\\p{L}-])(${Object.keys(BAKU).join('|')})(?![\\p{L}-])`, 'gu'), (m) => BAKU[m]]);
// k and p melt after me-: mengonsumsi, memopulerkan (KBBI); not mengkaji, mengkudu, and not before another consonant.
RULES.push([/(?<!\p{L})mengk(?=[aeiou])(?!aji|udu)/gu, 'meng'], [/(?<!\p{L})memp(?=o(?:pul|sis|li|sting|skan))/gu, 'mem']);
// "(bentuk terikat) mengirim; mengirim" and "plastik; plastik (istilah umum …)": two English words that got
// the same translation. Said once.
const once = (d) => {
  const parts = d.split('; '); const bare = (x) => x.replace(/^(\([^)]*\) )+/, '');
  if (parts.some((x) => x.split('(').length !== x.split(')').length)) return d;
  return parts.map((x, i) => {
    if (parts.some((y, j) => j < i && bare(y) === x)) return '';
    const longer = parts.find((y, j) => j > i && y.startsWith(`${bare(x)} (`) && y.endsWith(')'));
    return longer ? x.replace(bare(x), () => longer) : x;
  }).filter((x, i, all) => x && !all.some((y, j) => j < i && bare(y) === x)).join('; ');
};
for (const w of words.values()) w.defs = [...new Set(w.defs.map((d) => once(RULES.reduce((x, [re, to]) => x.replace(re, to), d))))];
// Meanings about Indonesia first: 泗水 is Surabaya before the Si River in Shandong.
for (const w of words.values()) {
  const id = w.defs.filter((d) => /Indonesia/.test(d));
  if (id.length && id.length < w.defs.length) w.defs = [...id, ...w.defs.filter((d) => !id.includes(d))];
}

// "Juga ditulis 元勳|元勋" at 元勋 says nothing once only the simplified form is shown.
const others = (w) => {
  const p = pinyinWord(w.p); const m = plainDefs(w.defs.join(' / '));
  const self = new RegExp(`^(juga ditulis|varian( lama)? dari) ${w.s}( ${p})?$`);
  return [p, m.split(' / ').filter((d) => !self.test(d)).join(' / ') || m];
};
const lines = [...words.values()].filter((w) => w.defs.length).sort((a, b) => b.rank - a.rank || a.n - b.n)
  .map((w) => [w.s, w.t === w.s ? '' : w.t, ...others(w), ...(w.en ? ['en'] : w.mark ? [w.mark] : w.xk ? ['xk'] : [])].join('\t'));
const english = lines.filter((l) => l.endsWith('\ten')).length;
// Their keys for scripts/cedict-id.tsv.
for (const w of words.values()) if (w.en && w.defs.length) console.log(`${w.s}|${w.p}\t${w.defs.join(' / ')}`);
const head = [
  '# CC-CIDICT (https://cidict.org/): terjemahan Indonesia oleh Harmony Mandarin dan komunitas, dari CC-CEDICT (https://cc-cedict.org/). CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/).',
  '# Kata yang belum ada di CC-CIDICT diterjemahkan untuk aplikasi ini dari CC-CEDICT (kolom ke-5 "xk"; daftarnya di scripts/cedict-id.tsv) atau ditulis untuknya (scripts/cedict-tambah.tsv; "xt", ungkapan "xf"); yang belum diterjemahkan berarti bahasa Inggris (kolom ke-5 "en"). Sisa bahasa Inggris dan terjemahan keliru dalam CC-CIDICT diperbaiki (scripts/cedict-fix.tsv). Disusun ulang dan diurutkan menurut kekerapan oleh scripts/cedict.js; entri varian dibuang.',
];
writeFileSync(join(root, 'web', 'kamus.txt'), `${head.join('\n')}\n${lines.join('\n')}\n`);
console.log(`web/kamus.txt: ${lines.length} entri, ${english} masih berbahasa Inggris`);
