"""The recorded voices: web/voice/<chapter>.bin, <story>t.bin, <grammar point>.bin, <card set>.bin and web/voice.json, played by web/lib/spoken.js.

Every speaker of the dialogues of HSK 1-4 (readings.json) and of the role plays of HSK 5-6 (roles.json) has a voice of
their own, and so have those who tell the stories (<story>t.bin: every text of readings.json that is no dialogue;
they also read the examples of the grammar and of the cards). They are
made up from a description (VOICES) with Qwen3-TTS (https://github.com/QwenLM/Qwen3-TTS, Apache 2.0): nobody's
voice is imitated. One clip of each is kept in scripts/voices/, and every sentence is spoken after that clip, so a speaker
sounds the same in all chapters, those written later included. It all runs on this computer, without an account.

  python3 scripts/voice.py baris                      the sentences that still have no recording
  python3 scripts/voice.py rancang <model> <voice> …  a new clip for a voice of VOICES (model: Qwen3-TTS-12Hz-1.7B-VoiceDesign)
  python3 scripts/voice.py rekam <model> <folder>     records them, longest wait first (model: …-1.7B-Base); goes on where it stopped
  python3 scripts/voice.py periksa <ear> <folder>     what a recogniser hears in them (ear: SenseVoiceSmall); delete what is wrong and record it again
  python3 scripts/voice.py kemas <ear> <folder>       packs them; sentences that have not changed are taken over from the files there are
  python3 scripts/voice.py kata <ear>                 the word recordings (web/audio/w) that sound like another word, the worst first

LAGI='<sentence>|<sentence>' before any of them: those sentences count as not recorded yet, to replace one that is not good.

Needs: pip install qwen-tts funasr pypinyin soundfile librosa, and ffmpeg. The models are on huggingface.co (Qwen, FunAudioLLM).
"""
import hashlib, json, os, re, struct, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
WEB = os.path.join(ROOT, 'web')
CLIPS = os.path.join(ROOT, 'scripts', 'voices')

