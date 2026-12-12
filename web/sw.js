// Offline support for the web version: the app shell is cached and served cache-first,
// then refreshed in the background so the next visit gets the newest files.
const CACHE = 'kartu-mandarin-v10';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'lib/pinyin.js', 'lib/srs.js', 'lib/answer.js', 'lib/decks.js', 'lib/sync.js', 'lib/merge.js', 'lib/sentence.js', 'lib/exam.js', 'lib/mock.js', 'lib/audio.js', 'audio/index.json', 'lib/drill.js', 'lib/segment.js', 'lib/search.js', 'dict.json', 'hanzi-info.json', 'readings.json', 'vendor/hanzi-writer.min.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/noto-sans-latin-wght-normal.woff2', 'fonts/noto-sans-latin-ext-wght-normal.woff2', 'fonts/noto-sans-sc-subset.woff2'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Recordings are fetched by the audio player in ranges; they go straight to the network
  // (offline, the app falls back to the device voice). Only their index is cached.
  if (/\/audio\/(w|s)\//.test(new URL(e.request.url).pathname)) return;
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || fresh;
  }));
});
