#!/usr/bin/env python3
"""Builds web/swap.json, the sentences of the lessons whose parts are changed, from scripts/bab/rangkai-*.txt.

  python3 scripts/rangkai.py          # build + report problems (-v: also every sentence that can come out)
  python3 scripts/rangkai.py --check  # same report, exit 1 on any problem, write nothing

A learner gets a meaning and changes the parts of a sentence until it says that. Every combination is a sentence that
people say, and only the pattern and words learned so far are in it. Run it after bab.py.

Source format (one table per "@" block; the patterns are those of scripts/bab/hsk<n>.txt, counted from 1):
  @ hsk1-43 2
  = 这是[1][2]。 | Ini {2} {1}.          the sentence with its slots | what it means
  Siapa: 我的 = saya / 她的 = dia        for every slot its name and what it can be: words = meaning
  Apa: 老师 = guru / 同学 = teman kelas
  ! 漂漂亮亮 | piàopiàoliàngliàng        a word the dictionary does not have, and its reading
'_' forces a word break and 字{dú} sets a reading, as in scripts/readings.
"""
import itertools, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, LEVEL, HAN  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
load = lambda name: json.loads((ROOT / 'web' / name).read_text())


def parse(path):
    out = []
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith('#'): continue
        if m := re.match(r'@ (hsk\d-\d\d) (\d+)$', line): out.append({'id': m[1], 'n': int(m[2]), 'ln': f'{path.name}:{ln}', 'o': [], 'gl': {}}); continue
        if m := re.match(r'= (.+?) \| (.+)$', line): out[-1].update(z=m[1], t=m[2]); continue
        if m := re.match(r'! (\S+) \| (.+)$', line): out[-1]['gl'][m[1]] = [m[2], '']; continue
        name, _, rest = line.partition(': ')
        pairs = [p.split(' = ') for p in rest.split(' / ')]
        if not rest or any(len(p) != 2 for p in pairs): raise SystemExit(f'{path.name}:{ln}: {line}')
        out[-1]['o'].append((name, pairs))
    return out


def known_words(lessons):
    """known(id, k): the words of a level learned up to text k (from 0) of a chapter."""
    decks = {}
    def word(s, n):
        if s not in decks: decks[s] = {int(c['id']): c['h'] for c in load(f'decks/hsk/{s}.json')['cards']}
        return decks[s][n]
    table, seen = {}, set()
    for c in lessons:
        for k, t in enumerate(c['tx']):
            seen |= {word(s, n) for s, ns in t['k'].items() for n in ns}
            table[c['id'], k] = set(seen)
    return table