NATURAL = '说话自然，像平时面对面聊天，有真实的停顿和语气，不像播音员，也不像机器。普通话标准，吐字清楚，语速中等。'
# voice → (description, what the clip says)
VOICES = {
    'ani': ('二十岁出头的女大学生，声音清亮温暖，性格开朗，爱笑。',
        '哎，你来啦！我刚才还在想，今天晚上咱们吃什么呢？要不去学校旁边那家小饭馆吧，他们家的面条特别好吃，而且一点儿也不贵。'),
    'dawen': ('二十二岁的男大学生，声音年轻、干净，中低音，性格随和，有点儿幽默。',
        '没事儿，你别着急。我昨天就把东西准备好了，咱们现在出门，坐地铁过去，半个小时肯定能到。对了，你带伞了吗？外面好像要下雨。'),
    'miko': ('二十三岁的年轻女生，声音柔和、偏低一点儿，说话不紧不慢，文静细心。',
        '嗯，我也觉得这样挺好的。其实我以前不太会做饭，后来慢慢学，现在周末常常请朋友来家里吃饭。下次你也一起来，好吗？'),
    'yue': ('八岁的小女孩，声音清脆稚嫩，活泼可爱，充满好奇心。',
        '妈妈，你快来看！窗户外面有一只小猫，它一直看着我呢。它是不是饿了呀？我可以给它一点儿牛奶吗？'),
    'wang': ('四十五岁左右的女老师，声音温和、沉稳，有耐心，很亲切。',
        '好，同学们，今天我们先不看书。请大家想一想，你最喜欢的季节是哪个？为什么？别紧张，慢慢说，说错了也没关系。'),
    'yeye': ('七十岁的老爷爷，声音低沉、略带沙哑，慈祥，说话慢一点儿。',
        '哎呀，你们年轻人就是忙。来，先坐下喝杯茶，歇一会儿。我年轻的时候啊，每天早上都要走一个小时的路去上班呢。'),
    'nainai': ('七十岁的老奶奶，声音苍老但很温暖，慈祥，爱笑，说话慢一点儿。',
        '哎哟，外面这么冷，你怎么穿得这么少？快进来，奶奶给你煮了一碗热汤，喝了就暖和了。慢点儿喝，别烫着。'),
    'laoren': ('七十五岁的老大爷，声音苍老、浑厚，精神很好，说话清楚，语速中等。',
        '这条街啊，我住了五十多年了。以前这里没有高楼，前面是一条小河，夏天孩子们天天在河里游泳，热闹得很。'),
    'ayi': ('五十岁左右的阿姨，中年女性，声音偏低、温和厚实，热心，语气平稳，像邻居在家门口聊天。',
        '你来啦，快进来坐。我刚做好饭，你也一起吃一点儿吧。这个鱼是我早上在市场买的，挺新鲜的，你尝尝味道怎么样。'),
    'nvshi': ('四十岁左右的职业女性，声音成熟、稳重，说话清楚有条理，态度友好。',
        '您好，请坐。我先简单介绍一下我们的情况，然后您有什么问题，可以随时问我。时间很充足，我们慢慢谈。'),
    'jiejie': ('三十岁左右的女性，声音明亮、大方，说话利落，很友善。',
        '您别担心，这个问题很常见。您先告诉我，是从什么时候开始的？平时休息得好吗？我帮您看一看。'),
    'xiaoli': ('二十六岁的年轻女生，声音中音、自然，开朗随和，说话利落，像跟同事聊天。',
        '真的吗？那太好了。我早就想去了，可是一直没买到票。这个周末你有空儿吗？要不咱们一起去吧，我请你喝咖啡。'),
    'xiaomei': ('二十岁的女生，声音轻柔、甜美，有点儿害羞，说话真诚。',
        '其实我刚来的时候很想家，谁也不认识。后来大家都很照顾我，我就慢慢习惯了，现在觉得这里就像我的家一样。'),
    'hua': ('十岁的小女孩，声音清亮，懂事认真，说话清楚，有一点儿紧张。',
        '老师，我的作业写完了，您能帮我看看吗？昨天晚上我读了三遍课文，有两个字还是不太会写。'),
    'xiansheng': ('四十岁的男性，声音温和、厚实，像一位和气的爸爸，说话稳当。',
        '我刚下班，路上有点儿堵车。你们先吃，不用等我。对了，家里还有牛奶吗？没有的话我顺便买一点儿回去。'),
    'jiaoshou': ('五十五岁的男教授，声音低沉、儒雅，语气亲切，说话从容，有思考的停顿。',
        '你这篇文章我看完了，写得不错，特别是第二部分。不过，这里的例子还可以再多一点儿，你回去再想一想。'),
    'jiujiu': ('五十岁的男性，中年男人，声音低沉、浑厚，略带沙哑，性格豪爽，说话直接，语气平稳。',
        '你们来得正好，我刚把鱼从锅里盛出来。坐吧，别站着。今天谁都不许走，咱们好好儿聊一聊，喝点儿茶。'),
    'zong': ('五十岁的男性企业家，声音浑厚有力，自信，说话干脆，很有气势。',
        '这个计划我同意，但是有一点要说清楚：质量第一，速度第二。钱的事情你不用担心，下个月我们再见一次面。'),
    'hasan': ('四十岁的男性商人，声音热情、圆润，中音，幽默，笑着说话。',
        '老朋友，好久不见！你一点儿也没变啊。这次我带了一些家乡的点心，都是我太太做的，你一定要尝一尝。'),
    'gege': ('二十六岁的年轻男性，声音阳光、清爽，中音，热心，说话利索。',
        '行，包在我身上！你把地址发给我，我明天上午开车过去接你。东西多也没关系，车里放得下，你放心。'),
    'xiaohuo': ('二十一岁的男生，男声，声音年轻、干净，中音，有活力，说话真诚。',
        '我们真的赢了。最后一分钟，他们才进了一个球，不过已经晚了。你要是也在就好了，那场比赛真的很精彩。'),
    'jingli': ('三十五岁的男性，声音沉稳、有礼貌，中低音，专业，说话清楚。',
        '请进，坐吧。材料我都看过了，没有什么大问题。只有一个地方需要改一下，改完以后今天下午就可以交上去。'),
    'lele': ('十五岁的男孩子，刚变声，声音偏低，带一点儿沙，说话随便、懒懒的。',
        '我作业早就写完了，不信你看。妈妈说写完就可以玩儿一个小时。你要不要跟我一起玩儿？这个游戏我教你，特别简单。'),
    'cerita': ('三十五岁左右的女性，声音温暖、柔和，中音，亲切。像在给朋友读一本喜欢的书，自然、有感情、有停顿，不夸张，不像播音员，也不像机器。普通话标准，吐字清楚，语速中等偏慢。',
        '那天早上下着小雨，街上没有什么人。她撑着伞，慢慢地走到车站，心里想着昨天晚上的那封信。车还没来，她抬起头，看见对面的窗户亮了。'),
    'kisah': ('四十岁左右的男性，声音温和、沉稳，中低音，亲切。像在给朋友读一本喜欢的书，自然、有感情、有停顿，不夸张，不像播音员，也不像机器。普通话标准，吐字清楚，语速中等偏慢。',
        '那天早上下着小雨，街上没有什么人。他撑着伞，慢慢地走到车站，心里想着昨天晚上的那封信。车还没来，他抬起头，看见对面的窗户亮了。'),
}
# voice → who speaks with it; a kind (l, k, p, q, n, a) at the end where a name is used for different people.
SPEAKERS = {
    'ani': '安妮',
    'dawen': '大文',
    'miko': '美子',
    'yue': '小月',
    'wang': '王老师',
    'yeye': '爷爷 姥爷',
    'nainai': '奶奶 姥姥 老奶奶 太奶奶',
    'laoren': '老人 大爷 周大爷 老教授',
    'ayi': '刘阿姨 王阿姨 姑姑 大文妈妈 邻居 房东n',
    'nvshi': '高会计 负责人 李老师 老师',
    'jiejie': '姐姐 记者 药师 女士 工作人员q 博主 丽娜',
    'xiaoli': '小李 店员 服务员 售票员 小周 同学们 大家 学生',
    'xiaomei': '小美 迪拉',
    'hua': '阿花 同学',
    'xiansheng': '王先生 先生 李叔叔 老周',
    'jiaoshou': '刘教授 赵教授 钱教授 林院长 杨老师 校长',
    'jiujiu': '舅舅 叔叔 司机 老板 秦老板 房东k 男人',
    'zong': '王总 王副总裁 经理k',
    'hasan': '哈山',
    'gege': '哥哥 小张 教练 刘军 岩温 工作人员l 导游 画家',
    'xiaohuo': '小伙子 阿强 男生 小方',
    'jingli': '经理l 医生 大夫 高律师 张大夫',
    'lele': '乐乐',
}
# Who tells a text: a woman or a man, story by story in turn (told()), but what says "I" is told by the one who says it. A text of a
# story of several is meant by its title. After a change here the file of that story has to be deleted, to be made anew.
TELLERS = {
    'h1-01': 'xiaohuo', 'h1-02': 'xiaoli', 'h1-03': 'xiaomei', 'h1-04': 'gege', 'h1-05': 'ani',
    'h2-01': 'xiaohuo', 'h2-02': 'xiaoli', 'h2-03': 'xiaomei', 'h2-04': 'gege',
    'h3-02': 'gege', 'h3-03': 'xiaoli', 'h3-04': 'xiaohuo',
    'h4-01': 'cerita', 'h4-06': 'gege', 'h4-08': 'xiaohuo', 'h4-10': 'xiaoli',
    'h5-05': 'xiaohuo', 'h5-08': 'gege', 'h5-09': 'cerita', 'h5-10': 'xiaoli',
    'h6-05': 'kisah', 'h6-06': 'kisah', 'h6-07': 'cerita', 'h6-10': 'kisah',
    '美子的日记': 'miko', '我最好的朋友': 'miko', '小月的作业': 'yue', '慢就慢吧': 'dawen',
    '书上的北京，门口的北京': 'ani', '大文的时间表': 'ani', '听不懂，也喜欢': 'ani',
}
SPEAKER = {hz: v for v, names in SPEAKERS.items() for hz in names.split()}
HAN = re.compile(r'[\u4e00-\u9fffA-Za-z0-9]')
STOP = '，。！？；：、…'
RATE = 24000
FRAME = 576  # samples of an MP3 frame at this rate: 24 ms, 144 bytes at 48 kbps
LATE = 2     # frames by which an MP3 decoder is behind what was encoded (1,105 samples)


