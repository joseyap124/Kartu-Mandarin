// Builds dist/: the web app as it is served (static host or the Android wrapper). No bundler.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Replaces `mark` in a file of the build; throws when it is not there, so a renamed line is noticed. */
function stamp(file, mark, text) {
  const src = fs.readFileSync(file, 'utf8');
  if (!src.includes(mark)) throw new Error(`build: "${mark}" not found in ${path.basename(file)}`);
  fs.writeFileSync(file, src.replace(mark, () => text));
}

/** Writes the digest of every app file into sw.js (see there), and one of them all as the version. */
export function stampSw(dir) {
  const sw = path.join(dir, 'sw.js');
  const files = [...fs.readFileSync(sw, 'utf8').match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const hash = (f) => createHash('sha256').update(fs.readFileSync(path.join(dir, f === './' ? 'index.html' : f))).digest('base64');
  const hashes = Object.fromEntries([...files, 'kamus.txt', 'inggris.txt', 'hwr.txt'].map((f) => [f, hash(f)]));
  stamp(sw, 'const HASHES = {};', `const HASHES = ${JSON.stringify(hashes)};`);
  stamp(sw, "const VERSION = 'dev';", `const VERSION = '${createHash('sha256').update(JSON.stringify(hashes)).digest('hex').slice(0, 12)}';`);
}

/** app.js and every module it imports, and those these import, as paths from `dir`. */
export function modules(dir, file = 'app.js', seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, to] of fs.readFileSync(path.join(dir, file), 'utf8').matchAll(/^(?:import|export)\b[^'"]*?\bfrom '(\.[^']+)'/gm)) modules(dir, path.posix.join(path.posix.dirname(file), to), seen);
  return seen;
}

/** `apk`: for the Android app, which fetches the voices of the dialogues chapter by chapter instead of bringing them all along. */
export function build(dist, apk = false) {
  fs.rmSync(dist, { recursive: true, force: true });
  fs.cpSync(path.join(root, 'web'), dist, { recursive: true, filter: (f) => !apk || path.relative(path.join(root, 'web'), f) !== 'voice' });
  fs.writeFileSync(path.join(dist, '.nojekyll'), '');
  // The build (its series, 2.0, its commit and the date) goes into app.js, for Settings → Tentang → Versi.
  const series = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version.split('.').slice(0, 2).join('.');
  let commit = (process.env.GITHUB_SHA || '').slice(0, 7);
  let date = '';
  try {
    [commit, date] = execFileSync('git', ['log', '-1', '--format=%h|%cs'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('|');
  } catch { /* not a git checkout: keep GITHUB_SHA, if any */ }
  stamp(path.join(dist, 'app.js'), 'const BUILD = null;', `const BUILD = ${JSON.stringify({ series, commit, date })};`);
  // Without this the browser hears of the modules only once app.js is there, and of dict.json once all of them are: on a
  // slow connection the first visit to the web version waited seconds longer for its first screen. After theme.js and
  // the styles, which the first paint needs.
  const early = [...modules(dist)].map((f) => `<link rel="modulepreload" href="${f}">`);
  stamp(path.join(dist, 'index.html'), '  <script src="theme.js"></script>\n', `  <script src="theme.js"></script>\n  ${early.join('')}\n  <link rel="preload" href="dict.json" as="fetch" crossorigin>\n`);
  stampSw(dist);
  return commit ? ` (${commit} ${date})` : '';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`built dist/${build(path.join(root, 'dist'), process.argv.includes('--apk'))}`);
