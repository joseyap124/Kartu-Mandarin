// Builds dist/: the web app as it is served (static host or the Android wrapper). No bundler.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'web'), dist, { recursive: true });
fs.writeFileSync(path.join(dist, '.nojekyll'), '');
console.log('built dist/');