def voice_of(hz, kind):
    return SPEAKER.get(hz) or SPEAKER[hz + kind]


def dialogues():
    """Every chapter with dialogues: [(chapter, [(speaker, voice, sentence, words)])], in the order of its texts."""
    read = lambda f: json.load(open(os.path.join(WEB, f), encoding='utf-8'))
    out = []
    for p in read('readings.json'):
        lines, para = [], 0
        for x in p.get('tx', []):
            for hz, sents in zip(x.get('by') or [], p['ps'][para:]):
                lines += [(hz, voice_of(hz, p['by'][hz][1]), zh, words) for zh, words, *_ in sents]
            para += x['p']
        if lines:
            out.append((p['id'], lines))
    # The role play of hsk5-01 belongs to the story b5-01.
    for id, r in read('roles.json').items():
        out.append(('b' + id[3:], [(hz, voice_of(hz, r['by'][hz][1]), zh, words) for zh, words, _, hz, *_ in r['l']]))
    return out


def told():
    """Every story with texts that are told: [(story + t, [(#paragraph, voice, sentence, words)])]."""
    out = []
    for n, p in enumerate(json.load(open(os.path.join(WEB, 'readings.json'), encoding='utf-8'))):
        lines, para = [], 0
        for x in p.get('tx') or [{'p': len(p['ps'])}]:
            if not x.get('by'):
                voice = TELLERS.get(p['id']) or TELLERS.get(x.get('t')) or ('cerita', 'kisah')[n % 2]
                lines += [(f'#{k}', voice, zh, words) for k in range(para, para + x['p']) for zh, words, *_ in p['ps'][k]]
            para += x['p']
        if lines:
            out.append((p['id'] + 't', lines))
    return out


