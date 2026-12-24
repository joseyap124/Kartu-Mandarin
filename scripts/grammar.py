#!/usr/bin/env python3
"""Builds web/grammar.json from scripts/grammar/hsk*.txt and the official list in scripts/grammar/syllabus.json.

  python3 scripts/grammar.py          # build + report problems
  python3 scripts/grammar.py --check  # same report, exit 1 on any problem, write nothing

syllabus.json is the grammar list of the HSK 3.0 syllabus (新版HSK考试大纲, 2025), levels 1–6, as
[category, name, detail, content] per item. Every item must be covered by at least one point (& line).

Source format (one point per "@" block):
  @ g1-01 | 是 | Kalimat dengan 是                id | title (hanzi) | title (Indonesian)
  & 41 51                                          indexes of the official items of this level it covers
  = A + 是 + B                                     pattern(s)
  > Penjelasan dalam bahasa Indonesia.             explanation, one paragraph per line
  我[是]学生。 | Saya pelajar.                      example: [ ] marks the words the quiz blanks out
  他[不是]老师。 | Dia bukan guru. | 是 | 没 | 很    optional own wrong options for this example
  x 有 | 在 | 很                                    wrong options for examples without their own
  ! 名字 | míngzi | nama                          glossary (names, words above the level)
Examples follow the same rules as the readings: words above the point's level need a glossary
line, '_' forces a word break, 字{dú} sets a reading.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, LEVEL, HAN  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SYL = json.loads((ROOT / 'scripts/grammar/syllabus.json').read_text())


def parse(path):
    pts, cur = [], None
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        if line.startswith('@'):
            pid, t, ti = [x.strip() for x in line[1:].split('|')]
            cur = {'id': pid, 'lv': int(pid[1]), 't': t, 'ti': ti, 'ref': [], 'pat': [], 'note': [], 'ex': [], 'x': [], 'gl': {}}
            pts.append(cur)
        elif cur is None:
            raise SystemExit(f'{path.name}:{ln}: baris sebelum @')
        elif line.startswith('&'):
            cur['ref'] += [int(x) for x in line[1:].split()]
        elif line.startswith('='):
            cur['pat'].append(line[1:].strip())
        elif line.startswith('>'):
            cur['note'].append(line[1:].strip())
        elif line.startswith('x '):
            cur['x'] = [x.strip() for x in line[2:].split('|')]
        elif line.startswith('!'):
            h, p, m = [x.strip() for x in line[1:].split('|')]
            cur['gl'][h] = [p, m]
        else:
            zh, tr, *wrong = [x.strip() for x in line.split('|')]
            cur['ex'].append({'zh': zh, 'tr': tr, 'wrong': wrong, 'ln': ln})
    return pts


def build_example(ex, gl, report):
    """Tokens of an example, and the indexes of the tokens inside [ ]."""
    src = ex['zh']
    # Brackets become word breaks, so a key is always whole words.
    plain_src = src.replace('[', '_').replace(']', '_')
    toks = tokens(plain_src, gl, report)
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


def main():
    check = '--check' in sys.argv
    problems, pts = 0, []
    covered = {str(l): set() for l in range(1, 7)}
    for f in sorted((ROOT / 'scripts/grammar').glob('hsk*.txt')):
        for p in parse(f):
            report = {'poly': [], 'unknown': set()}
            above, errs, exs = {}, [], []
            for ex in p['ex']:
                zh, toks, keys, spans = build_example(ex, p['gl'], report)
                if not spans: errs.append(f'baris {ex["ln"]}: tanpa [ ]')
                elif not keys: errs.append(f'baris {ex["ln"]}: [ ] tidak tepat pada batas kata')
                ans = '…'.join(zh[a:b] for a, b in spans)
                wrong = ex['wrong'] or p['x']
                if len(wrong) < 3: errs.append(f'baris {ex["ln"]}: pilihan salah kurang dari 3')
                if ans in wrong or len(set(wrong)) != len(wrong): errs.append(f'baris {ex["ln"]}: pilihan salah ganda atau sama dengan jawaban')
                for w, _ in toks:
                    if HAN.match(w[0]) and w not in p['gl'] and LEVEL.get(w, 9) > p['lv']: above[w] = LEVEL.get(w, 9)
                exs.append([zh, toks, ex['tr'], keys, ans, ex['wrong']])
            for r in p['ref']:
                if r >= len(SYL[str(p['lv'])]): errs.append(f'& {r} di luar daftar HSK {p["lv"]}')
                covered[str(p['lv'])].add(r)
            if len(exs) < 2: errs.append('contoh kurang dari 2')
            if not p['note']: errs.append('tanpa penjelasan')
            if not p['x'] and any(not e[5] for e in exs): errs.append('tanpa baris x')
            print(f"{p['id']} {p['t']}: {len(exs)} contoh")
            if above: print('   DI ATAS LEVEL:', ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items())); problems += 1
            if report['unknown']: print('   TIDAK DI KAMUS:', ' '.join(sorted(report['unknown']))); problems += 1
            if report.get('di'): print('   地 de/dì? tandai 地{de} atau 地{dì}:', ' | '.join(report['di'])); problems += 1
            if report.get('dei'): print('   得 děi/dé? tandai 得{děi}, 得{dé} atau 得{de}:', ' | '.join(report['dei'])); problems += 1
            if report.get('guo'): print('   过 guo/guò? tandai 过{guo} atau 过{guò}:', ' | '.join(report['guo'])); problems += 1
            for e in errs: print('   ', e); problems += 1
            if '-v' in sys.argv:
                for x in report['poly']: print('   ', x)
            pts.append({'id': p['id'], 'lv': p['lv'], 't': p['t'], 'ti': p['ti'], 'ref': p['ref'], 'pat': p['pat'], 'note': p['note'],
                        'ex': [e[:5] + ([e[5]] if e[5] else []) for e in exs], 'x': p['x'], 'gl': p['gl']})
    ids = [p['id'] for p in pts]
    if len(ids) != len(set(ids)): print('id ganda'); problems += 1
    levels = sorted({p['lv'] for p in pts})
    for l in levels:
        miss = [i for i in range(len(SYL[str(l)])) if i not in covered[str(l)]]
        if miss: print(f'HSK {l}: butir resmi belum dibahas:', ' '.join(f'{i}:{SYL[str(l)][i][3] or SYL[str(l)][i][2]}' for i in miss)); problems += 1
    if check:
        sys.exit(1 if problems else 0)
    out = ROOT / 'web/grammar.json'
    out.write_text(json.dumps({'syl': {str(l): SYL[str(l)] for l in levels}, 'pts': pts}, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(pts)} butir → {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB), {problems} masalah')


if __name__ == '__main__':
    main()
