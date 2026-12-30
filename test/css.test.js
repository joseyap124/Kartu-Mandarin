import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const dir = new URL('../web/', import.meta.url);
const sheets = readdirSync(dir).filter((f) => f.endsWith('.css'));

/** The rules of a stylesheet that have a selector or value matching re, with the at-rules around them. */
function rules(css, re) {
  const out = []; const around = []; let from = 0;
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { around.push(text.slice(from, i).trim()); from = i + 1; if (re.test(around[around.length - 1])) out.push([...around]); }
    else if (text[i] === '}') { around.pop(); from = i + 1; }
    else if (text[i] === ';') from = i + 1;
  }
  assert.equal(around.length, 0, 'every { has its }');
  return out;
}

test('hover colours are only for a mouse: on a touch screen they stay on a button after a tap', () => {
  assert.ok(sheets.length >= 3);
  for (const f of sheets) {
    for (const r of rules(readFileSync(new URL(f, dir), 'utf8'), /:hover/)) {
      assert.ok(r.some((x) => /^@media .*\(hover: hover\) and \(pointer: fine\)/.test(x)), `${f}: ${r[r.length - 1]}`);
    }
  }
});
