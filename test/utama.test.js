// Cari Kata from Indonesian: the main Mandarin word for what is typed comes first (web/utama.txt), everyday
// spellings and slips of typing find their word, and the dictionary has the everyday and technical words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchWords, searchNear, searchBase, cores, slips, spellings, parseLead, prepareSearch, plainPy } from '../web/lib/search.js';
import { parseCedict } from '../web/lib/cedict.js';

const read = (p) => readFileSync(new URL(`../web/${p}`, import.meta.url), 'utf8');
const words = JSON.parse(read('decks/index.json')).decks.flatMap((d) => JSON.parse(read(`decks/${d.file}`)).cards.map((c) => ({ ...c, deck: d.id })));
const all = parseCedict(read('kamus.txt'));
const lead = parseLead(read('utama.txt'));
for (const _ of prepareSearch(words, all)); // eslint-disable-line no-unused-vars
const find = (q, n = 3) => searchWords(words, q, n, all, lead);

test('parseLead: a line of main words, a reading after |, and spellings that point to a word', () => {
  const l = parseLead('# catatan\nlonggar\t松 宽松\nuntuk, demi\t为了 给|gěi\nnggak\t= tidak\n');
  assert.deepEqual(l.main.get('longgar').ids, ['松', '宽松']);
  assert.deepEqual(l.main.get('demi'), { ids: ['为了', '给|gěi'], keys: ['untuk', 'demi'] });
  assert.equal(l.same.get('nggak'), 'tidak');
  assert.ok(!l.main.has('nggak'));
});

test('spellings: the query first, then its usual spelling, the doubled word, and the word without its ending', () => {
  const l = parseLead('memang\t确实\nemang\t= memang\nkasih\t给\nmakasih\t= terima kasih\n');
  const of = (q) => spellings(q, l).map(([x]) => x);
  assert.equal(of('emang')[0], 'emang');
  assert.ok(of('emang').includes('memang'));
  assert.ok(of('emangnya').includes('memang'));
  assert.ok(of('hati2').includes('hati-hati') && of('hati hati').includes('hati-hati'));
  assert.ok(of('makasih ya').includes('terima kasih ya'));
  assert.deepEqual(of('buku'), ['buku']);
  assert.deepEqual(spellings('buku', null), [['buku', 0]]);
});

test('web/utama.txt: every word exists with that reading, no key twice, every spelling leads to results', () => {
  const known = new Set(); const heads = new Set();
  for (const w of [...words, ...all]) { heads.add(w.h); for (const p of w.p.split('/')) known.add(`${w.h}|${plainPy(p)}`); }
  const seen = new Set(); const wrong = [];
  for (const line of read('utama.txt').split('\n')) {
    if (!line || line[0] === '#') continue;
    for (const k of line.split('\t')[0].split(',').map((x) => x.trim())) { if (seen.has(k)) wrong.push(`dua kali: ${k}`); seen.add(k); }
  }
  // Searching for every one takes half a minute: SEMUA=1 after a change of the file, else a part of them.
  const every = process.env.SEMUA ? 1 : 9;
  let n = 0;
  for (const [k, { ids }] of lead.main) {
    assert.ok(ids.length, k);
    for (const id of ids) { const [h, p] = id.split('|'); if (p ? !known.has(`${h}|${plainPy(p)}`) : !heads.has(h)) wrong.push(`${k}: ${id}`); }
    if (n++ % every) continue;
    const first = find(k, 1)[0];
    if (first?.h !== ids[0].split('|')[0]) wrong.push(`${k}: ${first?.h}, bukan ${ids[0]}`);
  }
  for (const [k, to] of lead.same) {
    if (lead.same.has(to)) wrong.push(`rantai: ${k} → ${to}`);
    if (n++ % every === 0 && !find(k, 1).length) wrong.push(`kosong: ${k} → ${to}`);
  }
  assert.deepEqual(wrong, []);
});

