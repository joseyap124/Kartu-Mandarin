// Visit counting for the web version with GoatCounter (https://www.goatcounter.com/): one count each
// time the site is opened, so the owner sees how many people use it, from which kind of device and
// country. No cookies, nothing stored on the device, no cards, no search words, no account: only the
// page "/", the referring site (its address without path) and the screen size, as GoatCounter's own
// counting pixel sends them. Off in the Android app (Play Console has its own figures), when the
// user turns it off in Pengaturan, or when the browser asks not to be tracked (Do Not Track).

/** The GoatCounter site code (CODE in CODE.goatcounter.com). Empty: nothing is sent. */
export const GOATCOUNTER = '';

/** The counting URL for one visit, or '' when nothing should be sent. */
export function countUrl({ code = GOATCOUNTER, referrer = '', width = 0, height = 0, dpr = 1, rnd = Math.random() } = {}) {
  if (!/^[a-z0-9-]+$/.test(code)) return '';
  let ref = '';
  try { ref = referrer ? new URL(referrer).origin : ''; } catch (e) { ref = ''; }
  const q = new URLSearchParams({ p: '/', t: 'Xiaoka', r: ref, s: `${width},${height},${dpr}`, rnd: String(rnd).slice(2, 10) });
  return `https://${code}.goatcounter.com/count?${q}`;
}

/** Sends one count (a 1×1 image request, as GoatCounter documents) unless it should not. */
export function countVisit({ native = false, enabled = true, dnt = false, code = GOATCOUNTER } = {}) {
  if (native || !enabled || dnt) return '';
  const url = countUrl({
    code,
    // A referrer from this site itself (a reload) is not a source.
    referrer: document.referrer && new URL(document.referrer).origin !== location.origin ? document.referrer : '',
    width: screen.width, height: screen.height, dpr: window.devicePixelRatio || 1,
  });
  if (url) new Image().src = url;
  return url;
}
