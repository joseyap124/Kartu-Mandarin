// Offline support for the web version: the app shell is cached and served cache-first,
// then refreshed in the background so the next visit gets the newest files.
const CACHE = 'kartu-mandarin-v72';
// Recordings live in their own cache, kept across app versions (they change only with scripts/audio.js).
const AUDIO = 'kartu-mandarin-audio-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'lib/pinyin.js', 'lib/srs.js', 'lib/answer.js', 'lib/decks.js', 'lib/sync.js', 'lib/merge.js', 'lib/sentence.js', 'lib/exam.js', 'lib/mock.js', 'lib/listen.js', 'lib/audio.js', 'audio/index.json', 'lib/drill.js', 'lib/segment.js', 'lib/search.js', 'lib/cedict.js', 'lib/grammar.js', 'lib/hard.js', 'lib/stats.js', 'lib/placement.js', 'lib/hwr.js', 'lib/hwr-worker.js', 'lib/nada.js', 'lib/measure.js', 'measure.json', 'lib/trad.js', 'trad.json', 'lib/share.js', 'lib/tone.js', 'grammar.json', 'dict.json', 'hanzi-info.json', 'readings.json', 'vendor/hanzi-writer.min.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'fonts/noto-sans-latin-wght-normal.woff2', 'fonts/noto-sans-latin-ext-wght-normal.woff2', 'fonts/noto-sans-sc-subset.woff2'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== AUDIO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Recordings: the app fetches whole files (no Range) and plays them from memory, so they can be
  // cached first and work offline. Range requests (a plain <audio src>) go to the network.
  if (/\/audio\/(w|s)\//.test(new URL(e.request.url).pathname)) {
    if (e.request.headers.has('range')) return;
    e.respondWith(caches.open(AUDIO).then(async (cache) => {
      const hit = await cache.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; }).catch(() => hit);
    return hit || fresh;
  }));
});
