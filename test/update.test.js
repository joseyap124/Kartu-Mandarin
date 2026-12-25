import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseVersion, newer, fromRelease, checkDue, isRelease, CHECK_EVERY } from '../web/lib/update.js';

test('update: versions compare by number, not as text', () => {
  assert.deepEqual(parseVersion('v1.0.176'), [1, 0, 176]);
  assert.deepEqual(parseVersion(' 1.0.9 '), [1, 0, 9]);
  for (const bad of [null, undefined, '', '1.0', 'v1.0.x', '1.0.176-beta', 'latest']) assert.equal(parseVersion(bad), null, String(bad));
  assert.equal(newer('v1.0.177', '1.0.176'), true);
  assert.equal(newer('1.0.10', '1.0.9'), true, '10 is newer than 9');
  assert.equal(newer('v2.0.0', '1.0.185'), true, 'a new series starts at 0');
  assert.equal(newer('1.0.176', '1.0.176'), false);
  assert.equal(newer('1.0.175', '1.0.176'), false);
  assert.equal(newer('1.0.177', 'web'), false);
  assert.equal(newer(undefined, '1.0.1'), false);
});

const release = (over = {}) => ({
  tag_name: 'v1.0.177', draft: false, prerelease: false,
  html_url: 'https://github.com/joseyap124/Kartu-Mandarin/releases/tag/v1.0.177',
  assets: [{ name: 'Xiaoka-1.0.177.apk', state: 'uploaded', size: 34372041, browser_download_url: 'https://github.com/joseyap124/Kartu-Mandarin/releases/download/v1.0.177/Xiaoka-1.0.177.apk' }],
  ...over,
});

test('update: a release gives its version and APK link; anything odd gives nothing', () => {
  assert.deepEqual(fromRelease(release()), { version: '1.0.177', url: 'https://github.com/joseyap124/Kartu-Mandarin/releases/download/v1.0.177/Xiaoka-1.0.177.apk', size: 34372041 });
  // No APK attached (yet), or one still uploading: the release page instead.
  const page = { version: '1.0.177', url: 'https://github.com/joseyap124/Kartu-Mandarin/releases/tag/v1.0.177', size: 0 };
  assert.deepEqual(fromRelease(release({ assets: [] })), page);
  assert.deepEqual(fromRelease(release({ assets: [{ ...release().assets[0], state: 'open' }] })), page);
  // Links outside this repository are never offered.
  assert.equal(fromRelease(release({ assets: [{ name: 'x.apk', browser_download_url: 'https://evil.example/x.apk' }], html_url: 'https://evil.example/' })), null);
  assert.equal(fromRelease(release({ draft: true })), null);
  assert.equal(fromRelease(release({ prerelease: true })), null);
  assert.equal(fromRelease(release({ tag_name: 'nightly' })), null);
  assert.equal(fromRelease({ message: 'API rate limit exceeded' }), null);
  assert.equal(fromRelease(null), null);
});

test('update: an automatic check runs at most every few hours, never for a local build', () => {
  const now = 1_800_000_000_000;
  assert.equal(checkDue('1.0.176', undefined, now), true, 'never checked');
  assert.equal(checkDue('1.0.176', now - 60_000, now), false, 'just checked');
  assert.equal(checkDue('1.0.176', now - CHECK_EVERY - 1, now), true);
  assert.equal(checkDue('1.0.176', now + 86_400_000, now), true, 'a check "in the future" (clock changed) does not block');
  assert.equal(checkDue('2.0.0', undefined, now), true, 'the first of a series');
  assert.equal(checkDue('0.0.0', undefined, now), false, 'local build');
  assert.equal(checkDue(null, undefined, now), false);
  assert.equal(isRelease('1.0.176'), true);
  assert.equal(isRelease('2.0.0'), true);
  for (const v of ['0.0.0', '', null, 'web']) assert.equal(isRelease(v), false, String(v));
});

test('update: the web version keeps every module offline (sw.js lists what app.js imports)', () => {
  const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  const sw = readFileSync(new URL('../web/sw.js', import.meta.url), 'utf8');
  const imported = [...app.matchAll(/from '\.\/(lib\/[\w-]+\.js)'/g)].map((m) => m[1]);
  assert.ok(imported.includes('lib/update.js'));
  // And what those modules import themselves.
  for (const f of imported) {
    assert.ok(sw.includes(`'${f}'`), `${f} missing from FILES in sw.js`);
    for (const [, name] of readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8').matchAll(/from '\.\/([\w-]+\.js)'/g)) if (!imported.includes(`lib/${name}`)) imported.push(`lib/${name}`);
  }
  assert.ok(imported.includes('lib/also.js'));
});
