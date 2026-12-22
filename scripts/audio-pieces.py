#!/usr/bin/env python3
"""Decides which recordings web/audio is made of. Writes scripts/audio-pieces.json; scripts/audio.js builds from it.

  python3 scripts/audio-pieces.py <audio-cmn checkout> <cedict.json> <work folder>            choose
  python3 scripts/audio-pieces.py <audio-cmn checkout> <cedict.json> <work folder> --check    judge web/audio/w
  python3 scripts/audio-pieces.py <audio-cmn checkout> <cedict.json> <work folder> --measure [seed]

Needs ffmpeg and: pip install numpy scipy numba praat-parselmouth. About 10 minutes on 4 cores the first
time; the work folder keeps what was computed. Nothing is learnt from anywhere but the recordings themselves.

audio-cmn holds 8,596 words by one speaker, Yue Tan (96k/hsk). For every word of the sets of two or more hanzi:
- "whole": there is a recording and it says what the card says. CC-CEDICT often gives a word several readings, and
  a few recordings say something else (工地 is tǔdì), so every recording is judged: which syllable fits each
  stretch of sound best (hidden Markov models trained on these recordings), and which tone its pitch line has
  (compared with how this speaker says that tone in that place of a word).
- "made": otherwise the word is put together from syllables cut out of the speaker's other words. A piece is chosen for its
  place in the word (first, middle, last), the tones and consonants beside it, and how well it joins the next one;
  neighbours from one recording are kept together. Made words are judged like the recordings, and another
  piece is tried when a syllable or tone is not heard as written.
- "cut": a recording of the first kind with a noise right before or after the word (a breath, a rustle), which
  scripts/audio.js alone would keep: where the word itself is.
Measured on 476 words that do have a recording, made without it (--measure 1 and 2): the pitch line is 1.5 semitones
off (single syllables one after another, as before: 3.0), the length 1.03 times the real one (before: 1.4) and the
share of each syllable 11% off (before: 38%). In the made words 90.5% of the syllables and 93.6% of the tones are
recognised, in the real recordings 90.0% and 92.8%. This is a computer's judgement: nobody has listened to all of them.
"""
import json
import os
import re
import subprocess
import sys
from collections import defaultdict
from multiprocessing import get_context

os.environ.update(OMP_NUM_THREADS='1', OPENBLAS_NUM_THREADS='1')
import numba as nb  # noqa: E402
import numpy as np  # noqa: E402
import parselmouth  # noqa: E402
from scipy.fft import dct  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
Pool = get_context('fork').Pool  # the workers share what is loaded already
SRC, CEDICT, WORK = (sys.argv[1:4] + [None] * 3)[:3]
SR, HOP, WIN, NFFT = 22050, 110, 551, 1024  # 5 ms steps

# Listened to by the judge above and looked at by hand: these recordings do not say what the cards say.
SKIP = {
    '工地': 'tǔdì', '给予': 'gěiyǔ', '允许': 'rǔnxǔ', '握手': 'terpotong', '不知不觉': 'terpotong',
    '因为': 'yīnwéi', '成绩': 'chéngjī', '背包': 'bèibāo', '追究': 'zhuījiú',
}
# The judge hesitates, but the pitch lines are right: a third tone at the end that is creaky or rises early, or a
# voiced consonant that carries the tone before it over.
FINE = {'便宜', '全力以赴', '混合物', '样品', '标本', '磁铁', '七嘴八舌', '乱七八糟', '精益求精'}


# ---------- pinyin ----------

