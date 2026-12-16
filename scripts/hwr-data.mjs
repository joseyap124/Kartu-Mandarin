// Builds web/hwr.txt, the templates for "search by drawing a hanzi": the stroke medians of every
// character in Make Me A Hanzi (via hanzi-writer-data, Arphic Public License; see web/hanzi/ARPHICPL.TXT),
// each stroke resampled to POINTS points on a 64 x 64 grid, y pointing down.
//   node scripts/hwr-data.mjs [jieba.dict.utf8]
// With the jieba word list the lines are ordered by how common the character is (the recognizer
// uses the order to break near ties); without it they are ordered by code point.
// Line format: <char><TAB><stroke> <stroke> ...   where a stroke is POINTS pairs of ALPHABET letters (x, y).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { POINTS, ALPHABET, resample } from '../web/lib/hwr.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules/hanzi-writer-data');
const freq = new Map();
if (process.argv[2]) {
  for (const line of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
    const [w, n] = line.split(' ');
    if (!w || !n) continue;
    for (const ch of w) freq.set(ch, (freq.get(ch) || 0) + Number(n));
  }
}
const q = (v) => ALPHABET[Math.max(0, Math.min(63, Math.round((v / 1024) * 64 - 0.5)))];
const rows = [];
for (const f of fs.readdirSync(src)) {
  if (!f.endsWith('.json') || f === 'all.json') continue;
  const ch = f.slice(0, -5);
  if ([...ch].length !== 1 || !/\p{Script=Han}/u.test(ch)) continue;
  const { medians } = JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
  // Make Me A Hanzi puts y up with the baseline at 900; flip it so y points down like a canvas.
  const strokes = medians.map((m) => resample(m.map(([x, y]) => [x, 900 - y])).map(([x, y]) => q(x) + q(y)).join(''));
  rows.push([ch, strokes.join(' '), freq.get(ch) || 0]);
}
rows.sort((a, b) => b[2] - a[2] || a[0].codePointAt(0) - b[0].codePointAt(0));
const head = '# Garis tengah goresan dari Make Me A Hanzi (https://github.com/skishore/makemeahanzi), Arphic Public License (hanzi/ARPHICPL.TXT).\n';
fs.writeFileSync(path.join(root, 'web/hwr.txt'), head + rows.map(([ch, s]) => `${ch}\t${s}`).join('\n') + '\n');
console.log(`${rows.length} hanzi -> web/hwr.txt (${Math.round(fs.statSync(path.join(root, 'web/hwr.txt')).size / 1024)} KB), ${POINTS} titik per goresan`);