def build(b, lv, lesson, known, story, errs):
    g = lesson['g'][b['n'] - 1]
    k = next(i for i in range(len(lesson['tx'])) if g['s'] < sum(lesson['c'][:i + 1]))
    gl, report = {**story['gl'], **b['gl']}, {'poly': [], 'unknown': set()}
    parts = re.split(r'\[(\d)\]', b['z'])  # text, slot, text, …
    slots = [int(x) for x in parts[1::2]]
    if sorted(slots) != list(range(1, len(b['o']) + 1)): errs.append('tempat [1] [2] … tidak sama dengan daftarnya'); return None, []
    if sorted(set(re.findall(r'\{(\d)\}', b['t']))) != [str(i) for i in sorted(slots)]: errs.append('arti perlu {1} {2} … yang sama'); return None, []
    found, texts = {}, []
    for pick in itertools.product(*(range(len(o)) for _, o in b['o'])):
        bits = [parts[0]]
        for n, text in zip(slots, parts[2::2]): bits += [b['o'][n - 1][1][pick[n - 1]][0], text]
        toks = tokens(''.join(bits), gl, report, cap=False)
        # The words of each piece, in order: a piece that is cut or read otherwise in another sentence cannot be changed on its own.
        i = 0; ok = True
        for j, bit in enumerate(bits):
            want = re.sub(r'_|\{[^}]*\}', '', bit); have = []; got = ''
            while len(got) < len(want): got += toks[i][0]; have.append(toks[i]); i += 1
            if got != want: errs.append(f"batas kata: {' '.join(w for w, _ in toks)}"); ok = False; break
            key = (j, pick[slots[j // 2] - 1] if j % 2 else -1)
            if found.setdefault(key, have) != have: errs.append(f"berubah menurut tetangganya: {''.join(w for w, _ in have)} {' '.join(p for _, p in have)} / {' '.join(p for _, p in found[key])}")
        if not ok: return None, []
        tr = re.sub(r'\{(\d)\}', lambda m: b['o'][int(m[1]) - 1][1][pick[int(m[1]) - 1]][1], b['t'])
        texts.append((''.join(w for w, _ in toks), tr[0].upper() + tr[1:]))
    words = {w for v in found.values() for w, _ in v if HAN.match(w[0])}
    new = [w for w in words if LEVEL.get(w, 9) >= lv and w not in known[b['id'], k] and w not in gl]
    if new: errs.append('belum dikenal di teks ini: ' + ' '.join(sorted(new)))
    if report['unknown']: errs.append('tidak di kamus: ' + ' '.join(sorted(report['unknown'])))
    for key in ('di', 'dei', 'guo', 'dua', 'tanda', 'nama'):
        if report.get(key): errs.append(f"bacaan {key}: {' | '.join(dict.fromkeys(report[key]))}")
    if len({t for _, t in texts}) < len(texts): errs.append('dua kalimat berarti sama')
    if len(texts) < 3: errs.append('kurang dari tiga kalimat')
    if any(re.search(r'[\u4e00-\u9fff_{}\[\]]', t) for _, t in texts): errs.append('tanda atau hanzi di arti')
    z = [x for j, _ in enumerate(parts) for x in ([slots[j // 2] - 1] if j % 2 else found[j, -1])]
    o = [[[found[2 * slots.index(n + 1) + 1, i], tr] for i, (_, tr) in enumerate(pairs)] for n, (_, pairs) in enumerate(b['o'])]
    return {'z': z, 'o': o, 'w': [n for n, _ in b['o']], 't': b['t']}, texts


def main():
    stories = {s['bab']: s for s in load('readings.json') if s.get('bab')}
    out, problems, count = {}, 0, 0
    for path in sorted((ROOT / 'scripts/bab').glob('rangkai-*.txt')):
        lv = int(path.stem[-1]); lessons = load(f'lessons-{lv}.json'); by = {c['id']: c for c in lessons}; known = known_words(lessons)
        # The glossaries: names, and the few words above the level that the stories up to this one explain.
        gls, met = {}, {h: v for c in lessons for h, v in stories[c['id']]['gl'].items() if v[0][0].isupper()}
        for c in lessons: met.update(stories[c['id']]['gl']); gls[c['id']] = dict(met)
        seen = set()
        for b in parse(path):
            errs = []
            lesson = by.get(b['id']); key = f"{b['id']}-{b['n']}"
            if not lesson or not 1 <= b['n'] <= len(lesson['g']): print(b['ln'], key, 'tidak ada'); problems += 1; continue
            story = {'gl': gls[b['id']]}
            table, texts = build(b, lv, lesson, known, story, errs)
            if '-v' in sys.argv: print(f"\n{key} {lesson['g'][b['n'] - 1]['w']}"); [print('  ', zh, '|', tr) for zh, tr in texts]
            for e in dict.fromkeys(errs): print(b['ln'], key, e); problems += 1
            if table: out.setdefault(key, []).append(table); seen.add(key); count += len(texts)
        miss = [f"{c['id']}-{n}" for c in lessons for n in range(1, len(c['g']) + 1) if f"{c['id']}-{n}" not in seen]
        print(f'HSK {lv}: {len(seen)} pola', f"· belum: {' '.join(miss)}" if miss else '')
        problems += bool(miss)
    if '--check' in sys.argv: sys.exit(1 if problems else 0)
    path = ROOT / 'web/swap.json'
    path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(out)} pola, {count} kalimat → {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB) · {problems} masalah')


if __name__ == '__main__':
    main()
