import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { brotliDecompressSync } from 'node:zlib';

const web = new URL('../web/', import.meta.url);

/** The characters a WOFF2 font can draw: its cmap table, formats 4 and 12. */
function charsOf(buf) {
  let at = 48, start = 0, cmap = 0;
  const num = () => { let v = 0, b; do { b = buf[at++]; v = v * 128 + (b & 127); } while (b & 128); return v; };
  for (let n = buf.readUInt16BE(12); n; n--) {
    const flags = buf[at++], tag = flags & 63, how = flags >> 6;
    if (tag === 63) at += 4; // a table that is not in the list of known names
    let len = num();
    if (tag === 10 || tag === 11 ? how !== 3 : how) len = num(); // glyf, loca, and any other table stored transformed
    if (tag === 0) cmap = start;
    start += len;
  }
  const t = brotliDecompressSync(buf.subarray(at, at + buf.readUInt32BE(20))).subarray(cmap);
  const out = new Set();
  for (let i = t.readUInt16BE(2); i--;) {
    const s = t.subarray(t.readUInt32BE(8 + i * 8)), format = s.readUInt16BE(0);
    const add = (from, to) => { for (let c = from; c <= to; c++) out.add(String.fromCodePoint(c)); };
    if (format === 12) for (let g = s.readUInt32BE(12); g--;) add(s.readUInt32BE(16 + g * 12), s.readUInt32BE(20 + g * 12));
    if (format === 4) for (let k = s.readUInt16BE(6), n = k; k -= 2, k >= 0;) add(s.readUInt16BE(16 + n + k), s.readUInt16BE(14 + k));
  }
  return out;
}

test('the bundled hanzi font has every hanzi of the sets, stories, lessons and grammar (scripts/hanzi-font.py)', () => {
  const have = charsOf(readFileSync(new URL('fonts/noto-sans-sc-subset.woff2', web)));
  assert.ok(have.size > 2000 && have.has('卡') && !have.has('龘'), `${have.size} characters read from the font`);
  const decks = readdirSync(new URL('decks/', web), { recursive: true }).filter((f) => f.endsWith('.json')).map((f) => `decks/${f}`);
  const lessons = readdirSync(web).filter((f) => /^lessons-\d\.json$/.test(f));
  const missing = {};
  for (const f of [...decks, ...lessons, 'readings.json', 'grammar.json', 'writing.json', 'swap.json', 'roles.json', 'app.js', 'lib/hong.js', 'lib/places.js', 'lib/play.js', 'lib/writing.js']) {
    for (const c of readFileSync(new URL(f, web), 'utf8').match(/[㐀-鿿豈-﫿]/gu) || []) if (!have.has(c)) missing[c] = f;
  }
  assert.deepEqual(missing, {});
});
