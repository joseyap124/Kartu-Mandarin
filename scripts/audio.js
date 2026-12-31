// Builds web/audio/: recorded pronunciation for the words in web/decks.
//
//   node scripts/audio.js <audio-cmn checkout> <cedict.json> [--lanjut]
//
// <audio-cmn checkout>: https://github.com/hugolpz/audio-cmn (CC BY-SA; needs 96k/hsk and 64k/syllabs,
// the best versions it has: its 24k files lost nearly everything above 4 kHz). <cedict.json>: the
// CC-CEDICT data of the npm package cedict-json. Needs ffmpeg; takes about 10 minutes. --lanjut keeps the
// files that are there already (after a stop, or when only words were added).
// Which recording says which word (see web/lib/audio.js):
// - whole word, sure: CC-CEDICT knows the word with exactly one reading and it is the card's pinyin;
// - whole word, checked: the sound was compared with the card's pinyin by scripts/audio-pieces.py
//   ("whole" in scripts/audio-pieces.json; "skip" lists recordings that say something else);
// - made: put together from syllables cut out of other words of the same speaker ("made", same file);
// - heard as another word: a speech recogniser listened to every file of web/audio/w (scripts/voice.py kata). Where it
//   heard something else (任何 "shenghe"), scripts/audio-heard.json says what is used: other pieces of the same speaker
//   ("made"), or where those were not right either a voice made with Qwen3-TTS ("spoken": such a file is kept as it is;
//   UCAP=<folder with <word>.wav> makes it anew);
// - syllable recordings for every syllable the other words, the sentences of the readings and the words of the
//   dictionary (web/kamus.txt) need. A neutral-tone
//   syllable without its own recording is made from the 1st-tone recording of the same syllable,
//   lower, shorter and softer (audio-cmn removed most of its neutral-tone files as copies of tone 1).
// Every file is trimmed of silence and brought to the same loudness by one gain for the whole file:
// ffmpeg's loudnorm, used before, moved the loudness inside words this short.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { sylKeys, sandhi3, audioPlan, sentencePlan } from '../web/lib/audio.js';

const [src, cedictPath] = process.argv.slice(2);
if (!src || !cedictPath) { console.error('Pemakaian: node scripts/audio.js <audio-cmn> <cedict.json>'); process.exit(1); }
const OUT = new URL('../web/audio/', import.meta.url).pathname;
const PIECES = JSON.parse(readFileSync(new URL('./audio-pieces.json', import.meta.url), 'utf8'));
const HEARD = JSON.parse(readFileSync(new URL('./audio-heard.json', import.meta.url), 'utf8'));
const heard = new Set([...Object.keys(HEARD.made).map((k) => k.split(' ')[0]), ...Object.keys(HEARD.spoken)]);
const spokenFrom = (h) => join(process.env.UCAP || '', `${h}.wav`);
const spoken = new Map(Object.keys(HEARD.spoken).filter((h) => !process.env.UCAP || !existsSync(spokenFrom(h))).map((h) => [h, readFileSync(join(OUT, 'w', `${h}.mp3`))]));
const HAN = /\p{Script=Han}/u;

/* ---------- which recording for which word ---------- */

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

const wordFile = (h) => join(src, '96k/hsk', `cmn-${h}.mp3`);
// audio-cmn names ju4 "jv4" (and may do the same for qu, xu, yu): try both spellings.
const sylFile = (k) => {
  const a = join(src, '64k/syllabs', `cmn-${k}.mp3`);
  const b = join(src, '64k/syllabs', `cmn-${k.replace(/^([jqxy])u/, '$1v')}.mp3`);
  return existsSync(a) || !existsSync(b) ? a : b;
};

