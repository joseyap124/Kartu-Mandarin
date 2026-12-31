#!/usr/bin/env python3
"""Builds web/readings.json from scripts/readings/hsk*.txt (extra texts) and bab*.txt (the story of each chapter).

  python3 scripts/readings.py          # build + report words above the passage's level
  python3 scripts/readings.py --check  # same report, exit 1 on any problem, write nothing

Source format (one passage per "@" block):
  @ h1-01 | 我的家 | Keluarga saya
  ! 小明 | Xiǎo Míng | Xiaoming (nama orang)    glossary: names and the few words above the level; above the first "@"
                                                it serves every story of the file that uses the word
  我叫小明。 | Nama saya Xiaoming.              one sentence per line: hanzi | Indonesian
  (blank line)                                  new paragraph
  ? Pertanyaan? | *jawaban benar | salah | salah
A word can carry its reading in braces when the dictionary has several: 长{zhǎng}.
The story b2-23 in bab2.txt belongs to chapter hsk2-23; the chapter's number and title come from scripts/bab/hsk2.txt.

A story can be made of several texts, dialogues and short passages (HSK 1–4), each with its own title and questions:
  & 安妮 = Ani | p                              a speaker: hanzi, name shown, voice (l man, k older man, p woman,
                                                q another woman, n older woman, a child: lib/voice.js); for the whole file
  == 在操场上 | Di lapangan | Ani menunggu …     a text: title | its meaning | the situation, one or two short sentences
  安妮：你好！ | Halo!                            a line of a dialogue; lines without a name go on with the same speaker
  ? 3 | Pertanyaan? | *jawaban | salah | …      a question about this text, answered in its sentence 3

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
# 过 is the particle guo after these words (去过, 吃过饭了) and the verb guò after those, where it means past, over or
# to spend (接过钥匙, 都过不去, 怎么过生日), as it is at the start of a clause. After any other word it needs a mark.
GUO_AFTER = set('去 来 看 听 说 学 吃 喝 见 读 问 做 写 想 用 坐 住 停 赢 唱 拍 买 教 当 找 试 穿 打 玩 下 讲 修 败 杀 骗 握 有 怪 煎 疼 答应 离开 发生 检测 工作 寂寞 到 进 出 变 烧 泡 戴 起来 回来'.split())
GUO4_AFTER = set('走 跑 冲 挤 翻 划 接 转 抢 我 你 他 她 我们 你们 他们 也 都 再 先 要 能 会 刚 怎么 一起 好好 安心 现在 以后 可是 因为 上 里 月 日子 北京 雅加达 山山 迪拉 位 只 车 客车'.split())
# 不 between one of these verbs and one of these results is "cannot" and has no tone: 听不懂 tīng bu dǒng, 上不去 shàng bu qù.
CANNOT = (set('听 看 吃 找 说 买 卖 睡 想 站 走 跑 坐 起 进 出 上 下 回 过 拿 做 写 学 记 忘 离 分 放 跟 用 停 合 忍 止 张 打 开 关 比 摆 到 动 去 来 差 错 结 抓 收 折 弹 骑 逃 叫 显 闲 联系 承受 控制 说明 说服 支撑 负担'.split()),
          set('上 下 了 住 出 到 动 开 掉 完 懂 见 清 清楚 起 着 来 去 好 出来 起来 下来 进来 回来 过来 出去 上去 下去 进去 回去 过去'.split()))
PREFER = {'得': 'de', '长': 'cháng', '地方': 'dìfang', '地': 'dì', '谁': 'shéi', '还': 'hái', '行': 'xíng', '难': 'nán'}
# One character with two common readings and no word around it to decide: 长 (cháng long, zhǎng to grow), 只 (zhǐ only,
# zhī a measure word), 种 (zhǒng kind, zhòng to plant) … pypinyin's guess was wrong here in 150 sentences, and both
# readings are in the dictionary, so no later check can see it. Each of them must be marked in the source: 长{zhǎng}.
MARKED = set('长只种干假数倒转落划炸吐晕量调空当结称露为背处钻场')
# 还 is hái (still, also) unless marked, even when the glossary of a chapter teaches 还 huán (to give back); but before one of
# these words it may as well be huán (还给他一杯茶 also gives, 还给他 gives back; 还你就是了), and so may 行 after a number
# (一行字 háng, a line). There it must be marked too. The same goes for 行 xíng and 难 nán.
ALONE = set('还行难')
HUAN_BEFORE = set('给 了 钱 书 债 款 贷款 房贷 完 清 上 你 我 他 她 您 你的 我的 他的 她的 伞 盘子'.split())
# 着 is zháo as a result (睡着, 吓着) and zhe while something goes on; after 不 it is always zháo (睡不着).
ZHAO_AFTER = set('睡 吓 累 冻 饿 烫 猜 找 够 点'.split())


def bare(p):
    return unicodedata.normalize('NFD', p).encode('ascii', 'ignore').decode().lower().replace(' ', '').replace("'", '')


def first_tone(p):
    """Tone (1-4) of the first marked vowel in a pinyin word like 'zhīdào', 5 if none."""
    for ch in p.lower():
        for k, group in enumerate(('āēīōūǖ', 'áéíóúǘ', 'ǎěǐǒǔǚ', 'àèìòùǜ')):
            if ch in group: return k + 1
    return 5


SPLIT_BEFORE = {('有时', '间'), ('十分', '钟'), ('不同', '意'), ('好多', '了'), ('好不', '好'), ('学会', '了')}
COUNTS = '一二三四五六七八九十百千两几多每半'  # after one of these 个人 is 个 + 人 (每个人, 十几个人), not 个人 "personal"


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
        # Longest match is wrong here: 有时+间 → 有 时间, 十分+钟 → 十 分钟, 不同+意 → 不 同意,
        # 好多+了 → 好 多 了 (much better, not "many"), 好不+好 → 好 不 好, 学会+了 → 学 会 了 (not the learned society).
        if (text[i:i + n], text[i + n:i + n + 1]) in SPLIT_BEFORE: n = 1
        if text[i:i + n] == '不见' and out and out[-1] in ('看', '听'): n = 1  # 看不见 (cannot see), not 不见 (gone)
        if text[i:i + n] == '个人' and out and out[-1][-1] in COUNTS:
            out.append('个'); i += 1
            if text[i:i + 2] not in ('人选', '人物', '人生', '人员'): out.append('人'); i += 1  # 一个人才 = 一 个 人 才
            continue
        out.append(text[i:i + n]); i += n
    return out


def chapters(lv):
    """{chapter id: (number, title)} of a level, from the "@ hsk2-03 | Rumah makan" lines of scripts/bab, in their order."""
    text = (ROOT / f'scripts/bab/hsk{lv}.txt').read_text()
    return {i: (n, t.strip()) for n, (i, t) in enumerate(re.findall(r'^@ (hsk\d-\d\d) \| (.+)$', text, re.M), 1)}


def parse(path):
    passages, cur, para, voices, now = [], None, [], {}, None
    common = {}  # the glossary above the first story, for every story of the file that uses it

    def turn():  # the paragraph read so far is finished
        nonlocal para
        if para:
            cur['ps'].append(para)
            if 'tx' in cur: cur['tx'][-1]['by'].append(now)
        para = []

    for ln, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if line.startswith('#'): continue
        if line.startswith('@'):
            if cur: turn(); passages.append(cur)
            pid, t, ti = [x.strip() for x in line[1:].split('|')]
            cur, para = {'id': pid, 'lv': int(pid[1]), 't': t, 'ti': ti, 'gl': {}, 'ps': [], 'q': []}, []
            # Cerita bab: b<level>-<bab> milik bab hsk<level>-<bab>. Yang ada di hsk*.txt adalah bacaan tambahan.
            if path.name.startswith('bab'): cur['bab'] = f"hsk{pid[1:]}"
            now = None
        elif line.startswith('&'):
            hz, name = [x.strip() for x in line[1:].split('=')]
            voices[hz] = [x.strip() for x in name.split('|')]
            if len(voices[hz]) != 2 or voices[hz][1] not in tuple('lkpqna'): raise SystemExit(f'{path.name}:{ln}: suara l, k, p, q, n, atau a: {line}')
        elif line.startswith('=='):
            turn(); now = None
            t, ti, sit = [x.strip() for x in line[2:].split('|')]
            if re.search(r'[_{}]', t): raise SystemExit(f'{path.name}:{ln}: judul ditampilkan apa adanya, tanpa _ atau {{}}: {line}')
            cur.setdefault('tx', []).append({'t': t, 'ti': ti, 's': sit, 'by': []})
        elif not line:
            if cur and not now: turn()
        elif line.startswith('!'):
            h, p, m = [x.strip() for x in line[1:].split('|')]
            (cur['gl'] if cur else common)[h] = [p, m]
        elif line.startswith('?'):
            q, *opts = [x.strip() for x in line[1:].split('|')]
            at = {}
            if 'tx' in cur:  # which text, and which of its sentences answers it
                turn()
                at = {'at': [len(cur['tx']) - 1, int(q)]}; q = opts.pop(0)
            a = next(i for i, o in enumerate(opts) if o.startswith('*'))
            cur['q'].append({'q': q, 'o': [o.lstrip('*') for o in opts], 'a': a, **at})
        else:
            zh, tr = [x.strip() for x in line.split('|')]
            who, colon, said = zh.partition('：')
            if 'tx' in cur and colon and who in voices:
                turn(); now, zh = who, said
            para.append([zh, tr])
    if cur: turn(); passages.append(cur)
    for p in passages:
        if 'tx' in p: in_texts(p, voices, path)
        if common:
            every = {**common, **p['gl']}
            used = {w for t in [s[0] for para in p['ps'] for s in para] + list(p.get('by', ())) for w in segment(re.sub(r'\{[^}]*\}', '', t), every)}
            p['gl'].update({h: v for h, v in common.items() if h in used and h not in p['gl']})
    return passages


def in_texts(p, voices, path):
    """The texts of a story: how many paragraphs each has, who says them, and the sentence of the story that answers each question."""
    start = [0]  # the first sentence of each text
    k = 0
    for x in p['tx']:
        x['p'] = len(x['by']); k += x['p']
        start.append(sum(len(para) for para in p['ps'][:k]))
        if not any(x['by']): del x['by']
        elif not all(x['by']): raise SystemExit(f"{path.name}: {p['id']} {x['t']}: baris sebelum pembicara pertama")
    for q in p['q']:
        text, n = q['at']
        q['at'] = start[text] + n - 1
        if not start[text] <= q['at'] < start[text + 1]: raise SystemExit(f"{path.name}: {p['id']}: soal menunjuk kalimat yang tidak ada: {q['q']}")
    p['by'] = {hz: voices[hz] for hz in dict.fromkeys(b for x in p['tx'] for b in x.get('by', ()))}


TWICE = set('看听说问想试走坐聊拍摸摇挠尝帮等讲学开转谈读写玩找猜查')  # not 画画, 数数: verb and object


# What stands next to a family name: 小张, 他姓高, 高会计, 钱教授.
NAME_AFTER = {'小', '老', '姓'}
TITLES = set('会计 经理 教授 老师 医生 大夫 律师 师傅 大爷 阿姨 先生 女士 老板 主任 总'.split())


def toneless(p):
    """The syllable without its tone mark (ü keeps its dots)."""
    return unicodedata.normalize('NFC', re.sub('[\u0300\u0301\u0304\u030c]', '', unicodedata.normalize('NFD', p)))


def tokens(zh, gl, report, cap=True):
    """[[word, pinyin], …] of a sentence, its first word with a capital letter unless `cap` is false."""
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
        # A mark after a word of several characters is the reading of the whole word (便宜{piányi}); one of a single
        # syllable (各种{zhǒng}) only says how its last character is read, which the dictionary already knows.
        if end in forced and (len(w) == 1 or len(re.findall('[aeiouü]+', bare(forced[end]))) > 1): p = forced[end]; fixed.add(len(out))
        elif w in gl and w not in ALONE: p = gl[w][0]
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
        # A mark inside a longer word is not used: right in 长{zhǎng}大, but 地{de}点头 was cut as 地点|头 and needs a _.
        for i in range(start, end + 1):
            if i in forced and forced[i] not in p.lower():
                report.setdefault('tanda', []).append(f'{plain[max(0, start - 3):start]}[{w} {p}]{plain[pos:pos + 3]} ({plain[i]}{{{forced[i]}}})')
        out.append([w, p])
    # A repeated verb loses the tone of its second half (看看 kàn kan), but not in 走走停停.
    twice = lambda k: 0 < k < len(out) and out[k][0] == out[k - 1][0]
    for k, (w, p) in enumerate(out):
        if w in TWICE and twice(k) and k not in fixed and not twice(k - 2) and not twice(k + 2): out[k][1] = toneless(p)
    # A family name that is also a word (高, 钱, 张) is the name only next to 小/老/姓 or a title: 工资不高 needs 高{gāo}.
    for k, (w, p) in enumerate(out):
        if k in fixed or len(w) > 1 or w not in gl or w not in READ or not p[:1].isupper(): continue
        if (out[k - 1][0] if k else '') not in NAME_AFTER and (out[k + 1][0] if k + 1 < len(out) else '') not in TITLES:
            report.setdefault('nama', []).append(''.join(t[0] for t in out[max(0, k - 3):k + 3]))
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
    for k, (w, p) in enumerate(out):
        if k in fixed or w not in MARKED and w not in '着还行': continue
        prev = out[k - 1][0] if k else ''
        if w == '还' and (out[k + 1][0] if k + 1 < len(out) else '') not in HUAN_BEFORE or w == '行' and not re.search('[一二两三四五六七八九十几每这那]$', prev): continue
        if w == '着' and prev == '不': out[k][1] = 'zháo'
        elif w != '着' or prev in ZHAO_AFTER:
            report.setdefault('dua', []).append(''.join(t[0] for t in out[max(0, k - 2):k]) + f'[{w}]' + ''.join(t[0] for t in out[k + 1:k + 3]))
    # 得 is de after a verb or adjective (跑得快), but děi (must) or dé (get) after a pronoun, an
    # adverb or at the start of a clause (我们得走了, 还得去, 得出结论): those need a mark.
    for k, (w, p) in enumerate(out):
        if w != '得' or k in fixed: continue
        prev = out[k - 1][0] if k else '。'
        if not HAN.match(prev[0]) or prev in DE_BEFORE:
            report.setdefault('dei', []).append(''.join(t[0] for t in out[max(0, k - 3):k + 3]))
    for k, (w, p) in enumerate(out):
        if w != '过' or k in fixed: continue
        prev = out[k - 1][0] if k else '。'
        out[k][1] = 'guo' if prev in GUO_AFTER else 'guò'
        if HAN.match(prev[0]) and prev not in GUO_AFTER | GUO4_AFTER:
            report.setdefault('guo', []).append(''.join(t[0] for t in out[max(0, k - 3):k + 3]))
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
        # The same question with a longer word (下不下雨), and "cannot": 听不懂, 看不见.
        if w == '不' and prev and (prev != out[k + 1][0] and out[k + 1][0].startswith(prev) or prev != out[k + 1][0] and prev in CANNOT[0] and out[k + 1][0] in CANNOT[1]):
            out[k][1] = 'bu'; continue
        if w == '不' and t == [4]: out[k][1] = 'bú'
        if w == '一' and not re.search(r'[第十零期]$', prev) and out[k + 1][0][0] not in '月号日年点十':
            out[k][1] = 'yí' if t == [4] or nxt == 'ge' else 'yì' if t and t[0] in (1, 2, 3) else 'yī'
    for t in out if cap else ():  # capital letter at the start of the sentence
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
                num, title = chapters(ps['lv']).get(ps['bab'], (0, ''))
                if not num: print('   BUKAN BAB: tidak ada di scripts/bab'); problems += 1
                ps['bt'] = f'Bab {num}: {title}'
            lines = [''.join(re.findall(HAN, s[0])) for para in ps['ps'] for s in para]
            twice = [b for a, b in zip(lines, lines[1:]) if min(len(a), len(b)) >= 8 and (a in b or b in a)]  # a line pasted twice
            if twice: print('   KALIMAT DUA KALI:', ' | '.join(twice)); problems += 1
            if above: print('   DI ATAS LEVEL:', ' '.join(f'{w}({l if l < 9 else "-"})' for w, l in above.items())); problems += 1
            if report['unknown']: print('   TIDAK DI KAMUS:', ' '.join(sorted(report['unknown']))); problems += 1
            if report.get('di'): print('   地 de/dì? tandai 地{de} atau 地{dì}:', ' | '.join(report['di'])); problems += 1
            if report.get('dei'): print('   得 děi/dé? tandai 得{děi}, 得{dé} atau 得{de}:', ' | '.join(report['dei'])); problems += 1
            if report.get('nama'): print('   nama marga atau kata biasa? tandai mis. 高{gāo}:', ' | '.join(report['nama'])); problems += 1
            if report.get('guo'): print('   过 guo/guò? tandai 过{guo} atau 过{guò}:', ' | '.join(report['guo'])); problems += 1
            if report.get('dua'): print('   dua bacaan, tandai mis. 长{cháng} atau 长{zhǎng}:', ' | '.join(report['dua'])); problems += 1
            if report.get('tanda'): print('   tanda bacaan bertentangan dengan katanya, beri _ sesudahnya:', ' | '.join(report['tanda'])); problems += 1
            if '-v' in sys.argv:
                for x in report['poly']: print('   ', x)
            if len(ps['q']) < 2: print('   KURANG SOAL'); problems += 1
            for hz in ps.get('by', {}):
                if any(w not in ps['gl'] and w not in DICT for w in segment(hz, ps['gl'])): print(f'   PEMBICARA TANPA GLOSARIUM: {hz}'); problems += 1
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
