#!/usr/bin/env python3
"""Builds web/lessons-1.json … lessons-6.json ("Belajar per bab") from scripts/bab/hsk*.txt.

  python3 scripts/bab.py          # build + report problems (-v: also every choice between two readings)
  python3 scripts/bab.py --check  # same report, exit 1 on any problem, write nothing

A chapter is learned around its story, and its title is a topic of the official HSK 3.0 syllabus. The story comes
from readings.json; this file adds what it does not have: the title, the situation, who says what, and the grammar
the story shows. The words of a level are the cards of its sets (hsk2-01 … by kind of word), and each of them is
learned in one chapter, one whose story has it (share_words). Run it again after changing the stories, the grammar
points or the sets of a level; run readings.py again after changing a title.

Source format (one chapter per "@" block):
  & 安妮 = Ani                    name of a speaker as shown; a lower case one is a common noun (wanita itu)
  @ hsk1-23 | Keluarga           chapter: its id (its story is the reading with this "bab") | title. The chapters of a
                                 level are numbered as they stand; an id is never used again for another chapter
  ~ 个人信息: 家庭成员              the topics of the syllabus it covers (topik.json: 二级话题: 三级话题); every topic of a
                                 level has a chapter
  ^ menceritakan anggota …       what a learner can do after it: "Anda bisa …"
  $ 花 车                         words learned here although share_words would put them in another chapter
  > Pagi ini Ani …               the situation: one or two short sentences that do not give away the answers
                                 to the questions of the story
  : 2 安妮                        who says the quote in sentence 2 of the story, when it is not "安妮说：“…”"
  : 6 先生 = penjual              the same, with another name for this chapter (HSK 1–3, whose stories are
                                 shown as speech bubbles; the longer stories of HSK 4–6 stay plain text)
  * 4 11 25                      long stories: the sentences that answer the questions of the reading, in their order
  * 18 Mengapa …? | ya | bukan | bukan | bukan
                                 a question of its own, answered in sentence 18, right answer first. A long story
                                 is read in parts of about eleven sentences, and each part needs a question
  + g1-08 | 吧: mengajak          a grammar point (id in grammar.json) | key words: short title
  我们去医院看病[吧]。 | Ayo kita …  the words of the story that show it ([ ] marks them) and what they mean
  - Taruh 吧 di akhir kalimat …    explanation, one or two lines
  = Kalimat + 吧                  pattern
  ? Mana yang berarti “…”? | 我们回家吧。 | 我们回家了。 | 我们回家吗？
                                 first question: the right answer first, the others certainly wrong
  % 0 1                          examples of the point (counted from 0) asked as fill-in-the-gap questions
  你在家休息[吧]。 | Sebaiknya … | 吗 | 呢 | 了      or questions of its own, as in scripts/grammar (see grammar.py for
                                 what a wrong option may be)
A story of several texts (HSK 4, "==" in scripts/readings/bab4.txt) brings its speakers, its questions and the sentences
that answer them along: no ":" and "*" lines here. It has one grammar point for each text, in their order, and the words of
the chapter are divided by the text that has them first.
A point may come back in a later chapter, also in one of a higher level, with another sentence and other questions;
without "-" and "=" lines it takes the explanation and the pattern of its first block. Every point of a level is
used in one of its chapters. Words above the level need to be in the glossary of the grammar point or of the story
(HSK 1–3: of any story of the level); '_' forces a word break and 字{dú} sets a reading, as in scripts/readings.
"""
import json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from readings import tokens, LEVEL, HAN  # noqa: E402
from grammar import above_level, answers_of, build_example, build_question, leaks  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SAYS = '(?:说|问)'
PART = 11  # sentences of a story read in one go


def load(name):
    return json.loads((ROOT / 'web' / name).read_text())


def bare(s):
    return re.sub(r'\{[^}]*\}|[_\[\]]', '', s)


