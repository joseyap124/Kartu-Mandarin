// Newer Android APKs: Android does not let a sideloaded app replace itself, so the app looks up the
// newest GitHub release now and then and offers its APK. Plain helpers here; app.js does the fetch.

export const RELEASES = 'https://api.github.com/repos/joseyap124/Kartu-Mandarin/releases/latest';
// Links from the release are used only if they point into this repository.
const OWN = 'https://github.com/joseyap124/Kartu-Mandarin/';
// At most one automatic check this often (GitHub allows 60 unauthenticated lookups an hour per address).
export const CHECK_EVERY = 6 * 60 * 60 * 1000;

/** "1.0.176" or "v1.0.176" → [1, 0, 176]; null for anything else. */
export function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(v ?? '').trim());
  return m ? m.slice(1).map(Number) : null;
}

/** Whether version `a` is newer than version `b`; false when either is not a version. */
export function newer(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

/**
 * A release from the GitHub API → { version: '1.0.177', url, size } where url is its APK (size in
 * bytes) or, without one, its release page (size 0); null for drafts, pre-releases and anything unexpected.
 */
export function fromRelease(r) {
  if (!r || typeof r !== 'object' || r.draft || r.prerelease) return null;
  const v = parseVersion(r.tag_name);
  if (!v) return null;
  const ours = (u) => typeof u === 'string' && u.startsWith(OWN);
  const apk = (Array.isArray(r.assets) ? r.assets : []).find((a) => /\.apk$/i.test(a?.name || '') && ours(a.browser_download_url) && (a.state ?? 'uploaded') === 'uploaded');
  if (apk) return { version: v.join('.'), url: apk.browser_download_url, size: Number(apk.size) > 0 ? Number(apk.size) : 0 };
  return ours(r.html_url) ? { version: v.join('.'), url: r.html_url, size: 0 } : null;
}

/** Whether this APK came from a release (2.0.x); a local build is 0.0.0 and is never offered one. */
export function isRelease(version) {
  const v = parseVersion(version);
  return Boolean(v && v.some((n) => n > 0));
}

/** Whether an automatic check is due: never for a local build, else every CHECK_EVERY. */
export function checkDue(version, lastCheck, now = Date.now()) {
  if (!isRelease(version)) return false;
  return !(lastCheck > now - CHECK_EVERY && lastCheck <= now);
}
