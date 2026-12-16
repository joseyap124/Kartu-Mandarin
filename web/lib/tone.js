// Tone feedback from a recording: pitch (YIN), split into syllables, each syllable's pitch shape
// classified as a tone. Pure (works on a Float32Array of samples), used by the app on the learner's
// recording and by scripts/tone-eval.js on the native recordings, which measures how often it is
// right. It judges tones only, not consonants or vowels.

/**
 * Pitch every `hop` seconds: [{ f0, rms }], f0 0 where the sound is not voiced. YIN (de Cheveigné &
 * Kawahara 2002) with its cumulative mean normalised difference and a 0.15 threshold.
 * The window (30 ms) must hold two periods of the lowest pitch: fmin 65 Hz needs 31 ms, so the
 * lowest voices may read an octave high; cleanTrack folds such jumps back.
 */
export function pitchTrack(x, sr, { hop = 0.01, win = 0.03, fmin = 65, fmax = 500 } = {}) {
  const W = Math.round(win * sr);
  const H = Math.round(hop * sr);
  const tMin = Math.floor(sr / fmax);
  const tMax = Math.min(Math.ceil(sr / fmin), W - 1);
  const d = new Float32Array(tMax + 1);
  const out = [];
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  for (let start = 0; start + W + tMax <= x.length; start += H) {
    let e = 0;
    for (let j = 0; j < W; j++) e += x[start + j] * x[start + j];
    const rms = Math.sqrt(e / W);
    d[0] = 0;
    let sum = 0;
    let best = -1;
    for (let tau = 1; tau <= tMax; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) { const v = x[start + j] - x[start + j + tau]; s += v * v; }
      sum += s;
      d[tau] = sum ? (s * tau) / sum : 1;
    }
    for (let tau = tMin; tau <= tMax; tau++) {
      if (d[tau] < 0.15) {
        while (tau + 1 <= tMax && d[tau + 1] < d[tau]) tau++;
        best = tau;
        break;
      }
    }
    // A pitch that moves fast (a 4th tone) is less periodic inside one window: then the deepest dip
    // counts, if it is still clearly periodic.
    if (best < 0) {
      let k = tMin;
      for (let tau = tMin + 1; tau <= tMax; tau++) if (d[tau] < d[k]) k = tau;
      if (d[k] < 0.4) best = k;
    }
    let f0 = 0;
    if (best > 0 && peak > 0 && rms > peak * 0.02) {
      // Parabolic interpolation around the dip.
      const a = d[best - 1]; const b = d[best]; const c = best + 1 <= tMax ? d[best + 1] : b;
      const den = a - 2 * b + c;
      const t = den ? best + (a - c) / (2 * den) : best;
      f0 = sr / t;
    }
    out.push({ f0, rms });
  }
  // Frames much quieter than the loudest part (17 dB below its 95th percentile) are not counted:
  // there the pitch is unreliable (fading endings, breath, background).
  const loud = out.map((q) => q.rms).sort((a, b) => a - b);
  const lim = (loud[Math.floor(loud.length * 0.95)] || 0) * 10 ** (-17 / 20);
  for (const q of out) if (q.rms < lim) q.f0 = 0;
  return cleanTrack(out);
}

/**
 * Lone voiced frames dropped, octave jumps folded back, a 5-frame median. A frame is folded when it
 * is an octave away from the voiced frames around it (±150 ms): a whole-recording median would
 * also fold a real wide fall or rise (a 4th tone can span close to an octave).
 */
function cleanTrack(tr) {
  const f = tr.map((x) => x.f0);
  for (let i = 0; i < f.length; i++) if (f[i] && !f[i - 1] && !f[i + 1]) f[i] = 0;
  const orig = f.slice();
  for (let i = 0; i < f.length; i++) {
    if (!orig[i]) continue;
    const w = orig.slice(Math.max(0, i - 15), i + 16).filter(Boolean).sort((a, b) => a - b);
    const m = w[w.length >> 1];
    if (orig[i] > m * 1.9) f[i] = orig[i] / 2;
    else if (orig[i] < m / 1.9) f[i] = orig[i] * 2;
  }
  const g = f.map((v, i) => {
    if (!v) return 0;
    const w = f.slice(Math.max(0, i - 2), i + 3).filter(Boolean).sort((a, b) => a - b);
    return w[w.length >> 1];
  });
  return tr.map((x, i) => ({ f0: g[i], rms: x.rms }));
}

/**
 * The voiced part of the track split into `n` syllables: [[from, to)], frame indices. Voiced runs
 * shorter than 50 ms are noise. With more runs than syllables the closest runs are joined; with
 * fewer, the longest run is cut at its quietest frame (a syllable boundary is usually a dip in
 * loudness), away from its ends.
 */
export function syllableSpans(track, n) {
  let runs = [];
  let from = -1;
  track.forEach((x, i) => {
    if (x.f0 && from < 0) from = i;
    if ((!x.f0 || i === track.length - 1) && from >= 0) { const to = x.f0 ? i + 1 : i; if (to - from >= 5) runs.push([from, to]); from = -1; }
  });
  if (!runs.length || n < 1) return [];
  while (runs.length > n) {
    let k = 0;
    for (let i = 1; i < runs.length - 1; i++) if (runs[i + 1][0] - runs[i][1] < runs[k + 1][0] - runs[k][1]) k = i;
    runs.splice(k, 2, [runs[k][0], runs[k + 1][1]]);
  }
  while (runs.length < n) {
    let k = 0;
    runs.forEach((r, i) => { if (r[1] - r[0] > runs[k][1] - runs[k][0]) k = i; });
    const [a, b] = runs[k];
    if (b - a < 10) break;
    const lo = a + Math.max(4, Math.floor((b - a) * 0.2));
    const hi = b - Math.max(4, Math.floor((b - a) * 0.2));
    let cut = Math.floor((a + b) / 2);
    for (let i = lo; i < hi; i++) if (track[i].rms < track[cut].rms) cut = i;
    runs = [...runs.slice(0, k), [a, cut], [cut, b], ...runs.slice(k + 1)];
  }
  return runs.length === n ? runs : [];
}

