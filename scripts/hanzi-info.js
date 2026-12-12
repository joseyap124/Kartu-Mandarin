// Builds web/hanzi-info.json: for every hanzi in web/decks, its components and radical, from
// Make Me A Hanzi's dictionary.txt (LGPL-3.0, see web/hanzi/LGPL-dictionary.txt).
//   char -> [decomposition (IDS), radical, semantic component, phonetic component]
// Run after adding sets with new hanzi:
//   curl -LO https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt
//   node scripts/hanzi-info.js dictionary.txt
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chars = new Set();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
  const f = path.join(d, e.name);
  if (e.isDirectory()) walk(f);
  else if (e.name.endsWith('.json')) for (const c of JSON.parse(fs.readFileSync(f, 'utf8')).cards || []) for (const ch of String(c.h)) if (/\p{Script=Han}/u.test(ch)) chars.add(ch);
});
walk(path.join(root, 'web', 'decks'));

const out = {};
for (const line of fs.readFileSync(process.argv[2], 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const e = JSON.parse(line);
  if (!chars.has(e.character)) continue;
  const et = e.etymology || {};
  out[e.character] = [e.decomposition || '', e.radical || '', et.semantic || '', et.phonetic || ''];
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
fs.writeFileSync(path.join(root, 'web', 'hanzi-info.json'), `${JSON.stringify(sorted)}\n`);
console.log(`${Object.keys(sorted).length}/${chars.size} hanzi -> web/hanzi-info.json`);