const index = { v: 2, w: {}, s: [] };
const jobs = []; // [file, (its path) => Promise]
const count = { sure: 0, checked: 0, made: 0, spoken: 0 };
const need = new Set(); // syllables
for (const [h, readings] of words) {
  for (const r of readings) {
    if (HEARD.spoken[h] === r) {
      index.w[h] = r;
      count.spoken++;
      jobs.push([`w/${h}.mp3`, (out) => (spoken.has(h) ? writeFileSync(out, spoken.get(h)) : whole(spokenFrom(h), out))]);
    }
    const dict = cedict.get(h);
    const long = [...h].length > 1;
    const sure = long && !PIECES.skip[h] && readings.size === 1 && dict?.size === 1 && [...dict][0] === mask(h, r);
    const real = !heard.has(h) && (sure || PIECES.whole[h] === r) && existsSync(wordFile(h));
    const parts = heard.has(h) ? HEARD.made[`${h} ${r}`] : PIECES.made[`${h} ${r}`];
    const cut = PIECES.cut[h]; // where the word is in a recording with a noise beside it
    if (HEARD.spoken[h] !== r && (real || parts)) {
      const name = index.w[h] ? `${h}2` : h; // a word whose cards have two readings: 地方 dìfang and dìfāng
      index.w[name] = r;
      count[!real ? 'made' : sure ? 'sure' : 'checked']++;
      jobs.push([`w/${name}.mp3`, (out) => (!real ? made(parts, out) : cut ? made([[h, ...cut, 1, 0, false]], out) : whole(wordFile(h), out))]);
      if (real) continue;
    }
    // The syllables of a made word too: sentences and own cards may need them.
    const keys = sandhi3(r.split(' '));
    if (keys.length === [...h].length) keys.forEach((k) => need.add(k));
  }
}
// The Pinyin and Hanzi lessons name the syllables they play.
const writing = readFileSync(new URL('../web/writing.json', import.meta.url), 'utf8');
for (const [, k] of writing.matchAll(/"([a-z]+[1-4])"/g)) need.add(k);
for (const [, p] of writing.matchAll(/"([a-zü]*[\u00e0-\u01dc][a-zü]*)"/g)) {
  const keys = sylKeys(p);
  if (keys?.length === 1 && /[1-4]$/.test(keys[0])) need.add(keys[0]);
}
// What the sentences need besides: words said by their syllables, and 3rd tones changed before the next word.
const sentences = JSON.parse(readFileSync(new URL('../web/readings.json', import.meta.url), 'utf8')).flatMap((r) => r.ps.flat()).map((s) => s[1]);
const every = readdirSync(join(src, '64k/syllabs')).map((f) => f.replace(/^cmn-|\.mp3$/g, '').replace(/^([jqxy])v/, '$1u'));
const full = { w: index.w, s: [...every, ...every.filter((k) => k.endsWith('1')).map((k) => k.replace('1', '5'))] };
for (const s of sentences) for (const part of sentencePlan(s, full) || []) for (const k of part.syl || []) need.add(k);
// The words of the dictionary (Cari Kata), which are said by their syllables too. What nobody recorded is left to the device voice.
const recorded = new Set(full.s);
for (const line of readFileSync(new URL('../web/kamus.txt', import.meta.url), 'utf8').split('\n')) {
  const [h, , p] = line.split('\t');
  const keys = p ? sylKeys(p) : [];
  if (keys.length === [...h].length) sandhi3(keys).forEach((k) => { if (recorded.has(k)) need.add(k); });
}
const syl = { own: 0, neutral: 0, missing: [] };
for (const k of need) {
  const own = existsSync(sylFile(k));
  const from1 = !own && k.endsWith('5') && existsSync(sylFile(`${k.slice(0, -1)}1`));
  if (!own && !from1) { syl.missing.push(k); continue; }
  index.s.push(k);
  syl[own ? 'own' : 'neutral']++;
  jobs.push([`s/${k}.mp3`, (out) => (own ? whole(sylFile(k), out) : neutral(sylFile(`${k.slice(0, -1)}1`), out))]);
}
index.s.sort();

/* ---------- sound ---------- */

const LEVEL = 0.141; // -17 dB
const PEAK = 0.8;