test('the Mandarin word that comes first for everyday, workshop and laboratory words', () => {
  const want = `
    longgar 松 | saya 我 | kamu 你 | dia 他 | tidak 不 | sudah 已经 | akan 会 | dan 和 | atau 或 | yang 的 | dengan 跟 | dari 从 | di 在 | ke 到
    apa 什么 | siapa 谁 | kapan 什么时候 | mengapa 为什么 | berapa 多少 | bagaimana 怎么样 | jangan 不要 | bukan 不是
    makan 吃 | minum 喝 | tidur 睡 | tunggu 等 | menunggu 等 | beli 买 | jual 卖 | bayar 付 | kerja 工作 | belajar 学 | suka 喜欢 | takut 怕
    air 水 | buku 书 | obat 药 | rumah 家 | uang 钱 | harga 价格 | murah 便宜 | mahal 贵 | panas 热 | dingin 冷 | besar 大 | kecil 小 | cepat 快
    lapar 饿 | haus 渴 | sakit 疼 | sehat 健康 | kotor 脏 | bersih 干净 | mobil 汽车 | motor 摩托车 | kereta 火车 | pesawat 飞机
    ayam 鸡 | ikan 鱼 | buah 水果 | gula 糖 | garam 盐 | kopi 咖啡 | hp 手机 | untung 利润 | umum 普通 | biasanya 通常 | cokelat 巧克力 | coklat 巧克力
    terima kasih 谢谢 | tidak apa-apa 没关系 | selamat pagi 早上好 | apa kabar 你好吗 | berapa harganya 多少钱 | nasi goreng 炒饭
    baut 螺栓 | mur 螺母 | bor 钻 | bubut 车床 | frais 铣床 | gerinda 砂轮机 | las 焊接 | obeng 螺丝刀 | pegas 弹簧 | jangka sorong 游标卡尺 | roda gigi 齿轮
    mikroskop 显微镜 | larutan 溶液 | asam 酸 | basa 碱 | gelas ukur 量筒 | labu ukur 容量瓶 | titrasi 滴定 | endapan 沉淀`;
  const wrong = want.split(/[|\n]/).map((x) => x.trim()).filter(Boolean).flatMap((x) => {
    const [, q, h] = /^(.+) (\S+)$/.exec(x); const got = find(q, 1)[0]?.h;
    return got === h ? [] : [`${q}: ${got}, bukan ${h}`];
  });
  assert.deepEqual(wrong, []);
});

test('everyday spellings give what the usual word gives', () => {
  const first = (q) => find(q, 1)[0]?.h;
  for (const [typed, usual] of [['nggak', 'tidak'], ['gak', 'tidak'], ['udah', 'sudah'], ['emangnya', 'memang'], ['makasih', 'terima kasih'], ['hati2', 'hati-hati'], ['hati hati', 'hati-hati'], ['yg', 'yang'], ['tlg', 'tolong'], ['ijin', 'izin'], ['praktek', 'praktik'], ['perancis', 'prancis'], ['personil', 'personel'], ['analisa', 'analisis'], ['aktifitas', 'aktivitas'], ['kwalitas', 'kualitas'], ['nomer', 'nomor'], ['hidraulis', 'hidrolik']]) {
    assert.ok(first(usual), usual);
    assert.equal(first(typed), first(usual), `${typed} = ${usual}`);
  }
  for (const [q, h] of [['perancis', '法国'], ['personil', '人员'], ['analisa', '分析'], ['aktifitas', '活动'], ['nomer', '号码']]) assert.equal(first(q), h, q);
});