def share_words(lv, order, stories, sets, put, errs):
    """{chapter id: {card id: where it first stands}}: every word of the level in one chapter, in the order its story brings them.

    A word belongs to the first story that has it. From HSK 2 on a chapter that would get far more words than others
    leaves some of them to a later story that has them too: each later story costs LATER, a full chapter costs more.
    """
    LATER = 10
    key = lambda p: p.lower().replace(' ', '')
    cards = [c for i in sorted(sets) if i.startswith(f'hsk{lv}-') for c in
             ({**c, 'set': i} for c in json.loads((ROOT / 'web/decks' / sets[i]['file']).read_text())['cards'])]
    twins = {}
    for c in cards: twins.setdefault(c['h'], set()).add(key(c['p']))
    found = []  # per story: word → where it first stands, (word, reading) → the same, and its text
    for i in order:
        at, text = {}, ''
        for zh, words, _ in (s for para in stories[i]['ps'] for s in para):
            k = len(text)
            for w, p in words:
                at.setdefault(w, k); at.setdefault((w, key(p)), k); k += len(w)
            text += zh
        found.append((at, text))
    where = {}
    for c in cards:
        name = (c['h'], key(c['p'])) if len(twins[c['h']]) > 1 else c['h']
        fits = [(k, at[name]) for k, (at, _) in enumerate(found) if name in at]
        # A word that only stands inside a longer one: 店 in 书店. Never across two words: 科学 is not in 本科|学.
        where[c['id']] = fits or [(k, min(inside)) for k, (at, _) in enumerate(found) for inside in
                                  [[n + w.index(c['h']) for w, n in at.items() if isinstance(w, str) and c['h'] in w]] if inside]
    pick, load = {}, [0] * len(order)
    for c in cards:
        forced = [k for k, i in enumerate(order) if c['h'] in put.get(i, ())]
        if forced: where[c['id']] = [next((x for x in where[c['id']] if x[0] == forced[0]), (forced[0], 10 ** 6))]
        elif not where[c['id']]: errs.append(f"tidak ada di cerita mana pun: {c['h']} ({c['set']})"); continue
        pick[c['id']] = 0; load[where[c['id']][0][0]] += 1
    moved = lv > 1
    while moved:
        moved = False
        for i in sorted(pick, key=int):
            cost = lambda r: 2 * load[where[i][r][0]] + (1 if r != pick[i] else -1) + LATER * r
            best = min(range(len(where[i])), key=cost)
            if best != pick[i]:
                load[where[i][pick[i]][0]] -= 1; load[where[i][best][0]] += 1; pick[i] = best; moved = True
    out = {i: {} for i in order}
    for c in sorted((c for c in cards if c['id'] in pick), key=lambda c: where[c['id']][pick[c['id']]][1]):
        k, at = where[c['id']][pick[c['id']]]
        out[order[k]][f"{c['set']}:{c['id']}"] = at
    return out


def by_set(ids):
    """["hsk1-02:7", "hsk1-02:9"] → {"hsk1-02": [7, 9]}"""
    out = {}
    for i in ids:
        name, n = i.split(':')
        out.setdefault(name, []).append(int(n))
    return out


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
            cur = {'id': cols[0][1:].strip(), 't': cols[1] if len(cols) == 2 else '', 'sit': '', 'can': '', 'topics': [], 'put': [], 'who': {}, 'at': [], 'ask': [], 'g': [], 'ln': ln}
            chapters.append(cur); g = None
        elif cur is None:
            raise SystemExit(f'{path.name}:{ln}: baris sebelum @')
        elif mark == '>':
            cur['sit'] = rest
        elif mark == '~':
            topic, parts = [x.strip() for x in rest.split(':')]
            cur['topics'].append((topic, parts.split('、')))
        elif mark == '^':
            cur['can'] = rest
        elif mark == '$':
            cur['put'] += rest.split()
        elif mark == ':':
            k, who = rest.split(' ', 1)
            cur['who'][int(k)] = [x.strip() for x in who.split('=')]
        elif mark == '*' and '|' not in rest:
            cur['at'] = [int(x) for x in rest.split()]
        elif mark == '*':
            k, q = rest.split(' ', 1)
            q, *opts = [x.strip() for x in q.split('|')]
            cur['ask'].append({'at': int(k), 'q': q, 'o': opts, 'ln': ln})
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


def in_parts(sizes):
    """Paragraphs of these sizes grouped into parts of about PART sentences, as even as possible: the size of each part."""
    n = max(1, round(sum(sizes) / PART))
    if n == 1 or len(sizes) <= n: return sizes if n > 1 else [sum(sizes)]
    mean = sum(sizes) / n
    best = {(0, 0): (0, [])}  # (paragraphs used, parts made) → cost, sizes
    for k in range(1, n + 1):
        for j in range(k, len(sizes) + 1):
            tries = [(best[i, k - 1][0] + (sum(sizes[i:j]) - mean) ** 2, best[i, k - 1][1] + [sum(sizes[i:j])]) for i in range(k - 1, j) if (i, k - 1) in best]
            if tries: best[j, k] = min(tries)
    return best[len(sizes), n][1]