const st = (f, ref) => 12 * Math.log2(f / ref);

/**
 * The pitch shape of each syllable, in semitones from the speaker's middle pitch (the median of the
 * whole word), trimmed at the ends where consonants pull the pitch, resampled to 8 points.
 */
export function contours(track, spans) {
  const all = spans.flatMap(([a, b]) => track.slice(a, b).map((x) => x.f0)).filter(Boolean).sort((p, q) => p - q);
  if (!all.length) return [];
  const ref = all[all.length >> 1];
  return spans.map(([a, b]) => {
    const len = b - a;
    const s = a + Math.floor(len * 0.15);
    const e = b - Math.floor(len * 0.1);
    const v = track.slice(s, Math.max(e, s + 1)).map((x) => x.f0).filter(Boolean).map((f) => st(f, ref));
    if (v.length < 2) return null;
    return Array.from({ length: 8 }, (_, i) => {
      const pos = (i / 7) * (v.length - 1);
      const lo = Math.floor(pos);
      return v[lo] + (v[Math.min(lo + 1, v.length - 1)] - v[lo]) * (pos - lo);
    });
  });
}

/**
 * The tone a pitch shape sounds like (1–4), from its start, end, lowest point and height:
 * 1 high and level, 2 rising, 3 low (dipping, or low and level or falling, as a 3rd tone is
 * usually said before another syllable), 4 falling from high. The thresholds (semitones) were set
 * with scripts/tone-eval.js on two native speakers; see README for how often it is right.
 */
export function classify(c, k = 1) {
  if (!c) return 0;
  const s = (c[0] + c[1]) / 2;
  const e = (c[6] + c[7]) / 2;
  let mi = 0;
  c.forEach((v, i) => { if (v < c[mi]) mi = i; });
  const m = c[mi];
  const hi = Math.max(...c);
  const mean = c.reduce((a, b) => a + b, 0) / c.length;
  const rise = e - s;
  if (mi >= 2 && mi <= 5 && s - m > 1 * k && e - m > 1.5 * k) return 3;
  if (rise > 2.5 * k) return mean < -3.5 * k && mi >= 2 ? 3 : 2;
  if (rise < -1 * k) return s > -2 || hi > 0 ? 4 : 3;
  return mean > -0.5 * k ? 1 : 3;
}

/**
 * The tones the shape could still be heard as when the thresholds are made 40% looser or 50%
 * stricter: a shape near a boundary (a shallow dip, a small rise) gives more than one. The app
 * calls such a syllable unclear rather than wrong when the expected tone is among them.
 */
export function alternatives(c) {
  return [...new Set([0.6, 0.8, 1.25, 1.5].map((k) => classify(c, k)))];
}

/**
 * How far the voice stands above the background, in dB: the loudest frames (95th percentile)
 * against the quietest (10th). Below about 11 dB the tones are too often misheard.
 */
export function signalToNoise(x, sr) {
  const n = Math.round(sr * 0.02);
  const r = [];
  for (let i = 0; i + n <= x.length; i += n) {
    let e = 0;
    for (let j = i; j < i + n; j++) e += x[j] * x[j];
    r.push(Math.sqrt(e / n));
  }
  if (r.length < 5) return 0;
  r.sort((a, b) => a - b);
  return 20 * Math.log10(r[Math.floor(r.length * 0.95)] / Math.max(r[Math.floor(r.length * 0.1)], 1e-9));
}
export const MIN_SNR = 11;

/**
 * The tones a word is said with, from its pinyin keys ("ni3 hao3" → [2, 3]): a 3rd tone before a
 * 3rd is said as a 2nd; 不 before a 4th is bú; 一 at the start of a word is yí before a 4th and yì
 * before other tones.
 */
export function spokenTones(h, keys) {
  const t = keys.map((k) => Number(String(k).slice(-1)) || 5);
  for (let i = 0; i < t.length - 1; i++) if (t[i] === 3 && t[i + 1] === 3) t[i] = 2;
  [...String(h)].forEach((ch, i) => {
    const next = t[i + 1];
    if (!next || next === 5) return;
    if (ch === '不' && t[i] === 4 && next === 4) t[i] = 2;
    if (ch === '一' && t[i] === 1 && i === 0) t[i] = next === 4 ? 2 : 4;
  });
  return t;
}

/**
 * Tones heard in a recording of `n` syllables: [{ tone, alt, contour }] (tone 0 when a syllable could
 * not be measured), or null when the recording could not be split into `n` voiced syllables.
 */
export function hearTones(x, sr, n) {
  const track = pitchTrack(x, sr);
  const spans = syllableSpans(track, n);
  if (spans.length !== n) return null;
  return contours(track, spans).map((c) => ({ tone: classify(c), alt: c ? alternatives(c) : [], contour: c }));
}
