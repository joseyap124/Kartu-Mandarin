// Builds web/dict.json from every set in web/decks: hanzi -> [[pinyin, arti, set id], ...].
// The app uses it to split example sentences into words you can tap.
// Run after adding or changing sets: npm run dict
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = path.join(root, 'web', 'dict.json');
  fs.writeFileSync(out, dictText());
  console.log(`${Object.keys(buildDict()).length} kata -> web/dict.json (${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
}