def story_parts(c, story, errs, stats):
    """The parts of a long story and what is asked after each: ([sentences], [[[question, sentence], …], …])."""
    parts = in_parts([len(p) for p in story['ps']])
    if len(parts) == 1 and not c['at'] and not c['ask']: return None
    total = sum(parts)
    if len(c['at']) != len(story['q']): errs.append(f"* menyebut {len(c['at'])} kalimat untuk {len(story['q'])} soal bacaan")
    asked = [[k, at] for k, at in enumerate(c['at'])]
    for q in c['ask']:
        if len(q['o']) != 4 or len(set(q['o'])) != 4: errs.append(f"baris {q['ln']}: soal cerita perlu empat pilihan yang berbeda")
        size = [len(o) for o in q['o']]
        stats['qn'] += 1; stats['qlong'] += size[0] > max(size[1:]); stats['qshort'] += size[0] < min(size[1:])
        asked.append([{'q': q['q'], 'o': q['o'], 'a': 0}, q['at']])
    if any(not 1 <= at <= total for _, at in asked): errs.append('* menyebut kalimat yang tidak ada')
    out, end = [], 0
    for n in parts:
        out.append([[q, at - 1] for q, at in sorted(asked, key=lambda x: x[1]) if end < at <= end + n])
        if not out[-1]: errs.append(f'bagian {len(out)} (kalimat {end + 1}–{end + n}) belum punya soal')
        end += n
    return parts, out


def in_texts(story, words, gs, errs, stats):
    """The texts of a story made of several: (sentences of each, [[question, sentence], …] of each, what a chapter says of each)."""
    sizes, k = [], 0
    for x in story['tx']:
        sizes.append(sum(len(para) for para in story['ps'][k:k + x['p']])); k += x['p']
    lines = [s[0] for para in story['ps'] for s in para]
    asked, about, start, char = [], [], 0, 0
    for n, (x, size) in enumerate(zip(story['tx'], sizes), 1):
        end, stop = start + size, char + sum(map(len, lines[start:start + size]))
        mine = [i for i, at in words.items() if char <= at < stop]
        asked.append([[k, q['at']] for k, q in enumerate(story['q']) if start <= q['at'] < end])
        points = [g for g in gs if start <= g['s'] < end]
        if len(points) != 1: errs.append(f"teks {n} ({x['t']}): {len(points)} pola, perlu satu")
        if not asked[-1]: errs.append(f"teks {n} ({x['t']}): belum punya soal")
        if len(x['s']) > 110 or len(re.findall(r'[.?!]', x['s'])) > 2 or not x['s'].endswith('.'): errs.append(f'teks {n}: situasi satu atau dua kalimat, paling banyak 110 huruf')
        if not 6 <= len(mine) <= 20: errs.append(f'teks {n}: {len(mine)} kata')
        about.append({'t': x['t'], 'ti': x['ti'], 'd': int('by' in x), 'w': len(mine), 'k': by_set(mine)})
        start, char = end, stop
    if [g['s'] for g in gs] != sorted(g['s'] for g in gs): errs.append('urutan pola berbeda dari urutan teks')
    for q in story['q']:
        size = [len(q['o'][q['a']]), *(len(o) for k, o in enumerate(q['o']) if k != q['a'])]
        if len(size) != 4 or len(set(q['o'])) != 4: errs.append(f"soal perlu empat pilihan yang berbeda: {q['q']}")
        stats['qn'] += 1; stats['qlong'] += size[0] > max(size[1:]); stats['qshort'] += size[0] < min(size[1:])
    return sizes, asked, about


