// The pictures of the lessons: people, places and words (web/lib/places.js, people.js, web/pictures.json), built by
// scripts/gambar.py from the names in scripts/bab/gambar.txt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PLACE_NAMES, corner, corners, goRound, isPlace, picture, pictureOf, place, usePictures } from '../web/lib/places.js';
import { PEOPLE, drawn, person } from '../web/lib/people.js';
import { heightOf, scenery, SEASONS, seasonAt, wayOf } from '../web/lib/path-map.js';

const WEB = new URL('../web/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, WEB), 'utf8'));
const FILE = read('pictures.json');
const LESSONS = [1, 2, 3, 4, 5, 6].flatMap((n) => read(`lessons-${n}.json`));
/** Every picture someone asked for, and that is not there. */
function missing(run) {
  const asked = new Set();
  usePictures({ ...FILE, p: new Proxy(FILE.p, { get: (all, name) => { if (!(name in all)) asked.add(name); return all[name]; } }) });
  run();
  usePictures(FILE);
  return [...asked];
}

test('tempat: setiap adegan dapat digambar, siang, malam, hujan, dan salju', () => {
  const places = [...new Set(LESSONS.flatMap((c) => c.tx.map((x) => x.pl)))];
  assert.ok(places.length > 40);
  assert.deepEqual(places.filter((x) => !isPlace(x)), []);
  assert.deepEqual(missing(() => {
    for (const spec of [...places, ...PLACE_NAMES.flatMap((n) => ['', '@malam', '@salju', '@hujan'].flatMap((h) => Array.from({ length: corners(n) }, (_, k) => corner(n + h, k))))]) {
      const svg = place(spec);
      assert.match(svg, /^<svg[^]*<\/svg>$/, spec);
      assert.doesNotMatch(svg, /undefined|NaN/, spec);
    }
  }), []);
  assert.ok(!isPlace('istana') && !isPlace('rumah@sore'));
});

test('tempat: tempat yang datang lagi terlihat dari sudut lain, dan setiap bagian cerita punya tempatnya', () => {
  assert.deepEqual([corner('rumah@malam', 0), corner('rumah@malam', 1), corner('rumah', corners('rumah'))], ['rumah@malam', 'rumah@malam~1', 'rumah']);
  for (let lv = 1; lv <= 6; lv++) {
    const all = read(`lessons-${lv}.json`); const written = all.map((c) => c.tx.map((x) => x.pl));
    goRound(all);
    const scenes = all.flatMap((c, i) => c.tx.map((x, k) => [x.pl, written[i][k]]));
    for (const [spec, was] of scenes) { assert.ok(isPlace(spec), spec); assert.equal(spec.split('~')[0], was.split('~')[0]); if (was.includes('~')) assert.equal(spec, was); }
    // The same picture never twice running, unless the story itself stays in that corner.
    const twice = scenes.filter(([spec, was], i) => i && spec === scenes[i - 1][0] && !was.includes('~') && corners(was) > 1);
    assert.deepEqual(twice, [], `HSK ${lv}`);
    const seen = new Set(scenes.map(([spec]) => spec)); assert.ok(seen.size >= Math.min(45, scenes.length * 0.5), `HSK ${lv}: ${seen.size} pictures for ${scenes.length} scenes`);
    // The parts of a long story are not all in one place.
    if (lv > 4) assert.ok(written.filter((list) => new Set(list.map((x) => x.split(/[@~]/)[0])).size === 1).length <= 1, `HSK ${lv}`);
  }
});

test('peta: pemandangan setiap tingkat, dan jalan yang tidak keluar dari layar', () => {
  assert.deepEqual(missing(() => { for (let lv = 1; lv <= 6; lv++) for (const wide of [false, true]) for (const season of SEASONS.keys()) assert.doesNotMatch(JSON.stringify(scenery(lv, wide, season)), /undefined|NaN/); }), []);
  for (const width of [320, 420, 760]) {
    const { points, height } = wayOf(49, width);
    assert.equal(points.length, 49);
    assert.ok(points.every(([x, y], k) => x > 40 && x < width - 40 && y < height && (!k || y > points[k - 1][1])));
  }
});

test('tokoh: siapa pun yang berbicara dalam percakapan punya gambarnya', () => {
  const by = read('readings.json').filter((r) => r.by).flatMap((r) => Object.entries(r.by).map(([name, [, voice]]) => [name, voice]));
  assert.ok(by.length > 100);
  assert.deepEqual(missing(() => {
    for (const [name, voice] of by) for (const portrait of [false, true]) {
      const svg = person(name, { voice, portrait });
      assert.match(svg, /<svg[^]*<\/svg>/, name);
      assert.doesNotMatch(svg, /undefined|NaN/, name);
    }
  }), []);
  assert.ok(PEOPLE.every(drawn));
});

test('gambar kata: kata dan bab menunjuk gambar yang ada', () => {
  for (const [word, name] of Object.entries(FILE.k)) assert.ok(FILE.p[name], `${word}: ${name}`);
  for (const c of LESSONS) assert.ok(FILE.p[c.i], `${c.id}: ${c.i}`);
  usePictures(FILE);
  assert.equal(pictureOf('苹果'), 'red-apple');
  assert.match(picture('red-apple', 'x'), /^<svg class="gb x"/);
  assert.deepEqual([pictureOf('些'), picture('tidak-ada')], ['', '']);
  for (const x of Object.values(read('writing.json')).flatMap((b) => b.hz?.q || [])) {
    for (const name of [x.pic, ...(x.t === 'asal' ? x.list.map((r) => r[3]) : [])].filter(Boolean)) assert.ok(FILE.p[name], name);
  }
});

test('gambar: tanpa kode, tanpa alamat luar, dan dengan lisensinya', () => {
  for (const [name, svg] of Object.entries(FILE.p)) assert.doesNotMatch(svg, /<script|\bon\w+=|https?:|javascript:|<image|<foreignObject/i, name);
  assert.ok(readdirSync(new URL('img/', WEB)).includes('LICENSE-fluent-emoji.txt'));
});

test('peta: satu tingkat satu tahun, dari musim semi sampai musim dingin', () => {
  for (const n of [15, 18, 20, 45, 49]) {
    const year = Array.from({ length: n * 10 - 9 }, (_, i) => { const [k, part] = seasonAt(heightOf(i / 10), n); assert.ok(k >= 0 && k <= 2 && part >= 0 && part <= 1); return k + part; });
    assert.equal(year[0], 0, `${n}: the first chapter is in spring`);
    assert.equal(year[year.length - 1], 3, `${n}: the last one in winter`);
    assert.ok(year.every((x, i) => !i || (x >= year[i - 1] && x - year[i - 1] < 0.12)), `${n}: no season comes at once`);
    // Each stands on its own for a part of the way.
    for (const s of SEASONS.keys()) assert.ok(year.filter((x) => x === s).length >= n, `${n}: ${SEASONS[s]}`);
  }
  assert.deepEqual([seasonAt(-500, 15), seasonAt(99999, 15)], [[0, 0], [2, 1]]);
});
