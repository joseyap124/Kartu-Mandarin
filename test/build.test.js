// scripts/build.js: the page of the web version names every module of the app, so that the browser fetches them all at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { build, modules } from '../scripts/build.js';

const web = new URL('../web/', import.meta.url).pathname;

test('modules: app.js, what it imports and what that imports; the service worker stores all of them', () => {
  const found = [...modules(web)];
  assert.equal(found[0], 'app.js');
  assert.ok(found.length > 45);
  assert.ok(found.every((f) => fs.existsSync(path.join(web, f))));
  // The handwriting worker is started by lib/hwr.js, theme.js by the page: the only scripts that nothing imports.
  const all = ['app.js', 'theme.js', 'sw.js', ...fs.readdirSync(path.join(web, 'lib')).map((f) => `lib/${f}`)].filter((f) => f.endsWith('.js'));
  assert.deepEqual(all.filter((f) => !found.includes(f)).sort(), ['lib/hwr-worker.js', 'sw.js', 'theme.js']);
  const files = fs.readFileSync(path.join(web, 'sw.js'), 'utf8').match(/const FILES = \[([^\]]*)\]/)[1];
  assert.deepEqual(found.filter((f) => !files.includes(`'${f}'`)), []);
});

test('build --apk: everything but the voices of the dialogues, which the Android app fetches chapter by chapter', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kartu-'));
  try {
    build(dir, true);
    assert.deepEqual(fs.readdirSync(web).filter((f) => !fs.existsSync(path.join(dir, f))), ['voice']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('build: the page names every module after theme.js and the styles, and the digests are those of the files as they are served', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kartu-'));
  try {
    build(dir);
    const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
    const html = read('index.html');
    assert.deepEqual([...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]), [...modules(web)]);
    assert.ok(html.indexOf('modulepreload') > html.indexOf('src="theme.js"') && html.indexOf('src="theme.js"') > html.lastIndexOf('rel="stylesheet"'));
    const hashes = JSON.parse(read('sw.js').match(/const HASHES = (\{.*?\});/)[1]);
    for (const [f, h] of Object.entries(hashes)) assert.equal(h, createHash('sha256').update(fs.readFileSync(path.join(dir, f === './' ? 'index.html' : f))).digest('base64'), f);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
