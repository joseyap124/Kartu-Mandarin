// The Android side and the web side of the app must agree; nothing else notices when they do not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { startScreen } from '../scripts/start-screen.mjs';
import { CARD, HAND, PAWS } from '../web/lib/opening.js';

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

test('android: the start screen is drawn from the opening of the web app (node scripts/start-screen.mjs after a change)', () => {
  const files = startScreen();
  for (const [f, text] of Object.entries(files)) assert.equal(read(f), text, f);
  const made = ['drawable', 'interpolator'].flatMap((dir) => readdirSync(at(`${RES}/${dir}`)).filter((f) => f.startsWith('open_')).map((f) => `${RES}/${dir}/${f}`));
  assert.deepEqual(made.sort(), [...Object.keys(files), `${RES}/drawable/open_start.xml`].sort(), 'no leftovers');
});

test('android: whatever the start screen names is there, in the folder for every version too', () => {
  const styles = ['values', 'values-v31', 'values-v33'].map((dir) => [dir, read(`${RES}/${dir}/styles.xml`)]);
  const start = readdirSync(at(`${RES}/drawable`)).filter((f) => f.startsWith('open_')).map((f) => [f, read(`${RES}/drawable/${f}`)]);
  for (const [f, xml] of [...styles, ...start]) {
    for (const [, dir, name] of xml.matchAll(/"@(drawable|interpolator)\/(\w+)"|>@drawable\/(\w+)</g).map((m) => [m[0], m[1] || 'drawable', m[2] || m[3]])) assert.ok(existsSync(at(`${RES}/${dir}/${name}.xml`)), `${f}: @${dir}/${name}`);
  }
  const named = (xml) => [...xml.matchAll(/<style name="([^"]+)"/g)].map((m) => m[1]);
  for (const [dir, xml] of styles.slice(1)) for (const name of named(xml)) assert.ok(named(styles[0][1]).includes(name), `${name} of ${dir} has a default (the release build refuses it otherwise)`);
  assert.match(read('android/app/src/main/AndroidManifest.xml'), /android:theme="@style\/AppTheme\.NoActionBarLaunch"/);
  // What moves is a part of the picture
  const [moving, parts] = ['open_hong.xml', 'open_parts.xml'].map((f) => start.find(([n]) => n === f)[1]);
  assert.match(moving, /android:drawable="@drawable\/open_parts"/);
  const targets = [...moving.matchAll(/<target android:name="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(targets, ['hong', 'card', 'paws', 'ear_l', 'ear_r']);
  for (const name of targets) assert.equal(parts.split(`<group android:name="${name}"`).length, 2, name);
});

test('android: the start screen plays as long as the web app says, and the page draws the same card', () => {
  assert.match(read(`${JAVA}/ScreenPlugin.java`), new RegExp(`long PLAYED = ${HAND};`));
  assert.match(read(`${RES}/values-v31/styles.xml`), new RegExp(`<item name="android:windowSplashScreenAnimationDuration">${HAND}</item>`));
  const css = read('web/style.css'); const px = (...v) => v.map((x) => `${x}px`).join(' ');
  const rule = (sel) => css.slice(css.indexOf(`\n${sel} {`)).split('}')[0];
  const has = (sel, text) => assert.ok(rule(sel).includes(text), `${sel}: ${text}`);
  const up = CARD.h / 2 - CARD.down; // the upper edge of the card, above the middle of the screen
  has('#open svg, #open i', `top: calc(var(--open-y, 50%) - ${up}px)`);
  has('#open svg', `width: ${CARD.w}px; height: ${CARD.h}px; margin-left: ${-CARD.w / 2}px; padding: ${px((CARD.h - CARD.glyph) / 2, (CARD.w - CARD.glyph) / 2)}; border-radius: ${CARD.round}px; background: linear-gradient(${CARD.red.join(', ')});`);
  has('#open svg', `box-shadow: 0 ${px(CARD.shadow.down, CARD.shadow.blur)} rgba(0, 0, 0, ${String(CARD.shadow.alpha).replace('0.', '.')})`);
  has('#open i', `width: ${2 * PAWS.aside + PAWS.w}px; height: ${PAWS.h}px; margin: ${PAWS.down}px 0 0 ${-(2 * PAWS.aside + PAWS.w) / 2}px;`);
  has('#open i::before, #open i::after', `width: ${PAWS.w}px; border-radius: ${PAWS.w / 2}px; background: ${PAWS.colour};`);
  assert.ok(read('web/index.html').includes(`<path fill="${CARD.ink}"`));
});
