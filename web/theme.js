// Runs before the first paint and before app.js. A file of its own because the page allows no inline
// scripts (Content-Security-Policy in index.html).

// A chosen light or dark theme does not flash the other one.
try {
  const t = JSON.parse(localStorage.getItem('kartu-mandarin.v1') || '{}').set?.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch (e) { /* storage unavailable */ }

// Web: a new version may take over (sw.js) at any moment, also while this page is still loading. The next
// screen the app draws, or its first one, then loads the page again (route() in app.js). When the app did
// not even start, because files of two versions came together, that happens here.
if (navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { window.newerVersion = true; });
  addEventListener('load', () => { if (window.newerVersion && document.querySelector('.loading')) location.reload(); });
}
