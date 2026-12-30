// Runs before the first paint and before app.js. A file of its own because the page allows no inline
// scripts (Content-Security-Policy in index.html).

// A chosen light or dark theme does not flash the other one. And the app opens with a moving start (lib/opening.js) when
// it opens on Beranda: once per window, so not when the page is loaded again, and not without Hong Hong or movement, nor
// in the pixel look (pixel.css), which is there from the first paint.
try {
  const s = JSON.parse(localStorage.getItem('kartu-mandarin.v1') || '{"welcome":true}');
  const t = s.set?.theme; const pixel = s.set?.look === 'pixel'; const again = sessionStorage.getItem('kartu-mandarin.buka');
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
  if (pixel) document.documentElement.dataset.look = 'pixel';
  sessionStorage.setItem('kartu-mandarin.buka', '1');
  if (!again && !pixel && !s.welcome && s.set?.maskot !== false && !location.hash && !location.search && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.dataset.open = '';
} catch (e) { /* storage unavailable */ }

// Web: a new version may take over (sw.js) at any moment, also while this page is still loading. The next
// screen the app draws, or its first one, then loads the page again (route() in app.js). When the app did
// not even start, because files of two versions came together, that happens here.
if (navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { window.newerVersion = true; });
  addEventListener('load', () => { if (window.newerVersion && document.querySelector('.loading')) location.reload(); });
}