const read = (file, rate, filter = 'anull') => new Promise((ok, bad) => {
  execFile('ffmpeg', ['-v', 'error', '-i', file, '-af', filter, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'], { encoding: 'buffer', maxBuffer: 1 << 27 }, (e, out) => {
    if (e) bad(e); else ok(new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3))));
  });
});
/** The level of every 10 ms of x. */
function steps(x, rate) {
  const n = Math.round(rate / 100);
  const e = [];
  for (let i = 0; i + n <= x.length; i += n) { let q = 0; for (let k = i; k < i + n; k++) q += x[k] * x[k]; e.push(Math.sqrt(q / n)); }
  return e;
}
/** Loudness of the speech in x: the steps above a tenth of the loudest one. */
function level(x, rate) {
  const e = steps(x, rate);
  const top = Math.max(...e);
  const loud = e.filter((v) => v > top * 0.1);
  return Math.sqrt(loud.reduce((a, v) => a + v * v, 0) / loud.length);
}
/**
 * Cuts the silence at both ends; 40 ms before and 60 ms after the speech are kept. From where it is
 * clearly loud (30 ms in a row) speech is followed outwards while it stays above the recording's own noise:
 * a soft h or f and a fading end belong to it. Against the syllables the aligner of audio-pieces.py finds in
 * 4,300 words, 0.7% start more than 40 ms into the first one and 0.4% keep more than 100 ms before it.
 */
function trim(x, rate) {
  const e = steps(x, rate);
  const up = [...e].sort((p, q) => p - q);
  const top = up.at(-1);
  const limit = Math.max(top * 0.007, Math.min(up[Math.floor(up.length / 20)] * 2.5, top * 0.03));
  const loud = (i) => e[i] > top * 0.06 && e[i + 1] > top * 0.06 && e[i + 2] > top * 0.06;
  let a = 0; let b = e.length;
  while (a < b && !loud(a)) a++;
  while (b > a && !loud(b - 3)) b--;
  if (a >= b) return x;
  while (a > 0 && (e[a - 1] > limit || e[a - 2] > limit)) a--;
  while (b < e.length && (e[b] > limit || e[b + 1] > limit)) b++;
  const n = Math.round(rate / 100);
  return x.slice(Math.max(0, (a - 4) * n), Math.min(x.length, (b + 6) * n));
}
/** Fades both ends, sets the loudness and writes an MP3 (about 40 kbps while someone speaks, up to 11 kHz). */
async function write(x, rate, out, { fadeIn = 0.005, fadeOut = 0.015, soft = 1 } = {}) {
  const a = Math.round(fadeIn * rate); const b = Math.round(fadeOut * rate);
  for (let i = 0; i < a; i++) x[i] *= i / a;
  for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b;
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const gain = Math.min(LEVEL / level(x, rate), PEAK / peak) * soft;
  const encode = (g) => new Promise((ok, bad) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', '-', '-ar', '24000', '-c:a', 'libmp3lame', '-q:a', '7', '-id3v2_version', '0', '-f', 'mp3', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    p.on('error', bad);
    p.on('close', (c) => (c ? bad(new Error(`ffmpeg: ${out}`)) : ok()));
    p.stdin.end(Buffer.from(x.map((v) => v * g).buffer));
  });
  // Compression can lift a peak above the limit, where players cut it off: then softer, until it fits.
  for (let g = gain, i = 0; i < 5; i++) {
    await encode(g);
    const high = (await read(out, 24000)).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    if (high <= 0.95) return;
    g *= 0.9 / high;
  }
}
const whole = async (file, out) => write(trim(await read(file, 24000), 24000), 24000, out);
/** About 3 semitones lower, a little over half as long, and softer. */
const neutral = async (file, out) => write(trim(await read(file, 22050, `aresample=22050,asetrate=${22050 * 0.84},aresample=22050,atempo=1.5,atempo=1.44`), 22050), 22050, out, { soft: 0.63 });
/**
 * A made word: [[word, from, to, gain, overlap with the part before, voice goes on?], ...], in samples of
 * the source at 22,050 Hz. The same as render() in audio-pieces.py, which judged the result.
 */
