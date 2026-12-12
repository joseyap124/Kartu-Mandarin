// Builds web/audio/: recorded pronunciation for the words in web/decks.
//
//   node scripts/audio.js <audio-cmn checkout> <cedict.json>
//
// <audio-cmn checkout>: https://github.com/hugolpz/audio-cmn (CC BY-SA; needs 24k-abr/hsk and
// 24k-abr/syllabs). <cedict.json>: the CC-CEDICT data of the npm package cedict-json.
// Needs ffmpeg. Rules (see web/lib/audio.js):
// - a whole-word recording is kept only when CC-CEDICT knows the word with exactly one reading,
//   that reading is the card's pinyin, and no card gives the word another pinyin;
// - syllable recordings are kept for every syllable the other words need. A neutral-tone
//   syllable without its own recording is made from the 1st-tone recording of the same syllable,
//   lower and shorter (audio-cmn removed most of its neutral-tone files as copies of tone 1);
// - every file is trimmed of silence and brought to the same loudness.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { sylKeys, sandhi3, audioPlan } from '../web/lib/audio.js';

const [src, cedictPath] = process.argv.slice(2);
if (!src || !cedictPath) { console.error('Pemakaian: node scripts/audio.js <audio-cmn> <cedict.json>'); process.exit(1); }
const OUT = new URL('../web/audio/', import.meta.url).pathname;
const HAN = /\p{Script=Han}/u;

// Words of every set, with each pinyin a card gives them.
const words = new Map();
const addDeck = (file) => {
  for (const c of JSON.parse(readFileSync(file, 'utf8')).cards || []) {
    const h = String(c.h).trim();
    if (!HAN.test(h) || !c.p) continue;
    if (!words.has(h)) words.set(h, new Set());
    for (const p of String(c.p).split('/')) words.get(h).add(sylKeys(p).join(' '));
  }
};
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((e) => {
  const p = join(dir, e.name);
  if (e.isDirectory()) walk(p); else if (e.name.endsWith('.json') && e.name !== 'index.json') addDeck(p);
});
walk(new URL('../web/decks/', import.meta.url).pathname);

// CC-CEDICT readings, in the same form: "ni3 hao3". 不 and 一 change tone with the next syllable,
// and cards write the changed tone, so their tone is left out of the comparison.
const cedict = new Map();
const mask = (h, keys) => keys.split(' ').map((k, i) => ('不一'.includes([...h][i]) ? k.replace(/\d$/, '*') : k)).join(' ');
for (const e of JSON.parse(readFileSync(cedictPath, 'utf8'))) {
  // Erhua: CC-CEDICT writes 儿 as its own syllable (dian3 r5); cards join it (diǎnr → dianr3).
  const keys = e.pinyin.toLowerCase().replace(/u:/g, 'v').split(/\s+/).map((s) => (/\d$/.test(s) ? s : `${s}5`)).join(' ').replace(/([a-z]+)(\d) r5\b/g, '$1r$2');
  if (!cedict.has(e.simplified)) cedict.set(e.simplified, new Set());
  cedict.get(e.simplified).add(mask(e.simplified, keys));
}

const wordFile = (h) => join(src, '24k-abr/hsk', `cmn-${h}.mp3`);
// audio-cmn names ju4 "jv4" (and may do the same for qu, xu, yu): try both spellings.
const sylFile = (k) => {
  const a = join(src, '24k-abr/syllabs', `cmn-${k}.mp3`);
  const b = join(src, '24k-abr/syllabs', `cmn-${k.replace(/^([jqxy])u/, '$1v')}.mp3`);
  return existsSync(a) || !existsSync(b) ? a : b;
};

const index = { v: 1, w: {}, s: [] };
const report = { word: 0, notOne: 0, differs: 0, twoOnCards: 0, noFile: 0 };
for (const [h, readings] of words) {
  if ([...h].length < 2) continue;
  if (!existsSync(wordFile(h))) { report.noFile++; continue; }
  if (readings.size !== 1) { report.twoOnCards++; continue; }
  const ours = [...readings][0];
  const dict = cedict.get(h);
  if (!dict || dict.size !== 1) { report.notOne++; continue; }
  if ([...dict][0] !== mask(h, ours)) { report.differs++; continue; }
  index.w[h] = ours;
  report.word++;
}