def main():
    check = '--check' in sys.argv
    stories = {s['bab']: s for s in load('readings.json') if s.get('bab')}
    points = {p['id']: p for p in load('grammar.json')['pts']}
    sets = {d['id']: d for d in load('decks/index.json')['decks']}
    syllabus = json.loads((ROOT / 'scripts/bab/topik.json').read_text())
    problems, stats = 0, dict.fromkeys(('n', 'long', 'short', 'qn', 'qlong', 'qshort'), 0)
    first, files = {}, {}  # the first block of each point, the chapters of each level
    answers, gaps = answers_of('grammar', 'bab'), []
    for f in sorted((ROOT / 'scripts/bab').glob('hsk*.txt')):
        lv = int(f.stem[3:])
        out = files[lv] = []
        names, chapters = parse(f)
        want = [c['id'] for c in chapters]
        if want != sorted(i for i in stories if i.startswith(f'hsk{lv}-')):
            print(f'{f.name}: bab tidak lengkap atau tidak berurutan'); problems += 1
        titles = [c['t'] for c in chapters]
        if not all(titles) or len(set(titles)) < len(titles): print(f'{f.name}: judul bab kosong atau dobel'); problems += 1
        lost = []
        share = share_words(lv, want, stories, sets, {c['id']: c['put'] for c in chapters}, lost)
        for e in lost: print('   ', e); problems += 1
        words = {f"{i}:{c['id']}": c['h'] for i in sets if i.startswith(f'hsk{lv}-') for c in json.loads((ROOT / 'web/decks' / sets[i]['file']).read_text())['cards']}
        open_topics = {(t, x) for t, subs in syllabus[str(lv)].items() for x in subs}
        # Names and the few words above the level: the glossaries of all stories of this level, for the short ones.
        every = {h: v for i in want if i in stories for h, v in stories[i]['gl'].items() if len(h) > 1 or h not in LEVEL}
        taught = {h for p in points.values() if p['lv'] <= lv for h in p['gl']}
        used = set()
        for c in chapters:
            errs, above, report = [], {}, {'poly': [], 'unknown': set()}
            story = stories.get(c['id'])
            if not story: raise SystemExit(f"{f.name}:{c['ln']}: {c['id']} tidak punya cerita")
            for topic, parts in c['topics']:
                for part in parts:
                    hit = {(t, x) for t, x in ((t, x) for t, subs in syllabus[str(lv)].items() for x in subs) if t == topic and part in x}
                    if not hit: errs.append(f'bukan topik silabus: {topic}: {part}')
                    open_topics -= hit
            if not c['topics']: errs.append('belum punya topik (~)')
            if not c['can'] or len(c['can']) > 75 or not c['can'][0].islower() or c['can'].endswith('.'): errs.append('^ perlu satu frasa paling banyak 75 huruf, huruf kecil, tanpa titik')
            lines = [s for para in story['ps'] for s in para]
            names_gl = {h: v for h, v in every.items() if v[0][0].isupper()}
            gl = {h: v for g in c['g'] for h, v in points.get(g['p'], {'gl': {}})['gl'].items()}
            gl.update({**(every if lv < 4 else names_gl), **story['gl']})
            if not c['sit'] or len(c['sit']) > 110 or len(re.findall(r'[.?!]', c['sit'])) > 2:
                errs.append('situasi: satu atau dua kalimat, paling banyak 110 huruf')

            def words_of(toks):
                for w, _ in toks:
                    if HAN.match(w[0]) and w not in gl and LEVEL.get(w, 9) > lv: above[w] = LEVEL.get(w, 9)
                return toks

            gs = []
            for g in c['g']:
                at, p = f"baris {g['ln']}", points.get(g['p'])
                if not p or p['lv'] > lv: errs.append(f"{at}: {g['p']} bukan pola HSK {lv} atau di bawahnya"); continue
                used.add(g['p'])
                old = first.setdefault(g['p'], g)
                if old is not g and not g['n']: g['n'] = old['n']
                if old is not g and not g['pat']: g['pat'] = old['pat']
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
                if any(re.search(r'[_{}\[\]]', s) for s in (g['w'], g['t'], g['pat'], q, *g['n'], g['line']['tr'], *(e['tr'] for e in g['own']))): errs.append(f'{at}: tanda _ [ ] {{ }} di teks biasa')
                size = [len(re.findall(HAN, bare(o))) for o in opts]
                stats['n'] += 1; stats['long'] += size[0] > max(size[1:]); stats['short'] += size[0] < min(size[1:])
                x = []
                for i in g['idx']:
                    if i >= len(p['ex']): errs.append(f'{at}: contoh {i} tidak ada'); continue
                    x.append(p['ex'][i])
                for e in g['own']:
                    one, bad = build_question(e, gl, report, answers)
                    errs += bad
                    if one: above.update(above_level(one, gl, taught, lv)); x.append(one)
                gaps += x
                if not x: errs.append(f'{at}: tanpa soal isian')
                gs.append({'p': g['p'], 'w': g['w'], 't': g['t'], 'n': g['n'], 'pat': g['pat'], 's': k,
                           'ex': [zh, words_of(toks), g['line']['tr'], keys],
                           'q': [q, [[bare(o), words_of(tokens(o, gl, report))] for o in opts]], 'x': x})
            who = speakers(story, names, c['who'], errs) if lv < 4 else {}
            texts = None
            if 'tx' in story:
                if c['at'] or c['ask'] or c['who']: errs.append('cerita berisi beberapa teks: soal dan pembicara ditulis di ceritanya')
                *parts, texts = in_texts(story, share[c['id']], gs, errs, stats)
            else: parts = story_parts(c, story, errs, stats)
            print(f"{c['id']} {c['t']} · {story['t']} ({len(share[c['id']])} kata): {' · '.join(g['w'] for g in gs)} ({len(gs) + sum(len(g['x']) for g in gs)} soal)" + (f" · kata per teks {' '.join(str(x['w']) for x in texts)}, hanzi {story['n']}" if texts else ''))
            if above: errs.append('DI ATAS LEVEL: ' + ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items()))
            if report['unknown']: errs.append('TIDAK DI KAMUS: ' + ' '.join(sorted(report['unknown'])))
            for key in ('di', 'dei', 'guo'):
                if report.get(key): errs.append('地, 得 atau 过 belum ditandai: ' + ' | '.join(dict.fromkeys(report[key])))
            if report.get('dua'): errs.append('dua bacaan, tandai mis. 长{cháng} atau 长{zhǎng}: ' + ' | '.join(dict.fromkeys(report['dua'])))
            if report.get('tanda'): errs.append('tanda bacaan bertentangan dengan katanya, beri _ sesudahnya: ' + ' | '.join(dict.fromkeys(report['tanda'])))
            seen = [(g['p'], g['w']) for g in gs]
            if len(set(seen)) < len(seen): errs.append('pola yang sama dua kali dalam satu bab')
            for e in errs: print('   ', e); problems += 1
            if '-v' in sys.argv:
                for r in report['poly']: print('   ', r)
            out.append({'id': c['id'], 'lv': lv, 'n': len(out) + 1, 't': c['t'], 'can': c['can'], 'w': len(share[c['id']]), 'k': by_set(share[c['id']]), 'h': ' '.join(words[i] for i in share[c['id']]),
                        'r': story['id'], 'rt': story['t'], 'ri': story['ti'], 'sit': c['sit'], 'who': who, **({'c': parts[0], 'cq': parts[1]} if parts else {}), **({'tx': texts} if texts else {}), 'g': gs})
        miss = [i for i, p in points.items() if p['lv'] == lv and i not in used]
        if miss: print(f'HSK {lv}: pola yang belum dipakai:', ' '.join(miss)); problems += 1
        gone = [t for t, subs in syllabus[str(lv)].items() if all((t, x) in open_topics for x in subs)]
        if gone: print(f'HSK {lv}: topik silabus tanpa bab:', ' '.join(gone)); problems += 1
        part = sorted(x for x in open_topics if x[0] not in gone)
        total = sum(map(len, syllabus[str(lv)].values()))
        print(f"HSK {lv}: {len(out)} bab, {sum(c['w'] for c in out)} kata ({min(c['w'] for c in out)}–{max(c['w'] for c in out)} per bab), {total - len(open_topics)} dari {total} subtopik silabus", '· belum: ' + ' '.join(f'{t}/{x}' for t, x in part) if part else '')
    # The right answer must not stand out by its length.
    for q, what in (('', 'tata bahasa'), ('q', 'cerita')):
        for key in ('long', 'short'):
            share = stats[q + key] / max(1, stats[q + 'n'])
            print(f"soal {what}: jawaban benar satu-satunya yang ter{'panjang' if key == 'long' else 'pendek'} {share:.0%}")
            if share > .4: problems += 1
    for share, what in zip(leaks(gaps), ('panjang', 'pendek')):
        print(f'soal isian: jawaban benar satu-satunya yang ter{what} {share:.0%}')
        if share > .4: problems += 1
    if check: sys.exit(1 if problems else 0)
    for lv, out in files.items():
        path = ROOT / f'web/lessons-{lv}.json'
        path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
        print(f'{len(out)} bab → {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)')
    print(f'{problems} masalah')


if __name__ == '__main__':
    main()
