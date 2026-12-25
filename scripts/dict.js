// Builds from every set in web/decks:
//   web/dict.json     hanzi -> [[pinyin, arti, set id], ...], to split example sentences into words you can tap
//   web/lib/also.js   for each word what else it can mean according to web/kamus.txt, as far as the card of
//                     another word says so: a quiz then never offers that card as a wrong answer
// Run after adding or changing sets, or the dictionary: npm run dict
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalize, partsOf, shareMeaning } from '../web/lib/answer.js';
import { parseCedict } from '../web/lib/cedict.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function buildDict(dir = path.join(root, 'web', 'decks')) {
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f); else if (e.name.endsWith('.json') && e.name !== 'index.json') files.push(f);
  });
  walk(dir);
  files.sort();
  const dict = {};
  for (const f of files) {
    const file = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const c of file.cards || []) {
      const h = String(c.h || '').trim();
      if (!h || !/\p{Script=Han}/u.test(h)) continue;
      const list = dict[h] || (dict[h] = []);
      if (!list.some(([p, m]) => p === c.p && m === c.m)) list.push([c.p, c.m, file.id]);
    }
  }
  return Object.fromEntries(Object.keys(dict).sort().map((k) => [k, dict[k]]));
}

export const dictText = () => `${JSON.stringify(buildDict())}\n`;

/** { hanzi: [meanings on other cards that the dictionary gives this word too] } */
export function buildAlso(dict = buildDict(), cedict = fs.readFileSync(path.join(root, 'web', 'kamus.txt'), 'utf8')) {
  const words = Object.entries(dict).flatMap(([h, list]) => list.map(([p, m]) => ({ h, p, m })));
  const shown = new Map(); // a meaning -> the words whose card shows it
  for (const w of words) for (const k of new Set(partsOf(w.m).map(normalize))) if (k) (shown.get(k) || shown.set(k, []).get(k)).push(w);
  const entries = new Map();
  for (const e of parseCedict(cedict)) if (dict[e.h]) (entries.get(e.h) || entries.set(e.h, []).get(e.h)).push(e);
  const out = {};
  for (const w of words) {
    const own = new Set(partsOf(w.m).map(normalize)); // with a note that tells it apart: 他 "dia (laki-laki)", 她 "dia (perempuan)"
    const list = new Set(out[w.h]);
    // Every reading of the hanzi (落 luò, là), because a question shows the hanzi alone.
    for (const k of new Set((entries.get(w.h) || []).flatMap((e) => partsOf(e.m)).map(normalize))) {
      if (!own.has(k) && (shown.get(k) || []).some((o) => o.h !== w.h && !shareMeaning(o, w))) list.add(k);
    }
    if (list.size) out[w.h] = [...list].sort();
  }
  return out;
}
export const alsoText = () => `// Written by scripts/dict.js (npm run dict), see there: a word, then what else it can mean.\nexport const ALSO = \`${Object.entries(buildAlso()).map(([h, list]) => `${h} ${list.join('/')}`).join('\n')}\`;\n`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'web', 'dict.json');
  fs.writeFileSync(out, dictText());
  console.log(`${Object.keys(buildDict()).length} kata -> web/dict.json (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
  const also = path.join(root, 'web', 'lib', 'also.js');
  fs.writeFileSync(also, alsoText());
  console.log(`${Object.keys(buildAlso()).length} kata dengan arti lain -> web/lib/also.js (${(fs.statSync(also).size / 1024).toFixed(0)} KB)`);
}