def taught():
    """The examples of every grammar point, with those the lessons ask about: [(point, [(#, voice, sentence, words)])]."""
    out = {p['id']: [(x[0], x[1]) for x in p['ex']] for p in json.load(open(os.path.join(WEB, 'grammar.json'), encoding='utf-8'))['pts']}
    for lv in range(1, 7):
        for ch in json.load(open(os.path.join(WEB, f'lessons-{lv}.json'), encoding='utf-8')):
            for g in ch['g']:
                out[g['p']] += [tuple(g['q'][1][0][:2])] + [tuple(x[:2]) for x in g['x']]
    return [(id, [('#', ('cerita', 'kisah')[n % 2], zh, words) for zh, words in {zh: (zh, words) for zh, words in some}.values()])
            for n, (id, some) in enumerate(out.items())]


def carded():
    """The examples on the cards of every set: [(set, [(#, voice, sentence, its characters)])]."""
    out = []
    for e in json.load(open(os.path.join(WEB, 'decks/index.json'), encoding='utf-8'))['decks']:
        cards = json.load(open(os.path.join(WEB, 'decks', e['file']), encoding='utf-8'))['cards']
        some = dict.fromkeys(c['ex'].split(' ')[0] for c in cards if c.get('ex'))
        out.append((e['id'], [('#', ('cerita', 'kisah')[n % 2], zh, [[c, c] for c in zh]) for n, zh in enumerate(some)]))
    return out


def everything():
    return dialogues() + told() + taught() + carded()


def turn(id):
    """What is recorded first: the texts and the grammar of HSK 1-4, then the cards, then HSK 5-6."""
    lv = int(re.search(r'\d', id)[0])
    if re.match(r'[bhg]\d', id):
        return lv if lv <= 4 else 10 + lv
    return 4 + lv if id.startswith('hsk') else 11


def who(hz):
    """A paragraph may get another number; what is told is looked for by its text alone."""
    return '#' if hz[0] == '#' else hz


def key(voice, zh):
    return f'{voice}-{hashlib.sha1(zh.encode()).hexdigest()[:12]}'


# LAGI='啊！|行。': sentences to be recorded once more although they are in web/voice.
AGAIN = set(os.environ.get('LAGI', '').split('|'))


def packed():
    """What there is already: {file: {(speaker, sentence): (frames, marks, bytes)}}."""
    out = {}
    folder = os.path.join(WEB, 'voice')
    for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
        data = open(os.path.join(folder, f), 'rb').read()
        size = struct.unpack('<I', data[:4])[0]
        at = 4 + size
        got = out[f[:-4]] = {}
        for hz, zh, frames, marks in json.loads(data[4:at])['l']:
            if zh not in AGAIN:
                got[who(hz), zh] = (frames, marks, data[at:at + frames * 144])
            at += frames * 144
    return out


def voiced(have):
    """The recordings in `have` by voice, wherever they are used: {(voice, sentence): (frames, marks, bytes)}."""
    return {(v, zh): have[id][who(hz), zh] for id, lines in everything() for hz, v, zh, _ in lines if (who(hz), zh) in have.get(id, {})}


def lacking():
    """The sentences without a recording, each once for a voice, level by level: {key: (voice, sentence)}."""
    have = voiced(packed())
    todo = sorted(((turn(id), v, zh) for id, lines in everything() for _, v, zh, _ in lines if (v, zh) not in have), key=lambda x: x[0])
    return {key(v, zh): (v, zh) for _, v, zh in todo}


# ---------- recording ----------

# Characters with two readings that the model was found to read the wrong way: for it alone they are written with one that sounds as they should.
READ_AS = {
    '还盘子': '环盘子', '量得准': '良得准', '晕车': '运车', '尽量': '紧亮', '尽快': '紧快', '尽管': '紧管', '降落': '降洛', '当“敌人': '荡“敌人',
    '中暑': '众暑', '为大家所': '唯大家所', '一言为定': '一言唯定', '不用倒车': '不用导车', '倒时差': '导时差', '冲着': '铳着', '冲压': '铳压',
    '扇扇子': '扇善子', '好数字': '好树字', '朝三暮四': '招三暮四', '开始结果': '开始接果', '大都': '大督', '量筒量': '良筒良', '量筒': '良筒',
    '画卷起来': '画，卷起来', '吐了一地': '兔了一地', '一场大雨': '一常大雨', '一场危机': '一常危机', '好客': '浩客', '叶公好龙': '叶公浩龙',
    '鞋带散了': '鞋带伞了', '勤能补拙': '芹能补拙', '进过小偷': '近过小偷',
    '中奖': '众奖', '看中了': '看众了', '含量': '含亮', '质量': '质亮', '热量': '热亮', '称为': '称唯', '高会计算': '高快计算', '共量了': '共良了',
    '要量这么多': '要良这么多', '量杯': '良杯', '差一厘米': '岔一厘米', '差三十秒': '岔三十秒', '干得要命': '甘得要命', '干旱': '甘旱', '扎骨架': '匝骨架',
    '教室': '叫室', '教他': '交他', '教她': '交她', '教我': '交我', '教安妮': '交安妮', '教山山': '交山山', '数数': '暑树', '晕得厉害': '运得厉害',
    '相传': '香传', '播种': '播肿', '我们系': '我们戏', '背后': '贝后', '一行一行': '一航一航', '同行之间': '同航之间', '调钢琴': '条钢琴',
    '笑着还给': '笑着环给', '中间间隔': '中间见隔', '假装': '甲装', '寒假': '寒架', '尊重': '尊众', '吵了一架': '吵了移架', '一举一动': '一举移动',
    '流着血': '流着写', '全是血': '全是写', '很多血': '很多写', '一只手': '一织手', '教练': '叫练', '教育': '叫育', '教老人': '交老人', '教孩子': '交孩子',
    '一个数不对': '一个树不对', '大量的': '大亮的', '作为哥哥': '作唯哥哥', '你以为': '你以唯', '倒杯水': '到杯水',
}


