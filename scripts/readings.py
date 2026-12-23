#!/usr/bin/env python3
"""Builds web/readings.json from scripts/readings/hsk*.txt.

  python3 scripts/readings.py          # build + report words above the passage's level
  python3 scripts/readings.py --check  # same report, exit 1 on any problem, write nothing

Source format (one passage per "@" block):
  @ h1-01 | 我的家 | Keluarga saya
  ! 小明 | Xiǎo Míng | Xiaoming (nama orang)    glossary: names and the few words above the level
  我叫小明。 | Nama saya Xiaoming.              one sentence per line: hanzi | Indonesian
  (blank line)                                  new paragraph
  ? Pertanyaan? | *jawaban benar | salah | salah
A word can carry its reading in braces when the dictionary has several: 长{zhǎng}.

Words are split by forward longest match on web/dict.json (as the app does); a word's pinyin comes
from the dictionary, and pypinyin (pip install pypinyin) picks between readings when there are
several. Every such choice is printed so it can be checked by eye.
"""
import json, re, sys, unicodedata
from pathlib import Path
from pypinyin import pinyin, Style

ROOT = Path(__file__).resolve().parent.parent
DICT = json.loads((ROOT / 'web/dict.json').read_text())
LEVEL, READ = {}, {}
for h, rows in DICT.items():
    for p, m, s in rows:
        g = re.match(r'hsk(\d)', s)
        if g: LEVEL[h] = min(LEVEL.get(h, 9), int(g[1]))
        for r in p.split('/'):
            r = r.strip()
            if r and r not in READ.setdefault(h, []): READ[h].append(r)
MAXLEN = max(len(k) for k in DICT)
HAN = re.compile('[\u3400-\u9fff\uf900-\ufaff]')
PUNCT = {'。': '.', '，': ',', '？': '?', '！': '!', '：': ':', '；': ';', '、': ',', '“': '“', '”': '”', '（': '(', '）': ')', '…': '…', '—': '—', '《': '«', '》': '»'}
# pypinyin often guesses these wrong (游得很快 → dé, 很长时间 → zhǎng); use the common reading and
# mark the exceptions in the source with braces, e.g. 吃惊地{de}, 长{zhǎng}大.
DE_BEFORE = set('我 你 他 她 它 我们 你们 他们 她们 咱们 大家 都 还 就 也 又 可 只 总 才 先 那 那么 所以 而且 最后 没有 没 不 一定 必须 恐怕 今天 明天 现在 马上 还是 是 总是'.split())
PREFER = {'得': 'de', '长': 'cháng', '地方': 'dìfang', '地': 'dì', '谁': 'shéi'}


def bare(p):
    return unicodedata.normalize('NFD', p).encode('ascii', 'ignore').decode().lower().replace(' ', '').replace("'", '')


def first_tone(p):
    """Tone (1-4) of the first marked vowel in a pinyin word like 'zhīdào', 5 if none."""
    for ch in p.lower():
        for k, group in enumerate(('āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ')):
            if ch in group: return k + 1
    return 5


SPLIT_BEFORE = {('有时', '间'), ('十分', '钟'), ('不同', '意')}


def segment(text, gl):
    """Forward longest match; '_' in the source forces a word break (每_天上午 → 每 天 上午)."""
    if '_' in text:
        return [w for part in text.split('_') for w in segment(part, gl)]
    has = lambda w: w in DICT or w in gl
    maxlen = max([MAXLEN] + [len(k) for k in gl])
    i, out = 0, []
    while i < len(text):
        if not HAN.match(text[i]):
            j = i
            while j < len(text) and not HAN.match(text[j]): j += 1
            out.append(text[i:j]); i = j; continue
        n = min(maxlen, len(text) - i)
        while n > 1 and not (all(HAN.match(c) for c in text[i:i + n]) and has(text[i:i + n])): n -= 1
        # Longest match is wrong here: 有时+间 → 有 时间, 十分+钟 → 十 分钟, 不同+意 → 不 同意.
        if (text[i:i + n], text[i + n:i + n + 1]) in SPLIT_BEFORE: n = 1
        out.append(text[i:i + n]); i += n
    return out


