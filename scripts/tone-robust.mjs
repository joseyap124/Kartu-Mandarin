// How web/lib/tone.js copes with poor recordings: the app's native recordings (500 whole words drawn at
// random, and the syllable recordings) under simulated conditions: background noise, a phone
// microphone and codec, a room echo, a higher or lower voice, faster or slower speech.
// Needs ffmpeg with the rubberband filter.
//   node scripts/tone-robust.mjs [nWords] [condition name prefixes...]
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const ROOT = join(fileURLToPath(import.meta.url), '..', '..');
const { hearTones, spokenTones, signalToNoise, MIN_SNR } = await import(join(ROOT, 'web/lib/tone.js'));
const SR = 16000;
const CACHE = join(tmpdir(), 'kartu-tone-pcm');
mkdirSync(CACHE, { recursive: true });
const index = JSON.parse(readFileSync(join(ROOT, 'web/audio/index.json'), 'utf8'));
const args = process.argv.slice(2);
const nWords = Number(args[0]) || 500;
const only = args.slice(1);

let seed = 7;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const gauss = () => { let u = 0; let v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

function pcm(file) {
  const key = join(CACHE, `${Buffer.from(`${file} ${statSync(file).mtimeMs}`).toString('base64url').slice(-80)}.f32`);
  let buf;
  if (existsSync(key)) buf = readFileSync(key);
  else { buf = execFileSync('ffmpeg', ['-v', 'quiet', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 }); writeFileSync(key, buf); }
  return new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
}
function ff(x, filters, codec) {
  const inp = Buffer.from(x.buffer, x.byteOffset, x.length * 4);
  const pre = ['-v', 'quiet', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-'];
  let out;
  if (codec) {
    const enc = execFileSync('ffmpeg', [...pre, ...(filters ? ['-af', filters] : []), ...codec, '-f', 'ogg', '-'], { input: inp, maxBuffer: 1 << 26 });
    out = execFileSync('ffmpeg', ['-v', 'quiet', '-i', '-', '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { input: enc, maxBuffer: 1 << 26 });
  } else out = execFileSync('ffmpeg', [...pre, '-af', filters, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { input: inp, maxBuffer: 1 << 26 });
  return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.length));
}
const rms = (x) => { let e = 0; let n = 0; for (const v of x) { e += v * v; n++; } return Math.sqrt(e / Math.max(1, n)); };
// Speech level: RMS of the loudest half of 20 ms frames.
function speechRms(x) {
  const fr = [];
  for (let i = 0; i + 320 <= x.length; i += 320) fr.push(rms(x.subarray(i, i + 320)));
  fr.sort((a, b) => b - a);
  const top = fr.slice(0, Math.max(1, fr.length >> 1));
  return Math.sqrt(top.reduce((a, b) => a + b * b, 0) / top.length);
}
function addNoise(x, snr, noise) {
  const s = speechRms(x);
  const n = noise || Float32Array.from({ length: x.length }, gauss);
  const k = s / (rms(n) * 10 ** (snr / 20));
  // Lead-in of noise, as a real recording starts before the word.
  const pad = 4000;
  const y = new Float32Array(x.length + 2 * pad);
  for (let i = 0; i < y.length; i++) y[i] = (i >= pad && i < pad + x.length ? x[i - pad] : 0) + k * n[i % n.length];
  return y;
}
function pink(len) {
  let b0 = 0; let b1 = 0; let b2 = 0;
  return Float32Array.from({ length: len }, () => { const w = gauss(); b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; return b0 + b1 + b2 + w * 0.1848; });
}

const items = [];
const { made } = JSON.parse(readFileSync(join(ROOT, 'scripts/audio-pieces.json'), 'utf8')); // words put together from pieces are left out
const wordsAll = Object.entries(index.w).filter(([h, py]) => !h.endsWith('2') && !made[`${h} ${py}`]);
const pickW = wordsAll.map((w) => [rnd(), w]).sort((a, b) => a[0] - b[0]).slice(0, nWords).map((x) => x[1]);
for (const [h, py] of pickW) items.push({ file: join(ROOT, 'web/audio/w', `${h}.mp3`), h, want: spokenTones(h, py.split(' ')), kind: 'w' });
for (const k of index.s || []) if (!k.endsWith('5')) items.push({ file: join(ROOT, 'web/audio/s', `${k}.mp3`), h: k, want: [Number(k.slice(-1))], kind: 's' });
const live = items.filter((x) => existsSync(x.file));
const babblePool = wordsAll.slice(0, 300).map(([h]) => join(ROOT, 'web/audio/w', `${h}.mp3`)).filter(existsSync);
function babble(len) {
  const y = new Float32Array(len);
  for (let k = 0; k < 4; k++) {
    let at = Math.floor(rnd() * 3000);
    while (at < len) {
      const z = pcm(babblePool[Math.floor(rnd() * babblePool.length)]);
      for (let i = 0; i < z.length && at + i < len; i++) y[at + i] += z[i];
      at += z.length;
    }
  }
  return y;
}

const C = {
  bersih: (x) => x,
  'putih 20dB': (x) => addNoise(x, 20),
  'putih 10dB': (x) => addNoise(x, 10),
  'putih 5dB': (x) => addNoise(x, 5),
  'kipas 10dB': (x) => addNoise(x, 10, pink(x.length + 8000)),
  'kipas 0dB': (x) => addNoise(x, 0, pink(x.length + 8000)),
  'keramaian 15dB': (x) => addNoise(x, 15, babble(x.length + 8000)),
  'keramaian 5dB': (x) => addNoise(x, 5, babble(x.length + 8000)),
  'HP (300-3400 Hz, opus 12k)': (x) => ff(x, 'highpass=f=300,lowpass=f=3400', ['-c:a', 'libopus', '-b:a', '12k']),
  'HP + kipas 10dB': (x) => ff(addNoise(x, 10, pink(x.length + 8000)), 'highpass=f=300,lowpass=f=3400', ['-c:a', 'libopus', '-b:a', '12k']),
  gema: (x) => ff(x, 'aecho=0.8:0.7:40|90|150:0.4|0.3|0.2'),
  'pelan (x0.02)': (x) => x.map((v) => v * 0.02),
  'pecah (x8)': (x) => x.map((v) => Math.max(-1, Math.min(1, v * 8))),
  'suara +6 st': (x) => ff(x, 'rubberband=pitch=1.4142'),
  'suara -5 st': (x) => ff(x, 'rubberband=pitch=0.7492'),
  'lambat x0.75': (x) => ff(x, 'atempo=0.75'),
  'cepat x1.35': (x) => ff(x, 'atempo=1.35'),
};


function measure(name) {
  seed = 99;
  const t = { w: [0, 0], s: [0, 0], unsplit: 0, words: [0, 0], noisy: 0 };
  for (const it of live) {
    const x = C[name](pcm(it.file));
    if (signalToNoise(x, SR) < MIN_SNR) t.noisy++;
    const got = hearTones(x, SR, it.want.length);
    if (!got) { t.unsplit++; continue; }
    let all = true;
    it.want.forEach((w, i) => { if (w === 5) return; t[it.kind][1]++; if (got[i].tone === w) t[it.kind][0]++; else all = false; });
    if (it.kind === 'w') { t.words[1]++; if (all) t.words[0]++; }
  }
  const p = ([a, b]) => (b ? (100 * a / b).toFixed(1) : '-');
  return `${name.padEnd(28)} suku kata dalam kata ${p(t.w).padStart(5)}%  tunggal ${p(t.s).padStart(5)}%  kata utuh ${p(t.words).padStart(5)}%  gagal potong ${t.unsplit}  ditolak karena bising ${p([t.noisy, live.length])}%`;
}

if (!isMainThread) parentPort.postMessage(measure(workerData));
else {
  for (const it of live) pcm(it.file); // decoded once, for all
  const names = Object.keys(C).filter((name) => !only.length || only.some((o) => name.startsWith(o)));
  const done = [];
  let at = 0;
  await Promise.all(Array.from({ length: availableParallelism() }, async () => {
    while (at < names.length) {
      const i = at++;
      done[i] = await new Promise((ok, bad) => { const w = new Worker(fileURLToPath(import.meta.url), { argv: args, workerData: names[i] }); w.on('message', ok); w.on('error', bad); });
    }
  }));
  done.forEach((line) => console.log(line));
}