def aloud(zh):
    for a, b in READ_AS.items():
        zh = zh.replace(a, b)
    return zh


def tts(model):
    import torch
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(model, device_map='cpu', dtype=torch.bfloat16, attn_implementation='sdpa')


def design(model, names):
    """New clips for `names`. How high they are and how fast they speak is worth a look: another seed (SEED=2) gives another voice."""
    import numpy as np, soundfile as sf, torch
    torch.manual_seed(int(os.environ.get('SEED', 1)))
    wavs, rate = tts(model).generate_voice_design(text=[VOICES[n][1] for n in names], language=['Chinese'] * len(names),
                                                  instruct=[VOICES[n][0] + NATURAL for n in names], max_new_tokens=260)
    for n, w in zip(names, wavs):
        sf.write(os.path.join(CLIPS, n + '.flac'), np.asarray(w, np.float32), rate)
        print(n, round(len(w) / rate, 1), 's')


def record(model, folder, size=96):
    """
    Speaks what lacking() names into `folder`, up to `size` sentences of about the same length at once. On four cores this takes
    0.7 s for a second of sound, with MALLOC_MMAP_THRESHOLD_=4294967296 MALLOC_TRIM_THRESHOLD_=8589934592 (else twice that).
    """
    import numpy as np, soundfile as sf, torch
    os.makedirs(folder, exist_ok=True)
    m = tts(model)
    clip = {}

    def prompt(v):
        if v not in clip:
            clip[v] = m.create_voice_clone_prompt(ref_audio=os.path.join(CLIPS, v + '.flac'), ref_text=VOICES[v][1])[0]
        return clip[v]

    @torch.inference_mode()
    def speak(texts, prompts, most):
        # As generate_voice_clone() does, but only the last two seconds of a clip go through the decoder with each sentence.
        codes, _ = m.model.generate(
            input_ids=m._tokenize_texts([m._build_assistant_text(t) for t in texts]),
            ref_ids=[m._tokenize_texts([m._build_ref_text(p.ref_text)])[0] for p in prompts],
            voice_clone_prompt=m._prompt_items_to_voice_clone_prompt(prompts), languages=['Chinese'] * len(texts),
            non_streaming_mode=False, **m._merge_generate_kwargs(max_new_tokens=most))
        for c, p in zip(codes, prompts):
            w, _ = m.model.speech_tokenizer.decode([{'audio_codes': torch.cat([p.ref_code[-25:].to(c.device), c], 0)}])
            w = np.asarray(w[0], np.float32)
            yield w[int(len(w) * 25 / (25 + len(c))):]

    # In parts of 1,200 sentences, so that a level is there before the next one; within a part by length.
    todo = [(len(zh), k, v, zh) for k, (v, zh) in lacking().items() if not os.path.exists(os.path.join(folder, k + '.flac'))]
    todo = [x for a in range(0, len(todo), 1200) for x in sorted(todo[a:a + 1200])]
    start, a = time.time(), 0
    while a < len(todo):
        some = todo[a:a + size]
        while len(some) * (20 + max(x[0] for x in some)) > 2400 or some[0][0] > some[-1][0]:
            some.pop()
        torch.manual_seed(int(os.environ.get('SEED', 1)) * 100000 + a)
        for (_, k, _, _), w in zip(some, speak([aloud(x[3]) for x in some], [prompt(x[2]) for x in some], int(30 + some[-1][0] * 5.5))):
            sf.write(os.path.join(folder, k + '.flac'), w, RATE)
        a += len(some)
        print(f'{a}/{len(todo)}, {time.time() - start:.0f} s', flush=True)


# ---------- listening ----------

