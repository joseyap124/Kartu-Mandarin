#!/usr/bin/env python3
"""Builds web/roles.json, the dialogues of HSK 5 and 6 in which the learner plays a part, from scripts/bab/peran-*.txt.

  python3 scripts/peran.py          # build + report problems
  python3 scripts/peran.py --check  # same report, exit 1 on any problem, write nothing

The stories of HSK 5 and 6 are told, not spoken. So each chapter has one dialogue of its own, about what happened in its
story or right after it, at the end of the lesson of its last part. The learner gets what to say in Indonesian and picks
the sentence that says it: of three that are all good Chinese, only one means that. Run it after bab.py, and bab.py again
when a chapter gets its first dialogue. Every text is our own.

Source format (one dialogue per "@" block):
  & 姥姥 = Nenek | n                 a speaker, once at the top of a file: what the app calls them, and the voice (see readings.py)
  ! 话 | huà | perkataan             a word the dictionary does not have, for all dialogues of the file
  @ hsk5-01 | bandara | Situasi …     chapter | place (web/lib/places.js) | the situation, one or two sentences
  大文: 叔叔，路上累不累？ | Paman, …    a line and what it means
  安妮: 不累。 | Tidak capek.           the learner's lines have two wrong ones behind them
  - 我不想去。                         a good sentence that means something else
The words are those of the chapter or earlier ones, and whatever the stories up to this one have used.
'_' forces a word break and 字{dú} sets a reading, as in scripts/readings.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, LEVEL, HAN  # noqa: E402
from rangkai import known_words, load  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
size = lambda s: len(re.findall(HAN, s))


def parse(path):
    by, own, out = {}, {}, []
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip(); at = f'{path.name}:{ln}'
        if not line or line.startswith('#'): continue
        if m := re.match(r'& (\S+) = (.+?) \| ([lkpqna])$', line): by[m[1]] = [m[2], m[3]]
        elif m := re.match(r'! (\S+) \| (.+?) \| (.+)$', line): own[m[1]] = [m[2], m[3]]
        elif m := re.match(r'@ (hsk\d-\d\d) \| (\S+) \| (.+)$', line): out.append({'id': m[1], 'pl': m[2], 's': m[3], 'l': [], 'at': at, 'by': by, 'gl': own})
        elif m := re.match(r'- (.+)$', line): out[-1]['l'][-1]['no'].append(m[1])
        elif m := re.match(r'([\u4e00-\u9fff]+): (.+?) \| (.+)$', line): out[-1]['l'].append({'who': m[1], 'zh': m[2], 'tr': m[3], 'no': [], 'at': at})
        else: raise SystemExit(f'{at}: {line}')
    return out


def chapters():
    """The chapters that have a dialogue, for bab.py."""
    return {b['id'] for path in (ROOT / 'scripts/bab').glob('peran-*.txt') for b in parse(path)}


def main():
    stories = {s['bab']: s for s in load('readings.json') if s.get('bab')}
    places = set(re.findall(r"^  '?([a-z-]+)'?: \(", (ROOT / 'web/lib/places.js').read_text(), re.M))
    out, problems = {}, 0
    for path in sorted((ROOT / 'scripts/bab').glob('peran-*.txt')):
        lv = int(path.stem[-1]); lessons = load(f'lessons-{lv}.json'); known = known_words(lessons); stats = dict.fromkeys(('n', 'long', 'short'), 0)
        # The glossaries: names, and the words above the level that the stories up to this one explain.
        gls, met = {}, {h: v for c in lessons for h, v in stories[c['id']]['gl'].items() if v[0][0].isupper()}
        read, told = {}, set()  # the words the stories have used
        for c in lessons:
            met.update(stories[c['id']]['gl']); gls[c['id']] = dict(met)
            told |= {w for para in stories[c['id']]['ps'] for _, ws, _ in para for w, _ in ws}; read[c['id']] = set(told)
        for b in parse(path):
            errs, new = [], set()
            ch = next((c for c in lessons if c['id'] == b['id']), None)
            if not ch: print(b['at'], 'tidak ada:', b['id']); problems += 1; continue
            gl, words, report = {**gls[b['id']], **b['gl']}, known[b['id'], len(ch['tx']) - 1] | read[b['id']], {'poly': [], 'unknown': set()}

            def cut(zh):
                toks = tokens(zh, gl, report)
                new.update(w for w, _ in toks if HAN.match(w[0]) and LEVEL.get(w, 9) >= lv and w not in words and w not in gl)
                return toks

            who = list(dict.fromkeys(l['who'] for l in b['l']))
            mine = {l['who'] for l in b['l'] if l['no']}
            me = next(iter(mine), '')
            if len(mine) != 1: errs.append(f"yang diperankan harus satu orang: {' '.join(mine) or '-'}")
            if not 2 <= len(who) <= 3: errs.append(f"{len(who)} pembicara")
            errs += [f'pembicara belum didaftarkan: {w}' for w in who if w not in b['by']]
            if b['pl'].split('@')[0].split('+')[0] not in places: errs.append(f"tempat: {b['pl']}")
            if len(b['s']) > 110 or not b['s'].endswith('.') or len(re.findall(r'[.?!]', b['s'])) > 2: errs.append('situasi: satu atau dua kalimat, paling banyak 110 huruf')
            turns = [l for l in b['l'] if l['who'] == me]
            if not 3 <= len(turns) <= 5: errs.append(f'{len(turns)} giliran, perlu tiga sampai lima')
            if b['l'][-1]['who'] != me: errs.append('baris terakhir harus milik yang diperankan')
            if any(x['who'] == me == y['who'] for x, y in zip(b['l'], b['l'][1:])): errs.append('dua giliran berturut-turut')
            rows, seen = [], set()
            for l in b['l']:
                row = [None, cut(l['zh']), l['tr'], l['who']]
                row[0] = ''.join(w for w, _ in row[1])
                if row[0] in seen: errs.append(f"dua kali: {row[0]}")
                seen.add(row[0])
                if not re.search(r'[。！？…]$', row[0]) or not re.search(r'[.!?…]$', l['tr']) or re.search(r'[\u4e00-\u9fff_{}\[\]，。]', l['tr']): errs.append(f"{l['at']}: tanda baca")
                if size(row[0]) > (26 if l['who'] == me else 42): errs.append(f"{l['at']}: {size(row[0])} hanzi, terlalu panjang")
                if l['who'] == me:
                    if len(l['no']) != 2: errs.append(f"{l['at']}: perlu dua kalimat yang salah")
                    wrong = [cut(x) for x in l['no']]; texts = [row[0], *(''.join(w for w, _ in t) for t in wrong)]
                    n = [size(t) for t in texts]
                    if len(set(texts)) < 3: errs.append(f"{l['at']}: pilihan kembar")
                    if max(n) > 1.8 * min(n) + 2: errs.append(f"{l['at']}: panjang pilihan terlalu berbeda ({' '.join(map(str, n))})")
                    if any(not re.search(r'[。！？…]$', t) for t in texts): errs.append(f"{l['at']}: pilihan tanpa tanda baca")
                    stats['n'] += 1; stats['long'] += n[0] > max(n[1:]); stats['short'] += n[0] < min(n[1:])
                    row.append(wrong)
                rows.append(row)
            if new: errs.append('belum dikenal: ' + ' '.join(f'{w}({LEVEL.get(w, "-")})' for w in sorted(new)))
            if report['unknown']: errs.append('tidak di kamus: ' + ' '.join(sorted(report['unknown'])))
            for key in ('di', 'dei', 'guo', 'dua', 'tanda', 'nama'):
                if report.get(key): errs.append(f"bacaan {key}: {' | '.join(dict.fromkeys(report[key]))}")
            used = {w for r in rows for w, _ in r[1]} & {w for w in ch['h'].split()}
            if len(used) < 3: errs.append(f"hanya {len(used)} kata bab ini: {' '.join(used)}")
            if b['id'] in out: errs.append('dua dialog')
            for e in dict.fromkeys(errs): print(b['at'], b['id'], '·', e); problems += 1
            here = {w for r in rows for w, _ in [*r[1], *(x for t in r[4:] for one in t for x in one)]}
            out[b['id']] = {'pl': b['pl'], 's': b['s'], 'me': me, **({'gl': own} if (own := {h: v for h, v in gl.items() if h in here}) else {}), 'by': {w: b['by'].get(w, ['', '']) for w in who}, 'l': rows}
            if '-v' in sys.argv: print(b['id'], f'{len(rows)} baris, {len(turns)} giliran, kata bab: {" ".join(sorted(used))}')
        miss = [c['id'] for c in lessons if c['id'] not in out]
        print(f'HSK {lv}: {len(lessons) - len(miss)} dialog', f"· belum: {' '.join(miss)}" if miss else '')
        problems += bool(miss)
        for key in ('long', 'short'):
            share = stats[key] / max(1, stats['n'])
            print(f"HSK {lv}: jawaban benar satu-satunya yang ter{'panjang' if key == 'long' else 'pendek'} {share:.0%}")
            problems += share > .4
    if '--check' in sys.argv: sys.exit(1 if problems else 0)
    path = ROOT / 'web/roles.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(out)} dialog → {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB) · {problems} masalah')


if __name__ == '__main__':
    main()
