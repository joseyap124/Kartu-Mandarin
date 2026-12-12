// Copies the stroke data (Make Me A Hanzi, via hanzi-writer-data) for every hanzi used in
// web/decks into web/hanzi/<codepoint hex>.json, so stroke practice works offline. Hanzi not
// bundled here are fetched from jsDelivr at run time. Run again after adding a set with new hanzi.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'node_modules/hanzi-writer-data');
const out = path.join(root, 'web/hanzi');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

const chars = new Set();
for (const f of walk(path.join(root, 'web/decks')).filter((f) => f.endsWith('.json'))) {
  for (const c of JSON.parse(fs.readFileSync(f, 'utf8')).cards || []) for (const ch of c.h) if (/\p{Script=Han}/u.test(ch)) chars.add(ch);
}
fs.mkdirSync(out, { recursive: true });
let n = 0; const missing = [];
for (const ch of [...chars].sort()) {
  const from = path.join(src, `${ch}.json`);
  if (!fs.existsSync(from)) { missing.push(ch); continue; }
  fs.copyFileSync(from, path.join(out, `${ch.codePointAt(0).toString(16)}.json`));
  n++;
}
fs.copyFileSync(path.join(src, 'ARPHICPL.TXT'), path.join(out, 'ARPHICPL.TXT'));
fs.mkdirSync(path.join(root, 'web/vendor'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules/hanzi-writer/dist/hanzi-writer.min.js'), path.join(root, 'web/vendor/hanzi-writer.min.js'));
fs.copyFileSync(path.join(root, 'node_modules/hanzi-writer/LICENSE'), path.join(root, 'web/vendor/hanzi-writer.LICENSE.txt'));
console.log(`${n} hanzi copied to web/hanzi${missing.length ? `; no stroke data for ${missing.join('')}` : ''}`);
