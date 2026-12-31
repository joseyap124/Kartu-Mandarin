// Offline support for the web version. One version of the app is one cache: all its files are stored
// together when that version is installed and never change afterwards, so a page does not get files of
// two versions. (A page that is open, or loading, when the next version takes over starts anew: theme.js.)
// scripts/build.js writes a digest of every file below (HASHES). A file that does not fit its digest (a
// deployment still spreading over GitHub's servers) fails the installation: the version before keeps
// working, and the browser tries again at the next visit.
const VERSION = 'dev'; // a digest of all files; written by scripts/build.js
const HASHES = {}; // { file: SHA-256 in base64 }; empty when served straight from web/
const CACHE = `kartu-mandarin-app-${VERSION}`;
// Recordings live in their own cache, kept across app versions (they change only with scripts/audio.js).
const AUDIO = 'kartu-mandarin-audio-v2';
// Everything else, fetched when first needed: the full dictionary, handwriting templates, stroke data,
// pictures, set files. Kept across app versions too, so an update does not throw it away.
const DATA = 'kartu-mandarin-data-v1';
// The voices of the dialogues: app.js fetches and keeps them, in the Android app too, which has no service worker.
const VOICE = 'kartu-mandarin-voice-v1';
const FILES = ['./', 'index.html', 'theme.js', 'style.css', 'learn.css', 'pixel.css', 'app.js', 'lib/pinyin.js', 'lib/srs.js', 'lib/answer.js', 'lib/also.js', 'lib/decks.js', 'lib/backup.js', 'lib/sync.js', 'lib/merge.js', 'lib/sentence.js', 'lib/exam.js', 'lib/mock.js', 'lib/listen.js', 'lib/audio.js', 'lib/voice.js', 'audio/index.json', 'lib/drill.js', 'lib/segment.js', 'lib/extra-words.js', 'lib/search.js', 'lib/english.js', 'lib/cedict.js', 'lib/grammar.js', 'lib/hard.js', 'lib/stats.js', 'lib/days.js', 'lib/placement.js', 'lib/pull.js', 'lib/lesson.js', 'lib/path-map.js', 'lib/pixel.js', 'lib/pixel-icons.js', 'lib/pixel-map.js', 'lib/pixel-houses.js', 'lib/places.js', 'lib/people.js', 'lib/play.js', 'lib/writing.js', 'pictures.json', 'swap.json', 'roles.json', 'writing.json', 'lessons-1.json', 'lessons-2.json', 'lessons-3.json', 'lessons-4.json', 'lessons-5.json', 'lessons-6.json', 'lib/hwr.js', 'lib/hwr-worker.js', 'lib/update.js', 'lib/hong.js', 'lib/motion.js', 'lib/stage.js', 'lib/scene.js', 'lib/arrive.js', 'lib/opening.js', 'lib/follow.js', 'lib/spoken.js', 'voice.json', 'lib/nada.js', 'lib/measure.js', 'measure.json', 'lib/trad.js', 'trad.json', 'lib/share.js', 'lib/tone.js', 'grammar.json', 'dict.json', 'utama.txt', 'hanzi-info.json', 'readings.json', 'vendor/hanzi-writer.min.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/jersey-10-latin.woff2', 'fonts/noto-sans-latin-wght-normal.woff2', 'fonts/noto-sans-latin-ext-wght-normal.woff2', 'fonts/noto-sans-sc-subset.woff2'];
const ROOT = new URL('./', location.href).pathname;
const APP = new Set(FILES.map((f) => new URL(f, location.href).pathname));

const digest = async (res) => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer()))));
async function store(cache, file) {
  const hash = HASHES[file];
  // The same as in the version before: copied instead of downloaded again.
  const old = hash && await caches.match(file);
  if (old && await digest(old.clone()) === hash) { await cache.put(file, old); return; }
  // no-cache: checked with the server instead of taken from the browser's own HTTP cache, which may
  // still hold the previous version's file for a while.
  const res = await fetch(new Request(file, { cache: 'no-cache', ...(hash ? { integrity: `sha256-${hash}` } : {}) }));
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  await cache.put(file, res);
}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => Promise.all(FILES.map((f) => store(cache, f)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  // Only this app's caches: other sites of the same github.io address share the storage.
  const stale = (k) => k.startsWith('kartu-mandarin') && ![CACHE, AUDIO, DATA, VOICE].includes(k);
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter(stale).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
  // The dictionary under the name it had until version 2.0.0: 9 MB that nothing asks for any more.
  e.waitUntil(caches.open(DATA).then((cache) => cache.delete(`${ROOT}cedict.txt`, { ignoreSearch: true })));
});

/** Recordings: the app fetches whole files and plays them from memory; a stored one is never asked for again. */
async function recording(e) {
  const cache = await caches.open(AUDIO);
  const hit = await cache.match(e.request);
  if (hit) return hit;
  const res = await fetch(e.request);
  if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
  return res;
}
/**
 * Data: the stored copy at once, and a newer one is fetched for the next time. A file with a digest (the
 * big ones) is stored with it, so nothing is fetched while it is still the current one.
 */
async function data(e, url) {
  const cache = await caches.open(DATA);
  const hash = HASHES[url.pathname.slice(ROOT.length)];
  const key = hash ? `${url.pathname}?v=${encodeURIComponent(hash)}` : url.pathname;
  const same = hash && await cache.match(key);
  if (same) return same;
  const old = await cache.match(url.pathname, { ignoreSearch: true });
  const fresh = fetch(new Request(url.pathname, { cache: 'no-cache' })).then(async (res) => {
    if (res.ok) {
      const kept = res.clone();
      try { await cache.delete(url.pathname, { ignoreSearch: true }); await cache.put(key, kept); } catch (x) { /* storage full: used once, not kept */ }
    }
    return res;
  });
  if (!old) return fresh;
  e.waitUntil(fresh.catch(() => {}));
  return old;
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(ROOT) || url.pathname.startsWith(`${ROOT}voice/`)) return;
  if (APP.has(url.pathname)) e.respondWith(caches.open(CACHE).then((cache) => cache.match(url.pathname)).then((hit) => hit || fetch(e.request)));
  // Range requests (a plain <audio src>) go to the network.
  else if (/\/audio\/(w|s)\//.test(url.pathname)) { if (!e.request.headers.has('range')) e.respondWith(recording(e)); } else e.respondWith(data(e, url));
});
