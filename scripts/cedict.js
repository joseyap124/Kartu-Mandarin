// Builds web/cedict.txt: the whole CC-CEDICT word list for the Cari screen, so words outside the
// HSK list can be found too (meanings in English, as CC-CEDICT gives them).
//   node scripts/cedict.js <cedict.json> <jieba.dict.utf8>
// cedict.json comes from the npm package cedict-json; jieba.dict.utf8 (word frequencies, MIT) from
// the npm package nodejieba (submodules/cppjieba/dict). The frequencies only set the order of the
// lines, most common word first, which the app uses to rank results; they are not shipped.
// One entry per line: simplified \t traditional (empty when the same) \t pinyin with tone numbers
// \t meanings joined by " / ". Entries that are only a variant spelling of another are left out.
// Output is CC BY-SA 4.0, like CC-CEDICT (the first line of the file says so).
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const [cedPath, freqPath] = process.argv.slice(2);
if (!cedPath || !freqPath) { console.error('Pemakaian: node scripts/cedict.js <cedict.json> <jieba.dict.utf8>'); process.exit(2); }
const ced = JSON.parse(readFileSync(cedPath, 'utf8'));
const freq = new Map();
for (const line of readFileSync(freqPath, 'utf8').split('\n')) {
  const [w, n] = line.split(' ');
  if (w && n) freq.set(w, Math.max(freq.get(w) || 0, Number(n)));
}
const VARIANT = /^(variant|old variant|archaic variant|Japanese variant|erhua variant) of /;
const clean = (s) => String(s).replace(/[\t\n\r]/g, ' ').trim();
const lines = [];
for (const e of ced) {
  const defs = e.english.map(clean).filter(Boolean);
  if (!defs.length || defs.every((d) => VARIANT.test(d))) continue;
  const s = clean(e.simplified); const t = clean(e.traditional);
  // Proper nouns (capitalised pinyin) count less: 王 wáng "king" before 王 Wáng the surname.
  const rank = (freq.get(s) || 0) / (/^[A-Z]/.test(e.pinyin) ? 4 : 1);
  lines.push([rank, lines.length, [s, t === s ? '' : t, clean(e.pinyin), defs.join(' / ')].join('\t')]);
}
lines.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
const head = '# CC-CEDICT (https://cc-cedict.org/), CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Disusun ulang oleh scripts/cedict.js.';
writeFileSync(join(root, 'web', 'cedict.txt'), `${head}\n${lines.map((x) => x[2]).join('\n')}\n`);
console.log(`web/cedict.txt: ${lines.length} entri`);