test('a word found by a meaning its row does not show says so', () => {
  const l = parseLead('longgar\t松 肥\n');
  const W = [{ h: '松', p: 'sōng', m: 'longgar', deck: 'hsk4-01' }, { h: '肥', p: 'féi', m: 'gemuk', deck: 'hsk5-01' }];
  assert.deepEqual(searchWords(W, 'longgar', 5, null, l).map((w) => [w.h, w.also]), [['松', undefined], ['肥', 'longgar']]);
  assert.equal(W[1].also, undefined, 'the card itself is not changed');
  for (const q of ['pada', 'biasanya', 'cokelat', 'untung']) {
    for (const w of find(q, 5)) assert.ok(w.also || w.m.toLowerCase().includes(q.replace(/nya$/, '')) || !lead.main.get(q)?.ids.some((id) => id.split('|')[0] === w.h), `${q}: ${w.h} ${w.m}`);
  }
});

test('slips: the word meant by one wrong, missing, doubled or swapped letter', () => {
  for (const [typed, meant] of [['longar', 'longgar'], ['skolah', 'sekolah'], ['maakn', 'makan'], ['kursii', 'kursi'], ['belanha', 'belanja'], ['restorn', 'restoran']]) assert.ok(slips(words, typed, lead).includes(meant), typed);
  assert.deepEqual(slips(words, 'qwertyuiop', lead), []);
  assert.deepEqual(slips(words, 'xx', lead), [], 'too short to guess');
});

test('searchNear: nothing found becomes the corrected query, or the words one by one', () => {
  const near = (q) => searchNear(words, q, 20, all, lead);
  assert.equal(near('longar').query, 'longgar');
  assert.equal(near('longar').hits[0].h, '松');
  assert.equal(near('trima kasih').query, 'terima kasih');
  assert.equal(near('makn siang').query, 'makan siang');
  assert.deepEqual(near('saya mau makan nasi').each.map((w) => w.h), ['我', '要', '吃', '米饭']);
  assert.deepEqual(near('mobil mobil baru').each.map((w) => w.h), ['汽车', '新'], 'a word typed twice is listed once');
  assert.deepEqual(near('di mana rumahmu').each.map((w) => w.h), ['哪里', '家'], 'not a sentence that has "di mana rumah" somewhere in a long explanation');
  assert.deepEqual(near('qwertyuiop'), {});
  assert.deepEqual(near(''), {});
  assert.deepEqual(near('!!!'), {});
});

test('cores: an Indonesian word without its owner or doer', () => {
  for (const [typed, core] of [['rumahmu', 'rumah'], ['mencintaiku', 'mencintai'], ['kuambil', 'ambil'], ['disampingku', 'samping'], ['bukunya', 'buku'], ['siapakah', 'siapa'], ['kepadamulah', 'kepada']]) assert.ok(cores(typed).includes(core), typed);
  assert.deepEqual(cores('ibu'), [], 'nothing to take off');
});

test('searchNear: a word with -ku, -mu or ku- leads to the word itself', () => {
  for (const [typed, h] of [['mencintaimu', '爱'], ['hatiku', '心'], ['rumahmu', '家'], ['kucingku', '猫'], ['kuambil', '拿'], ['airnya', '水']]) {
    assert.deepEqual(searchWords(words, typed, 5, all, lead), [], `${typed} is found by itself: take another example`);
    assert.equal(searchNear(words, typed, 5, all, lead).hits?.[0]?.h, h, typed);
  }
});

test('searchBase: after a sentence that has the word with its owner comes the word itself', () => {
  const base = (q) => searchBase(words, q, searchWords(words, q, 20, all, lead), 20, all, lead);
  const more = base('bantuanmu');
  assert.equal(more.query, 'bantuan');
  assert.equal(more.hits[0].h, '帮助');
  const first = searchWords(words, 'bantuanmu', 20, all, lead).map((w) => w.h);
  assert.ok(first.includes('谢谢你的帮助') && !more.hits.some((w) => first.includes(w.h)), 'nothing is listed twice');
  for (const q of ['buku', 'tamu', 'ketemu', 'bertemu', 'kamu', 'suku', '爱', 'qwertyuiopku', '']) assert.equal(base(q), null, q);
});
