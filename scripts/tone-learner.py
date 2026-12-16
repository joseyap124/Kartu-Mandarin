# Simulated learner recordings for scripts/tone-learner-eval.mjs: native syllables (web/audio/s) with
# their pitch replaced (Praat overlap-add) by a stylised tone shape, right, weak or wrong, in a random
# voice from low to high. Single syllables, and two-syllable "words" joined from two syllables.
# The voice stays human; only the pitch is changed. Needs ffmpeg and praat-parselmouth (PyPI).
#   python3 scripts/tone-learner.py <out dir>
import json, os, random, subprocess, sys
import numpy as np
import parselmouth
from parselmouth.praat import call

R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'audio', 's') + '/'
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
random.seed(3)
keys = sorted(k[:-4] for k in os.listdir(R) if k.endswith('.mp3') and k[-5] in '1234')

LV = {5: 4, 4: 1.5, 3: -1, 2: -3.5, 1: -6}
SHAPE = {
    1: [4] * 9,
    2: [-1, -1.3, -1.2, -0.6, 0.3, 1.4, 2.5, 3.4, 4],
    3: [-3.5, -4.5, -5.5, -6, -6, -5.5, -4, -2, 0],
    'h3': [-3.5, -4.5, -5.3, -5.8, -6, -6, -6, -6, -6],
    4: [4, 3.8, 3.2, 2, 0.5, -1.3, -3.2, -5, -6],
}

def load(k):
    b = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', R + k + '.mp3', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True).stdout
    return parselmouth.Sound(np.frombuffer(b, dtype=np.float32).astype(np.float64), 16000)

def voiced_span(snd):
    p = snd.to_pitch_ac(time_step=0.01, pitch_floor=65, pitch_ceiling=600)
    f = p.selected_array['frequency']; t = p.xs()
    v = np.where(f > 0)[0]
    if len(v) < 5: return None
    return t[v[0]], t[v[-1]]

def render(snd, shape, base, scale=1.0, shift=0.0):
    span = voiced_span(snd)
    if not span: return None
    a, b = span
    manip = call(snd, 'To Manipulation', 0.01, 65, 600)
    tier = call(manip, 'Extract pitch tier')
    call(tier, 'Remove points between', 0, snd.duration)
    jit = np.cumsum(np.random.normal(0, 0.15, 9))
    for i, v in enumerate(shape):
        st = (v - (-1)) * scale + (-1) + shift + jit[i]
        call(tier, 'Add point', a + (b - a) * i / 8, base * 2 ** (st / 12))
    call([tier, manip], 'Replace pitch tier')
    out = call(manip, 'Get resynthesis (overlap-add)')
    return out.values[0].astype(np.float32)

items = []
def save(name, x, **lab):
    x.tofile(f'{OUT}/{name}.f32'); items.append({'file': f'{OUT}/{name}.f32', **lab})

np.random.seed(5)
cache = {}
def snd_of(k):
    if k not in cache: cache[k] = load(k)
    return cache[k]

voice = lambda: 230 * 2 ** (random.uniform(-9, 5) / 12)  # from a low male-ish to a high voice

# Single syllables
for k in random.sample(keys, 400):
    t = int(k[-1]); s = snd_of(k); base = voice()
    for kind, shape, sc, said in [('baik', t, random.uniform(0.8, 1.2), t), ('lemah', t, 0.5, t), ('salah', None, random.uniform(0.8, 1.2), None)]:
        if kind == 'salah': said = random.choice([x for x in (1, 2, 3, 4) if x != t]); shape = said
        x = render(s, SHAPE[shape], base, sc, random.uniform(-1, 1))
        if x is not None: save(f'1_{k}_{kind}', x, kind=kind, n=1, want=[t], said=[said])

# Two-syllable words: spoken tones (w1, w2); the first 3rd tone before a non-3rd is the half third.
for j in range(500):
    k1, k2 = random.sample(keys, 2)
    w = [int(k1[-1]), int(k2[-1])]
    if w == [3, 3]: w = [2, 3]
    base = voice()
    for kind in ('baik', 'salah'):
        said = list(w)
        if kind == 'salah':
            i = random.randrange(2); said[i] = random.choice([x for x in (1, 2, 3, 4) if x != w[i]])
        parts = []
        for i, (k, t) in enumerate(((k1, said[0]), (k2, said[1]))):
            shape = 'h3' if (t == 3 and i == 0) else t
            x = render(snd_of(k), SHAPE[shape], base * (1 if i == 0 else 2 ** (-0.7 / 12)), random.uniform(0.8, 1.2), random.uniform(-0.7, 0.7))
            if x is None: break
            parts.append(x)
        if len(parts) == 2: save(f'2_{j}_{kind}', np.concatenate(parts), kind=kind, n=2, want=w, said=said)

json.dump(items, open(f'{OUT}/labels.json', 'w'))
print(len(items))
