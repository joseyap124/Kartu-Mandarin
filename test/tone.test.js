import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pitchTrack, hearTones, classify, spokenTones } from '../web/lib/tone.js';

const SR = 16000;
/** A voice-like sound (three harmonics) whose pitch follows f(t), t from 0 to 1. */
function voice(f, sec = 0.4) {
  const n = Math.round(sec * SR);
  const x = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    ph += (2 * Math.PI * f(t)) / SR;
    const env = Math.min(1, i / 400, (n - i) / 400);
    x[i] = env * (0.6 * Math.sin(ph) + 0.3 * Math.sin(2 * ph) + 0.15 * Math.sin(3 * ph));
  }
  return x;
}
const silence = (sec) => new Float32Array(Math.round(sec * SR));
const cat = (...parts) => { const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };
const glide = (a, b) => (t) => a * (b / a) ** t;

test('pitch is measured within a few hertz', () => {
  const tr = pitchTrack(voice(() => 220), SR).filter((x) => x.f0);
  assert.ok(tr.length > 20);
  for (const x of tr) assert.ok(Math.abs(x.f0 - 220) < 4, String(x.f0));
});

test('the four tones are heard from their pitch shapes', () => {
  const one = (f) => hearTones(cat(silence(0.1), voice(f), silence(0.1)), SR, 1)[0].tone;
  assert.equal(one(() => 240), 1, 'level');
  assert.equal(one(glide(170, 270)), 2, 'rising');
  assert.equal(one((t) => (t < 0.55 ? 200 * (150 / 200) ** (t / 0.55) : 150 * (215 / 150) ** ((t - 0.55) / 0.45))), 3, 'dipping');
  assert.equal(one(glide(300, 170)), 4, 'falling');
});

test('a word is split into its syllables, each with its tone', () => {
  const x = cat(silence(0.1), voice(() => 260, 0.3), silence(0.06), voice(glide(300, 160), 0.35), silence(0.1));
  assert.deepEqual(hearTones(x, SR, 2).map((s) => s.tone), [1, 4]);
  assert.equal(hearTones(silence(0.5), SR, 1), null, 'nothing voiced');
});

test('classify reads low falling and low level shapes as a 3rd tone', () => {
  assert.equal(classify([-3, -3.5, -4, -4.5, -5, -5, -5.2, -5.4]), 3);
  assert.equal(classify([-2.5, -3, -3.5, -4, -4.5, -5, -5.5, -6]), 3, 'falling, but from low');
  assert.equal(classify([4, 3.5, 2.5, 1.5, 0, -1, -2, -3]), 4);
  assert.equal(classify(null), 0);
});

test('the tones a word is said with', () => {
  assert.deepEqual(spokenTones('你好', ['ni3', 'hao3']), [2, 3]);
  assert.deepEqual(spokenTones('不是', ['bu4', 'shi4']), [2, 4]);
  assert.deepEqual(spokenTones('一起', ['yi1', 'qi3']), [4, 3]);
  assert.deepEqual(spokenTones('一样', ['yi1', 'yang4']), [2, 4]);
  assert.deepEqual(spokenTones('统一', ['tong3', 'yi1']), [3, 1]);
  assert.deepEqual(spokenTones('谢谢', ['xie4', 'xie5']), [4, 5]);
});