def parse(path):
    passages, cur, para = [], None, []
    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if line.startswith('#'): continue
        if line.startswith('@'):
            if cur:
                if para: cur['ps'].append(para)
                passages.append(cur)
            pid, t, ti = [x.strip() for x in line[1:].split('|')]
            cur, para = {'id': pid, 'lv': int(pid[1]), 't': t, 'ti': ti, 'gl': {}, 'ps': [], 'q': []}, []
            # Cerita bab: id b<level>-<bab>, terikat ke set kartu hsk<level>-<bab>.
            if pid.startswith('b'): cur['bab'] = f"hsk{pid[1:]}"
        elif not line:
            if cur and para: cur['ps'].append(para); para = []
        elif line.startswith('!'):
            h, p, m = [x.strip() for x in line[1:].split('|')]
            cur['gl'][h] = [p, m]
        elif line.startswith('?'):
            q, *opts = [x.strip() for x in line[1:].split('|')]
            a = next(i for i, o in enumerate(opts) if o.startswith('*'))
            cur['q'].append({'q': q, 'o': [o.lstrip('*') for o in opts], 'a': a})
        else:
            zh, tr = [x.strip() for x in line.split('|')]
            para.append([zh, tr])
    if cur:
        if para: cur['ps'].append(para)
        passages.append(cur)
    return passages


def tokens(zh, gl, report):
    forced = {}
    def keep(m):  # key: index (in the text without braces) of the word's last character
        forced[len(re.sub(r'\{[^}]*\}', '', zh[:m.start()]).replace('_', '')) - 1] = m.group(1); return ''
    plain = re.sub(r'\{([^}]*)\}', keep, zh)
    # pypinyin over the whole sentence picks readings from context (了/还/得/长 ...).
    ctx = [x[0] for x in pinyin(plain.replace('_', ''), style=Style.TONE, errors=lambda s: [[c] for c in s])]
    out, pos, fixed = [], 0, set()
    words = segment(plain, gl)
    plain = plain.replace('_', '')
    for k, w in enumerate(words):
        start, pos = pos, pos + len(w)
        if not HAN.match(w[0]):
            out.append([w, ''.join(PUNCT.get(c, c) for c in w)]); continue
        end = start + len(w) - 1
        if end in forced: p = forced[end]; fixed.add(len(out))
        elif w in gl: p = gl[w][0]
        elif w in PREFER:
            p = PREFER[w]
        elif w in READ:
            rs = READ[w]
            p = rs[0]
            if len(rs) > 1:
                guess = ''.join(ctx[start:pos])
                hit = [r for r in rs if bare(r) == bare(guess)]
                hit2 = [r for r in hit if r.replace(' ', '') == guess] or hit
                p = hit2[0] if hit2 else rs[0]
                report['poly'].append(f'{w}: {"/".join(rs)} → {p}   ({plain})')
        else:
            report['unknown'].add(w); p = ''.join(ctx[start:pos])
        out.append([w, p])
    # 地 alone is the particle de (慢慢地走) or the noun dì (地上, 一地); only 地上/下/里/面 or a
    # following punctuation mark is taken as dì without a mark. Everything else needs 地{de} or 地{dì}.
    for k, (w, p) in enumerate(out):
        if w != '地' or k in fixed: continue
        nxt = out[k + 1][0] if k + 1 < len(out) else '。'
        if HAN.match(nxt[0]) and nxt[0] not in '上下里面':
            report.setdefault('di', []).append(''.join(t[0] for t in out[max(0, k - 3):k + 3]))
    # 了 right after 不 is the complement liǎo (吃不了, 忘不了), not the particle le.
    for k, (w, p) in enumerate(out):
        if w == '了' and k and out[k - 1][0] == '不' and k not in fixed: out[k][1] = 'liǎo'
    # 得 is de after a verb or adjective (跑得快), but děi (must) or dé (get) after a pronoun, an
    # adverb or at the start of a clause (我们得走了, 还得去, 得出结论): those need a mark.
    for k, (w, p) in enumerate(out):
        if w != '得' or k in fixed: continue
        prev = out[k - 1][0] if k else '。'
        if not HAN.match(prev[0]) or prev in DE_BEFORE:
            report.setdefault('dei', []).append(''.join(t[0] for t in out[max(0, k - 3):k + 3]))
    # 要不要 comes apart as 要 + 不要: the same question as 去不去 below, with the same toneless bu.
    for k, (w, p) in enumerate(out):
        if k and w[0] == '不' and w[1:] == out[k - 1][0]: out[k][1] = 'bu' + p[2:]
    # 不 and 一 change tone before a 4th tone (bú qù, yí gè), as textbooks print them.
    for k, (w, p) in enumerate(out):
        if w not in ('不', '一') or k + 1 >= len(out) or k in fixed: continue
        nxt = out[k + 1][1]
        if not nxt or not HAN.match(out[k + 1][0][0]): continue
        t = [first_tone(nxt)]
        prev = out[k - 1][0] if k else ''
        # Between a repeated word both lose their tone (去不去, 看一看), but not in 一个一个 or 一动不动.
        if prev and prev == out[k + 1][0] and (k < 2 or out[k - 2][0] != '一'):
            out[k][1] = 'bu' if w == '不' else 'yi'; continue
        if w == '不' and t == [4]: out[k][1] = 'bú'
        if w == '一' and not re.search(r'[第十零期]$', prev) and out[k + 1][0][0] not in '月号日年点十':
            out[k][1] = 'yí' if t == [4] or nxt == 'ge' else 'yì' if t and t[0] in (1, 2, 3) else 'yī'
    for t in out:  # capital letter at the start of the sentence
        if t[1] and HAN.match(t[0][0]):
            t[1] = t[1][0].upper() + t[1][1:]; break
    return out


