// Builds dist/: the web app as it is served (static host or the Android wrapper). No bundler.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'web'), dist, { recursive: true });
fs.writeFileSync(path.join(dist, '.nojekyll'), '');

// Stamp the build (commit and its date) into app.js, for Settings → Tentang → Versi.
let commit = (process.env.GITHUB_SHA || '').slice(0, 7);
let date = '';
try {
  [commit, date] = execFileSync('git', ['log', '-1', '--format=%h|%cs'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('|');
} catch { /* not a git checkout: keep GITHUB_SHA, if any */ }
const appJs = path.join(dist, 'app.js');
const src = fs.readFileSync(appJs, 'utf8');
const mark = 'const BUILD = null;';
if (!src.includes(mark)) throw new Error(`build: "${mark}" not found in app.js`);
fs.writeFileSync(appJs, src.replace(mark, `const BUILD = ${JSON.stringify(commit ? { commit, date } : null)};`));
console.log(`built dist/${commit ? ` (${commit} ${date})` : ''}`);
