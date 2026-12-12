// Decks and cards: creating them, importing pasted lists, exporting, and the starter decks.
import { numToMark } from './pinyin.js';

export function uid() {
  return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
}

export function makeCard({ h = '', p = '', m = '', ex = '' } = {}) {
  return {
    id: uid(),
    h: String(h).trim(),
    p: numToMark(String(p).trim()),
    m: String(m).trim(),
    ex: String(ex).trim(),
    lv: 0, // Learn mode: 0 new, 1 recognised, 2 mastered (typed correctly)
    star: false,
    reps: 0, ivl: 0, ease: 2.5, due: 0, lapses: 0, // spaced repetition
  };
}

export function makeDeck(title, cards = [], extra = {}) {
  return { id: uid(), title: String(title).trim() || 'Set tanpa judul', desc: '', cards, created: Date.now(), best: 0, ...extra };
}

/**
 * One card per line: hanzi, pinyin, arti, contoh (optional). Columns split by a tab
 * (Quizlet/Knowt/Excel export) or by |. Two columns are read as hanzi and arti.
 * Tone numbers in pinyin are turned into tone marks.
 */
export function parseImport(text) {
  const cards = [];
  const skipped = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cols = (line.includes('\t') ? line.split('\t') : line.split('|')).map((c) => c.trim());
    if (cols.length < 2 || !cols[0]) { skipped.push(line); continue; }
    const [h, a, b, ex] = cols;
    cards.push(cols.length === 2 ? makeCard({ h, m: a }) : makeCard({ h, p: a, m: b, ex }));
  }
  return { cards, skipped };
}

export function exportText(deck) {
  return deck.cards.map((c) => [c.h, c.p, c.m, c.ex].join('\t').replace(/\t+$/, '')).join('\n');
}

/** Checks a backup file and returns its decks, or throws with a readable message. */
export function readBackup(json) {
  let data;
  try { data = JSON.parse(json); } catch { throw new Error('File cadangan bukan JSON yang valid.'); }
  const decks = Array.isArray(data) ? data : data?.decks;
  if (!Array.isArray(decks)) throw new Error('Tidak ada set kartu di file ini.');
  return decks.filter((d) => d && Array.isArray(d.cards)).map((d) => ({
    ...makeDeck(String(d.title ?? '')),
    ...d,
    id: typeof d.id === 'string' ? d.id : uid(),
    cards: d.cards.filter((c) => c && c.h).map((c) => ({ ...makeCard(c), ...c, id: typeof c.id === 'string' ? c.id : uid() })),
  }));
}

const HSK1 = [
  ['你好', 'nǐ hǎo', 'halo', '你好，我是学生。 Nǐ hǎo, wǒ shì xuésheng. Halo, saya pelajar.'],
  ['谢谢', 'xièxie', 'terima kasih'],
  ['不客气', 'bú kèqi', 'sama-sama'],
  ['再见', 'zàijiàn', 'sampai jumpa'],
  ['对不起', 'duìbuqǐ', 'maaf'],
  ['没关系', 'méi guānxi', 'tidak apa-apa'],
  ['我', 'wǒ', 'saya, aku'],
  ['你', 'nǐ', 'kamu'],
  ['他', 'tā', 'dia (laki-laki)'],
  ['她', 'tā', 'dia (perempuan)'],
  ['我们', 'wǒmen', 'kami, kita', '我们是朋友。 Wǒmen shì péngyou. Kami berteman.'],
  ['是', 'shì', 'adalah', '他是老师。 Tā shì lǎoshī. Dia guru.'],
  ['不', 'bù', 'tidak', '我不喝茶。 Wǒ bù hē chá. Saya tidak minum teh.'],
  ['吃', 'chī', 'makan', '我吃米饭。 Wǒ chī mǐfàn. Saya makan nasi.'],
  ['喝', 'hē', 'minum'],
  ['水', 'shuǐ', 'air'],
  ['米饭', 'mǐfàn', 'nasi'],
  ['茶', 'chá', 'teh'],
  ['学生', 'xuésheng', 'pelajar, murid', '你是学生吗？ Nǐ shì xuésheng ma? Kamu pelajar?'],
  ['老师', 'lǎoshī', 'guru'],
  ['朋友', 'péngyou', 'teman'],
  ['中国', 'Zhōngguó', 'Tiongkok, China'],
  ['汉语', 'Hànyǔ', 'bahasa Mandarin'],
  ['今天', 'jīntiān', 'hari ini'],
  ['明天', 'míngtiān', 'besok', '明天见！ Míngtiān jiàn! Sampai jumpa besok!'],
  ['昨天', 'zuótiān', 'kemarin'],
  ['喜欢', 'xǐhuan', 'suka', '我喜欢猫。 Wǒ xǐhuan māo. Saya suka kucing.'],
  ['爱', 'ài', 'cinta, mencintai'],
  ['猫', 'māo', 'kucing'],
  ['狗', 'gǒu', 'anjing'],
];

const NUMBERS = [
  ['一', 'yī', 'satu'], ['二', 'èr', 'dua'], ['三', 'sān', 'tiga'], ['四', 'sì', 'empat'],
  ['五', 'wǔ', 'lima'], ['六', 'liù', 'enam'], ['七', 'qī', 'tujuh'], ['八', 'bā', 'delapan'],
  ['九', 'jiǔ', 'sembilan'], ['十', 'shí', 'sepuluh'], ['百', 'bǎi', 'seratus'],
  ['两', 'liǎng', 'dua (untuk jumlah)', '两个人 liǎng ge rén dua orang'],
];

const toCards = (rows) => rows.map(([h, p, m, ex]) => makeCard({ h, p, m, ex }));

/** Starter decks for a first run. `starter` marks them as examples in the list. */
export function starterDecks() {
  return [
    makeDeck('HSK 1: kata dasar', toCards(HSK1), { desc: 'Salam, kata ganti, makanan, dan waktu.', starter: true, seed: 'HSK 1: kata dasar' }),
    makeDeck('Angka dasar', toCards(NUMBERS), { desc: 'Satu sampai sepuluh, seratus, dan 两 untuk menghitung benda.', starter: true, seed: 'Angka dasar' }),
  ];
}