class Ear:
    """SenseVoice: what is said in a recording, and when."""

    def __init__(self, folder):
        import torch
        from funasr import AutoModel
        self.torch = torch
        a = AutoModel(model=folder, device='cpu', disable_update=True, disable_pbar=True, log_level='ERROR')
        self.m, self.tok, self.front = a.model, a.kwargs['tokenizer'], a.kwargs['frontend']

    def hear(self, clips):
        """For each clip (16 kHz) the log-probability of every token in every frame of 60 ms."""
        torch, m = self.torch, self.m
        from funasr.utils.load_utils import extract_fbank
        with torch.inference_mode():
            sound, size = extract_fbank([torch.tensor(x) for x in clips], data_type='sound', frontend=self.front)
            n = len(clips)
            ask = [m.embed(torch.full((n, 1), m.lid_dict['zh'])), m.embed(torch.tensor([[1, 2]])).repeat(n, 1, 1), m.embed(torch.full((n, 1), m.textnorm_dict['woitn']))]
            e, size = m.encoder(torch.cat([*ask, sound.float()], 1), size + 4)
            p = m.ctc.log_softmax(e[0] if isinstance(e, tuple) else e)
        return [p[i, 4:int(size[i])] for i in range(n)]

    def text(self, p):
        return self.tok.decode([i for i in self.torch.unique_consecutive(p.argmax(-1)).tolist() if i != self.m.blank_id]).strip()

    def times(self, p, zh):
        """When each character of `zh` is said, in seconds; None for punctuation."""
        import torchaudio
        chars = [i for i, c in enumerate(zh) if HAN.match(c)]
        ids = self.tok.encode(''.join(zh[i] for i in chars))
        path = torchaudio.functional.forced_align(p[None], self.torch.tensor([ids]), blank=self.m.blank_id)[0][0].tolist()
        out, at, before, k = [None] * len(zh), 0, self.m.blank_id, 0
        for f, c in enumerate(path):
            if c != self.m.blank_id and c != before:
                size = len(self.tok.decode([ids[k]]).strip()) or 1
                for j in range(size):
                    if at + j < len(chars):
                        out[chars[at + j]] = max(0, f * 0.06 - 0.03)
                at += size
                k += 1
            before = c
        return out if at == len(chars) else None


