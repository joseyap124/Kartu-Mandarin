#!/usr/bin/env python3
"""Builds web/writing.json, the Pinyin and Hanzi lessons of the chapters, from scripts/bab/pinyin.txt and hanzi-<level>.txt.

  python3 scripts/tulis.py          # build + report problems
  python3 scripts/tulis.py --check  # same report, exit 1 on any problem, write nothing

Run bab.py after it: it takes the title of each lesson from here. Run scripts/audio.js when a syllable without a
recording is reported. The order of the subjects is that of the New HSK Course; the words are those of the chapter or
of earlier ones, and every text is our own.

  @ hsk1-41 | Judul                     one lesson; then one screen per line, "kind: part | part | …", in this order.
                                        Lines that begin with "- " belong to the screen above them.
A right answer has a * behind it. Options of one word stand apart by spaces, others by " / ". 冷[1-2] means strokes 1 to
2 of 冷, 冷[~] all but its radical, 冷[0] none, 冷 alone its radical (hanzi/<hex>.json). In the texts words in hanzi are shown as such.

Pinyin
  suku: 好 h ao hǎo = baik / …          a syllable taken apart
  nada: 妈 mā = ibu / …                 the four tones
  dengar: ma1 ma2* ma3 | after          which syllable is heard
  tabel: title | columns | note         - row name: b bo1 = how it sounds / …
  hembus: b bā p pā / …                 without and with a puff of breath
  rakit: l ao 3 | initials | finals | after       put the syllable together that is heard
  ejaan: title | note                   - ua > wa wa1 / …
  ubah: title | note                    - 你好 | nǐ hǎo | 2 3 | arti    written, and the tones it is said with (5 light, 6 a third tone that stays low)
  tanya: question | options | after | 你好 nǐ hǎo         the word is said after the answer
  kata: 九 | 六 九* | after              which word is heard
  lafal: 请问 | pinyin …* | after         which pinyin it has
  aturan: title                         - rule | examples
  tanda: guì 贵 | …                     tap the letter that has the tone mark
  pola: 商店 | after                     which tones are heard
  lagu: title | note                    - 你会写汉字？ | naik | arti       the melody of a sentence
  arah: 你会说汉语吗？ | naik | after     does its end rise or fall?
  ucap: 你好！ | Halo!                    say it

Hanzi
  asal: title | note                    - 日 rì = matahari | sun         a picture (pictures.json) and the hanzi made of it
  kira: sun | 日* 月 木 | after           which hanzi comes from the picture
  rumus: 妈 mā = ibu | 女 perempuan | 马 mǎ | note       a part for the meaning and a part for the sound
  gabung: 休 xiū = istirahat | orang | pohon | note      two parts that both give the meaning
  goresan: title                        - 横 héng = ke kanan | 一[1]     strokes
  nama: 十[2] | 横 竖* 撇 捺 | after       the name of a stroke
  urutan: title                         - rule | 十
  ketuk: 王 Wáng | after                 tap the strokes in their order (its word: 天 tiān, 白天 siang hari)
  tulis: 十 shí = sepuluh                write it
  struktur: title | note                - Kiri dan kanan | 和[1-5] hé = dan        how the parts stand; the strokes named are the first part
  susunan: 菜 | options | after          which structure it has
  radikal: title                        - 打 | Tangan | Biasanya … | 打 dǎ = memukul / 找 zhǎo = mencari
                                        !拍 = a hanzi that has not been learned yet, shown all the same
  keluarga: title                       - 房[5-8] | 方 fāng | note | 房 fáng = kamar / …      hanzi with the same part for the sound
  tebak: 推 tuī = mendorong | options | after         the meaning, guessed from the radical
  pasang: 冷 lěng = dingin | 打 喝 冷* 便 | after       which part is missing
  bentuk: 水果 buah + 店 toko = 水果店 shuǐguǒdiàn | options | after      a new word made of known ones
  mirip: note                           - 喝 hē = minum | mulut
  lengkapi: 我[渴]了。 | arti | 喝 渴 | after       which of two hanzi is missing
  bacaan: 便                             - 便宜 piányi = murah
  dibaca: 很[便]宜。 | arti | biàn pián* | 便宜 piányi         how it is read here
"""
import json, re, sys, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import DICT, HAN, LEVEL, READ, tokens
from rangkai import known_words, load