INITIALS = ['zh', 'ch', 'sh', 'b', 'p', 'm', 'f', 'd', 't', 'n', 'l', 'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's']
BARE = {'yi': 'i', 'ya': 'ia', 'yo': 'io', 'ye': 'ie', 'yao': 'iao', 'you': 'iou', 'yan': 'ian', 'yin': 'in', 'yang': 'iang', 'ying': 'ing', 'yong': 'iong',
        'yu': 'v', 'yue': 've', 'yuan': 'van', 'yun': 'vn', 'wu': 'u', 'wa': 'ua', 'wo': 'uo', 'wai': 'uai', 'wei': 'uei', 'wan': 'uan', 'wen': 'uen', 'wang': 'uang', 'weng': 'ueng'}
FINALS = set(BARE.values()) | {'a', 'o', 'e', 'ai', 'ei', 'ao', 'ou', 'an', 'en', 'ang', 'eng', 'er', 'ong', 'ii', 'iii'}
KIND = {i: k for k, l in {'stop': 'b p d t g k', 'affricate': 'j q zh ch z c', 'fricative': 'f h x sh s', 'nasal': 'm n', 'liquid': 'l r'}.items() for i in l.split()}


def split(syl):
    """'xiao3' → ('x', 'iao'); None when it is not a syllable (erhua, letters)"""
    b = syl.rstrip('0123456789')
    if b in BARE:
        return '', BARE[b]
    for i in INITIALS:
        if b.startswith(i):
            f = b[len(i):]
            if i in 'jqx':
                f = {'u': 'v', 'ue': 've', 'uan': 'van', 'un': 'vn'}.get(f, f)
            if f == 'i' and i in ('z', 'c', 's'):
                f = 'ii'
            if f == 'i' and i in ('zh', 'ch', 'sh', 'r'):
                f = 'iii'
            f = {'iu': 'iou', 'ui': 'uei', 'un': 'uen', 'ue': 've'}.get(f, f)
            if i in 'bpmf' and f == 'o':
                f = 'uo'
            return (i, f) if f in FINALS else None
    return ('', b) if b in FINALS else None


def kind(ini, fin):
    return KIND.get(ini) or 'glide_' + (fin[0] if fin[0] in 'iuv' else 'a')


def voiced(ini, fin):
    """the voice goes on from the syllable before"""
    return kind(ini, fin)[0] in 'nlg'


def tone(s):
    return int(s[-1])


def sandhi3(keys):
    out = list(keys)
    for i in range(len(out) - 1):
        if out[i][-1] == '3' and out[i + 1][-1] == '3':
            out[i] = out[i][:-1] + '2'
    return out


def spoken(h, keys):
    """as said: 3 + 3 → 2 + 3; 不 before a 4th tone bú; 一 yí before a 4th tone and yì before others (not at the end)"""
    out = sandhi3(keys)
    for i, c in enumerate(h[:-1]):
        n = tone(out[i + 1])
        if c == '不' and keys[i] == 'bu4' and n == 4:
            out[i] = 'bu2'
        if c == '一' and keys[i] == 'yi1' and n != 5 and h not in ('一月', '一一', '一等', '一号') and (i == 0 or n == 4):
            out[i] = 'yi2' if n == 4 else 'yi4'
    return out


# ---------- the recordings ----------

def load_words():
    dic = defaultdict(set)
    for e in json.load(open(CEDICT, encoding='utf-8')):
        k = ' '.join(s if s[-1].isdigit() else s + '5' for s in e['pinyin'].lower().replace('u:', 'v').split())
        dic[e['simplified']].add(re.sub(r'([a-z]+)(\d) r5\b', r'\1r\2', k))
    out = []
    for f in sorted(os.listdir(os.path.join(SRC, '96k/hsk'))):
        h = f[4:-4]
        if re.fullmatch(r'[\u3400-\u9fff]+', h):
            r = [x.split() for x in sorted(dic[h])]
            r = [x for x in r if len(x) == len(h) and all(split(s) for s in x)]
            out.append({'h': h, 'file': f, 'r': r, 'only': len(dic[h]) == 1 and len(r) == 1})
    return out


def _mel():
    m = np.linspace(2595 * np.log10(1 + 80 / 700), 2595 * np.log10(1 + 9500 / 700), 34)
    f, b = 700 * (10 ** (m / 2595) - 1), np.fft.rfftfreq(NFFT, 1 / SR)
    return np.array([np.clip(np.minimum((b - f[i]) / (f[i + 1] - f[i]), (f[i + 2] - b) / (f[i + 2] - f[i + 1])), 0, None) for i in range(32)])


MEL = _mel()


def cepstra(x):
    """13 cepstral coefficients every 5 ms; x with its peak at 1"""
    y = np.pad(np.append(x[0], x[1:] - .97 * x[:-1]), (WIN // 2, WIN))
    fr = np.lib.stride_tricks.sliding_window_view(y, WIN)[::HOP] * np.hamming(WIN)
    return dct(np.log(np.abs(np.fft.rfft(fr, NFFT)) ** 2 @ MEL.T + 1e-7), axis=1, norm='ortho')[:, :13].astype(np.float32)


def pitch(x, n):
    p = parselmouth.Sound(np.pad(x.astype(np.float64), (SR // 10, SR // 10)), SR).to_pitch_ac(
        time_step=HOP / SR, pitch_floor=110, pitch_ceiling=520, voicing_threshold=.4, octave_jump_cost=.6)
    return np.nan_to_num(np.array([p.get_value_at_time(t) for t in np.arange(n) * HOP / SR + .1])).astype(np.float32)


def decode(path):
    r = subprocess.run(['ffmpeg', '-v', 'quiet', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16)


def _read(path):
    a = decode(path)
    if len(a) < SR * .12:
        return a, None, None
    x = a.astype(np.float32) / 32768
    x /= max(1e-4, np.abs(x).max())
    c = cepstra(x)
    return a, c, pitch(x, len(c))


def load_sound(words):
    cache = os.path.join(WORK, 'sound.npz')
    if not os.path.exists(cache):
        with Pool() as pool:
            r = pool.map(_read, [os.path.join(SRC, '96k/hsk', w['file']) for w in words], chunksize=40)
        np.savez(cache, **{f'{k}{i}': v for i, t in enumerate(r) for k, v in zip('acp', t) if v is not None})
    z = np.load(cache)
    d = {'a': {}, 'c': {}, 'p': {}}
    for k in z.files:
        d[k[0]][int(k[1:])] = z[k]
    return d['a'], d['c'], d['p']


# ---------- 1. where the syllables are: hidden Markov models, trained from a flat start ----------

N_INI, N_FIN, DIM = 3, 5, 39


def delta(c, k=3):
    p = np.pad(c, ((k, k), (0, 0)), 'edge')
    return sum(i * (p[k + i:len(c) + k + i] - p[k - i:len(c) + k - i]) for i in range(1, k + 1)) / (2 * sum(i * i for i in range(1, k + 1)))


def features(c, mu=0, sd=1):
    c = c.copy()
    c[:, 0] -= c[:, 0].max()
    d = delta(c)
    return ((np.hstack([c, d * 4, delta(d) * 8]) - mu) / sd).astype(np.float32)


@nb.njit(fastmath=True)
def emission(x, mu, iv, lw, st):
    T, L, M, D = len(x), len(st), mu.shape[1], x.shape[1]
    b = np.empty((T, L), np.float32)
    for l in range(L):
        s = st[l]
        for t in range(T):
            best = -1e30
            for m in range(M):
                a = lw[s, m]
                for d in range(D):
                    q = x[t, d] - mu[s, m, d]
                    a -= .5 * q * q * iv[s, m, d]
                if a > best:
                    best = a
            b[t, l] = best
    return b


@nb.njit
def viterbi(b):
    T, L = b.shape
    sc = np.full(L, -1e30)
    sc[0] = b[0, 0]
    back = np.zeros((T, L), np.uint8)
    for t in range(1, T):
        for l in range(L - 1, -1, -1):
            a, k = sc[l], 0
            if l and sc[l - 1] > a:
                a, k = sc[l - 1], 1
            sc[l] = a + b[t, l]
            back[t, l] = k
    l = L - 1
    path = np.empty(T, np.int32)
    for t in range(T - 1, -1, -1):
        path[t] = l
        if back[t, l]:
            l -= 1
    return path


@nb.njit
def fits(b, mat, length):
    """per syllable (a row of states), how well it fits the stretch b"""
    T = len(b)
    out = np.empty(len(length))
    for i in range(len(length)):
        L = length[i]
        sc = np.full(L, -1e30)
        sc[0] = b[0, mat[i, 0]]
        for t in range(1, T):
            for l in range(L - 1, -1, -1):
                a = sc[l]
                if l and sc[l - 1] > a:
                    a = sc[l - 1]
                sc[l] = a + b[t, mat[i, l]]
        out[i] = sc[L - 1] / T
    return out


class Models:
    """one model per initial and final, and one for silence"""

    def __init__(self, z):
        self.mu, self.iv, self.lw, self.m, self.s, self.off = (z[k] for k in ('mu', 'iv', 'lw', 'm', 's', 'off'))
        self.id = {str(n): i for i, n in enumerate(z['names'])}
        rows = defaultdict(list)
        for i in [''] + INITIALS:
            for f in sorted(FINALS):
                st = self.states(i, f)
                if st:
                    rows[tuple(st[0] + st[1])].append((i, f))
        self.rows = list(rows)
        self.names = [rows[r] for r in self.rows]
        self.at = {n: k for k, r in enumerate(self.rows) for n in rows[r]}
        self.length = np.array([len(r) for r in self.rows])
        self.mat = np.zeros((len(self.rows), self.length.max()), np.int64)
        for k, r in enumerate(self.rows):
            self.mat[k, :len(r)] = r

    def states(self, ini, fin):
        ids = [self.id.get('I_' + ini) if ini else -1, self.id.get('F_' + fin)]
        if None in ids:
            return None
        return tuple([] if i < 0 else list(range(self.off[i], self.off[i + 1])) for i in ids)

    def everything(self, c):
        return emission(features(c, self.m, self.s), self.mu, self.iv, self.lw, np.arange(len(self.mu)))

    def cut(self, b, keys):
        """[[start, start of the vowel, end], ...] in steps of 5 ms"""
        st, mark = [0, 1, 2], []
        for s in keys:
            i, f = self.states(*split(s))
            mark.append((len(st), len(st) + len(i), len(st) + len(i) + len(f)))
            st += i + f
        path = viterbi(b[:, np.array(st + [0, 1, 2])].astype(np.float64))
        return [[int(np.searchsorted(path, q)) for q in m] for m in mark]

    def fit(self, b, keys, cuts):
        """per syllable [(initial or final, how well its stretch fits it), ...]"""
        out = []
        for s, (a, m, e) in zip(keys, cuts):
            i, f = split(s)
            si, sf = self.states(i, f)
            out.append([(n, float(b[p:q][:, st].max(1).mean())) for n, st, p, q in (('I' + i, si, a, m), ('F' + f, sf, m, e)) if st and q - p >= 2])
        return out

    def hear(self, b, syl):
        """(rank of the syllable among all, how far it is behind the best one, the best one)"""
        r = fits(b, self.mat, self.length)
        k = self.at[split(syl)]
        o = np.argsort(-r)
        return int(np.flatnonzero(o == k)[0]), float(r[o[0]] - r[k]), ''.join(self.names[o[0]][0])


def _em(a):
    part, mu, iv, lw, n_state = a
    M = 1 if mu is None else mu.shape[1]
    n, s1, s2 = np.zeros((n_state, M)), np.zeros((n_state, M, DIM)), np.zeros((n_state, M, DIM))
    for i in part:
        x, st = _em.x[i], _em.st[i]
        if mu is None:  # the first time: every syllable as long as the next
            e = _em.loud[i]
            q = np.flatnonzero(e > -9)
            lo, hi = (q[0], q[-1] + 1) if len(q) > 20 else (5, len(x) - 5)
            p = np.concatenate([np.minimum(2, np.arange(lo) * 3 // max(lo, 1)), 3 + np.arange(hi - lo) * (len(st) - 6) // (hi - lo), len(st) - 3 + np.minimum(2, np.arange(len(x) - hi) * 3 // max(len(x) - hi, 1))])
        else:
            p = viterbi(emission(x, mu, iv, lw, st).astype(np.float64))
        g = st[p]
        c = np.zeros(len(x), int) if M == 1 else (lw[g] - .5 * ((x[:, None] - mu[g]) ** 2 * iv[g]).sum(2)).argmax(1)
        np.add.at(n, (g, c), 1)
        np.add.at(s1, (g, c), x)
        np.add.at(s2, (g, c), x * x)
    return n, s1, s2


def train(words, cep):
    use = [i for i, w in enumerate(words) if w['only'] and i in cep and len(cep[i]) >= 40]
    names = ['sil']
    seq = {}
    for i in use:
        s = []
        for syl in words[i]['r'][0]:
            a, f = split(syl)
            s += (['I_' + a] if a else []) + ['F_' + f]
        seq[i] = s
        names += [n for n in s if n not in names]
    size = [3] + [N_INI if n[0] == 'I' else N_FIN for n in names[1:]]
    off = np.cumsum([0] + size)
    at = {n: k for k, n in enumerate(names)}
    x = {i: features(cep[i]) for i in use}
    some = np.concatenate([x[i] for i in use[::5]])
    m, s = some.mean(0), some.std(0)
    _em.loud = {i: x[i][:, 0].copy() for i in use}
    _em.x = {i: ((v - m) / s).astype(np.float32) for i, v in x.items()}
    _em.st = {i: np.array([0, 1, 2] + [q for n in seq[i] for q in range(off[at[n]], off[at[n] + 1])] + [0, 1, 2]) for i in use}
    mu = iv = lw = None
    with Pool() as pool:
        for step in range(15):
            r = pool.map(_em, [(use[k::8], mu, iv, lw, off[-1]) for k in range(8)])
            n, s1, s2 = (sum(q[j] for q in r) for j in range(3))
            d = np.maximum(n, 1)[..., None]
            mu = s1 / d
            v = np.maximum(s2 / d - mu * mu, .05)
            w = np.maximum(n, 1)
            lw = np.log(w / w.sum(1, keepdims=True)) - .5 * np.log(2 * np.pi * v).sum(2)
            lw = np.where(n < 12, -1e9, lw)
            lw[(n < 12).all(1), 0] = -200
            iv = 1 / v
            if step in (5, 9):  # two, then four shapes per state
                q = .25 * np.sqrt(v)
                mu, iv, lw = np.concatenate([mu + q, mu - q], 1), np.concatenate([iv, iv], 1), np.concatenate([lw, lw], 1) - .69
            mu, iv, lw = (a.astype(np.float32) for a in (mu, iv, lw))
            print('  pelatihan', step + 1, 'dari 15', flush=True)
    return dict(mu=mu, iv=iv, lw=lw, m=m, s=s, off=off, names=np.array(names))


# ---------- 2. the pieces: every syllable of every recording, with its neighbours ----------

class Piece:
    __slots__ = ('i', 'k', 'n', 'syl', 's', 'm', 'e', 'line', 'db', 'dur', 'ini', 'fin', 'prev', 'next', 'thin', 'odd', 'edge')


def place(k, n):
    return 'one' if n == 1 else 'first' if k == 0 else 'last' if k == n - 1 else 'mid'


class Speaker:
    def __init__(self, words, a, c, p, models):
        self.w, self.a, self.c, self.p, self.models = words, a, c, p, models
        self.ref = float(np.median(np.concatenate([f[f > 0] for f in list(p.values())[::7]])))
        self.level, self.pieces = {}, defaultdict(list)

    def add(self, i, keys, cuts, fit=None):
        x = self.a[i].astype(np.float32) / 32768
        seg = x[cuts[0][0] * HOP:cuts[-1][2] * HOP]
        fr = np.sqrt((seg[:len(seg) // 220 * 220].reshape(-1, 220) ** 2).mean(1) + 1e-9)
        self.level[i] = float(np.sqrt((fr[fr > fr.max() * .1] ** 2).mean()))
        out = []
        for k, (s, m, e) in enumerate(cuts):
            u = Piece()
            u.i, u.k, u.n, u.syl, u.s, u.m, u.e = i, k, len(cuts), keys[k], s, m, e
            u.ini, u.fin = split(keys[k])
            u.prev, u.next = keys[k - 1] if k else None, keys[k + 1] if k + 1 < len(keys) else None
            v = self.p[i][m:e]
            g = v[v > 0]
            u.thin = len(g) < max(6, .35 * len(v))
            u.line = np.interp(np.linspace(0, 1, 8), np.linspace(0, 1, len(g)), 12 * np.log2(g / self.ref)) if len(g) >= 4 else None
            y = x[m * HOP:e * HOP] / self.level[i]
            u.db = 10 * np.log10((y ** 2).mean() + 1e-9) if len(y) else -30
            u.dur, u.odd, u.edge = (e - s) * 5, fit[k] if fit else 0., None
            out.append(u)
            if fit:
                self.pieces[u.syl].append(u)
        return out

    def habits(self):
        """what is usual for a tone in a place of the word, and which pieces are odd for their label"""
        g = defaultdict(list)
        for l in self.pieces.values():
            for u in l:
                g[tone(u.syl), place(u.k, u.n)].append(u)
        self.usual, self.shape = {}, {}
        for k, v in g.items():
            f = np.array([u.line for u in v if u.line is not None])
            mean = f.mean(1) if len(f) else np.zeros(1)
            self.usual[k] = [(np.median(q), np.std(q) + o) for q, o in ((np.array([u.dur for u in v]), 1), (np.array([u.db for u in v]), .5), (mean, .5))]
            if len(f) >= 8:
                self.shape[k] = np.median(f, 0), 1.4826 * np.median(np.abs(f - np.median(f, 0)), 0) + .8
        self.sd = np.concatenate(list(self.c.values())[::9]).std(0)
        self.tones = Tones(self)
        jump = {False: [], True: []}
        for l in self.pieces.values():
            for u in l[:6]:
                if u.k:
                    f = self.c[u.i] / self.sd
                    jump[voiced(u.ini, u.fin)].append(np.sqrt((((f[u.s + 1:u.s + 3].mean(0) - f[max(0, u.s - 2):u.s].mean(0))[1:]) ** 2).mean()))
        self.jump = {k: float(np.percentile(v, 70)) for k, v in jump.items()}

    def doubt(self):
        """marks pieces whose sound or pitch line does not look like their label: a wrong reading or a bad cut"""
        per = defaultdict(list)
        for l in self.pieces.values():
            for u in l:
                for n, v in u.odd:
                    per[n].append(v)
        mid = {n: (np.median(v), 1.4826 * np.median(np.abs(np.array(v) - np.median(v))) + .5) for n, v in per.items()}
        for l in self.pieces.values():
            for u in l:
                z = min([(v - mid[n][0]) / mid[n][1] for n, v in u.odd], default=-3)
                u.odd = .8 * max(0, -z - 1.6)
                k = tone(u.syl), place(u.k, u.n)
                if u.line is not None and k in self.shape:
                    m, s = self.shape[k]
                    u.odd += .9 * max(0, float(np.sqrt((((u.line - m) / s) ** 2).mean())) - 1.5)

    # ---- judging a sound ----

    def judge(self, i, keys, b=None):
        b = self.models.everything(self.c[i]) if b is None else b
        cuts = self.models.cut(b, keys)
        out = []
        for u in self.add(i, keys, cuts):
            rank, behind, best = self.models.hear(b[u.s:u.e], u.syl) if u.e - u.s > 2 else (99, 99., '-')
            t = self.tones.chance(u)
            out.append(dict(u=u, rank=rank, behind=behind, best=best, tone=t and t.get(tone(u.syl), 0), heard=t and max(t, key=t.get)))
        return out

    def judge_sound(self, x, keys):
        """the same for a sound that is not one of the recordings"""
        x = np.concatenate([np.zeros(2200, np.float32), x.astype(np.float32), np.zeros(2200, np.float32)]) + np.random.default_rng(0).normal(0, 2e-5, len(x) + 4400).astype(np.float32)
        x /= np.abs(x).max()
        self.a[-1], self.c[-1] = (x * 32000).astype(np.int16), cepstra(x)
        self.p[-1] = pitch(x, len(self.c[-1]))
        return self.judge(-1, keys)


def remarks(j, strict=False):
    """[(place, what is heard instead)]; a light tone is not judged by its vowel, which is often swallowed, nor,
    unless `strict`, when it is heard as a 4th: a light syllable falls too"""
    out = []
    for k, q in enumerate(j):
        t = tone(q['u'].syl)
        if t != 5 and q['behind'] > 2.5 and q['rank'] > 2:
            out.append((k, f"{q['u'].syl} bunyi {q['best']}"))
        elif q['tone'] is not None and q['tone'] < .05 and (strict or not (t == 5 and q['heard'] == 4)):
            out.append((k, f"{q['u'].syl} nada {q['heard']}"))
    return out


class Tones:
    """Which tone a pitch line has, from this speaker's own habits in the same place beside the same kind of tones."""

    def __init__(self, sp):
        rows = defaultdict(list)
        for l in sp.pieces.values():
            for u in l:
                if u.line is not None:
                    rows[self.where(u)].append((tone(u.syl), self.vec(u), u.i))
        # Four models, each without a quarter of the recordings, so none is judged by a model that knows it.
        self.m = {c: [self.fit([(t, x) for t, x, i in r if i % 4 != f]) for f in range(4)] for c, r in rows.items() if len(r) >= 150}

    @staticmethod
    def where(u):
        return (place(u.k, u.n), {1: 'h', 2: 'h'}.get(tone(u.prev), 'l') if u.prev else '-', {1: 'h', 4: 'h', 5: 'n'}.get(tone(u.next), 'l') if u.next else '-')

    @staticmethod
    def vec(u):
        return np.concatenate([u.line, [np.log(max(5, u.dur)) * 6, u.db]])

    @staticmethod
    def fit(rows):
        g = defaultdict(list)
        for t, x in rows:
            g[t].append(x)
        g = {t: np.array(v) for t, v in g.items() if len(v) >= 15}
        mean = {t: v.mean(0) for t, v in g.items()}
        r = np.concatenate([v - mean[t] for t, v in g.items()])
        c = r.T @ r / len(r)
        return mean, np.linalg.inv(c + .05 * np.diag(np.diag(c)))

    def chance(self, u):
        if u.line is None or self.where(u) not in self.m:
            return None
        mean, inv = self.m[self.where(u)][u.i % 4]
        x = self.vec(u)
        l = np.array([-.5 * (x - m) @ inv @ (x - m) for m in mean.values()])
        p = np.exp(l - l.max())
        return dict(zip(mean, p / p.sum()))


# ---------- 3. choosing and joining ----------

HIGH_ON, HIGH_OFF = {1, 4}, {1, 2}
PLACE = {('first', 'first'): 0, ('first', 'mid'): .8, ('first', 'last'): 2.6, ('first', 'one'): 3, ('mid', 'mid'): 0, ('mid', 'first'): .5, ('mid', 'last'): 1.6,
         ('mid', 'one'): 2.5, ('last', 'last'): 0, ('last', 'one'): 1, ('last', 'mid'): 1.6, ('last', 'first'): 2.6}


def coda(f):
    return 'g' if f.endswith('ng') else 'n' if f[-1] == 'n' else 'r' if f == 'er' else 'i' if f in ('ai', 'ei', 'uai', 'uei') else 'u' if f in ('ao', 'ou', 'iao', 'iou') else f[-1]


def piece_cost(sp, u, want, j):
    c = PLACE[place(j, len(want)), place(u.k, u.n)] + u.odd + 1.2 * u.thin
    t = tone(want[j])
    nx, pv = want[j + 1] if j + 1 < len(want) else None, want[j - 1] if j else None
    if nx and u.next:
        a, b = split(nx), split(u.next)
        if a[0] != b[0] or not a[0]:
            c += 0 if a == b else .15 if kind(*a) == kind(*b) else .5 if voiced(*a) == voiced(*b) else 1.3
        c += .35 * ((tone(nx) in HIGH_ON) != (tone(u.next) in HIGH_ON)) + .5 * ((tone(nx) == 5) != (tone(u.next) == 5))
    if pv and u.prev:
        c += .35 * ((tone(pv) in HIGH_OFF) != (tone(u.prev) in HIGH_OFF)) + 1.5 * (t == 5 and tone(pv) != tone(u.prev))
        c += .6 * (voiced(u.ini, u.fin) and coda(split(pv)[1]) != coda(split(u.prev)[1]))
    if t == 5 and pv and not u.prev:
        c += 2
    if len(want) > 2 and j < 2 and u.n == 1:
        c += .3
    vals = [u.dur, u.db] + ([u.line.mean()] if u.line is not None else [])
    return c + sum(.35 * max(0, abs(v - m) / s - 1) for v, (m, s) in zip(vals, sp.usual[t, place(u.k, u.n)]))


def edge(sp, u):
    """the sound around the start and the end of a piece in its own recording"""
    if u.edge is None:
        f, p = sp.c[u.i] / sp.sd, sp.p[u.i]
        n = len(f)
        cut = lambda a, b: f[max(0, min(a, n - 1)):max(1, min(b, n))].mean(0)
        st = lambda q: float(12 * np.log2(np.median(q[q > 0]))) if (q > 0).any() else np.nan
        u.edge = (np.concatenate([cut(u.e - 3, u.e), cut(u.e, u.e + 3)]), np.concatenate([cut(u.s - 3, u.s), cut(u.s, u.s + 3)]),
                  cut(u.e - 2, u.e), cut(u.s + 1, u.s + 3), st(p[max(0, u.e - 6):u.e]), st(p[u.s:u.s + 6]))
    return u.edge


def join_cost(sp, left, right):
    a, b = [edge(sp, u) for u in left], [edge(sp, u) for u in right]
    vo = voiced(right[0].ini, right[0].fin)
    w = np.array([0] + [1] * 12) / 12
    dist = lambda x, y: np.sqrt(np.maximum(0, ((x[:, None] - y[None]) ** 2 * w).sum(2)))
    x, y = np.array([e[0] for e in a]), np.array([e[1] for e in b])
    c = .8 + (.55 if vo else .25) * (dist(x[:, :13], y[:, :13]) + dist(x[:, 13:], y[:, 13:]))
    p, q = np.array([e[2] for e in a]), np.array([e[3] for e in b])
    c = c + 2 * np.maximum(0, dist(p, q) - sp.jump[vo])
    if vo:
        d = np.abs(np.array([e[4] for e in a])[:, None] - np.array([e[5] for e in b])[None])
        c += np.where(np.isnan(d), .8, .5 * d) + .15 * np.maximum(0, np.abs(p[:, None, 0] - q[None, :, 0]) * sp.sd[0] * .77 - 4)
    return np.where(np.array([[u.i == v.i and v.k == u.k + 1 for v in right] for u in left]), 0, c)


def choose(sp, want, ban=(), avoid=None, keep=90):
    """the cheapest row of pieces; `avoid`: recordings not to use (for measuring), `ban`: pieces tried already"""
    cand = []
    for j, s in enumerate(want):
        l = sorted(((piece_cost(sp, u, want, j), n, u) for n, u in enumerate(sp.pieces.get(s, ())) if (j, u.i, u.k) not in ban and not (avoid and avoid(u.i))), key=lambda t: t[:2])[:keep]
        if not l:
            return None
        cand.append(([t[2] for t in l], np.array([t[0] for t in l])))
    best, back = cand[0][1], []
    for j in range(1, len(want)):
        m = best[:, None] + join_cost(sp, cand[j - 1][0], cand[j][0])
        q = m.argmin(0)
        back.append(q)
        best = m[q, range(len(q))] + cand[j][1]
    k = int(best.argmin())
    cost, out = float(best[k]), [cand[-1][0][k]]
    for j in range(len(want) - 1, 0, -1):
        k = int(back[j - 1][k])
        out.append(cand[j - 1][0][k])
    return out[::-1], cost / len(want)


def couple(sp, u, v):
    """where to cut two pieces when the voice goes on, so that the sound around the cut is most alike"""
    fa, fb = sp.c[u.i] / sp.sd, sp.c[v.i] / sp.sd
    hi = min(len(fa) - 3, u.e + (8 if u.next and v.ini and split(u.next)[0] == v.ini else 3))
    best = (9e9, u.e, v.s)
    for p in range(max(u.m + 4, u.e - 10), hi + 1):
        for q in range(max(2, v.s - 3), min(v.m if v.ini else v.s + 8, v.s + 10) + 1):
            d = np.sqrt(((fa[p - 1:p + 2] - fb[q - 1:q + 2])[:, 1:] ** 2).mean()) + .0115 * abs(fa[p, 0] - fb[q, 0]) * sp.sd[0] + .012 * (abs(p - u.e) + abs(q - v.s))
            x, y = sp.p[u.i][p - 2:p + 1], sp.p[v.i][q:q + 3]
            x, y = x[x > 0], y[y > 0]
            if len(x) and len(y):
                d += .06 * abs(12 * np.log2(np.median(x) / np.median(y)))
            best = min(best, (d, p, q))
    return best[1:]


def recipe(sp, us):
    """[[recording, from, to, gain, overlap with the part before, voice goes on?], ...] in samples; from and to include the overlap"""
    cut = [[u.s * HOP, u.e * HOP] for u in us]
    new = [True] * len(us)
    for j in range(1, len(us)):
        u, v = us[j - 1], us[j]
        if u.i == v.i and v.k == u.k + 1:
            new[j] = False
            cut[j - 1][1] = cut[j][0] = v.s * HOP
        elif voiced(v.ini, v.fin):
            p, q = couple(sp, u, v)
            cut[j - 1][1], cut[j][0] = p * HOP, q * HOP
    parts = []
    for j, u in enumerate(us):
        x = sp.a[u.i].astype(np.float32) / 32768 / sp.level[u.i]
        a, b = cut[j]
        end = min(len(x), b + (int(.06 * SR) if j == len(us) - 1 else 0))
        if not parts:
            parts.append([u.i, max(0, a - int(.03 * SR)), end, 0, 0])
            continue
        if not new[j]:
            parts[-1][2] = end
            continue
        vo = voiced(u.ini, u.fin)
        L = int((.024 if vo else .010) * SR) // 2 * 2
        p = parts[-1]
        px = sp.a[p[0]].astype(np.float32) / 32768 / sp.level[p[0]]
        p[2] = min(len(px), p[2] + L // 2)
        L = min(L, a, p[2] - p[1])
        tail, start = px[p[2] - L:p[2]], max(0, a - L // 2)
        if vo and start > int(.004 * SR):  # in step with the voice of the part before
            best = (-9, 0)
            for d in range(-int(.004 * SR), int(.004 * SR) + 1, 2):
                y = x[start + d:start + d + L]
                if len(y) == L:
                    best = max(best, (float((y * tail).sum() / np.sqrt((y * y).sum() * (tail * tail).sum() + 1e-9)), d))
            start += best[1]
        parts.append([u.i, start, end, L, int(vo)])
    return [[sp.w[i]['h'], int(a), int(b), round(float(.1 / sp.level[i]), 4), int(L), v] for i, a, b, L, v in parts]


def render(parts, sound):
    """what scripts/audio.js does with a recipe"""
    out = None
    for h, a, b, gain, L, vo in parts:
        x = sound(h)[a:b].astype(np.float32) / 32768 * gain
        if out is None:
            out = x
            continue
        w = np.arange(L, dtype=np.float32) / max(1, L - 1)
        fi, fo = (w, 1 - w) if vo else (np.sqrt(w), np.sqrt(1 - w))
        out = np.concatenate([out[:len(out) - L], out[len(out) - L:] * fo + x[:L] * fi, x[L:]])
    k = int(.012 * SR)
    out[:k] *= np.linspace(0, 1, k)
    k = int(.03 * SR)
    out[-k:] *= np.linspace(1, 0, k)
    return out


# ---------- the words of the sets ----------

def deck_words():
    """{hanzi: [reading, ...]} as scripts/audio.js reads them, from the app's own pinyin code"""
    js = '''
      import fs from 'node:fs'; import { sylKeys } from './web/lib/audio.js';
      const out = {};
      for (const d of JSON.parse(fs.readFileSync('web/decks/index.json', 'utf8')).decks) {
        for (const c of JSON.parse(fs.readFileSync(`web/decks/${d.file}`, 'utf8')).cards) {
          for (const p of String(c.p || '').split('/')) { const k = sylKeys(p).join(' '); const l = out[c.h] ||= []; if (k && !l.includes(k)) l.push(k); }
        }
      }
      console.log(JSON.stringify(out));'''
    return json.loads(subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, check=True, text=True).stdout)


def _cut(i):
    sp = _cut.sp
    keys = spoken(sp.w[i]['h'], sp.w[i]['r'][0])
    b = sp.models.everything(sp.c[i])
    cuts = sp.models.cut(b, keys)
    return i, keys, cuts, sp.models.fit(b, keys, cuts)


def _which(i):
    sp = _cut.sp
    b = sp.models.everything(sp.c[i])
    ok = []
    for r in sp.w[i]['r']:
        keys = spoken(sp.w[i]['h'], r)
        j = sp.judge(i, keys, b)
        if not remarks(j) and all(q['tone'] is None or q['tone'] > .3 for q in j):
            ok.append((sum(q['behind'] for q in j), keys, [[q['u'].s, q['u'].m, q['u'].e] for q in j]))
    if not ok:
        return None
    _, keys, cuts = min(ok, key=lambda t: t[0])
    return i, keys, cuts, sp.models.fit(b, keys, cuts)


def prepare():
    os.makedirs(WORK, exist_ok=True)
    words = load_words()
    print(len(words), 'rekaman', flush=True)
    a, c, p = load_sound(words)
    path = os.path.join(WORK, 'models.npz')
    if not os.path.exists(path):
        np.savez(path, **train(words, c))
    models = Models(np.load(path))
    _cut.sp = sp = Speaker(words, a, c, p, models)
    use = [i for i, w in enumerate(words) if w['r'] and i in c and len(c[i]) >= 40 and w['h'] not in SKIP]
    with Pool() as pool:
        for r in pool.map(_cut, [i for i in use if words[i]['only']], chunksize=40):
            sp.add(*r)
    sp.habits()
    # Words with several readings: the one that is heard, when one is.
    with Pool() as pool:
        more = [r for r in pool.map(_which, [i for i in use if not words[i]['only']], chunksize=40) if r]
    for r in more:
        sp.add(*r)
    sp.habits()
    sp.doubt()
    print(sum(map(len, sp.pieces.values())), 'potongan,', len(sp.pieces), 'macam suku kata;', len(more), 'kata berbacaan ganda dikenali', flush=True)
    return sp


def make(job):
    """the best way to put a word together: tries other pieces while a syllable or tone is not heard as written"""
    h, key = job
    sp = make.sp
    want = spoken(h, key.split()) if make.blind else sandhi3(key.split())
    avoid = (lambda i: h in sp.w[i]['h']) if make.blind else None
    ban, best = set(), None
    for _ in range(8):
        r = choose(sp, want, ban, avoid)
        if r is None:
            break
        us, cost = r
        parts = recipe(sp, us)
        said = remarks(sp.judge_sound(render(parts, lambda w: sp.a[make.at[w]]), want))
        rank = (len([q for q in said if 'bunyi' in q[1]]), len(said), cost)
        if best is None or rank < best[0]:
            best = rank, parts, said
        if not said:
            break
        ban |= {(k, us[k].i, us[k].k) for k, _ in said}
    return h, key, best


def edges(x):
    """what trim() in scripts/audio.js takes for speech, in steps of 10 ms"""
    e = np.sqrt((x[:len(x) // 220 * 220].reshape(-1, 220) ** 2).mean(1))
    up = np.sort(e)
    limit = max(up[-1] * .007, min(up[len(up) // 20] * 2.5, up[-1] * .03))
    loud = np.flatnonzero(np.convolve(e > up[-1] * .06, np.ones(3), 'valid') == 3)
    a, b = loud[0], loud[-1] + 3
    while a and (e[max(0, a - 2):a] > limit).any():
        a -= 1
    while b < len(e) and (e[b:b + 2] > limit).any():
        b += 1
    return a, b


def noise_beside(sp, i, us):
    """[from, to] in samples when edges() finds more than the syllables `us`, by over 100 ms before or 120 ms after"""
    a, b = edges(sp.a[i].astype(np.float32) / 32768)
    f, t = us[0].s / 2, us[-1].e / 2
    if a >= f - 10 and b <= t + 12:
        return None
    return [int((f - 5 if a < f - 10 else a - 4) * 220), int((t + 8 if b > t + 12 else b + 6) * 220)]


def main():
    sp = prepare()
    make.sp, make.blind = sp, False
    make.at = at = {w['h']: i for i, w in enumerate(sp.w)}
    mask = lambda h, keys: [re.sub(r'\d', '*', k) if c in '不一' else k for c, k in zip(h, keys)]
    whole, sure, jobs, odd = {}, [], [], []
    units = defaultdict(dict)
    for u in (u for l in sp.pieces.values() for u in l):
        units[u.i][u.k] = u
    for h, readings in deck_words().items():
        for key in readings:
            keys = key.split()
            if len(h) < 2 or not re.fullmatch(r'[\u3400-\u9fff]+', h):
                continue
            i = at.get(h)
            if i is not None and h not in SKIP and h not in whole:
                w = sp.w[i]
                if w['only'] and len(readings) == 1 and len(keys) == len(h) and mask(h, w['r'][0]) == mask(h, keys):
                    sure.append((h, i))
                    continue  # one reading in the dictionary, the card's: scripts/audio.js takes it
                if len(keys) == len(h) and all(split(k) for k in keys) and i in sp.c and len(sp.c[i]) >= 40:
                    j = sp.judge(i, spoken(h, keys))
                    r = remarks(j, strict=True)
                    if not r or h in FINE:
                        whole[h] = key
                        units[i] = {q['u'].k: q['u'] for q in j}
                        sure.append((h, i))
                        continue
                    odd.append(f"{h} {key}: {', '.join(q[1] for q in r)}")
            if len(keys) == len(h) and all(split(k) for k in keys):
                jobs.append((h, key))
    cut = {h: c for h, i in sure if units[i] and (c := noise_beside(sp, i, [units[i][k] for k in sorted(units[i])]))}
    print('derau di dekat kata:', len(cut), 'dari', len(sure), 'rekaman utuh:', ' '.join(cut))
    print('rekaman utuh yang diperiksa dan cocok:', len(whole), '| tidak cocok:', len(odd))
    print('   ' + '; '.join(odd))
    with Pool() as pool:
        got = pool.map(make, jobs, chunksize=8)
    made, no = {}, []
    for h, key, best in got:
        if best is None or best[0][0]:  # a piece is missing, or a syllable is heard as another
            no.append(f"{h} {key}" + (f": {', '.join(q[1] for q in best[2])}" if best else ''))
        else:
            made[f'{h} {key}'] = best[1]
    print('disusun dari potongan:', len(made), 'dari', len(jobs), '| ada catatan nada:', sum(bool(b and b[0][1]) for *_, b in got), '| tidak bisa:', len(no))
    print('   ' + '; '.join(no))
    row = lambda d, f=lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':')): ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}:{f(v)}' for k, v in sorted(d.items()))
    with open(os.path.join(ROOT, 'scripts/audio-pieces.json'), 'w', encoding='utf-8') as f:
        f.write('{"skip":{\n' + row(SKIP) + '\n},\n"whole":{\n' + row(whole) + '\n},\n"cut":{\n' + row(cut) + '\n},\n"made":{\n' + row(made) + '\n}}\n')


def _check(a):
    h, key, path = a
    j = make.sp.judge_sound(decode(path).astype(np.float32) / 32768, spoken(h, key.split()))
    return h, key, [(q['rank'], q['behind'], q['tone'], q['heard'] == tone(q['u'].syl) if q['heard'] else None) for q in j], remarks(j)


def _compare(a):
    """a word made without its own recording, beside that recording"""
    (h, key), sp = a, make.sp
    best = make(a)[2]
    if best is None:
        return None
    i, want = make.at[h], spoken(h, key.split())
    x = render(best[1], lambda w: sp.a[make.at[w]])
    j, k = sp.judge_sound(x, want), sp.judge(i, want)
    a, b = [q['u'] for q in j], [q['u'] for q in k]
    now = None
    files = [os.path.join(SRC, '64k/syllabs', f'cmn-{s}.mp3') for s in sandhi3(want)]
    if all(map(os.path.exists, files)):  # the way it was: single syllables by the other speaker, one after another
        lines, length = [], []
        for f in files:
            y = decode(f).astype(np.float32) / 32768
            n = len(y) // 220
            e = np.sqrt((y[:n * 220].reshape(n, 220) ** 2).mean(1))
            q = np.flatnonzero(e > e.max() * .02)
            y = y[q[0] * 220:q[-1] * 220 + 220]
            g = parselmouth.Sound(np.pad(y.astype(np.float64), (SR // 10, SR // 10)), SR).to_pitch_ac(time_step=HOP / SR, pitch_floor=70, pitch_ceiling=520, voicing_threshold=.4, octave_jump_cost=.6)
            g = np.nan_to_num(np.array([g.get_value_at_time(t) for t in np.arange(1 + len(y) // HOP) * HOP / SR + .1]))
            g = g[g > 0]
            if len(g) >= 4:
                lines.append(np.interp(np.linspace(0, 1, 8), np.linspace(0, 1, len(g)), 12 * np.log2(g)))
            length.append(len(y) / SR * 1000)
        now = lines, length
    off = lambda p, q: float(np.sqrt((((p := np.concatenate(p)) - p.mean() - (q := np.concatenate(q)) + q.mean()) ** 2).mean()))
    line = all(u.line is not None for u in a + b)
    real = sum(u.dur for u in b)
    out = {'baru': (off([u.line for u in a], [u.line for u in b]) if line else None, sum(u.dur for u in a) / real, np.mean([abs(np.log(u.dur / v.dur)) for u, v in zip(a, b)]))}
    if now and len(now[0]) == len(b) and line:
        out['lama'] = off(now[0], [u.line for u in b]), (sum(now[1]) + 90 * (len(b) - 1)) / real, np.mean([abs(np.log(d / v.dur)) for d, v in zip(now[1], b)])  # 90 ms of silence between two files
    heard = lambda j: ([q['rank'] == 0 for q in j], [q['heard'] == tone(q['u'].syl) for q in j if q['heard']], not remarks(j))
    return out, heard(j), heard(k)


def measure(seed):
    make.sp, make.blind = prepare(), True
    sp = make.sp
    make.at = {w['h']: i for i, w in enumerate(sp.w)}
    pool_ = [w for i, w in enumerate(sp.w) if w['only'] and len(w['h']) > 1 and w['h'] not in SKIP and i in sp.c and len(sp.c[i]) >= 40]
    test = [pool_[i] for i in np.random.default_rng(seed).choice(len(pool_), 240, replace=False)]
    with Pool() as pool:
        r = pool.map(_compare, [(w['h'], ' '.join(w['r'][0])) for w in test], chunksize=5)
    ok = [t for t in r if t]
    print(f'{len(ok)} dari {len(test)} kata bisa disusun tanpa rekamannya sendiri (acak, benih {seed})')
    for way in ('baru', 'lama'):
        v = [t[0][way] for t in ok if way in t[0]]
        print(f"   cara {way}: garis nada meleset {np.median([q[0] for q in v if q[0] is not None]):.2f} semiton, panjang {np.median([q[1] for q in v]):.2f} kali aslinya, irama meleset {100 * np.median([q[2] for q in v]):.0f}%")
    for title, k in (('susunan', 1), ('rekaman asli', 2)):
        print(f"   {title}: suku kata dikenali {100 * np.mean([v for t in ok for v in t[k][0]]):.1f}%, nada dikenali {100 * np.mean([v for t in ok for v in t[k][1]]):.1f}%, kata tanpa catatan {100 * np.mean([t[k][2] for t in ok]):.1f}%")


def check():
    make.sp = prepare()
    ix = json.load(open(os.path.join(ROOT, 'web/audio/index.json')))['w']
    made = json.load(open(os.path.join(ROOT, 'scripts/audio-pieces.json')))['made']
    jobs = []
    for name, key in ix.items():
        h = name.rstrip('2')
        if len(h) == len(key.split()) and all(split(k) for k in key.split()):
            jobs.append((h, key, os.path.join(ROOT, 'web/audio/w', name + '.mp3')))
    with Pool() as pool:
        r = pool.map(_check, jobs, chunksize=20)
    for title, pick in (('rekaman utuh', lambda h, k: f'{h} {k}' not in made), ('susunan', lambda h, k: f'{h} {k}' in made)):
        q = [t for t in r if pick(t[0], t[1])]
        s = [v for t in q for v in t[2]]
        n = [v[3] for v in s if v[3] is not None]
        print(f"{title}: {len(q)} kata; suku kata dikenali {100 * np.mean([v[0] == 0 for v in s]):.1f}%, nada dikenali {100 * np.mean(n):.1f}%, tanpa catatan {100 * np.mean([not t[3] for t in q]):.1f}%")
        print('   bunyi lain:', '; '.join(f"{t[0]} {', '.join(m for _, m in t[3] if 'bunyi' in m)}" for t in q if any('bunyi' in m for _, m in t[3])))


if __name__ == '__main__':
    if not WORK:
        sys.exit(__doc__)
    check() if '--check' in sys.argv else measure(int((sys.argv + ['1'])[sys.argv.index('--measure') + 1])) if '--measure' in sys.argv else main()
