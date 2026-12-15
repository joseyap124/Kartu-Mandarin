// Builds web/measure.json for the measure-word drill from CC-CEDICT's "CL:" notes.
//   node scripts/measure.js <cedict.json>          (cedict.json from the npm package cedict-json)
// Output (CC BY-SA 4.0, like CC-CEDICT):
//   nouns: [[hanzi, pinyin of the HSK set, lowest HSK level, [measure words], ge]]  (measure words in
//          CL_INFO only, in CC-CEDICT's order; ge = 1 when 个 is listed too)
//   py:    measure word → its pinyin with tone marks
//   co:    measure word → every measure word CC-CEDICT lists beside it in some entry (see lib/measure.js)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sylKeys, sameReading } from '../web/lib/audio.js';
import { numToMark } from '../web/lib/pinyin.js';
import { CL_INFO } from '../web/lib/measure.js';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const cedPath = process.argv[2];
if (!cedPath) { console.error('Pemakaian: node scripts/measure.js <cedict.json>'); process.exit(2); }
const ced = JSON.parse(readFileSync(cedPath, 'utf8'));
const dict = JSON.parse(readFileSync(join(root, 'web', 'dict.json'), 'utf8'));

const byWord = new Map(); // hanzi → [{ keys, cls: [[hanzi, pinyin]] }]
const co = {};
const pyCount = {}; // measure word → { pinyin: count }
for (const e of ced) {
  const cls = [];
  for (const d of e.english) {
    for (const m of d.matchAll(/CL:([^\s;)]+)/g)) {
      for (const part of m[1].split(',')) {
        // "個|个[ge4]" (traditional|simplified) or "本[ben3]"
        const x = /^(?:[^|[]+\|)?([^[]+)\[([^\]]+)\]/.exec(part);
        if (x) cls.push([x[1], x[2]]);
      }
    }
  }
  if (!cls.length) continue;
  const list = byWord.get(e.simplified) || [];
  list.push({ keys: sylKeys(numToMark(e.pinyin.toLowerCase())), cls });
  byWord.set(e.simplified, list);
  const ks = [...new Set(cls.map((c) => c[0]))];
  for (const a of ks) for (const b of ks) if (a !== b) (co[a] ||= new Set()).add(b);
  for (const [c, p] of cls) { pyCount[c] ||= {}; pyCount[c][p] = (pyCount[c][p] || 0) + 1; }
}

const nouns = new Map(); // hanzi → row
for (const [h, readings] of Object.entries(dict)) {
  for (const [p, , deck] of readings) {
    const lv = Number(/^hsk(\d)/.exec(deck || '')?.[1]);
    if (!lv) continue;
    const keys = sylKeys(p);
    // Only the CC-CEDICT entry with the same reading: 行 xíng and 行 háng count differently.
    const cls = (byWord.get(h) || []).filter((e) => sameReading(e.keys, keys)).flatMap((e) => e.cls.map((c) => c[0]));
    const own = [...new Set(cls)].filter((c) => CL_INFO[c]);
    if (!own.length || own.includes(h)) continue;
    const have = nouns.get(h);
    if (!have || lv < have[2]) nouns.set(h, [h, p, lv, own, cls.includes('个') ? 1 : 0]);
  }
}

const py = {};
for (const c of Object.keys(CL_INFO)) {
  const best = Object.entries(pyCount[c] || {}).sort((a, b) => b[1] - a[1])[0];
  if (best) py[c] = numToMark(best[0].toLowerCase());
}
const out = {
  source: 'CC-CEDICT (https://cc-cedict.org/), CC BY-SA 4.0',
  nouns: [...nouns.values()].sort((a, b) => a[2] - b[2] || a[0].localeCompare(b[0], 'zh')),
  py,
  co: Object.fromEntries(Object.keys(CL_INFO).filter((c) => co[c]).map((c) => [c, [...co[c]].filter((x) => x !== '个').sort()])),
};
writeFileSync(join(root, 'web', 'measure.json'), `${JSON.stringify(out)}\n`);
const perLevel = [1, 2, 3, 4, 5, 6].map((lv) => out.nouns.filter((n) => n[2] === lv).length);
console.log(`measure.json: ${out.nouns.length} kata benda (HSK 1–6: ${perLevel.join(', ')}), ${Object.keys(py).length} kata penggolong`);
const missing = Object.keys(CL_INFO).filter((c) => !py[c]);
if (missing.length) console.log('Tanpa pinyin di CC-CEDICT:', missing.join(' '));