def level(x, rate):
    """Loudness in decibels, every 10 ms."""
    import librosa, numpy as np
    return 20 * np.log10(librosa.feature.rms(y=x, frame_length=rate // 40, hop_length=rate // 100)[0] + 1e-6)


def tidy(x):
    """A recording without the silence around it, as loud as all others."""
    import numpy as np
    from scipy.signal import lfilter
    x = x - x.mean()
    db = level(x, RATE)
    on = np.where(db > np.percentile(db, 95) - 38)[0]
    x = x[max(0, on[0] * 240 - int(.07 * RATE)):(on[-1] + 1) * 240 + int(.13 * RATE)].copy()
    n = int(.012 * RATE)
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    # As loud as an ear finds it: weighted as in ITU-R BS.1770 (its two filters, for 24 kHz), without the pauses.
    y = lfilter([1, -2, 1], [1, -1.98011, 0.98021], lfilter(*SHELF, x))
    e = np.array([np.mean(y[i:i + 2400] ** 2) for i in range(0, max(1, len(y) - 2400), 600)])
    x *= 10 ** ((LOUD - 10 * np.log10(e[e > e.max() / 30].mean() + 1e-9)) / 20)
    # A few peaks are bent rather than the whole sentence made softer.
    top = np.abs(x) > .8
    x[top] = np.sign(x[top]) * (.8 + .17 * np.tanh((np.abs(x[top]) - .8) / .17))
    return x.astype(np.float32)


def ghost(x):
    """
    Where to cut off what comes before the voice, else 0: in one recording of four the first quarter of a second holds a soft rest of the
    clip the voice was made from, then a moment of quiet, then the sentence.
    """
    import numpy as np
    db = level(x, RATE)
    db -= np.percentile(db, 95)
    k = int(np.argmax(db > -14))
    while k > 0 and db[k] > -44:
        k -= 1
    end = k
    while k > 0 and db[k] <= -40:
        k -= 1
    return max(k + 3, end - 6) * 240 if k > 5 and db[:k + 1].max() > -50 else 0


def shelf():
    """The first filter of BS.1770 (+4 dB above 1.7 kHz) for RATE."""
    import numpy as np
    g, q, f = 3.999843853973347, .7071752369554196, 1681.974450955533
    k, vh = np.tan(np.pi * f / RATE), 10 ** (g / 20)
    vb = vh ** .4996667741545416
    a0 = 1 + k / q + k * k
    return [(vh + vb * k / q + k * k) / a0, 2 * (k * k - vh) / a0, (vh - vb * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0]


LOUD = -19


def low(x):
    import librosa
    return librosa.resample(x, orig_sr=RATE, target_sr=16000)


def plain(zh):
    """How a sentence sounds, to compare what was heard with it: 他 and 她 are the same, and so is a word with or without 儿 at its end."""
    from pypinyin import lazy_pinyin
    return lazy_pinyin(re.sub(r'(?<![女幼婴])儿(?![子女童歌科])', '', ''.join(HAN.findall(zh))))


def ready(ear, folder, todo):
    """The recordings as they go into a pack, each with what the ear makes of it."""
    import numpy as np, soundfile as sf
    start = lambda zh: ['ni' if s == 'nin' else s for s in plain(zh)[:3]]
    size = {k: sf.info(os.path.join(folder, k + '.flac')).frames for k, _, _ in todo}
    todo = sorted(todo, key=lambda t: size[t[0]])
    for a in range(0, len(todo), 16):
        some = todo[a:a + 16]
        clips = [tidy(sf.read(os.path.join(folder, k + '.flac'), dtype='float32')[0]) for k, _, _ in some]
        heard = ear.hear([low(x) for x in clips])
        cut = {i: ghost(x) for i, x in enumerate(clips) if ghost(x)}
        if cut:
            short = {i: clips[i][n:].copy() for i, n in cut.items()}
            for x in short.values():
                x[:288] *= np.linspace(0, 1, 288)
            for i, p in zip(short, ear.hear([low(x) for x in short.values()])):
                # Only if the sentence still begins as it should: its first word may itself be a soft one with a pause after it.
                if start(ear.text(p)) == start(some[i][2]):
                    clips[i], heard[i] = short[i], p
                else:
                    print('not cut', some[i][2], '->', ear.text(p))
        yield from ((*t, x, p) for t, x, p in zip(some, clips, heard))


def check(ear, folder):
    ear, bad = Ear(ear), 0
    todo = [(k, v, zh) for k, (v, zh) in lacking().items() if os.path.exists(os.path.join(folder, k + '.flac'))]
    for k, _, zh, _, p in ready(ear, folder, todo):
        if plain(ear.text(p)) != plain(zh):
            bad += 1
            print(k, zh, '->', ear.text(p))
    print(f'{bad} of {len(todo)} sound different')


def words(ear):
    """
    The recordings of single words in which some other syllable is clearly heard (任何 as "shen he"). One recogniser is not
    enough to call a recording wrong: listen to it, or ask a second one, before it goes into scripts/audio-heard.json.
    """
    import numpy as np
    import torchaudio
    from pypinyin import Style, pinyin
    torch = ear.torch
    want = {h: [k[:-1].replace('u:', 'v') for k in keys.split()] for h, keys in json.load(open(os.path.join(WEB, 'audio', 'index.json')))['w'].items()}
    said = {}  # syllable → the tokens that are read so
    for i in range(ear.m.vocab_size):
        c = ear.tok.decode([i]).strip()
        for y in pinyin(c, style=Style.NORMAL, heteronym=True)[0] if len(c) == 1 and '\u4e00' <= c <= '\u9fff' else []:
            said.setdefault(y.replace('ü', 'v'), set()).add(i)
    names = sorted(said)
    sums = torch.zeros(ear.m.vocab_size, len(names))
    for j, y in enumerate(names):
        sums[list(said[y]), j] = 1

    def load(h):
        file = os.path.join(WEB, 'audio', 'w', h + '.mp3')
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', file, '-af', 'adelay=250,apad=pad_dur=0.3', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        return np.frombuffer(raw, np.float32).copy()
    todo = [h for h, keys in want.items() if all(y in said for y in keys)]
    with ThreadPoolExecutor(4) as pool:
        clips = dict(zip(todo, pool.map(load, todo)))
    todo.sort(key=lambda h: len(clips[h]))
    out = []
    for a in range(0, len(todo), 64):
        for h, p in zip(todo[a:a + 64], ear.hear([clips[h] for h in todo[a:a + 64]])):
            q = torch.log(p.exp() @ sums + 1e-9)
            ids = [names.index(y) for y in want[h]]
            if len(q) <= len(ids):
                continue
            path = torchaudio.functional.forced_align(torch.cat([p[:, ear.m.blank_id:ear.m.blank_id + 1], q], 1)[None], torch.tensor([[i + 1 for i in ids]]), blank=0)[0][0].tolist()
            spans = [f for f, c in enumerate(path) if c and (f == 0 or path[f - 1] != c)]
            gap = 0
            for i, f in zip(ids, spans):
                end = f + 1
                while end < len(path) and path[end] == i + 1:
                    end += 1
                best = q[f:end].max(0).values
                gap = min(gap, float(best[i] - best.max()))
            if gap < -0.05:
                out.append((gap, h, ' '.join(want[h]), ear.text(p)))
    print(*(f'{gap:6.2f} {h} {py}: {heard}' for gap, h, py, heard in sorted(out)), f'{len(out)} of {len(want)} words', sep='\n')


# ---------- packing ----------

def mp3(x):
    """Frames of 48 kbps that do not lean on each other."""
    data = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', '-reservoir', '0',
                           '-compression_level', '0', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=x.tobytes(), capture_output=True, check=True).stdout
    assert len(data) % 144 == 0 and all(data[i] == 0xff and data[i + 1] & 0xe0 == 0xe0 for i in range(0, len(data), 144)), 'not in frames of 144 bytes'
    return data


def marks(x, zh, words, when, frames):
    """[character, frame, …] of the words of `zh`. After a punctuation mark the frame is in the middle of the pause, so a sentence can be cut there."""
    import numpy as np
    db = level(x, RATE)
    quiet = db < np.percentile(db, 95) - 32
    out, at, before = [], 0, 0.0
    for w, *_ in words:
        k = next((i for i in range(at, at + len(w)) if when[i] is not None), None)
        if k is not None:
            t = when[k]
            if out and any(c in STOP for c in zh[out[-2]:at]):
                a, b = int(before * 100), int(t * 100) + 6
                runs, n = [], 0
                for i in range(a, min(b, len(quiet))):
                    n = n + 1 if quiet[i] else 0
                    runs.append((n, i))
                n, i = max(runs, default=(0, 0))
                if n > 4:
                    t = (i - n / 2) / 100
            f = min(frames, round(t * RATE / FRAME) + LATE) if out else 0
            out += [at, max(f, out[-1] if out else 0)]
            before = max([when[i] for i in range(at, at + len(w)) if when[i] is not None])
        at += len(w)
    return out


def fits(m, words):
    """Whether the marks `m` are those of these words: two texts can share a sentence and cut it into words differently."""
    at, want = 0, []
    for w, *_ in words:
        if re.search(r'\w', w):
            want.append(at)
        at += len(w)
    return m[::2] == want


def remark(ear, zh, words, data):
    """The marks of other words in a recording that is in a pack already."""
    import numpy as np
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'mp3', '-i', '-', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], input=data, capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32)[LATE * FRAME:].copy()
    return marks(x, zh, words, ear.times(ear.hear([low(x)])[0], zh), len(data) // 144)


def pack(ear, folder):
    have, new = packed(), {}
    old = voiced(have)
    there = lambda k: os.path.exists(os.path.join(folder, k + '.flac'))
    gone = {(v, zh) for k, (v, zh) in lacking().items() if not there(k)}
    if any((v, zh) in gone for _, lines in dialogues() for _, v, zh, _ in lines):
        sys.exit(f'no recording of {len(gone)} sentences')
    texts = [(id, lines) for id, lines in everything() if not any((v, zh) in gone for _, v, zh, _ in lines)]
    print(len(everything()) - len(texts), 'stories are not complete yet')
    words = {(v, zh): w for _, lines in texts for _, v, zh, w in lines}
    todo = [(k, v, zh) for k, (v, zh) in lacking().items() if (v, zh) in words]
    other = {(v, zh): old[v, zh] for _, lines in texts for _, v, zh, w in lines if (v, zh) in old and not fits(old[v, zh][1], w)}
    ear = Ear(ear) if todo or other else None
    with ThreadPoolExecutor(os.cpu_count()) as pool:
        lines = [(v, zh, x, ear.times(p, zh), pool.submit(mp3, x)) for _, v, zh, x, p in ready(ear, folder, todo)]
    for v, zh, x, when, data in lines:
        assert when, zh
        data = data.result()
        new[v, zh] = (len(data) // 144, marks(x, zh, words[v, zh], when, len(data) // 144), data)
    os.makedirs(os.path.join(WEB, 'voice'), exist_ok=True)
    index = {}
    for id, lines in texts:
        got = []
        for hz, v, zh, w in lines:
            n, m, data = new.get((v, zh)) or have.get(id, {}).get((who(hz), zh)) or old[v, zh]
            got.append((hz, zh, n, m if fits(m, w) else remark(ear, zh, w, data), data))
        head = json.dumps({'l': [[hz, zh, n, m] for hz, zh, n, m, _ in got]}, ensure_ascii=False, separators=(',', ':')).encode()
        data = struct.pack('<I', len(head)) + head + b''.join(d for *_, d in got)
        index[id] = hashlib.sha256(data).hexdigest()[:8]
        open(os.path.join(WEB, 'voice', id + '.bin'), 'wb').write(data)
    for id in have:
        if id not in index:
            os.remove(os.path.join(WEB, 'voice', id + '.bin'))
    json.dump(index, open(os.path.join(WEB, 'voice.json'), 'w'), separators=(',', ':'))
    print(len(index), 'files,', len(new), 'new sentences')


if __name__ == '__main__':
    what, *rest = sys.argv[1:] or ['']
    if what in ('periksa', 'kemas'):
        SHELF = shelf()
    if what == 'baris':
        some = lacking()
        print(*(f'{k} {zh}' for k, (_, zh) in some.items()), f'{len(some)} sentences', sep='\n')
    elif what == 'rancang':
        design(rest[0], rest[1:])
    elif what == 'rekam':
        record(*rest)
    elif what == 'periksa':
        check(*rest)
    elif what == 'kemas':
        pack(*rest)
    elif what == 'kata':
        words(Ear(*rest))
    else:
        print(__doc__)