// Syllables the rest need.
const need = new Set();
for (const [h, readings] of words) {
  for (const r of readings) {
    if (index.w[h] === r) continue;
    const keys = sandhi3(r.split(' '));
    if (keys.length === [...h].length) keys.forEach((k) => need.add(k));
  }
}
const made = { own: 0, neutral: 0, missing: [] };
for (const k of need) {
  if (existsSync(sylFile(k))) { index.s.push(k); made.own++; } else if (k.endsWith('5') && existsSync(sylFile(`${k.slice(0, -1)}1`))) { index.s.push(k); made.neutral++; } else made.missing.push(k);
}
index.s.sort();

// Audio: trim silence at both ends, same loudness, mono mp3.
const TRIM = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse';
const LOUD = 'loudnorm=I=-18:TP=-2:LRA=11';
const ff = (input, filter, out) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-af', filter, '-ac', '1', '-ar', '22050', '-c:a', 'libmp3lame', '-b:a', '40k', out]);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'w'), { recursive: true });
mkdirSync(join(OUT, 's'), { recursive: true });
for (const h of Object.keys(index.w)) ff(wordFile(h), `${TRIM},${LOUD}`, join(OUT, 'w', `${h}.mp3`));
for (const k of index.s) {
  if (existsSync(sylFile(k))) ff(sylFile(k), `${TRIM},${LOUD}`, join(OUT, 's', `${k}.mp3`));
  // Neutral tone: about 3 semitones lower and a little over half as long, a bit softer.
  else ff(sylFile(`${k.slice(0, -1)}1`), `${TRIM},asetrate=22050*0.84,aresample=22050,atempo=1.5,atempo=1.44,volume=-4dB,${LOUD}`, join(OUT, 's', `${k}.mp3`));
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
writeFileSync(join(OUT, 'CREDITS.txt'), `Rekaman suara di folder ini berlisensi CC BY-SA, seperti yang dinyatakan proyek sumbernya
(versi lisensinya tidak disebutkan; lihat https://github.com/hugolpz/audio-cmn dan
http://packs.shtooka.net/cmn-caen-tan/readme.txt).
Sumber: proyek audio-cmn (https://github.com/hugolpz/audio-cmn), dikelola Hugo Lopez (PLIDAM, INALCO).
- w/ (kata): suara Yue Tan, dari proyek Shtooka (http://packs.shtooka.net/cmn-caen-tan/).
- s/ (suku kata): suara Chen Wang.
Perubahan: hening di awal dan akhir dipotong, volume disamakan, dikodekan ulang ke MP3 40 kbps.
Suku kata bernada netral yang tidak ada rekamannya dibuat dari rekaman nada 1 suku kata yang sama
(nada diturunkan dan dipendekkan).
`);

// Coverage of every card.
let byWord = 0; let bySyl = 0; const none = [];
for (const [h, readings] of words) for (const r of readings) {
  const plan = audioPlan(h, r.replace(/(\d)/g, '$1'), { ...index, sset: new Set(index.s) });
  if (plan?.word) byWord++; else if (plan?.syl) bySyl++; else none.push(`${h} ${r}`);
}
console.log('Rekaman kata dipakai:', report.word, '| tidak dipakai: bacaan di CC-CEDICT tidak tunggal', report.notOne, ', berbeda dengan kartu', report.differs, ', dua bacaan di kartu', report.twoOnCards, ', tidak ada file', report.noFile);
console.log('Suku kata:', made.own, 'rekaman asli,', made.neutral, 'nada netral buatan, tidak ada:', made.missing.join(' ') || '-');
console.log(`Cakupan kartu: ${byWord} kata utuh, ${bySyl} per suku kata, ${none.length} memakai suara perangkat`);
if (none.length) console.log('  ', none.slice(0, 40).join(', '));
