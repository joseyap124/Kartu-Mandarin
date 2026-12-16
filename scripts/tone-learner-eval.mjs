// How the app judges simulated learners (made by scripts/tone-learner.py): right tones that are
// called wrong, and wrong tones that pass. Verdicts as in the app's toneFb: tepat, kurang jelas, salah.
//   node scripts/tone-learner-eval.mjs <dir of tone-learner.py>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { hearTones } from '../web/lib/tone.js';
const items = JSON.parse(readFileSync(join(process.argv[2], 'labels.json'), 'utf8'));
const verdict = (w, g, n, alt) => (g === w ? 'ok' : !g || (n > 1 && [3, 4].includes(w) && [3, 4].includes(g)) || alt.includes(w) ? 'warn' : 'bad');
const T = {};
const add = (k, v) => { T[k] ||= { ok: 0, warn: 0, bad: 0, n: 0, heard: 0 }; T[k][v]++; T[k].n++; };
let fail = 0;
for (const it of items) {
  const b = readFileSync(join(process.argv[2], it.file.split('/').pop()));
  const x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const got = hearTones(x, 16000, it.n);
  if (!got) { fail++; continue; }
  it.want.forEach((w, i) => {
    const right = it.said[i] === w;
    const key = `${it.n === 1 ? 'tunggal' : 'dua'} ${right ? (it.kind === 'lemah' ? 'benar-lemah' : 'benar') : 'salah'}`;
    add(key, verdict(w, got[i].tone, it.n, got[i].alt || []));
    if (got[i].tone === it.said[i]) T[key].heard++;
  });
}
const p = (a, n) => `${(100 * a / n).toFixed(1)}%`.padStart(6);
for (const [k, t] of Object.entries(T).sort()) console.log(k.padEnd(20), 'n', String(t.n).padStart(4), ' tepat', p(t.ok, t.n), ' kurang jelas', p(t.warn, t.n), ' "salah"', p(t.bad, t.n), ' nada terdengar benar', p(t.heard, t.n));
console.log('gagal dipotong', fail);
