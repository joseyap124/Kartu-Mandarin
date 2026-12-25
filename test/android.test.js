// The Android side and the web side of the app must agree; nothing else notices when they do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const read = (p) => readFileSync(at(p), 'utf8');
const JAVA = 'android/app/src/main/java/com/joseyap/kartumandarin';
const RES = 'android/app/src/main/res';

test('android: every own plugin is registered, and the app asks for exactly those', () => {
  const main = read(`${JAVA}/MainActivity.java`);
  const names = readdirSync(at(JAVA)).filter((f) => f.endsWith('Plugin.java')).map((f) => {
    assert.ok(main.includes(`registerPlugin(${f.replace('.java', '')}.class);`), `${f} is registered`);
    return /@CapacitorPlugin\(name = "(\w+)"\)/.exec(read(`${JAVA}/${f}`))[1];
  });
  const used = [...read('web/app.js').matchAll(/Plugins\.(Kartu\w+)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(used)].sort(), names.sort());
});

test('android: what is seen before the page is drawn has the colour of the page, light and dark', () => {
  const css = read('web/style.css');
  const page = (rule) => new RegExp(`${rule.replace(/[[\]().:]/g, '\\$&')} \\{[^}]*--page: (#[0-9a-f]{6});`).exec(css)[1];
  const colour = (dir, name) => new RegExp(`<color name="${name}">([^<]+)</color>`).exec(read(`${RES}/${dir}/colors.xml`))[1];
  const [light, dark] = [page(':root'), page(':root[data-theme=dark]')];
  assert.deepEqual([colour('values', 'page_light'), colour('values', 'page_dark')], [light, dark]);
  assert.deepEqual([colour('values', 'page'), colour('values-night', 'page')], ['@color/page_light', '@color/page_dark']);
  assert.ok(read('web/app.js').includes(`dark ? '${dark}' : '${light}'`), 'the bar of the browser as well');
  assert.equal(JSON.parse(read('capacitor.config.json')).android.backgroundColor, light);
});

test('android: the page reaches under the status bar from the first frame on, so it does not jump at the start', () => {
  assert.match(read('web/index.html'), /<meta name="viewport" content="[^"]*viewport-fit=cover/);
  assert.equal(JSON.parse(read('capacitor.config.json')).plugins.SystemBars.initialViewportFitValueHint, 'cover');
});