async function made(parts, out) {
  let y = new Float32Array(0);
  for (const [h, from, to, gain, overlap, voiced] of parts) {
    const x = (await read(wordFile(h), 22050)).slice(from, to).map((v) => v * gain);
    const at = y.length - overlap;
    const z = new Float32Array(at + x.length);
    z.set(y); // the overlap is written again below
    for (let i = 0; i < x.length; i++) {
      const w = i < overlap ? i / Math.max(1, overlap - 1) : 1;
      if (i < overlap) z[at + i] = y[at + i] * (voiced ? 1 - w : Math.sqrt(1 - w)) + x[i] * (voiced ? w : Math.sqrt(w)); else z[at + i] = x[i];
    }
    y = z;
  }
  return write(y, 22050, out, { fadeIn: 0.012, fadeOut: 0.03 });
}

const again = !process.argv.includes('--lanjut');
if (again) rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'w'), { recursive: true });
mkdirSync(join(OUT, 's'), { recursive: true });
let at = 0;
await Promise.all(Array.from({ length: availableParallelism() }, async () => {
  while (at < jobs.length) {
    const [file, make] = jobs[at++];
    const out = join(OUT, file);
    if (!again && existsSync(out)) continue;
    await make(`${out}.part`);
    renameSync(`${out}.part`, out); // never half a file
  }
}));
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index));
writeFileSync(join(OUT, 'CREDITS.txt'), `Rekaman suara di folder ini berlisensi CC BY-SA, seperti yang dinyatakan proyek sumbernya
(versi lisensinya tidak disebutkan; lihat https://github.com/hugolpz/audio-cmn dan
http://packs.shtooka.net/cmn-caen-tan/readme.txt).
Sumber: proyek audio-cmn (https://github.com/hugolpz/audio-cmn), dikelola Hugo Lopez (PLIDAM, INALCO).
- w/ (kata): suara Yue Tan, dari proyek Shtooka (http://packs.shtooka.net/cmn-caen-tan/).
- s/ (suku kata): suara Chen Wang.
Perubahan: hening di awal dan akhir dipotong, volume disamakan, dikodekan ulang ke MP3 24 kHz.
${count.made} kata di w/ yang tidak ada rekamannya disusun dari potongan rekaman kata lain Yue Tan. Daftar kata
dan potongannya: "made" di https://github.com/joseyap124/Kartu-Mandarin/blob/main/scripts/audio-pieces.json
dan audio-heard.json. ${count.spoken} kata lain ("spoken" di audio-heard.json) diucapkan suara buatan
Qwen3-TTS (Apache-2.0), karena rekamannya terdengar seperti kata lain.
Suku kata bernada netral yang tidak ada rekamannya dibuat dari rekaman nada 1 suku kata yang sama
(nada diturunkan, dipendekkan, dan dipelankan).
`);

// Coverage of every card.
const by = { word: 0, syl: 0 }; const none = []; const joined = [];
for (const [h, readings] of words) for (const r of readings) {
  const plan = audioPlan(h, r, index);
  if (plan?.word) by.word++; else if (plan?.syl) { by.syl++; if (plan.syl.length > 1) joined.push(h); } else none.push(`${h} ${r}`);
}
console.log(`Kata: ${count.sure} rekaman utuh, ${count.checked} rekaman utuh yang bacaannya diperiksa, ${count.made} disusun dari potongan, ${count.spoken} suara buatan`);
console.log('Suku kata:', syl.own, 'rekaman asli,', syl.neutral, 'nada netral buatan, tidak ada:', syl.missing.join(' ') || '-');
console.log(`Cakupan kalimat bacaan: ${((100 * sentences.filter((s) => sentencePlan(s, index)).length) / sentences.length).toFixed(1)}% dari ${sentences.length}`);
console.log(`Cakupan kartu: ${by.word} kata, ${by.syl} suku kata (${joined.length} di antaranya kata yang masih dirangkai), ${none.length} memakai suara perangkat`);
console.log('   dirangkai:', joined.join(' '));
if (none.length) console.log('   suara perangkat:', none.join(', '));
