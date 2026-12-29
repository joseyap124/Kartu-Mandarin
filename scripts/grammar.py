#!/usr/bin/env python3
"""Builds web/grammar.json from scripts/grammar/hsk*.txt and the official list in scripts/grammar/syllabus.json.

  python3 scripts/grammar.py          # build + report problems
  python3 scripts/grammar.py --check  # same report, exit 1 on any problem, write nothing

The points of a level stand in web/grammar.json in the order in which its chapters (scripts/bab/hsk*.txt) show them,
those no chapter of the level shows last; `b` names the chapters of a point: [[id, number], …].

syllabus.json is the grammar list of the HSK 3.0 syllabus (新版HSK考试大纲, 2025), levels 1–6, as
[category, name, detail, content] per item. Every item must be covered by at least one point (& line).

Source format (one point per "@" block):
  @ g1-01 | 是 | Kalimat dengan 是                id | title (hanzi) | title (Indonesian)
  & 41 51                                          indexes of the official items of this level it covers
  = A + 是 + B                                     pattern(s)
  > Penjelasan dalam bahasa Indonesia.             explanation, one paragraph per line
  我[是]学生。 | Saya pelajar. | 有 | 在 | 很         example: [ ] marks the words the quiz blanks out, then three
                                                  wrong options
  这件衣服[太]贵[了]。 | Baju ini … | 不…吗 | …      a gap in two places: the options are two-part patterns
  他[跑得比我快]。 | Dia … | 他比我跑得快。 | …        whole sentences as options: the order of the words is asked
  ! 名字 | míngzi | nama                          glossary (names, words above the level)
Examples and options follow the same rules as the readings: words above the point's level need a glossary
line, '_' forces a word break, 字{dú} sets a reading.

Wrong options are real words or patterns of the same kind as the answer, and certainly wrong: they make no
sentence, or one that the translation shown with the question excludes. Never the answer's own hanzi in another
order, nor a string of hanzi nobody says. An option that is not one word of a dictionary is read by eye once and
listed in scripts/grammar/ungkapan.txt. Options get the pinyin they have in the sentence.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, DICT, LEVEL, HAN  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SYL = json.loads((ROOT / 'scripts/grammar/syllabus.json').read_text())
# What an option may be besides an answer: a word of a dictionary, or a phrase or pattern of the list read by eye.
PHRASE = {k.strip(): p.strip() for k, _, p in (ln.partition('|') for ln in (ROOT / 'scripts/grammar/ungkapan.txt').read_text().splitlines()) if k.strip() and k[0] != '#'}
WORD = set(DICT) | set(PHRASE) | {ln.split('\t', 1)[0] for ln in (ROOT / 'web/kamus.txt').read_text().splitlines() if not ln.endswith('\txf')}  # without the phrases
SAY = {k: [p, ''] for k, p in PHRASE.items() if p}  # pinyin of the single words among them
PARTICLE = {'地': '地{de}', '得': '得{de}', '过': '过{guo}'}  # alone in a gap they are the particles, unless marked otherwise
plain = lambda s: re.sub(r'\{[^}]*\}|[_\[\]]', '', s)


def parse(path):
    pts, cur = [], None
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        if line.startswith('@'):
            pid, t, ti = [x.strip() for x in line[1:].split('|')]
            cur = {'id': pid, 'lv': int(pid[1]), 't': t, 'ti': ti, 'ref': [], 'pat': [], 'note': [], 'ex': [], 'gl': {}}
            pts.append(cur)
        elif cur is None:
            raise SystemExit(f'{path.name}:{ln}: baris sebelum @')
        elif line.startswith('&'):
            cur['ref'] += [int(x) for x in line[1:].split()]
        elif line.startswith('='):
            cur['pat'].append(line[1:].strip())
        elif line.startswith('>'):
            cur['note'].append(line[1:].strip())
        elif line.startswith('!'):
            h, p, m = [x.strip() for x in line[1:].split('|')]
            cur['gl'][h] = [p, m]
        else:
            zh, tr, *wrong = [x.strip() for x in line.split('|')]
            cur['ex'].append({'zh': zh, 'tr': tr, 'wrong': wrong, 'ln': ln})
    return pts


def build_example(ex, gl, report, cap=True):
    """Tokens of an example, and the indexes of the tokens inside [ ]."""
    src = ex['zh']
    # Brackets become word breaks, so a key is always whole words.
    plain_src = src.replace('[', '_').replace(']', '_')
    toks = tokens(plain_src, gl, report, cap)
    zh = re.sub(r'\{[^}]*\}', '', src).replace('_', '')
    spans, pos, inside, start = [], 0, False, 0
    for ch in zh:
        if ch == '[': inside, start = True, pos
        elif ch == ']': inside = False; spans.append((start, pos))
        else: pos += 1
    zh = zh.replace('[', '').replace(']', '')
    keys, at = [], 0
    for k, (w, _) in enumerate(toks):
        if any(a <= at and at + len(w) <= b for a, b in spans): keys.append(k)
        at += len(w)
    return zh, toks, keys, spans


def option_words(src, option, gl, report):
    """An option as [[word, pinyin], …] with the readings it has in the sentence `src`; '…' between the parts of a pattern."""
    if option[-1] in '。？！': return tokens(option, gl, report)
    parts = iter([PARTICLE.get(o, o) for o in option.split('…')])
    _, toks, keys, spans = build_example({'zh': re.sub(r'\[[^\]]*\]', lambda m: f'[{next(parts)}]', src)}, gl, report, cap=False)
    out, at, k = [], 0, 0
    for i, (w, p) in enumerate(toks):
        while k < len(spans) and at >= spans[k][1]: k += 1
        if i in keys:
            if out and at == spans[k][0]: out.append(['…', ''])
            out.append([w, p])
        at += len(w)
    return out


def build_question(ex, gl, report, answers):
    """An example with its options, [zh, words, translation, keys, answer, [right option, wrong, wrong, wrong]], and what is wrong with it."""
    zh, toks, keys, spans = build_example(ex, gl, report)
    ans, wrong, errs = '…'.join(zh[a:b] for a, b in spans), ex['wrong'], []
    at = f"baris {ex['ln']}"
    if not keys: return None, [f'{at}: tanpa [ ], atau [ ] tidak tepat pada batas kata']
    if len(wrong) != 3 or len({plain(o) for o in wrong} | {ans}) != 4: errs.append(f'{at}: perlu tiga pilihan salah yang berbeda dari jawabannya dan satu sama lain')
    whole = [o for o in wrong if o[-1] in '。？！']
    if whole and len(whole) != len(wrong): errs.append(f'{at}: kalimat utuh dan kata dicampur sebagai pilihan')
    if any(len(o.split('…')) != len(spans) for o in wrong if o not in whole): return None, errs + [f'{at}: bagian pilihan tidak sebanyak bagian yang kosong']
    for o in wrong:
        if o not in whole and plain(o) not in WORD and plain(o) not in gl and plain(o) not in answers:
            errs.append(f'{at}: bukan kata kamus dan belum dibaca (ungkapan.txt): {plain(o)}')
    words = {**SAY, **gl}
    right = toks if whole else option_words(ex['zh'], '…'.join(re.findall(r'\[([^\]]*)\]', ex['zh'])), words, report)
    if not whole and [[w, p.lower()] for w, p in right if w != '…'] != [[w, p.lower()] for w, p in (toks[k] for k in keys)]: errs.append(f'{at}: jawaban dan kalimatnya terbaca berbeda: {right}')
    opts = [right, *(option_words(ex['zh'], o, words, report) for o in wrong)]
    return [zh, toks, ex['tr'], keys, ans, opts], errs


def above_level(q, gl, taught, lv):
    """{word: level} of the words above level `lv`; in the options also those in a glossary of this or a lower level are fine."""
    hard = lambda w, *known: HAN.match(w[0]) and LEVEL.get(w, 9) > lv and not any(w in k for k in known)
    return {w: LEVEL.get(w, 9) for w, _ in q[1] if hard(w, gl)} | {w: LEVEL.get(w, 9) for o in q[5] for w, _ in o if hard(w, gl, taught, SAY)}


def leaks(questions):
    """How often the right option is the only longest and the only shortest one, as shares of all questions."""
    size = [[sum(len(HAN.findall(w)) for w, _ in o) for o in q[5]] for q in questions]
    return [sum(right(s[0], rest(s[1:])) for s in size) / max(1, len(size)) for right, rest in ((int.__gt__, max), (int.__lt__, min))]


def answers_of(*folders):
    """Every answer of the sources: real words and patterns, so they may be wrong options elsewhere."""
    lines = (ln for d in folders for f in (ROOT / 'scripts' / d).glob('hsk*.txt') for ln in f.read_text().splitlines())
    return {plain('…'.join(re.findall(r'\[([^\]]*)\]', ln.split('|')[0]))) for ln in lines if '[' in ln.split('|')[0]}


def shown_in():
    """{point: [[chapter, its number in its level], …]} in the order of the chapters, and {point: its place in the chapters of its own level}."""
    chapters, place = {}, {}
    for f in sorted((ROOT / 'scripts/bab').glob('hsk*.txt')):
        n = 0
        for k, ln in enumerate(f.read_text().splitlines()):
            if ln.startswith('@'): n, cid = n + 1, ln[1:].split('|')[0].strip()
            elif ln.startswith('+'):
                pid = ln[1:].split('|')[0].strip()
                if [cid, n] not in chapters.setdefault(pid, []): chapters[pid].append([cid, n])
                if f.stem == f'hsk{pid[1]}': place.setdefault(pid, k)
    return chapters, place


def main():
    check = '--check' in sys.argv
    problems, pts, answers, taught = 0, [], answers_of('grammar', 'bab'), set()
    covered = {str(l): set() for l in range(1, 7)}
    chapters, place = shown_in()
    for f in sorted((ROOT / 'scripts/grammar').glob('hsk*.txt')):
        points = parse(f)
        taught |= {h for p in points for h in p['gl']}
        for p in points:
            report = {'poly': [], 'unknown': set()}
            above, errs, exs = {}, [], []
            for ex in p['ex']:
                q, bad = build_question(ex, p['gl'], report, answers)
                errs += bad
                if not q: continue
                above.update(above_level(q, p['gl'], taught, p['lv']))
                exs.append(q)
            for r in p['ref']:
                if r >= len(SYL[str(p['lv'])]): errs.append(f'& {r} di luar daftar HSK {p["lv"]}')
                covered[str(p['lv'])].add(r)
            if len(exs) < 2: errs.append('contoh kurang dari 2')
            if not p['note']: errs.append('tanpa penjelasan')
            print(f"{p['id']} {p['t']}: {len(exs)} contoh")
            if above: print('   DI ATAS LEVEL:', ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items())); problems += 1
            if report['unknown']: print('   TIDAK DI KAMUS:', ' '.join(sorted(report['unknown']))); problems += 1
            for key, ask in (('di', '地 de/dì? tandai 地{de} atau 地{dì}'), ('dei', '得 děi/dé? tandai 得{děi}, 得{dé} atau 得{de}'), ('guo', '过 guo/guò? tandai 过{guo} atau 过{guò}'), ('dua', 'dua bacaan, tandai mis. 长{cháng} atau 长{zhǎng}'), ('tanda', 'tanda bacaan bertentangan dengan katanya, beri _ sesudahnya')):
                if report.get(key): print(f'   {ask}:', ' | '.join(dict.fromkeys(report[key]))); problems += 1
            for e in errs: print('   ', e); problems += 1
            if '-v' in sys.argv:
                for x in report['poly']: print('   ', x)
            pts.append({'id': p['id'], 'lv': p['lv'], 't': p['t'], 'ti': p['ti'], 'ref': p['ref'], 'pat': p['pat'], 'note': p['note'],
                        'ex': exs, 'gl': p['gl'], 'b': chapters.get(p['id'], [])})
    pts.sort(key=lambda p: (p['lv'], place.get(p['id'], float('inf'))))
    ids = [p['id'] for p in pts]
    if len(ids) != len(set(ids)): print('id ganda'); problems += 1
    levels = sorted({p['lv'] for p in pts})
    for l in levels:
        miss = [i for i in range(len(SYL[str(l)])) if i not in covered[str(l)]]
        if miss: print(f'HSK {l}: butir resmi belum dibahas:', ' '.join(f'{i}:{SYL[str(l)][i][3] or SYL[str(l)][i][2]}' for i in miss)); problems += 1
    for share, what in zip(leaks([e for p in pts for e in p['ex']]), ('panjang', 'pendek')):  # the right answer must not stand out
        print(f'jawaban benar satu-satunya yang ter{what}: {share:.0%}')
        if share > .4: problems += 1
    if check:
        sys.exit(1 if problems else 0)
    out = ROOT / 'web/grammar.json'
    out.write_text(json.dumps({'syl': {str(l): SYL[str(l)] for l in levels}, 'pts': pts}, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(pts)} butir → {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB), {problems} masalah')


if __name__ == '__main__':
    main()
