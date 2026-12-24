import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
/** Width and height of a PNG file. */
const size = (p) => { const b = readFileSync(at(p)); assert.equal(b.toString('latin1', 1, 4), 'PNG', p); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

test('icons: every size the web app names is there', () => {
  const { icons } = JSON.parse(readFileSync(at('web/manifest.webmanifest'), 'utf8'));
  assert.ok(icons.some((i) => i.purpose === 'maskable'));
  for (const i of icons) assert.deepEqual(size(`web/${i.src}`).join('x'), i.sizes, i.src);
  const html = readFileSync(at('web/index.html'), 'utf8');
  const linked = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(linked.length, 2);
  for (const f of linked) { const [w, h] = size(`web/${f}`); assert.equal(w, h, f); }
});

test('icons: the launcher icon and the icon of a reminder are there in every density', () => {
  const { smallIcon } = JSON.parse(readFileSync(at('capacitor.config.json'), 'utf8')).plugins.LocalNotifications;
  const res = 'android/app/src/main/res';
  for (const [d, f] of Object.entries(DENSITY)) {
    assert.deepEqual(size(`${res}/drawable-${d}/${smallIcon}.png`), [24 * f, 24 * f], `reminder ${d}`);
    for (const layer of ['background', 'foreground', 'monochrome']) assert.deepEqual(size(`${res}/mipmap-${d}/ic_launcher_${layer}.png`), [108 * f, 108 * f], `${layer} ${d}`);
    for (const shape of ['', '_round']) assert.deepEqual(size(`${res}/mipmap-${d}/ic_launcher${shape}.png`), [48 * f, 48 * f], `launcher${shape} ${d}`);
  }
  for (const shape of ['', '_round']) {
    const layers = [...readFileSync(at(`${res}/mipmap-anydpi-v26/ic_launcher${shape}.xml`), 'utf8').matchAll(/<(\w+) android:drawable="@mipmap\/ic_launcher_(\w+)"/g)];
    assert.deepEqual(layers.map((m) => m[1]), ['background', 'foreground', 'monochrome']);
    for (const [, tag, name] of layers) assert.equal(tag, name);
  }
});
