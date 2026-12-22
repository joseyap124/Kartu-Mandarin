// Runs before the first paint, so a chosen light or dark theme does not flash the other one. A file of
// its own because the page allows no inline scripts (Content-Security-Policy in index.html).
try {
  const t = JSON.parse(localStorage.getItem('kartu-mandarin.v1') || '{}').set?.theme;
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
} catch (e) { /* storage unavailable */ }
