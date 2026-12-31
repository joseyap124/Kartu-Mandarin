// How often web/lib/tone.js hears the right tone, measured on the app's native recordings
// (web/audio/w: words by one speaker; web/audio/s: syllables by another). Needs ffmpeg.
//   node scripts/tone-eval.js [limit] [--dump file.json]
// Expected tones are the spoken ones: 3rd-tone sandhi (你好 ni2 hao3) and the changes of 不 and 一.
// Neutral tones are not scored (the app does not judge them either), nor are the syllable
// recordings of neutral tones, some of which were made from 1st-tone recordings, nor words put together
// from pieces (scripts/audio-pieces.py): their pieces were chosen by how their tones sound; nor the voices made with a model.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { hearTones, spokenTones } from '../web/lib/tone.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const args = process.argv.slice(2);
const limit = Number(args.find((a) => /^\d+$/.test(a))) || Infinity;
const dumpAt = args.indexOf('--dump');
const dump = dumpAt >= 0 ? args[dumpAt + 1] : '';
const SR = 16000;
const index = JSON.parse(readFileSync(join(root, 'web', 'audio', 'index.json'), 'utf8'));

function samples(file) {
  const buf = execFileSync('ffmpeg', ['-v', 'quiet', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 26 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4);
}

const { made } = JSON.parse(readFileSync(join(root, 'scripts', 'audio-pieces.json'), 'utf8'));
const heard = JSON.parse(readFileSync(join(root, 'scripts', 'audio-heard.json'), 'utf8')); // words whose own recording is not used
const items = [];
for (const [name, py] of Object.entries(index.w)) {
  const h = name.replace(/2$/, '');
  if (!made[`${h} ${py}`] && !heard.made[`${h} ${py}`] && heard.spoken[h] !== py) items.push({ file: join(root, 'web', 'audio', 'w', `${name}.mp3`), h, want: spokenTones(h, py.split(' ')), kind: 'w' });
}
for (const k of index.s || []) if (!k.endsWith('5')) items.push({ file: join(root, 'web', 'audio', 's', `${k}.mp3`), h: k, want: [Number(k.slice(-1))], kind: 's' });
const todo = items.filter((x) => existsSync(x.file)).slice(0, limit);

// Every core takes each n-th file; `rows` come back in the order of `todo`.
const n = availableParallelism();
if (!isMainThread) {
  parentPort.postMessage(todo.filter((_, i) => i % n === workerData).map((it) => {
    const got = hearTones(samples(it.file), SR, it.want.length);
    return { h: it.h, kind: it.kind, want: it.want, got: got && got.map((g) => g.tone), c: got && got.map((g) => g.contour && g.contour.map((v) => Math.round(v * 10) / 10)) };
  }));
} else {
  const parts = await Promise.all(Array.from({ length: n }, (_, k) => new Promise((ok, bad) => {
    const w = new Worker(fileURLToPath(import.meta.url), { argv: args, workerData: k });
    w.on('message', ok); w.on('error', bad);
  })));
  const rows = todo.map((_, i) => parts[i % n][Math.floor(i / n)]);
  const conf = {};
  const tally = { w: [0, 0], s: [0, 0] };
  const words = [0, 0];
  let unsplit = 0;
  for (const { kind, want, got } of rows) {
    if (!got) { unsplit++; continue; }
    let allOk = true;
    want.forEach((w, i) => {
      if (w === 5) return;
      conf[`${w}>${got[i]}`] = (conf[`${w}>${got[i]}`] || 0) + 1;
      tally[kind][1]++;
      if (got[i] === w) tally[kind][0]++; else allOk = false;
    });
    if (kind === 'w') { words[1]++; if (allOk) words[0]++; }
  }
  const pct = ([a, b]) => (b ? `${((100 * a) / b).toFixed(1)}% (${a}/${b})` : '-');
  console.log(`suku kata dalam kata: ${pct(tally.w)}; suku kata tunggal: ${pct(tally.s)}; kata benar semua: ${pct(words)}; tidak terpotong: ${unsplit}`);
  for (const w of [1, 2, 3, 4]) console.log(`nada ${w} →`, [0, 1, 2, 3, 4].map((g) => `${g}:${conf[`${w}>${g}`] || 0}`).join('  '));
  if (dump) writeFileSync(dump, JSON.stringify(rows));
}