ROOT = Path(__file__).resolve().parent.parent
SOUNDS = set(load('audio/index.json')['s'])
PICTURES = set(load('pictures.json')['p'])
FONT_OFF = set()  # hanzi the font of the app lacks; filled by main()
START = {'b': 'bo1', 'p': 'po1', 'm': 'mo1', 'f': 'fo2', 'd': 'de2', 't': 'te4', 'n': 'ne4', 'l': 'le4', 'g': 'ge1', 'k': 'ke1', 'h': 'he1', 'j': 'ji1', 'q': 'qi1', 'x': 'xi1'}
END = {'ao': 'ao4', 'a': 'a1', 'i': 'yi1'}
MORE = {'李': ['lǐ'], '糊': ['hú'], '伍': ['wǔ'], '甥': ['shēng'], '稼': ['jià'], '屈': ['qū'], '笼': ['lóng'], '萄': ['táo']}  # in no word of the levels with this tone
TONES = {'\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4}
VOWEL = re.compile(r'[iu]?[aeo][iour]?|[iuü]+')


def syllables(p):
    """'nǚ’ér' → ['nv3', 'er2']: a word's syllables as the names of their recordings (5: light)."""
    out = []
    for part in re.split(r"[\s’'-]+", p.lower()):
        plain, marks = '', {}
        for c in unicodedata.normalize('NFD', part):
            if c in TONES: marks[len(plain) - 1] = TONES[c]
            elif c == '\u0308': plain = plain[:-1] + 'v'
            else: plain += c
        # Syllables: initial, vowels, then n / ng / r that do not begin the next one.
        for m in re.finditer(r'(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?([aeiouv]+)((?:ng|n)?r?(?![aeiouv])|ng(?![aeiouv])|n(?![aeiouv]))?', plain):
            tone = next((n for i, n in marks.items() if m.start() <= i < m.end()), 5)
            out.append(f'{m[0]}{tone}')
        if ''.join(k[:-1] for k in out[-20:])[-len(plain):] != plain: raise ValueError(f'suku kata: {p}')
    return out


def marked(aw, ak, n):
    """The syllable with its tone mark: over a or e, the o of ou, else the last vowel."""
    at = re.search('[ae]', ak)
    at = at.start() if at else 0 if 'ou' in ak else max(i for i, c in enumerate(ak) if c in 'iouü')
    return unicodedata.normalize('NFC', aw + ak[:at + 1] + ['', '\u0304', '\u0301', '\u030c', '\u0300'][n] + ak[at + 1:])


class Lesson:
    def __init__(self, cid, where):
        self.id, self.where, self.errs, self.keys, self.chars = cid, where, [], set(), set()

    def bad(self, text): self.errs.append(text)

    # ---------- parts of a line ----------
    def sound(self, key):
        self.keys.add(key); return key

    def options(self, text, sep=None):
        list_ = [x.strip() for x in (text.split(' / ') if sep or ' / ' in text else text.split())]
        right = [i for i, x in enumerate(list_) if x.endswith('*')]
        list_ = [x.rstrip('*') for x in list_]
        if len(right) != 1 or len(set(list_)) < len(list_) or len(list_) < 2: self.bad(f'pilihan: {text}')
        return list_, right[0] if right else 0

    def known(self, w):
        """A word of this chapter or of an earlier one, or a hanzi of one."""
        if w not in self.words and not (LEVEL.get(w, 9) < self.lv) and w not in self.gl and not (len(w) == 1 and w in self.hanzi): self.bad(f'belum dikenal: {w}')
        return w

    def word(self, text, new=False):
        """'便宜 piányi = murah' → [h, p, m]; the reading has to be one of the dictionary."""
        head, _, m = text.partition(' = ')
        h, _, p = head.strip().partition(' ')
        self.reading(h, p)
        if not new: self.known(h)
        return [h, p, m.strip()]

    def reading(self, h, p):
        have = READ.get(h) or MORE.get(h) or [r.strip() for row in self.gl.get(h, []) [:1] for r in row.split('/')]
        plain = lambda s: re.sub(r"[\s’'-]", '', s).lower()
        if len(h) == 1 and not have: have = [r for w, rs in READ.items() if h in w for r in rs]
        ok = any(plain(p) == plain(r) for r in have) or (len(h) == 1 and any(plain(p) in plain(r) for w, rs in READ.items() if h in w for r in rs))
        if not p or not ok: self.bad(f'pinyin {h} {p}, kamus: {"/".join(have[:4]) or "tidak ada"}')
        if self.id.startswith('hsk') and p: [self.sound(k) for k in syllables(p) if len(syllables(p)) == 1 and not re.search(r'5$|[^e]r\d', k)]

    def strokes(self, text):
        """'冷[1-2]' → ['冷', [0, 1]]; without strokes the radical of the hanzi."""
        m = re.match(r'(.)(?:\[([\d,-]+|~)\])?$', text.strip())
        if not m: self.bad(f'goresan: {text}'); return ['', []]
        path = ROOT / f'web/hanzi/{ord(m[1]):x}.json'
        if not path.exists(): self.bad(f'tanpa data goresan: {m[1]}'); return [m[1], []]
        d = json.loads(path.read_text()); self.chars.add(m[1]); n = len(d['strokes'])
        if not m[2]:
            if not d.get('radStrokes'): self.bad(f'{m[1]} tanpa data radikal, tulis goresannya')
            return [m[1], d.get('radStrokes') or []]
        if m[2] == '0': return [m[1], []]
        if m[2] == '~':
            if not d.get('radStrokes'): self.bad(f'{m[1]} tanpa data radikal, tulis goresannya')
            return [m[1], [i for i in range(n) if i not in (d.get('radStrokes') or [])]]
        list_ = [i - 1 for part in m[2].split(',') for i in (range(int(part.split('-')[0]), int(part.split('-')[-1]) + 1))]
        if max(list_) >= n: self.bad(f'{text}: hanya {n} goresan')
        return [m[1], list_]

    def sentence(self, text, tr):
        report = {'poly': [], 'unknown': set()}
        words = tokens(text, self.gl, report)
        for w, _ in words:
            if HAN.match(w[0]): self.known(w)
        if report['unknown']: self.bad('tidak di kamus: ' + ' '.join(report['unknown']))
        for key in ('di', 'dei', 'guo', 'dua', 'tanda', 'nama'):
            if report.get(key): self.bad(f"bacaan {key}: {' | '.join(report[key])}")
        return {'zh': ''.join(w for w, _ in words), 'words': words, 'tr': tr}

    # ---------- screens: pinyin ----------
    def suku(self, a, _):
        out = []
        for x in a[0].split(' / '):
            head, _, m = x.partition(' = '); h, aw, ak, p = head.split(); n = int(syllables(p)[0][-1])
            if marked(aw, ak, n) != p: self.bad(f'suku: {x}')
            self.known(h); out.append([h, aw, ak, n, p, self.sound(START[aw]), self.sound(END[ak]), m, self.sound(syllables(p)[0])])
        return {'list': out}

    def nada(self, a, _):
        out = []
        for x in a[0].split(' / '):
            head, _, m = x.partition(' = '); h, p = head.split(); out.append([h, p, m, self.sound(syllables(p)[0])])
        if [x[3][-1] for x in out] != list('1234'): self.bad('nada: 1 2 3 4')
        return {'list': out}

    def dengar(self, a, _):
        keys, right = self.options(a[0]); [self.sound(k) for k in keys]
        split = lambda k: re.match(r'(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw]?)(.*)(\d)$', k).groups()
        opts = [marked(*(lambda i, f, n: (i, f.replace('v', 'ü'), int(n)))(*split(k))) for k in keys]
        return {'k': keys, 'o': opts, 'a': right, 'after': a[1]}

    def tabel(self, a, rows):
        out = []
        for r in rows:
            name, _, rest = r.partition(':')
            cells = []
            for x in rest.split(' / '):
                head, _, m = x.partition(' = '); b, key = head.split(); cells.append([b, self.sound(key), m.strip()])
            out.append([name.strip(), cells])
        return {'title': a[0], 'cols': int(a[1]), **({'note': a[2]} if len(a) > 2 else {}), 'rows': out}

    def hembus(self, a, _):
        out = []
        for x in a[0].split(' / '):
            b, pb, c, pc = x.split(); out.append([b, pb, self.sound(syllables(pb)[0]), c, pc, self.sound(syllables(pc)[0])])
        return {'list': out}

    def rakit(self, a, _):
        aw, ak, n = a[0].split(); n = int(n)
        if aw not in a[1].split() or ak not in a[2].split() or len(a[1].split()) != 4 or len(a[2].split()) != 4: self.bad('rakit: jawaban tidak ada di pilihan')
        said = marked(aw, 'u' + ak[1:] if aw in 'jqx' and ak[0] == 'ü' else ak, n)
        return {'a': [aw, ak, n], 'aw': a[1].split(), 'ak': a[2].split(), 'p': said, 'k': self.sound(syllables(said)[0]), 'after': a[3]}

    def ejaan(self, a, rows):
        out = []
        for x in rows[0].split(' / '):
            f, _, rest = x.partition(' > '); to, key = rest.split(); out.append([f, to, self.sound(key)])
        return {'title': a[0], 'note': a[1], 'list': out}

    def ubah(self, a, rows):
        out = []
        for r in rows:
            h, p, tones, m = [x.strip() for x in r.split(' | ')]
            tones = [int(x) for x in tones.split()]; keys = syllables(p)
            if len(keys) != len(tones): self.bad(f'nada: {r}')
            self.known_text(h)
            # What the recordings say: a word of the dictionary, or the changed tones themselves.
            said = ' '.join(self.tone(k, 3 if t == 6 else t) for k, t in zip(keys, tones))
            out.append([h, p, tones, m, said])
        return {'title': a[0], 'note': a[1], 'list': out}

    @staticmethod
    def tone(key, n):
        m = re.match(r'(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw]?)(.*?)(r?)\d$', key)
        if m[2] == 'e' and m[3]: m = re.match(r'(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw]?)(.*)()\d$', key)
        return (marked(m[1], m[2].replace('v', 'ü'), n) if n < 5 else m[1] + m[2].replace('v', 'ü')) + m[3]

    def known_text(self, h):
        """A few words together (你几岁), each of them known; an example of a sound may be any word of the level."""
        if h in self.words or LEVEL.get(h, 9) <= self.lv: return
        for w, _ in tokens(h, self.gl, {'poly': [], 'unknown': set()}, cap=False):
            if HAN.match(w[0]): self.known(w)

    def tanya(self, a, _):
        o, right = self.options(a[1], sep=True); h, _, p = a[3].partition(' ')
        return {'q': a[0], 'o': o, 'a': right, 'after': a[2], 'say': [h, p]}

    def kata(self, a, _):
        o, right = self.options(a[1])
        if o[right] != a[0]: self.bad(f'kata: {a}')
        self.known(a[0]); p = a[2].split(':')[0]; self.reading(a[0], p)
        for w in o:
            if w not in DICT: self.bad(f'tidak di kamus: {w}')
            elif {r.lower() for r in READ[w]} == {r.lower() for r in READ[a[0]]} and w != a[0]: self.bad(f'bunyi sama: {w}')
        return {'say': [a[0], p], 'o': o, 'a': right, 'after': a[2]}

    def lafal(self, a, _):
        text = a[1]
        if a[0] in ('几口',): text = re.sub(r'([a-zǐǒīǔ]+\*?) ([a-zǐǒīǔ]+\*?)', r'\1_\2', text)
        o, right = self.options(text); o = [x.replace('_', ' ') for x in o]
        if a[0] in READ: self.reading(a[0], o[right])
        self.known_text(a[0])
        return {'say': [a[0], o[right]], 'o': o, 'a': right, 'after': a[2]}

    def aturan(self, a, rows):
        return {'title': a[0], 'list': [[r.split(' | ')[0], r.split(' | ')[1].split()] for r in rows]}

    def tanda(self, a, _):
        out = []
        for x in a:
            p, h = x.split(); self.reading(h, p)
            nfd = unicodedata.normalize('NFD', p); at = next(i for i, c in enumerate(nfd) if c in TONES)
            out.append([''.join(c for c in nfd if c not in TONES), at - 1, p, h, self.sound(syllables(p)[0])])
        return {'list': out}

    def pola(self, a, _):
        h, after = a[0], a[1]; p = after.split(':')[0]; self.known(h); self.reading(h, p)
        t = [int(k[-1]) for k in syllables(p)]
        said = [2, 3] if t == [3, 3] else t
        # Three other pairs: another beginning, another end, and both.
        near = {1: 4, 2: 3, 3: 2, 4: 1, 5: 1}; far = {1: 2, 2: 4, 3: 4, 4: 2, 5: 4}
        o = [said, [said[0], near[said[1]]], [near[said[0]], said[1]], [far[said[0]], far[said[1]]]]
        o = [x for i, x in enumerate(o) if x != [3, 3] and x not in o[:i]]
        for x in ([1, 4], [4, 1], [2, 4], [1, 2]):
            if len(o) < 4 and x not in o: o.append(x)
        o = sorted(o)
        return {'say': [h, p], 'o': o, 'a': o.index(said), 'after': after}

    def lagu(self, a, rows):
        out = []
        for r in rows:
            zh, way, tr = r.split(' | '); out.append({**self.sentence(zh, tr), 'up': int(way == 'naik')})
        return {'title': a[0], 'note': a[1], 'list': out}

    def arah(self, a, _):
        return {'s': self.sentence(a[0], ''), 'a': int(a[1] == 'turun'), 'after': a[2]}

    def ucap(self, a, _):
        return {'s': self.sentence(a[0], a[1])}

    # ---------- screens: hanzi ----------
    def asal(self, a, rows):
        out = []
        for r in rows:
            w, pic = r.split(' | '); w = self.word(w, new=True); self.strokes(f'{w[0]}[1]')
            if pic not in PICTURES: self.bad(f'gambar: {pic}')
            out.append([*w, pic])
        return {'title': a[0], 'note': a[1], 'list': out}

    def kira(self, a, _):
        o, right = self.options(a[1]); [self.strokes(f'{c}[1]') for c in o]
        if a[0] not in PICTURES: self.bad(f'gambar: {a[0]}')
        return {'pic': a[0], 'o': o, 'a': right, 'after': a[2]}

    def rumus(self, a, _):
        head, _, m = a[0].partition(' = '); ch, p = head.split(); c, rad = self.strokes(ch); self.reading(c, p)
        return {'w': [c, p, m], 'r': rad, 'sem': a[1].split(' ', 1), 'pho': a[2].split(' ', 1), **({'note': a[3]} if len(a) > 3 else {})}

    def gabung(self, a, _):
        return {'t': 'rumus', **self.rumus(a, _), 'two': 1}

    def goresan(self, a, rows):
        out = []
        for r in rows:
            head, at = r.split(' | '); name, _, m = head.partition(' = '); name, p = name.split(); c, s = self.strokes(at)
            [self.sound(k) for k in syllables(p)]; out.append([name, p, m, c, s[0]])
        self.names.update({x[0]: x[1] for x in out})
        return {'title': a[0], 'list': out}

    def nama(self, a, _):
        c, s = self.strokes(a[0]); o, right = self.options(a[1])
        for n in o:
            if n not in self.names: self.bad(f'goresan belum diajarkan: {n}')
        return {'w': [c, s[0]], 'o': [[n, self.names.get(n, '')] for n in o], 'a': right, 'after': a[2]}

    def urutan(self, a, rows):
        out = []
        for r in rows: rule, c = r.split(' | '); self.strokes(f'{c}[1]'); out.append([rule, c])
        return {'title': a[0], 'list': out}

    def ketuk(self, a, _):
        head, _, ex = a[0].partition(', '); c, p = head.split(); self.strokes(f'{c}[1]'); self.reading(c, p)
        if not ex and ' = ' not in a[0]: self.known(c)
        if ex: self.known_text(ex.split(' ', 1)[0])
        return {'w': [c, p], **({'ex': ex.split(' ', 1)} if ex else {}), 'after': a[1]}

    def tulis(self, a, _):
        w = self.word(a[0]); self.strokes(f'{w[0]}[1]'); return {'w': w}

    def struktur(self, a, rows):
        out = []
        for r in rows:
            name, w = r.split(' | '); head, _, m = w.partition(' = '); c, p = head.split(); parts = re.findall(r'\[([\d,-]+)\]', c); c = c[0]
            groups = [self.strokes(f'{c}[{g}]')[1] for g in parts]; self.reading(c, p); self.known(c); out.append([name, [c, p, m], groups])
        return {'title': a[0], 'note': a[1], 'list': out}

    def susunan(self, a, _):
        c, p = a[0].split(' ', 1); parts = re.findall(r'\[([\d,-]+)\]', c); c = c[0]; groups = [self.strokes(f'{c}[{g}]')[1] for g in parts]
        p, _, m = p.partition(' = '); self.reading(c, p); self.known(c); o, right = self.options(a[1], sep=True)
        return {'w': [c, p, m], 'r': groups, 'o': o, 'a': right, 'after': a[2]}

    def radikal(self, a, rows):
        out = []
        for r in rows:
            sign, name, note, ex = r.split(' | '); list_ = []
            for x in ex.split(' / '):
                w, _, m = x.partition(' = '); c, p = w.split(); c, s = self.strokes(c.lstrip('!')); self.reading(c, p); list_.append([c, s, p, m])
                if w[0] == '!' and c in self.hanzi: self.bad(f'sudah dikenal: {c}')
                if w[0] != '!': self.known(c)
            out.append([*self.strokes(sign), name, note, list_])
        return {'title': a[0], 'list': out}

    def keluarga(self, a, rows):
        return {'t': 'radikal', **self.radikal(a, rows), 'pho': 1}

    def tebak(self, a, _):
        c, _, rest = a[0].partition(' '); c, s = self.strokes(c); p, _, m = rest.partition(' = '); self.reading(c, p)
        if c in self.words or c in self.hanzi: self.bad(f'sudah dikenal: {c}')
        o, right = self.options(a[1], sep=True); return {'w': [c, p, m], 'r': s, 'o': o, 'a': right, 'after': a[2]}

    def pasang(self, a, _):
        c, _, rest = a[0].partition(' '); c, s = self.strokes(c); p, _, m = rest.partition(' = '); self.reading(c, p); self.known(c)
        o, right = self.options(a[1]); return {'w': [c, p, m], 'r': s, 'o': [self.strokes(x) for x in o], 'a': right, 'after': a[2]}

    def bentuk(self, a, _):
        left, _, new = a[0].partition(' = '); x, y = [t.split(' ', 1) for t in left.split(' + ')]; h, p = new.split(' ', 1)
        for w in (x[0], y[0]): self.known_text(w) if len(w) > 1 else self.known(w)
        if h in self.words: self.bad(f'sudah dikenal: {h}')
        if h in READ: self.reading(h, p)
        o, right = self.options(a[1], sep=True); return {'x': x, 'y': y, 'w': [h, p], 'o': o, 'a': right, 'after': a[2]}

    def mirip(self, a, rows):
        out = []
        for r in rows: w, note = r.split(' | '); head, _, m = w.partition(' = '); c, p = head.split(); c, s = self.strokes(c); self.reading(c, p); self.known(c); out.append([c, s, p, m, note])
        return {'note': a[0], 'list': out}

    def lengkapi(self, a, _):
        m = re.match(r'(.*)\[(.)\](.*)$', a[0]); s = self.sentence(''.join(m.groups()), a[1]); o = a[2].split()
        if m[2] not in o or len(o) != 2: self.bad(f'lengkapi: {a[0]}')
        return {**self.around(s, m), 'o': o, 'a': o.index(m[2]), 'after': a[3]}

    def bacaan(self, a, rows):
        self.strokes(f'{a[0]}[1]')
        words = [[*self.word(r.split(' | ')[0]), *r.split(' | ')[1:]] for r in rows]  # 头发 tóufa = rambut | fà: how it is read alone
        return {'c': a[0], 'list': self.by_reading(a[0], words)}

    def by_reading(self, c, words):
        out = {}
        for h, p, m, *alone in words:
            keys = syllables(p); at = h.index(c)
            if len(keys) != len(h): self.bad(f'bacaan: {h} {p}'); continue
            out.setdefault(alone[0] if alone else self.tone(keys[at], int(keys[at][-1])), []).append([h, p, m])
        if len(out) < 2: self.bad(f'bacaan {c}: hanya satu')
        return [[p, x] for p, x in out.items()]

    def dibaca(self, a, _):
        m = re.match(r'(.*)\[(.)\](.*)$', a[0]); s = self.sentence(''.join(m.groups()), a[1]); o, right = self.options(a[2]); h, _, p = a[3].partition(' ')
        self.known(h); self.reading(h, p)
        bare = lambda x: ''.join(k[:-1] for k in syllables(x))
        if h not in s['zh'] or (o[right] not in p and bare(o[right]) not in bare(p)): self.bad(f'dibaca: {a}')
        return {**self.around(s, m), 'o': o, 'a': right, 'say': [h, p], 'after': f'{h} {p}: {a[4]}'}

    @staticmethod
    def around(s, m):
        return {'s': s, 'at': len(re.sub(r'_|\{[^}]*\}', '', m[1]))}


def parse(path):
    out = []
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        if line.startswith('@ '): cid, title = line[2:].split(' | '); out.append({'id': cid, 'title': title, 'q': [], 'where': f'{path.name}:{ln}'}); continue
        if line.startswith('- '): out[-1]['q'][-1]['rows'].append(line[2:]); continue
        kind, _, rest = line.partition(':')
        out[-1]['q'].append({'t': kind, 'a': [x.strip() for x in rest.split(' | ')], 'rows': [], 'ln': f'{path.name}:{ln}'})
    return out


def titles():
    """{chapter: {'py': title, 'hz': title}}, for bab.py."""
    out = {}
    for path in sorted((ROOT / 'scripts/bab').glob('pinyin.txt')) + sorted((ROOT / 'scripts/bab').glob('hanzi-*.txt')):
        for b in parse(path): out.setdefault(b['id'], {})['py' if path.stem == 'pinyin' else 'hz'] = b['title']
    return out


def main():
    stories = {s['bab']: s for s in load('readings.json') if s.get('bab')}
    out, problems, keys, count = {}, 0, set(), {}
    names = {}
    for path in [ROOT / 'scripts/bab/pinyin.txt'] + sorted((ROOT / 'scripts/bab').glob('hanzi-*.txt')):
        part = 'py' if path.stem == 'pinyin' else 'hz'
        for b in parse(path):
            lv = int(b['id'][3]); lessons = load(f'lessons-{lv}.json'); ch = next((c for c in lessons if c['id'] == b['id']), None)
            if not ch: print(b['where'], 'tidak ada:', b['id']); problems += 1; continue
            known = CACHE.setdefault(lv, known_words(lessons))
            x = Lesson(b['id'], b['where']); x.lv = lv; x.names = names
            x.words = known[b['id'], len(ch['tx']) - 1 if part == 'hz' or lv > 1 else len(ch['tx']) - 1]
            x.hanzi = {c for w in x.words | {w for w, n in LEVEL.items() if n < lv} for c in w}
            x.gl = {h: v for c in lessons[:ch['n']] for h, v in stories[c['id']]['gl'].items()}
            screens = []
            for q in b['q']:
                x.errs = []
                try: screens.append({'t': q['t'], **getattr(x, q['t'])(q['a'], q['rows'])})
                except (ValueError, IndexError, KeyError, AttributeError, StopIteration, TypeError) as e: x.bad(f'{type(e).__name__}: {e}')
                for e in dict.fromkeys(x.errs): print(q['ln'], b['id'], q['t'], '·', e); problems += 1
            keys |= x.keys
            asks = sum(q['t'] in ASKS for q in screens)
            if not 7 <= len(screens) <= 16 or asks < 4: print(b['where'], b['id'], f'{len(screens)} layar, {asks} soal'); problems += 1
            out.setdefault(b['id'], {})[part] = {'q': screens, **({'c': ''.join(sorted(x.chars))} if x.chars else {})}
            count.setdefault((part, lv), []).append(len(screens))
    miss = sorted(k for k in keys if k not in SOUNDS and not k.endswith('5'))
    if miss: print('tanpa rekaman (node scripts/audio.js … --lanjut):', ' '.join(miss)); problems += '--check' in sys.argv
    for (part, lv), n in sorted(count.items()): print(f"{'Pinyin' if part == 'py' else 'Hanzi'} HSK {lv}: {len(n)} pelajaran, {sum(n)} layar ({min(n)}–{max(n)})")
    if '--check' in sys.argv: sys.exit(1 if problems else 0)
    path = ROOT / 'web/writing.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(out)} bab → {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB) · {problems} masalah')


CACHE = {}
ASKS = {'dengar', 'rakit', 'tanya', 'kata', 'lafal', 'tanda', 'pola', 'arah', 'kira', 'nama', 'ketuk', 'tulis', 'susunan', 'tebak', 'pasang', 'bentuk', 'lengkapi', 'dibaca'}

if __name__ == '__main__':
    main()
