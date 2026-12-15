// How often web/lib/tone.js hears the right tone, measured on the app's native recordings
// (web/audio/w: words by one speaker; web/audio/s: syllables by another). Needs ffmpeg.
//   node scripts/tone-eval.js [limit] [--dump file.json]
// Expected tones are the spoken ones: 3rd-tone sandhi (你好 ni2 hao3) and the changes of 不 and 一.
// Neutral tones are not scored (the app does not judge them either), nor are the syllable
// recordings of neutral tones, some of which were made from 1st-tone recordings.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

const spoken = (h, keys) => spokenTones(h, keys);

const items = [];
for (const [h, py] of Object.entries(index.w)) items.push({ file: join(root, 'web', 'audio', 'w', `${h}.mp3`), h, want: spoken(h, py.split(' ')), kind: 'w' });
for (const k of index.s || []) if (!k.endsWith('5')) items.push({ file: join(root, 'web', 'audio', 's', `${k}.mp3`), h: k, want: [Number(k.slice(-1))], kind: 's' });

const conf = {};
const tally = { w: [0, 0], s: [0, 0] };
const words = { w: [0, 0] };
let unsplit = 0;
const rows = [];
for (const it of items.filter((x) => existsSync(x.file)).slice(0, limit)) {
  const x = samples(it.file);
  const got = hearTones(x, SR, it.want.length);
  if (!got) { unsplit++; if (dump) rows.push({ ...it, got: null }); continue; }
  let allOk = true;
  it.want.forEach((w, i) => {
    if (w === 5) return;
    const g = got[i].tone;
    conf[`${w}>${g}`] = (conf[`${w}>${g}`] || 0) + 1;
    tally[it.kind][1]++;
    if (g === w) tally[it.kind][0]++; else allOk = false;
  });
  if (it.kind === 'w') { words.w[1]++; if (allOk) words.w[0]++; }
  if (dump) rows.push({ h: it.h, kind: it.kind, want: it.want, got: got.map((g) => g.tone), c: got.map((g) => g.contour && g.contour.map((v) => Math.round(v * 10) / 10)) });
}
const pct = ([a, b]) => (b ? `${((100 * a) / b).toFixed(1)}% (${a}/${b})` : '-');
console.log(`suku kata dalam kata: ${pct(tally.w)}; suku kata tunggal: ${pct(tally.s)}; kata benar semua: ${pct(words.w)}; tidak terpotong: ${unsplit}`);
for (const w of [1, 2, 3, 4]) console.log(`nada ${w} →`, [0, 1, 2, 3, 4].map((g) => `${g}:${conf[`${w}>${g}`] || 0}`).join('  '));
if (dump) writeFileSync(dump, JSON.stringify(rows));
