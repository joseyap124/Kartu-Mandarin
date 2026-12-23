#!/usr/bin/env python3
"""Builds web/lessons.json ("Belajar per bab") from scripts/bab/hsk*.txt.

  python3 scripts/bab.py          # build + report problems (-v: also every choice between two readings)
  python3 scripts/bab.py --check  # same report, exit 1 on any problem, write nothing

A chapter is learned around its story. The words come from the chapter's set and the story from
readings.json; this file adds what they do not have: the situation, who says what, and the grammar the
story shows. Run it again after changing the stories, the grammar points or the sets of a level.

Source format (one chapter per "@" block):
  & 安妮 = Ani                    name of a speaker as shown; a lower case one is a common noun (wanita itu)
  @ hsk1-03                      chapter: the id of its set (its story is the reading with this "bab")
  > Pagi ini Ani …               the situation: one or two short sentences that do not give away the answers
                                 to the questions of the story
  : 2 安妮                        who says the quote in sentence 2 of the story, when it is not "安妮说：“…”"
  : 6 先生 = penjual              the same, with another name for this chapter
  + g1-08 | 吧: mengajak          a grammar point (id in grammar.json) | key words: short title
  我们去医院看病[吧]。 | Ayo kita …  the words of the story that show it ([ ] marks them) and what they mean
  - Taruh 吧 di akhir kalimat …    explanation, one or two lines
  = Kalimat + 吧                  pattern
  ? Mana yang berarti “…”? | 我们回家吧。 | 我们回家了。 | 我们回家吗？
                                 first question: the right answer first, the others certainly wrong
  % 0 1                          examples of the point (counted from 0) asked as fill-in-the-gap questions
  你在家休息[吧]。 | Sebaiknya … | 和 | 也 | 很      or questions of its own, as in scripts/grammar
Words above the level need to be in the glossary of one of the level's stories; '_' forces a word break and
字{dú} sets a reading, as in scripts/readings.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, LEVEL, HAN  # noqa: E402
from grammar import build_example  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SAYS = '(?:说|问)'


def load(name):
    return json.loads((ROOT / 'web' / name).read_text())


def bare(s):
    return re.sub(r'\{[^}]*\}|[_\[\]]', '', s)


def parse(path):
    names, chapters, cur, g = {}, [], None, None
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        mark, rest = line[0], line[1:].strip()
        cols = [x.strip() for x in line.split('|')]
        if mark == '&':
            hz, name = [x.strip() for x in rest.split('=')]
            names[hz] = name
        elif mark == '@':
            cur = {'id': rest, 'sit': '', 'who': {}, 'g': [], 'ln': ln}
            chapters.append(cur); g = None
        elif cur is None:
            raise SystemExit(f'{path.name}:{ln}: baris sebelum @')
        elif mark == '>':
            cur['sit'] = rest
        elif mark == ':':
            k, who = rest.split(' ', 1)
            cur['who'][int(k)] = [x.strip() for x in who.split('=')]
        elif mark == '+':
            pid, title = [x.strip() for x in rest.split('|')]
            w, t = [x.strip() for x in title.split(':', 1)]
            g = {'p': pid, 'w': w, 't': t, 'n': [], 'pat': '', 'line': None, 'q': None, 'idx': [], 'own': [], 'ln': ln}
            cur['g'].append(g)
        elif mark == '-':
            g['n'].append(rest)
        elif mark == '=':
            g['pat'] = rest
        elif mark == '?':
            q, *opts = [x.strip() for x in rest.split('|')]
            g['q'] = [q, opts]
        elif mark == '%':
            g['idx'] = [int(x) for x in rest.split()]
        elif g['line'] is None:
            g['line'] = {'zh': cols[0], 'tr': cols[1], 'ln': ln}
        else:
            g['own'].append({'zh': cols[0], 'tr': cols[1], 'wrong': cols[2:], 'ln': ln})
    return names, chapters


def speakers(story, names, own, errs):
    """{sentence index: [name shown, hanzi, 1 if the words before the quote are worth showing]}"""
    any_name = '|'.join(sorted(names, key=len, reverse=True))
    who = {}
    for k, (zh, _, tr) in enumerate(s for para in story['ps'] for s in para):
        if '“' not in zh:
            if k + 1 in own: errs.append(f'kalimat {k + 1} tidak punya kutipan')
            continue
        lead = zh.split('“')[0]
        if zh.count('“') != 1 or not zh.endswith('”') or not re.fullmatch(r'[^"]*"[^"]+"', tr):
            errs.append(f'kalimat {k + 1}: perlu satu kutipan di akhir, juga di terjemahannya')
        m = re.search(f'({any_name}){SAYS}(?:她|他|{any_name})?：$', lead)
        if k + 1 in own: hz, *shown = own[k + 1]
        elif m: hz, shown = m[1], []
        else: errs.append(f'kalimat {k + 1}: siapa yang berbicara? {zh}'); continue
        if hz not in names: errs.append(f'kalimat {k + 1}: {hz} belum punya nama (&)'); continue
        plain = not lead or re.fullmatch(f'(?:她|他|{any_name}){SAYS}(?:她|他|{any_name})?：', lead)
        who[k] = [shown[0] if shown else names[hz], hz, 0 if plain else 1]
    return who


def main():
    check = '--check' in sys.argv
    stories = {s['bab']: s for s in load('readings.json') if s.get('bab')}
    points = {p['id']: p for p in load('grammar.json')['pts']}
    sets = {d['id']: d for d in load('decks/index.json')['decks']}
    problems, out, stats = 0, [], {'n': 0, 'long': 0, 'short': 0}
    for f in sorted((ROOT / 'scripts/bab').glob('hsk*.txt')):
        lv = int(f.stem[3:])
        names, chapters = parse(f)
        want = sorted(i for i in sets if i.startswith(f'hsk{lv}-'))
        if [c['id'] for c in chapters] != want:
            print(f'{f.name}: bab tidak lengkap atau tidak berurutan'); problems += 1
        # Names and the few words above the level: the glossaries of all stories of this level.
        gl = {h: v for i in want if i in stories for h, v in stories[i]['gl'].items()}
        used = set()
        for c in chapters:
            errs, above, report = [], {}, {'poly': [], 'unknown': set()}
            story, deck = stories.get(c['id']), sets.get(c['id'])
            if not story or not deck: raise SystemExit(f"{f.name}:{c['ln']}: {c['id']} tidak punya cerita atau set")
            lines = [s for para in story['ps'] for s in para]
            if not c['sit'] or len(c['sit']) > 110 or len(re.findall(r'[.?!]', c['sit'])) > 2:
                errs.append('situasi: satu atau dua kalimat, paling banyak 110 huruf')

            def words_of(toks):
                for w, _ in toks:
                    if HAN.match(w[0]) and w not in gl and LEVEL.get(w, 9) > lv: above[w] = LEVEL.get(w, 9)
                return toks

            gs = []
            for g in c['g']:
                at, p = f"baris {g['ln']}", points.get(g['p'])
                if not p or p['lv'] != lv: errs.append(f"{at}: {g['p']} bukan pola HSK {lv}"); continue
                used.add(g['p'])
                if not g['line'] or not g['q'] or not g['pat'] or not 1 <= len(g['n']) <= 2: errs.append(f'{at}: belum lengkap'); continue
                # The words of the story: they must be there, cut into the same words.
                zh, toks, keys, spans = build_example(g['line'], gl, report)
                if not keys: errs.append(f'{at}: [ ] tidak tepat pada batas kata')
                core = zh.rstrip('。！？')
                k = next((i for i, s in enumerate(lines) if core in s[0]), None)
                if k is None: errs.append(f'{at}: tidak ada di cerita: {zh}'); continue
                cut, have = ([[w, py.lower()] for w, py in ts if HAN.match(w[0])] for ts in (toks, lines[k][1]))
                if not any(have[i:i + len(cut)] == cut for i in range(len(have))): errs.append(f"{at}: kata atau pinyin berbeda dari cerita: {' '.join('/'.join(x) for x in cut)}")
                q, opts = g['q']
                if len(opts) != 3 or len(set(opts)) != 3: errs.append(f'{at}: soal perlu tiga pilihan yang berbeda')
                size = [len(re.findall(HAN, bare(o))) for o in opts]
                stats['n'] += 1; stats['long'] += size[0] > max(size[1:]); stats['short'] += size[0] < min(size[1:])
                x = []
                for i in g['idx']:
                    if i >= len(p['ex']): errs.append(f'{at}: contoh {i} tidak ada'); continue
                    x.append([*p['ex'][i][:5], p['ex'][i][5] if len(p['ex'][i]) > 5 else p['x']])
                for e in g['own']:
                    z, t, ks, sp = build_example(e, gl, report)
                    ans = '…'.join(z[a:b] for a, b in sp)
                    if not ks: errs.append(f"baris {e['ln']}: [ ] tidak tepat pada batas kata")
                    if len(set(e['wrong']) - {ans}) != 3: errs.append(f"baris {e['ln']}: perlu tiga pilihan salah yang berbeda")
                    x.append([z, words_of(t), e['tr'], ks, ans, e['wrong']])
                if not x: errs.append(f'{at}: tanpa soal isian')
                gs.append({'p': g['p'], 'w': g['w'], 't': g['t'], 'n': g['n'], 'pat': g['pat'], 's': k,
                           'ex': [zh, words_of(toks), g['line']['tr'], keys],
                           'q': [q, [[bare(o), words_of(tokens(o, gl, report))] for o in opts]], 'x': x})
            who = speakers(story, names, c['who'], errs)
            print(f"{c['id']} {story['t']}: {' · '.join(g['w'] for g in gs)} ({len(gs) + sum(len(g['x']) for g in gs)} soal)")
            if above: errs.append('DI ATAS LEVEL: ' + ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items()))
            if report['unknown']: errs.append('TIDAK DI KAMUS: ' + ' '.join(sorted(report['unknown'])))
            for key in ('di', 'dei'):
                if report.get(key): errs.append('地 atau 得 belum ditandai: ' + ' | '.join(report[key]))
            for e in errs: print('   ', e); problems += 1
            if '-v' in sys.argv:
                for r in report['poly']: print('   ', r)
            out.append({'id': c['id'], 'lv': lv, 'n': int(c['id'].split('-')[1]), 't': re.sub(r'^.*?: ', '', deck['title']), 'w': deck['count'],
                        'r': story['id'], 'rt': story['t'], 'ri': story['ti'], 'sit': c['sit'], 'who': who, 'g': gs})
        miss = [i for i, p in points.items() if p['lv'] == lv and i not in used]
        if miss: print(f'HSK {lv}: pola yang belum dipakai:', ' '.join(miss)); problems += 1
    # The right answer must not stand out by its length.
    for key in ('long', 'short'):
        share = stats[key] / max(1, stats['n'])
        print(f"jawaban benar satu-satunya yang ter{'panjang' if key == 'long' else 'pendek'}: {share:.0%}")
        if share > .4: problems += 1
    if check: sys.exit(1 if problems else 0)
    path = ROOT / 'web/lessons.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(out)} bab → {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB), {problems} masalah')


if __name__ == '__main__':
    main()
