// Measure-word (量词) drill: 一 ＿ 书 → 本. Data in web/measure.json, built from CC-CEDICT by
// scripts/measure.js. Pure, tested in test/measure.test.js.
//
// A wrong choice must really be wrong. CC-CEDICT lists only some of the measure words a noun
// takes (it gives 手机 only 部, though 台 is common too), so a measure word is never offered as
// wrong when CC-CEDICT anywhere lists it beside one of the noun's own (部 and 台 appear together
// for 机器). 个 and the general words (种 kind, 些 some) fit almost any noun and are never asked.

/** The measure words asked about, with what they count (in Indonesian). Order: roughly by use. */
export const CL_INFO = {
  本: 'buku, majalah, kamus',
  张: 'benda datar: kertas, tiket, foto, meja, ranjang',
  条: 'benda panjang yang meliuk: jalan, sungai, celana, ikan; juga berita dan pesan',
  只: 'banyak hewan (kucing, burung); satu dari sepasang (tangan, sepatu)',
  件: 'pakaian (terutama atasan), barang, urusan',
  位: 'orang, dengan sopan',
  家: 'toko, restoran, perusahaan',
  辆: 'kendaraan darat: mobil, sepeda, bus',
  台: 'mesin dan alat: komputer, televisi',
  部: 'film, karya tulis; telepon',
  把: 'benda yang dipegang atau bergagang: kursi, pisau, payung, kunci',
  杯: 'segelas atau secangkir minuman',
  双: 'sepasang: sepatu, sumpit, tangan',
  支: 'benda panjang yang kaku: pena, rokok; juga tim dan lagu',
  座: 'benda besar yang tetap di tempat: gunung, gedung, jembatan, kota',
  棵: 'pohon dan tanaman',
  朵: 'bunga, awan',
  封: 'surat',
  首: 'lagu, puisi',
  篇: 'tulisan: artikel, esai, karangan',
  场: 'kejadian yang berlangsung: pertandingan, pertunjukan, hujan',
  份: 'porsi, eksemplar (koran, dokumen), pekerjaan',
  块: 'bongkahan atau potongan: kue, sabun, batu; jam tangan',
  片: 'lembaran atau irisan tipis: daun, roti; hamparan',
  间: 'ruangan',
  套: 'satu set: pakaian, perabot, apartemen',
  顿: 'kali makan; omelan',
  节: 'jam pelajaran, gerbong, ruas',
  门: 'mata pelajaran, bahasa, keahlian',
  道: 'soal, hidangan, pintu, garis',
  所: 'lembaga dengan bangunan: sekolah, rumah sakit',
  头: 'hewan besar: sapi, babi, gajah',
  颗: 'benda kecil yang bulat: gigi, bintang, permen',
  项: 'butir atau item: tugas, aturan, proyek',
  名: 'orang menurut peran atau jumlah: siswa, pegawai',
  口: 'anggota keluarga; sumur',
  瓶: 'sebotol',
  幅: 'lukisan, gambar, peta',
  根: 'benda panjang dan tipis: tali, rambut, tongkat',
  面: 'benda datar yang menghadap ke depan: cermin, bendera',
  副: 'satu pasang atau set: kacamata, sarung tangan',
  层: 'lapisan, lantai gedung',
  段: 'bagian: jalan, waktu, teks',
  笔: 'sejumlah uang, transaksi',
  碗: 'semangkuk',
  盘: 'sepiring',
  匹: 'kuda; gulungan kain',
  架: 'pesawat; alat yang berangka',
  艘: 'kapal',
  粒: 'butiran kecil: beras, pasir',
};

// Containers count any food or drink (一碗牛奶 is as right as 一杯牛奶): never wrong for one another.
const GROUPS = [['杯', '瓶', '碗', '盘']];
// Close family takes 个: CC-CEDICT gives them 位 too, but 一位弟弟 is not what people say.
const KIN = new Set(['爸爸', '妈妈', '父亲', '母亲', '哥哥', '弟弟', '姐姐', '妹妹', '爷爷', '奶奶', '姥姥', '姥爷', '儿子', '女儿', '孙子', '孙女', '丈夫', '妻子', '兄弟', '姐妹']);

/**
 * Nouns of HSK levels up to `lv`. data.nouns rows are [hanzi, pinyin, level, [measure words],
 * ge]: ge is 1 when CC-CEDICT also gives 个 (shown as "also right", never asked).
 */
export function measureItems(data, lv) {
  return (data?.nouns || []).filter((n) => n[2] <= lv && !KIN.has(n[0])).map(([h, p, level, cls, ge]) => ({ h, p, level, cls, ge: !!ge }));
}

/** Measure words that may be offered as wrong for `item`: not its own, and never seen beside them. */
export function wrongFor(item, data) {
  const near = new Set(item.cls);
  for (const c of item.cls) for (const x of data.co?.[c] || []) near.add(x);
  for (const g of GROUPS) if (item.cls.some((c) => g.includes(c))) g.forEach((x) => near.add(x));
  return Object.keys(CL_INFO).filter((c) => !near.has(c) && data.py?.[c]);
}

/**
 * One question: { item, cl (the answer), opts [measure words], a, also [other right ones] }.
 * The answer is the noun's first measure word in CC-CEDICT, the usual one (电影: 部, not 片);
 * three wrong ones fill the four choices.
 */
export function measureQuestion(item, data, rand = Math.random) {
  const own = item.cls.filter((c) => CL_INFO[c]);
  if (!own.length) return null;
  const cl = own[0];
  const pool = wrongFor(item, data);
  if (pool.length < 3) return null;
  const opts = [cl];
  while (opts.length < 4) opts.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  for (let i = opts.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
  return { item, cl, opts, a: opts.indexOf(cl), also: [...own.slice(1), ...(item.ge ? ['个'] : [])] };
}

/** 一 before the measure word: yí before a 4th tone, otherwise yì. "yí gè", "yì běn". */
export function yiWith(clPinyin) {
  return /[àèìòùǜ]/.test(String(clPinyin)) ? 'yí' : 'yì';
}