def main():
    check = '--check' in sys.argv
    allp, problems = [], 0
    files = sorted((ROOT / 'scripts/readings').glob('hsk*.txt')) + sorted((ROOT / 'scripts/readings').glob('bab*.txt'))
    for f in files:
        for ps in parse(f):
            report = {'poly': [], 'unknown': set()}
            above = {}
            for para in ps['ps']:
                for s in para:
                    toks = tokens(s[0], ps['gl'], report)
                    s[0] = re.sub(r'\{[^}]*\}', '', s[0]).replace('_', '')
                    s.insert(1, toks)
                    for w, p in toks:
                        if HAN.match(w[0]) and w not in ps['gl'] and LEVEL.get(w, 9) > ps['lv']:
                            above[w] = LEVEL.get(w, 9)
            n = sum(len(re.findall(HAN, s[0])) for para in ps['ps'] for s in para)
            ps['n'] = n
            print(f"{ps['id']} {ps['t']}: {n} hanzi, {len(ps['q'])} soal, glosarium {len(ps['gl'])}")
            if 'bab' in ps:
                deck = json.loads((ROOT / f"web/decks/hsk/{ps['bab']}.json").read_text())
                used = {w for para in ps['ps'] for s in para for w, _ in s[1]}
                text = ''.join(s[0] for para in ps['ps'] for s in para)
                want = [c['h'] for c in deck['cards']]
                got = [w for w in want if w in used or w in text]
                ps['bt'] = re.sub(r'^HSK \d · ', '', deck['title'])
                print(f"   kata bab: {len(got)}/{len(want)}", '' if '-v' not in sys.argv else 'belum: ' + ' '.join(w for w in want if w not in got))
            if above: print('   DI ATAS LEVEL:', ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items())); problems += 1
            if report['unknown']: print('   TIDAK DI KAMUS:', ' '.join(sorted(report['unknown']))); problems += 1
            if report.get('di'): print('   地 de/dì? tandai 地{de} atau 地{dì}:', ' | '.join(report['di'])); problems += 1
            if report.get('dei'): print('   得 děi/dé? tandai 得{děi}, 得{dé} atau 得{de}:', ' | '.join(report['dei'])); problems += 1
            if '-v' in sys.argv:
                for x in report['poly']: print('   ', x)
            if len(ps['q']) < 2: print('   KURANG SOAL'); problems += 1
            allp.append(ps)
    ids = [p['id'] for p in allp]
    assert len(ids) == len(set(ids)), 'id ganda'
    if check:
        sys.exit(1 if problems else 0)
    out = ROOT / 'web/readings.json'
    out.write_text(json.dumps(allp, ensure_ascii=False, separators=(',', ':')))
    print(f'{len(allp)} bacaan → {out.relative_to(ROOT)} ({out.stat().st_size // 1024} KB), {problems} masalah')


if __name__ == '__main__':
    main()
