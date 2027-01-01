# Xiaoka (小卡, dulu Kartu Mandarin): catatan untuk Claude Code

## Menambah atau mengubah set kartu

Set yang ada di repo muncul sendiri di aplikasi. Aplikasi membaca
`https://raw.githubusercontent.com/joseyap124/Kartu-Mandarin/main/web/decks/index.json`
setiap kali dibuka dengan internet. Kalau tidak ada internet, dipakai salinan `web/decks/` yang
ikut di dalam build.

1. Buat `web/decks/<id>.json`:
   ```json
   { "id": "<id>", "title": "…", "desc": "…", "rev": 1,
     "cards": [ { "id": "1", "h": "你好", "p": "nǐ hǎo", "m": "halo", "ex": "你好！ Nǐ hǎo! — Halo!" } ] }
   ```
   - `p` memakai tanda nada (`nǐ hǎo`), bukan angka. Validasi menolak `ni3`. Dua bacaan dipisah dengan `/`.
   - `m` ditulis dalam bahasa Indonesia saja.
   - `ex` opsional. Formatnya `汉字句子。 Pinyin. — Arti.`: bagian hanzi dulu, lalu spasi, lalu sisanya.
   - `id` kartu harus tetap. Progres disimpan per `<id set>:<id kartu>`, jadi mengganti id kartu
     (termasuk memindah kata ke bab lain) membuat progres kata itu hilang.
2. Tambahkan entri ke `web/decks/index.json`: `{id, file, title, desc, count, rev, auto, group, mark}`.
   - `auto: true` berarti set ditambahkan otomatis. `auto: false` berarti set hanya muncul di **Pustaka**.
   - Setiap kali isi file diubah, naikkan `rev` di file **dan** di index. Perangkat yang sudah
     punya set itu akan memperbarui teks kartu tanpa menghapus progres.
3. Kalau set baru memuat hanzi yang belum pernah ada, jalankan `npm run hanzi-data` supaya data goresannya ikut.
   Jalankan juga `npm run dict` supaya kata-katanya masuk kamus ketuk-kata (tes gagal kalau `web/dict.json` tertinggal).
   Untuk hanzi baru, jalankan juga `node scripts/hanzi-info.js dictionary.txt` (komponen/radikal, `dictionary.txt` dari repo makemeahanzi)
   dan `python3 scripts/hanzi-font.py NotoSansSC-Medium.otf` (potongan font hanzi, font dari repo notofonts/noto-cjk). Tanpa dua langkah ini
   hanzi baru tetap tampil, hanya tanpa data komponen dan memakai font bawaan perangkat.
4. Periksa pinyin dengan `node scripts/check-pinyin.js <cedict.json>` (kartu, kalimat contoh, bacaan, dan soal dibandingkan
   dengan CC-CEDICT). Temuan yang setelah diperiksa ternyata benar dicatat di `ALLOW` beserta alasannya.
   Pemeriksa ini tidak bisa menangkap hanzi berbacaan ganda yang berdiri sendiri (只 zhī/zhǐ, 还 hái/huán) bila
   kedua bacaan ada di kamus, jadi kalimat dengan hanzi seperti itu tetap perlu dibaca.
5. Jalankan `npm test`. Tes memeriksa setiap file di `web/decks` dan kecocokannya dengan index.
   Commit, lalu push ke `main`. APK baru tidak terbit (lihat *Rilis*); aplikasi mengambil set itu sendiri.

Teks kartu yang diubah pengguna di aplikasi (`tt`) dan kartu yang dihapusnya (`gone`) tetap begitu saat set
diperbarui (`mergeDeck` di `web/lib/sync.js`).

Cara ini hanya bekerja selama repo publik, karena raw.githubusercontent.com tidak bisa membaca repo privat
tanpa token.

## HSK

`web/decks/hsk/hsk{1-6}-NN.json` berisi 5400 kata dari silabus HSK 3.0 (2025), tingkat 1–6.
Sumber datanya paket npm `hsk3.1-syllabus` (MIT). Kata dibagi per tema dengan maksimal 50 kata
per set, diurutkan HSK 1 → 6. Artinya diterjemahkan oleh Claude, jadi mungkin ada yang keliru.
Saat memperbaiki arti, naikkan `rev` set tersebut (di berkasnya dan di `index.json`).
Set ini bukan bab: judulnya tanpa nomor (`HSK 1 · Orang & Keluarga`), dan id serta isi setnya tidak pernah diubah, sebab
progres kartu dan versi aplikasi yang lama bergantung padanya. Bab di tab Belajar mengambil katanya dari beberapa set.

### Kalimat contoh kartu

Bentuk `ex` selalu `汉字句子。 Pinyin. — Arti.`; `examplesOf()` memotongnya menjadi kata menurut spasi pinyinnya, jadi satu
kata pinyin = satu ubin di latihan. Kalimatnya harus kalimat yang benar-benar akan ditulis penutur asli, bukan terjemahan
dari bahasa Indonesia, dan memuat kata kartunya. Baca dulu hanya Mandarinnya, baru cocokkan pinyin dan artinya.
Ejaan pinyinnya:

- Perubahan nada ditulis (`bú shì`, `yí ge`, `yìqǐ`), nada netral tanpa tanda, dan apostrof sebelum suku kata a/e/o
  (`xiāoshòu’é`, `cóng’ér`).
- 了, 着, 过 menempel pada kata kerja (`mǎile yì hé`, `zhànzhe`, `chīguo`); 了 di akhir bagian kalimat terpisah (`dào le`).
- 得/地/的 terpisah (`de`); kata tempat terpisah dan netral (`zhuōzi shang`, `jiā li`); `měi tiān`, `dì yī`, `hěn duō` dua kata.
- Dua kalimat berkutip dipisah spasi: `“Xièxie nǐ!” “Bú kèqi.”`

## Bacaan

Sumbernya ada di `scripts/readings/hsk{1-6}.txt`; formatnya dijelaskan di bagian atas `scripts/readings.py`.
Teksnya ditulis sendiri, jadi jangan menyalin teks dari buku pelajaran (hak cipta).
Setelah mengubah sumber, jalankan `pip install pypinyin`, lalu `python3 scripts/readings.py`. Skrip ini
menulis `web/readings.json` dan melaporkan kata di atas level (`DI ATAS LEVEL`) atau kata yang tidak ada di kamus.
Kata seperti itu diperbaiki dengan mengganti katanya, menambahkannya ke glosarium (`! 词 | cí | arti`), atau memberi
pemisah `_` bila pemotongan katanya keliru (`每个_人`). Untuk pinyin yang salah pilih, tambahkan `{bacaan}`
sesudah katanya (`吃惊地{de}`). Kalau ada hanzi baru, jalankan juga `scripts/hanzi-font.py` (`test/font.test.js` gagal kalau terlupa).
Cerita per bab ada di `scripts/readings/bab<level>.txt` dengan id `b<level>-<nn>` (mis. `b1-44` untuk
`hsk1-44`, bab 4 di HSK 1). Pembangun menambahkan `bab` dan `bt` ("Bab 4: Keluarga dan umur", dari baris `@` di `scripts/bab/hsk<n>.txt`).
Cerita satu tingkat bersambung (tokoh yang sama). Cerita HSK 1–4 hanya memakai kata yang sudah diajarkan sampai babnya, selain isi glosariumnya (diuji);
di HSK 5–6 kosakatanya boleh dari seluruh tingkat itu. Cerita bab versi lama sekarang bacaan tambahan dengan id yang sama di `hsk<level>.txt`: `b1-01` … `b1-19`, `b2-01` … `b2-15`, `b3-01` … `b3-21`, `b4-01` … `b4-29`; dialog `b1-21` … `b1-40` (2.0.6–2.0.8) sudah dihapus. Setelah menulis, jalankan juga
`node scripts/check-pinyin.js <cedict.json>` (nama tokoh pun dicek; 安妮 = Ānnī).
Glosarium bersama: baris `!` di atas `@` pertama sebuah berkas berlaku untuk setiap cerita di berkas itu yang memakai katanya.
Cerita berisi beberapa teks (HSK 1–4, `tx`): `== 标题 | judul | situasi` memulai teks, `安妮：…` memulai giliran bicara, `? 3 | …` bertanya tentang kalimat ke-3 teks itu.
Pembicara didaftarkan sekali di atas berkas (`& 安妮 = Ani | p`; suara `l` pria, `k` kakek, `p` wanita, `q` wanita lain, `n` nenek, `a` anak). Format lengkap di awal `readings.py`.
Tanda satu suku kata sesudah kata yang lebih panjang (`各种{zhǒng}`) tidak dipakai, sedangkan bacaan utuh (`便宜{piányi}`) dipakai.
Uji juga meminta panjang minimal cerita bab HSK 4/5/6: 580/900/1350 hanzi (target ±700/1000/1500, setara teks
buku pelajaran). Jebakan pemotongan yang sering muncul: `有_时候`, `那天_下午` (天下 = HSK 6), `X十_分钟`,
`才_能`, 没 → 没有, 杯/瓶/袋/箱/盒/桌 tidak ada di kamus sebagai satuan (ganti kalimat atau pakai glosarium),
`成` tunggal dianggap HSK 6 (说成/换成 → ubah kalimat), `学会` = HSK 6 (perhimpunan ilmiah; "belajar sampai bisa" = `学_会`),
`一_样` (satu macam) dan `一_道彩虹` (kata satuan), bukan 一样 "sama" dan 一道 "bersama".
Jebakan lain: 话 tunggal (一句话, 说不出话) dan 的话 yang rakus (第四天的话剧) → ubah kalimat; 点儿 tanpa 一;
kata pisah seperti 报了名/道了歉/费了劲 → 报名了/向…道歉; 妈/爸 → 妈妈/爸爸; X色 selain kata kamus → hindari.
地 tunggal wajib ditandai `地{de}` (partikel: 慢慢地走) atau `地{dì}` (tanah, tempat), kecuali sebelum 上/下/里/面
atau tanda baca; pembangun melaporkannya. Begitu pula 得 sesudah kata ganti, kata keterangan, atau di awal
klausa: tandai `得{děi}` (harus: 我们得走了), `得{dé}` (mendapat: 得出结论), atau `得{de}`.
了 sesudah 不 otomatis dibaca liǎo (吃不了); 得了 sesudah kata kerja perlu `得{de}_了{liǎo}`. Pemotongan 有时+间,
十分+钟, 不同+意, 好多+了, 好不+好, dan 学会+了 diperbaiki otomatis (`SPLIT_BEFORE` di `readings.py`). Satu kata hanya punya satu entri glosarium per bab, jadi hanzi berbacaan ganda (倒 dào/dǎo) dipakai satu bacaan
saja dalam satu bab. 不 dan 一 di antara kata yang diulang dibaca ringan (去不去 qù bu qù, 看一看 kàn yi kàn), begitu juga 要不要
dan 下不下雨, dan paruh kedua kata kerja yang diulang (看看 kàn kan; daftar `TWICE`, bukan 画画/数数/走走停停; rekamannya memakai
nada penuh, lihat `sentencePlan()`). 场 untuk hujan, salju, sakit, dan kebakaran ditandai `场{cháng}`, untuk pertandingan dan pertunjukan chǎng.
个人 sesudah angka, 每, 几, 多, 两, dan 半 dipisah menjadi 个 + 人 otomatis. 不 yang berarti "tidak bisa" juga ringan (听不懂 tīng bu dǒng) bila kata kerja dan hasilnya ada di `CANNOT`.
过 sesudah kata yang tidak ada di `GUO_AFTER`/`GUO4_AFTER` wajib ditandai `过{guo}` (pernah) atau `过{guò}` (lewat).
Marga di glosarium yang juga kata biasa (高, 张, 钱) dibaca sebagai nama hanya di samping 小/老/姓 atau sebutan (`TITLES`); selain itu ditandai, mis. `工资不高{gāo}`.
Hanzi tunggal berbacaan dua (`MARKED`: 长 只 种 干 假 数 倒 转 落 划 吐 量 调 空 当 结 称 露 为 背 处 钻 场 …) selalu ditandai, mis. `长{zhǎng}`; begitu pula 着
sesudah kata di `ZHAO_AFTER` (睡着{zháo}). 场: `场{cháng}` untuk hujan, salju, sakit, api, dan tangis, `场{chǎng}` untuk pertandingan dan pertunjukan.
还 selalu hái, 行 xíng, 难 nán (`ALONE`), juga bila glosarium babnya mengajarkan bacaan lain; yang lain ditandai (`还{huán}` mengembalikan, `行{háng}` baris).
还 di depan kata di `HUAN_BEFORE` dan 行 sesudah bilangan wajib ditandai; 还给 bisa keduanya. Tanpa tanda, pembangun melaporkannya dan tidak menebak.
Tanda di tengah kata yang lebih panjang tidak dipakai: `地{de}点头` terpotong 地点|头. Pembangun melaporkannya bila bacaannya bertentangan dengan katanya; beri `_`.
Pembangun memotong kata terpanjang dari kiri, jadi kata bisa menelan huruf kata berikutnya: 认真地点头 → 地点|头. Tulis `_` di batas yang benar
(`认真地{de}_点头`, `从_中国`, `第一天_上班`, `说的_话`). `test/segment.test.js` membandingkan potongan semua bacaan, tata bahasa, dan bab dengan
pemotong aplikasi dan menyebut kalimat yang batasnya bersilang.
Draf boleh ditaruh di
`scripts/readings/draft/` (tidak ikut dibangun) lalu dipindah bila semua bab sudah lengkap, karena uji
meminta setiap bab dalam satu tingkat punya cerita.
Soal bacaan (`? pertanyaan | *jawaban | salah | salah | salah`): opsi salah harus **pasti salah menurut teks** dan
masuk akal (bukan lelucon), dan panjang opsi tidak boleh membocorkan jawaban. Uji meminta jawaban menjadi satu-satunya
opsi terpanjang, dan juga satu-satunya opsi terpendek, masing-masing di paling banyak 40% soal (semua tingkat;
peluang acak 25%, jadi jangan juga membuat jawaban tidak pernah terpanjang). Cara yang dipakai: padatkan jawaban, dan perpanjang pengecoh dengan detail yang tetap
mempertahankan inti yang salah. Jangan memakai kejadian lain dari bab yang sama sebagai pengecoh bila bisa dibaca
sebagai jawaban yang benar juga.
Kesinambungan cerita bab: kebun kopi paman Ani (叔叔) ada di kampung halamannya di Indonesia. Kebun kopi di Yunnan ada di
kampung 老周 (rekan kerja Da Wen, HSK 5); di HSK 6 dikelola tetangganya, yang dipanggil 舅舅 oleh seluruh desa (mulai `b6-11`),
bukan keluarga Da Wen (dari Kunming enam jam naik mobil; desa itu punya internet sejak `b5-33`). 舅舅 di HSK 5 orang lain (paman Da Wen), jadi gambar petani itu hanya dipakai mulai HSK 6 (`bab.py`). 叔叔 di HSK 6 = adik ayah Da Wen, ayah 乐乐 (Lele).
Kedua orang tua Da Wen berasal dari Beijing: mereka bekerja di Harbin sewaktu dia kecil dan pindah kembali setahun sebelum `b4-02`; musim panas masa
kecilnya di rumah halaman kakek-neneknya di Beijing. Ayahnya dulu bekerja di pembangkit listrik, lalu sopir taksi (`b4-02`); ibunya guru SD.
Ani besar di desa pegunungan, tiga jam naik mobil dari Jakarta lewat jalan baru (`b4-08`, `b4-27`); orang tuanya pindah ke Jakarta setahun sebelum `b6-01`.
Ani tiba di Beijing empat tahun sebelum tahun ke-0 dan baru kenal 刘教授 di `b4-10`. 小李 perempuan dan sudah menikah (`b5-03`), jadi pengiring
pengantin Ani 美子 (`b5-15`); 阿强 = teman kuliah Da Wen, pekerja pabrik di `b4-11` = 阿伟.
Waktu: Ani mulai S2 September tahun ke-0 (`b4-29`), menikah Oktober tahun ke-1, 山山 lahir Oktober tahun ke-5, HSK 6 dari Imlek
tahun ke-6 sampai Agustus tahun ke-11.
Da Wen mulai bekerja dua tahun sebelum tahun ke-0 (`b3-19`, musim gugur), jadi tiga tahun di `b5-17` dan enam tahun di `b5-43`. Kucing 馒头 milik Da Wen (`b3-19`, `b4-21`),
lalu tinggal di rumah 姥姥 (`b5-30`, `b5-37`) dan diambil lagi di `b6-08`. Kelenteng di Semarang ditulis 三保洞 (Sam Poo Kong), kotanya 三宝垄.
Perusahaan 山里的咖啡 berdiri Januari tahun ke-5 (`b5-43`), usaha 阿强 sendiri sejak `b5-17`. Mesin sangrai kecil yang dipatenkan ada di desa sejak
`b6-29`; mesin tua yang dibeli bekas ada di sekolah kopi (`b6-40`, `b6-43`, lalu di museum `b6-49`). Ulang tahun Ani 15 April (`b4-14`, `b5-08`);
orang tuanya sudah enam puluhan di `b4-17` dan `b5-01`. Bab yang mundur dalam waktu diberi tanda di kalimat pertama (今年四月…).
Bab HSK 4 yang baru (`b4-31` … `b4-50`) berlangsung di tahun yang sama dengan cerita lamanya dan tidak boleh bertentangan dengannya: 张师傅 menjual bakpao
di dekat stasiun, putrinya 18 tahun dan ingin menjadi dokter; proyek gelas termos untuk Indonesia di kantor Ani; Ani kadang menjadi penerjemah di rumah sakit; 高律师 berbaikan
dengan saudaranya; 奶奶 belajar di 老年大学; Da Wen diterima pindah ke Beijing lima hari sebelum ujian Ani dan merahasiakannya (`b4-45`), lalu pulang Januari dengan kereta karena
penerbangannya batal (`b4-46`); Ani dan 美子 berlari 21 km (`b4-47`).
Bab HSK 1–3 (`b1-41` … `b3-48`) adalah tahun-tahun pertama Ani: tiba September empat tahun sebelum tahun ke-0 (19 tahun) dan tinggal di rumah 王老师 di lantai tiga sampai Juli dua tahun kemudian
(`b3-33`), lalu sendiri di lantai enam di kompleks sebelah. Keluarga Wang: 王先生 (kantoran, pandai memasak), 王老师, kakak 小月 (kuliah di kota lain, lulus dan pulang di `b3-33`, ingin menjadi pelukis `b3-47`),
小月 (enam tahun di `b1-44`, kelas tiga di `b3-40`), dua kucing, dan anjing putih sejak `b1-54`; 爷爷 王大山 (dulu dokter) dan 奶奶 (marga 李) tinggal lima jam naik mobil, kaki 爷爷 cedera karena bulu tangkis dan ia dirawat seminggu di `b3-38`; kota kelahirannya kecil dan sekarang punya kereta cepat (`b3-48`).
Ani punya kakak laki-laki, kakak perempuan (menikah Desember, sebulan sesudah `b3-37`), adik laki-laki, dan adik perempuan; ayahnya guru, ibunya menjahit dan tidak bisa berbahasa Mandarin; orang tuanya belum pernah ke Beijing sebelum HSK 5.
Da Wen (teman kuliah dari Harbin) dan Ani masih berteman di HSK 1–3; ia pindah ke Shanghai Oktober dua tahun sebelum tahun ke-0 (`b3-36`). Orang tuanya di Beijing sejak sebelum `b3-48`.
Ani ke Tembok Besar tiga kali, Miko baru sekali (`b2-35`); Ani berenang cepat, tetapi hampir tidak pernah bermain bulu tangkis (`b3-39`). 美子 datang Februari tahun kedua (`b2-21`), kakak perempuannya berkunjung di `b3-31`;
kamus dari ayahnya hilang dan ketemu di `b3-44`. Ani bekerja di kantor sejak musim gugur (`b3-41`, setengah tahun); 小李 rekan kerjanya, belum menikah, ingin belajar bahasa Indonesia (`b3-47`).
Tetangga baru Ani: guru dari timur laut dan suaminya yang pelukis dari selatan (`b3-43`). Ani dan 美子 melihat panda di Chengdu (`b3-45`, `b3-46`).
Cerita versi lama di bacaan tambahan menceritakan masa yang sama dengan cara lain; bab baru tidak perlu cocok dengan rinciannya.
Sebelum menulis 第一次 atau 从来没有, cari dulu di bab sebelumnya apakah hal itu memang belum pernah terjadi.
Gaya kalimat: sesudah menulis, baca ceritanya **hanya dari teks Mandarin** (terjemahan ditutup) dan ganti yang terasa seperti terjemahan. Yang
pernah harus diganti: 咖啡后面的故事 → 背后; 一句也说不出来 → 一句话也说不出来; 认识了八年 → 认识八年了; 取血 → 抽血; 一份咖啡 → 一杯咖啡;
竞争很厉害 → 很大/很激烈; 桌子上一下子安静了 → 大家一下子都安静了; 拿着机器的年轻人 → 拿着摄像机的年轻人; pokok kalimat yang diulang di setiap anak kalimat (她…，她… → 她…，…).

### Kata yang bisa diketuk di kalimat contoh dan "Bacaan saya"

Kalimat yang tidak dipotong oleh pembangun dipotong saat ditampilkan oleh `web/lib/segment.js`: kata terpanjang dari kiri, kecuali bila huruf
terakhirnya lebih cocok untuk kata berikutnya (从|中国, 有|时间, 留|下来). `CUT` dan `KEEP` berisi perkecualian satu per satu. Batasnya diukur
terhadap pinyin 5.931 kalimat contoh kartu (salah gabung 64 → 3); setelah mengubah aturannya, ukur lagi dan tambahkan kasusnya di
`test/segment.test.js`. Nama dan kata sehari-hari yang dipakai kalimat contoh tetapi tidak ada di set mana pun (北京, 乐队) ada di
`web/lib/extra-words.js`, hanya untuk ketukan; halaman kata dan Cari memakai kamus lengkap.

## Tata bahasa

Sumbernya `scripts/grammar/hsk{1-6}.txt`; formatnya dijelaskan di bagian atas `scripts/grammar.py`, yang
menulis `web/grammar.json`. Daftar butir resmi (新版HSK考试大纲 2025, dari repo krmanik/HSK-3.0) ada di
`scripts/grammar/syllabus.json`; setiap butir resmi tingkat yang sudah punya sumber harus dirujuk (`& nomor`) oleh
minimal satu pola. Di menu, pola berurutan menurut bab yang memakainya, dengan nomor babnya (`b`, dibaca `grammar.py` dari baris `+` di `scripts/bab/`), jadi `grammar.py` dijalankan lagi setelah pola
sebuah bab berubah. Contoh memakai kosakata sampai tingkat itu (jebakan pemotongan sama dengan Bacaan). Kata kunci
ditulis dalam kurung siku `[...]` (seluruh kalimat bila yang ditanyakan urutan katanya), dan setiap contoh membawa tiga pilihan salahnya sendiri yang **pasti salah**: bukan kalimat
lain yang tetap gramatikal (mis. 很喜欢 untuk 都喜欢, 还去 untuk 再去, 是 + kata sifat yang bisa dibaca sebagai
penegasan). Isinya kata sungguhan yang ditolak oleh arti atau tata bahasanya, bukan hanzi jawaban yang diacak (来从 untuk 从来
bisa dijawab tanpa mengerti apa-apa), kecuali urutan kata yang memang ditanyakan. Pembangun (`build_question()`) membaca setiap pilihan
seperti kalimatnya: katanya harus ada di kamus dan setingkat, bentuknya sama dengan celahnya (太…了 berdampingan dengan 已经…了), dan
pinyinnya ikut disimpan, karena aplikasi menampilkannya di atas hanzi. Pola dua bagian dan frasa yang tidak ada di kamus didaftarkan
di `scripts/grammar/ungkapan.txt` setelah dibaca satu per satu. Kalimat contoh dan soal di bab mengikuti aturan yang sama dengan kalimat kartu:
tulis hanya yang wajar diucapkan atau ditulis penutur asli, bukan sekadar yang benar menurut pola (请再说一遍, bukan 请再说一下). Jawaban paling panjang/pendek sendiri di paling banyak 40% soal. Setelah mengubah, jalankan `python3 scripts/grammar.py`, `npm test`, dan `check-pinyin.js`.

## Tab Belajar (per bab)

Tab *Belajar* di tengah bilah bawah (permintaan pemilik, dengan contoh layar sebuah aplikasi belajar bahasa; contoh hidupnya ia setujui dulu): peta bab
HSK 1–6, lembar isi bab, dan pelajaran yang dimainkan layar demi layar. 162 bab menurut silabus HSK 3.0. Kata diambil
dari set HSK (`k`: set → nomor kartu; `h`: hanzinya) dan ceritanya dari `readings.json`; yang ditulis khusus hanya judul, topik silabus,
“Anda bisa …”, situasi, dan tata bahasa yang muncul di cerita: `scripts/bab/hsk<n>.txt` (format di awal `scripts/bab.py`) → `web/lessons-<n>.json`, satu berkas per
tingkat yang baru diambil saat tingkat itu dibuka. Gambar, warna, tokoh, dan teksnya milik sendiri: jangan meniru aplikasi lain.

Pelajaran sebuah bab (`flowOf()`), alamatnya `#langkah/hsk4-31-<nama>`. **Urutannya satu dan sama untuk semua orang** (permintaan pemilik: orang harus tahu mulai dari mana,
bukan memilih): Dialog 1 → Pinyin (HSK 1; sesudah kata pertama dikenal) → Dialog 2, 3, … → Hanzi → Susun kalimat → Tes. Setiap dialog punya lima tahap yang selalu berurutan (`stagesOf()`):
**1 Kosakata → 2 Dengar** (dialog yang sama tanpa teks, dengan satu soal) **→ 3 Baca** (dialog itu lagi, dengan teks) **→ 4 Pola → 5 Bicara**. Tanda "Mulai di sini" / "Lanjut di sini" (`flag()`) menandai
satu-satunya langkah berikutnya di peta, di lembar bab, dan di tombolnya; jangan menambah pilihan urutan.

| Nama | Isi | Data |
|---|---|---|
| `pinyin` | HSK 1 (15 bab): dengar, rakit suku kata, nada, ejaan, ucapkan | `scripts/bab/pinyin.txt` → `web/writing.json` |
| `teks-1` … | satu per teks (HSK 5–6: satu per bagian cerita): kata → dengar → baca → pola → main peran (`stagesOf()`; main peran di HSK 5–6 sekali, sesudah bagian terakhir) | cerita, kata, dan pola bab; `scripts/bab/peran-<n>.txt` → `web/roles.json` |
| `hanzi` | HSK 1 bab 7–15 dan HSK 2–6: goresan, radikal, bunyi, hanzi mirip, dua bacaan | `scripts/bab/hanzi-<n>.txt` → `web/writing.json` |
| `kalimat` | menyusun dan mengucapkan kalimat bab itu | cerita dan contoh kartu |
| `tes` | 10–15 soal, lulus mulai 80% | |

- Urutan membangun ulang: `python3 scripts/readings.py`, `grammar.py`, `bab.py`, `rangkai.py`, `tulis.py`, `peran.py` (lalu `bab.py` lagi bila judul pelajaran Pinyin atau Hanzi, atau bab yang punya percakapan, berubah),
  lalu `npm test` dan `check-pinyin.js`. Semuanya harus melaporkan 0 masalah (`--check` hanya memeriksa). Setelah mengubah cerita, pola, atau set satu
  tingkat, `bab.py` dan `rangkai.py` selalu dijalankan lagi: yang pertama dan `test/lesson.test.js` memeriksa bahwa contoh pola memang ada di cerita.
- `rangkai-<n>.txt` → `web/swap.json`: untuk setiap pola HSK 1–6 (500) satu kalimat yang bagiannya bisa diganti. **Setiap gabungan harus kalimat yang benar-benar
  diucapkan orang** (`rangkai.py -v` menampilkan semuanya untuk dibaca), dan hanya memakai kata sampai teks yang memuat polanya.
- `peran-<n>.txt` → `web/roles.json` (HSK 5–6): cerita panjangnya tidak berupa dialog, jadi setiap bab punya satu percakapan sendiri di sekitar ceritanya: 3–5 giliran pelajar, masing-masing dengan dua
  jawaban salah yang bahasanya benar tetapi jelas tidak menjawab (`roleOf()`). Percakapannya tidak boleh bertentangan dengan cerita, memakai paling sedikit 3 kata bab itu, dan hanya memakai kata sampai bab itu.
  Jawaban yang benar menjadi satu-satunya yang terpanjang, atau terpendek, di paling banyak 40% giliran tiap tingkat (`peran.py`). Setiap pembicara punya gambar di `web/lib/people.js`. Bab atau bagian yang sudah selesai di versi lama tetap selesai tanpa main peran dan tanpa pelajaran Hanzi.
- Isi HSK 5 dan 6 (susunan, pola, Hanzi, main peran) disusun sendiri dari silabus dan kata HSK 3.0, karena buku pelajarannya belum terbit (permintaan pemilik). Bila bukunya terbit, tanyakan dulu sebelum menyesuaikan.
- `gambar.txt` → `web/pictures.json` (`scripts/gambar.py <icons.json>`): gambar kata, gambar bab di peta, dan tempat setiap teks.
  Di HSK 5–6 setiap bagian cerita punya tempatnya sendiri, menurut apa yang terjadi di bagian itu (`bab.py` memeriksa jumlahnya): baca ceritanya dulu, jangan menebak dari judul. Sebuah kata mendapat gambar hanya bila gambarnya langsung
  dikenali; kata seperti 些 atau 觉得 memakai artinya. Gambarnya Fluent Emoji (MIT, `web/img/LICENSE-fluent-emoji.txt`), tempat dan tokohnya digambar sendiri.
- `share_words()` di `bab.py` membagi kata satu tingkat: setiap kata di tepat satu bab, yaitu bab yang ceritanya memakai kata itu (`$` memaksa
  kata ke bab ini). Sebuah kata boleh berada di dalam satu kata lain (店 di 书店), tidak pernah melintasi batas dua kata (科学 bukan bagian 本科|学). Kata yang
  tidak ada di cerita mana pun dilaporkan: tulis kalimat dengan kata itu, jangan mengubah setnya.
- `~` mencatat subtopik silabus sebuah bab (`topik.json`, dari ofou/hsk); setiap subtopik harus punya bab. Judul bab pendek dan tentang
  topiknya. Judul, teks, contoh, penjelasan, soal, gambar, dan suara tidak pernah disalin dari buku pelajaran, dan isi buku tidak masuk ke repo ini.
  Di HSK 1–4 pemilik meminta susunannya mengikuti buku yang ia pakai: jumlah bab (15, 15, 18, 20), jumlah teks per bab, urutan topik dan pola. Hanya susunan itu yang diikuti; tokoh dan alur
  bukunya juga tidak ditiru. Judul yang kebetulan sama dengan judul pelajaran di buku diganti, kecuali ungkapan sehari-hari (你好！).
  Di HSK 1–4 kata baru tiap bab juga sama dengan kata baru pelajaran yang sama di buku itu (permintaan pemilik), 10 sampai 60 kata per bab; jumlahnya diuji di `test/lesson.test.js`.
  Kata set yang tidak ada di daftar kata di belakang bukunya tetap mengikuti buku itu sejauh tercetak: 5 kata HSK 2 menurut halaman buku pelajaran, 47 kata HSK 3 menurut
  tabel kata tiap pelajaran di buku latihannya, dan di HSK 4 其次 (bab 14), 眼镜 dan 打印机 (18), 京剧 (19), 安检 (20). Sisanya, 286 kata HSK 4, ditempatkan sendiri di bab
  yang memakainya: buku latihan HSK 4 tidak ada, dan sebagian besar kata itu tidak tercetak di buku pelajarannya. 答应 (bab 2), 永远 (9), 自然, 暑假, 兴奋 (10), dan 记者 (17) mengikuti pelajaran yang mencetaknya.
  Tingkat itu tercantum di `BOOK` (`scripts/bab.py`): di sana sebuah kata selalu milik cerita pertama yang memuatnya, jadi satu kata yang terselip terlalu awal di sebuah dialog memindahkan kata itu ke bab lain dan tesnya gagal.
  Bila teks `bab1.txt` … `bab4.txt` diubah, setiap kata harus tetap di babnya: jangan memakai kata dari bab sesudahnya, dan jangan menghapus satu-satunya pemakaian sebuah kata baru di babnya.
- Bab berisi beberapa teks (`tx`, HSK 1–4), masing-masing dengan kata, teks, soal, dan satu pola dari teks itu (dua di teks kedua bab 4 dan teks pertama bab 7 HSK 1; `patternsOf()`): tiga dialog di HSK 1, tiga dialog dan satu bacaan di HSK 2 dan 3, dua dialog dan
  dua bacaan di HSK 4. Kata baru per teks paling sedikit 2, 1, 4, dan 6 (`LEAST` di `bab.py`; HSK 2 hanya punya 200 kata untuk 60 teks), paling banyak 20; dua soal per teks (di bab pertama HSK 1 kadang satu).
  Satu teks adalah satu pelajaran. Progresnya disimpan per tahap, sehingga pelajaran yang ditinggalkan dilanjutkan dari tahap berikutnya: `va` bagian kata, `la` dengar (1 didengar, 2 soalnya benar), `ca` baca, `ga` pola, `pa` main peran, `ra` soal benar, `sa` bintang untuk teks 1,
  `cb` … untuk teks 2 (`noted()`; hanya huruf, sebab versi lama membuang kunci lain). Alamat langkah versi lama (`kata-2`, `cerita-2`, `tata-2`) membuka `teks-2`. Bacaan, Simak cerita, dan Simulasi memakai judul dan pembicara teks yang sama (`textsOf()`, `storySentences()`).
- Id bab tidak pernah dipakai ulang untuk bab lain (progres tersimpan di `S.path[id]`). Tingkat yang ditulis baru melanjutkan nomornya: HSK 1 `hsk1-41` … `hsk1-55`
  (sebelumnya `01`–`19` sampai 2.0.5 dan `21`–`40` sampai 2.0.8), HSK 2 `hsk2-21` … `hsk2-35` (`01`–`15`), HSK 3 `hsk3-31` … `hsk3-48` (`01`–`21`), HSK 4 `hsk4-31` … `hsk4-50` (`01`–`29`).
  `carryOver()` (`BEFORE`) memindahkan progresnya menurut bagian yang sudah lulus: siapa yang lulus bab 1–8 dari 20 bab lama mulai di bab 7 dari 15 bab baru.
- Pilihan salah harus pasti salah. Jebakan yang pernah muncul: 是 + kata sifat (penegasan, jadi benar), 我去北京坐火车
  (beruntun, juga benar), 的 yang membentuk frasa benda, “书在桌子上” di samping “桌子上有书” untuk arti yang sama.
- Kalimat untuk disusun, diucapkan, dan disimak berasal dari cerita (`piecesOf()`) dan dari contoh kartu bab itu
  (`examplesOf()`: "汉字。 Pinyin. — Arti." dipotong menurut pinyinnya), kecuali contoh yang memuat kata dari bab berikutnya (`familiar()`). Kalimat cerita HSK 4–6 hanya dipakai bila barisnya satu
  kalimat, karena terjemahannya lebih bebas; memotong di koma tidak dipakai lagi (artinya bisa salah pasang).
- Cerita panjang (HSK 5–6) tanpa pembicara dan gelembung: baris dibaca per bagian (±11 kalimat, menurut paragraf; `c` dan `cq`
  di berkas bab), dan setiap bagian diakhiri soal yang jawabannya ada di bagian itu (`storyPart()`, baris `*` di sumbernya). Satu bagian = satu pelajaran `teks-<n>` (`inParts()`), dengan kata dan pola yang dibagi rata (`evenly()`);
  kunci lama `v` `c` `g` tetap dibaca dan ditulis bersamanya.
- Logika murni di `web/lib/lesson.js` (`test/lesson.test.js`): pembagian kata (±8 per bagian), baris cerita, kalimat yang
  layak disusun atau diucapkan, dan soal tes. `S.path['hsk5-03']` hanya berisi angka yang bertambah (tahap setiap teks seperti di atas; `y` pinyin, `z` hanzi, `k` kalimat, `sk` bintangnya, `t` nilai tes terbaik, `d` kapan lulus,
  `at` terakhir dikerjakan; `w` dari versi sampai 2.0.5 tidak dibaca lagi karena katanya berbeda), jadi `mergeState()` cukup mengambil yang terbesar. Bintang (`starsFor()`): 3 mulai 90% benar pada jawaban pertama, 2 mulai 70%, selain itu 1; di tes mulai 95 dan 88.
  Kata yang sudah dikenal dari mode lain tidak mendapat kartu perkenalan, hanya soal (`wordPlan()`).
- Layar di `app.js`: `#bab` atau `#bab/2` (peta HSK 2, `mapView()`), `#bab/hsk5-03` (peta dengan lembar bab itu, `chapterSheet()`), `#langkah/hsk5-03-teks-1` (`langkahView()`). `STAGE[tahap]` menyusun layar satu tahap,
  `RUN` layar pelajaran lain, dan `playStep()` memutarnya; `SCREEN[jenis]` menggambar satu layar dan memanggil `x.mark(ok)` lalu `x.next()`. Soal yang salah kembali
  di akhir tahapnya sampai benar, kecuali di tes. Jawaban kata masuk ke `drillMark()`, dan setelah satu bagian kartunya dijadwalkan (`schedule()`). Pelajaran yang sudah selesai diputar utuh lagi (`x.over`).
- Modulnya: `web/lib/path-map.js` (jalan dan pemandangan enam tingkat dalam empat musim), `places.js` (tempat adegan, `tempat@malam` dan `+telepon`), `people.js` (tokoh menurut hanzi namanya; tokoh tanpa gambar sendiri mendapat rupa menurut
  suaranya), `play.js` (adegan, kartu, gambar, jodohkan, rangkai, main peran), `writing.js` (layar Pinyin dan Hanzi). Gayanya di `web/learn.css`; palet gelapnya ditulis dua kali (tema gelap yang dipilih, dan yang mengikuti perangkat).
- Tempat tidak boleh monoton (permintaan pemilik): hampir setiap tempat punya beberapa sudut (`MORE` di `places.js`, `rumah~2`), dan `goRound()` membagikannya di sepanjang tingkat, jadi tempat yang datang lagi
  terlihat dari sudut lain. Di `gambar.txt` cukup nama tempatnya; `~k` hanya bila ceritanya memang membutuhkan sudut itu (`panggung~2` ruang ceramah, `panggung~1` panggung musik), `~0` sudut yang biasa. Sudut baru harus cocok
  dengan semua cerita yang memakai tempat itu (jangan menaruh gedung negara lain di Beijing).
- Latar peta: empat musim, pilihan pemilik dari tujuh gaya. Satu tingkat adalah satu tahun: `seasonAt()` memberi setiap musim seperempat dari babnya, dan musim berikutnya datang perlahan
  selama kira-kira dua bab (`turnSeason()` saat digulir). Setiap musim satu lapisan `.season` dengan gambar yang sama; warnanya `--p-…` per musim di `learn.css` (terang, dan gelap ditulis
  dua kali), pohonnya `tree()`, yang berjatuhan `fall()`. Paling banyak dua lapisan terlihat, yang lain `hidden` dan digambar selagi layar diam. Peta harus langsung terbuka di musim bab
  yang dituju (`mapStart()`): musim semi tidak boleh berkelebat dulu.
- Pelajaran pertama sebuah tingkat menambahkan seluruh set tingkat itu, tanpa menahan layarnya: set yang dipakai bab itu dulu, sisanya sesudah layarnya berdiri (`restOfLevel()`), lalu kamus
  ketuk dibaca ulang sedikit demi sedikit (`wordsAdded()`; isi `dict.json` sudah memuat kata pustaka). Berkas setnya sudah diambil saat lembar bab, peta, atau Beranda terbuka (`warmSoon()`). Jangan memanggil
  `wordsChanged()` atau `save()` sebelum layar pertama digambar. Ukur dengan CPU diperlambat 4×: pelajaran pertama muncul dalam ±0,1–0,2 detik.
- Statistik: cincin per tingkat (bab lulus, `passedIn()`) dan jumlah bintang (`starsIn()`), hanya dari `S.path`, tanpa memuat berkas bab.
- Kunci layar pelajaran ada di `#stage[data-key]` dan berubah setiap layar: dari situ `stage.js` tahu kapan menggeser. Salinan layar lama yang bergeser keluar berada di luar `#stage`, jadi pemilih di tes selalu dimulai dengan `#stage`.
- Main peran dan `ucap` memakai pengenal suara yang sama dengan Susun kalimat (`listenFor()`): kata yang tidak terdengar ditandai. Tanpa pengenal suara, ucapan direkam dan dibandingkan. Selalu ada tombol untuk melewatinya.
- Hanzi di pelajaran Hanzi selalu bentuk sederhana (datanya goresan Make Me A Hanzi, yang dimuat di `writing.json`), juga bila hanzi tradisional dipilih.
- Dipakai bersama layar lain: `askOrder()` (Susun kalimat), `gapPrompt()` (Latihan tata bahasa; jawaban seperti 太…了 mengisi
  dua celah, dan soal urutan kata menampilkan artinya saja), `readWords()` (Bacaan), `addSet()` (Pustaka: langkah kata dan tes menambahkan set yang belum ada, atau seluruh
  tingkat bila belum ada satu pun). *Latihan lain* membuka mode belajar dengan set bayangan `#flash/bab-hsk5-03` (`babDeck()`,
  `virtual`, tidak disimpan, tanpa rekor); `setPage()` membuat ✕ kembali ke babnya.
- Pola tiap bab HSK 1–4 tepat pokok tata bahasa pelajaran yang sama di buku pemilik (permintaan pemilik): 43, 45, 63, dan 80 pokok, dicatat di `scripts/bab/pola.json` (nama pokoknya saja).
  Kolom ketiga baris `+` menyebut pokok mana yang ditunjukkan (`+ g3-05 | 又…又…: arti | 又…又…`); `bab.py` dan tesnya gagal bila pokok sebuah pelajaran kurang atau lebih. Satu pokok boleh dipakai
  dua teks bila pelajarannya punya lebih sedikit pokok daripada teks. Penjelasan, rumus, contoh, dan soalnya ditulis sendiri. Isian dan pertanyaannya harus menguji pokok itu, bukan butir lain dari pola yang sama.
  Butir silabus yang tidak ada di pelajaran mana pun (20 pola HSK 1–4) hanya ada di menu Tata bahasa, di bawah *Di luar bab*. HSK 5 dan 6 tetap memakai semua polanya.
- Kalimat isian yang sudah menjadi contoh polanya ditulis sebagai nomor contohnya (`% 0 2`), tidak disalin.
- Tingkat berikutnya: tambah `scripts/bab/hsk<n>.txt`, naikkan `PATH_TOP` di `app.js`, dan daftarkan `lessons-<n>.json` di
  `FILES` `web/sw.js` (diperiksa `test/lesson.test.js`). `cardLevel()` menentukan tingkat yang ditawarkan kartu bab di Beranda
  (`pathLevel()`: tingkat bab yang terakhir dikerjakan, atau tingkat set yang terakhir dipakai, lalu tingkat berikutnya setelah
  semua babnya selesai). Jawaban pertama di sebuah bab sudah mencatat bab itu, jadi Beranda menawarkan bab yang baru dimulai.
- Akhir langkah memakai `stepScore(judul, teks, { share: [benar, semua] })`; `firstTry()` memberi kartu hasil yang utuh. Raut
  Hong Hong mengikuti bagian yang benar (`moodOf`), jadi ia tidak bersorak setelah 0 dari 2. Bersorak dan konfeti hanya untuk
  tes bab yang lulus.

## Gaya RPG pixel

Pengaturan → Tampilan → *Gaya*: `S.set.look` `biasa` (bawaan) atau `pixel` (permintaan pemilik: seluruh aplikasi, seperti gim RPG zaman piksel besar). Susunan layar, teks, dan cara kerjanya sama; hanya rupanya yang berbeda.
Semua gambar milik sendiri: jangan meniru gambar, warna khas, jendela, musik, atau nama dari gim mana pun.

- `theme.js` (sebelum gambar pertama) dan `applyTheme()` memasang `<html data-look="pixel">`. Semua aturannya di `web/pixel.css`, setiap pemilih di bawah `[data-look=pixel]`, jadi gaya biasa tidak tersentuh. Palet gelapnya ditulis dua kali.
  Layar baru dilihat di kedua gaya; `e2e/pixel.e2e.js` mengukur kontras dan tepi semua layar juga di gaya ini.
- Gambar aplikasi tidak digambar dua kali. Modul yang menggambar menyerahkan svg-nya ke `dots(svg, jenis, kunci)` (`web/lib/pixel.js`): di gaya biasa kembali apa adanya, di gaya pixel menjadi `<svg data-dots>` kosong yang diisi begitu punya ukuran di layar
  (dikecilkan tanpa tepi halus, diberi garis gelap, dibesarkan lagi). Jenis baru didaftarkan di `KIND`. Yang membandingkan gambar di layar membaca `data-dots`, bukan isinya.
- Ikon: `pixel-icons.js`, titik demi titik, dengan nama yang sama dengan `ICONS` di `app.js` (`test/pixel.test.js` memeriksa bahwa tidak ada yang kurang).
- Huruf `Pixel` (Jersey 10, OFL) hanya untuk judul dan tombol utama. Huruf itu tidak punya tanda nada: pinyin dan semua yang dipelajari tetap Noto Sans.
- Peta: `pixel-map.js` (tanah, jalan, sungai, tembok, tanaman; dipotong menjadi keping yang digambar saat akan terlihat) dan `pixel-houses.js`. Setiap bab punya penanda yang menunjukkan temanya: bangunan atau benda (kue ulang tahun, mangkuk mi, layang-layang, awan hujan),
  menurut urutan nama di `HOUSE_AT`; penanda yang sama berjarak paling sedikit lima bab. Bab baru berarti nama baru di sana. `SIGHTS` = pemandangan kecil di tepi jalan, empat per musim. Tema gelap menampilkan peta di malam hari (`L`: jendela dan benda yang menyala).
- Gambarnya dibuat dari kotak berwarna, `r(x, y, lebar, tinggi, warna)`, 46 titik lebar dan paling tinggi 60. Lihat hasilnya di ukuran HP sebelum dipakai: benda harus dikenali tanpa judulnya.

## Latihan, ujian, widget

- Soal dan jawaban: `web/lib/answer.js` (murni, dites di `test/answer.test.js`). `alike(a, b)` berarti sebuah soal tidak
  bisa membedakan dua kata: hanzinya sama, ada arti yang sama (juga lewat kata dasar, *menunggu* dan *tunggu*, kata ulang,
  *anak* dan *anak-anak*, dan kata tambahan di `LIGHT` yang tidak mengubah arti, *sakit* dan *jatuh sakit*), atau arti di
  kartu yang satu menurut kamus juga arti kata yang lain (却 dan 然而). Yang terakhir ada di `web/lib/also.js`, ditulis
  `npm run dict` dari `web/kamus.txt`: jalankan juga setelah kamus berubah. Pengecoh yang bagus tetap boleh: *suhu udara*
  untuk 空气 *udara*, *naik (ke sini)* untuk 上去 *naik (ke sana)*.
  Soal arti kata memilih pengecoh lewat `cardChoices()` atau `alike()`, dan Cocokkan lewat `apart()`, supaya tidak ada
  soal dengan dua jawaban benar. `meaningMatches()` memaafkan satu salah ketik, kecuali bila hasilnya kata lain yang dipakai
  di kamus (*benar* bukan *besar*). Pecah arti dengan `splitMeaning()`, bukan `split(',')`: koma di dalam kurung tidak
  memisahkan arti.
- Setelah kata di set bertambah, berubah, atau terhapus, panggil `wordsChanged()`, supaya Cari dan halaman kata langsung
  mengenalnya.
- Kata sering salah: `web/lib/hard.js` (murni, dites di `test/hard.test.js`). Jawaban yang dinilai (Belajar, Tes, Dengar,
  Nada, Tulis, "Lagi"/"Baik"/"Mudah" di Ulasan) lewat `noteAnswer()` mengisi `miss` dan `okrun` kartu (ikut `PROGRESS`, jadi
  ikut sinkron dan bertahan saat set diperbarui). Mode Kartu tidak dihitung. Set maya `#deck/sulit` (`hardDeck()`) memakai
  objek kartu yang sama, jadi semua mode bisa dipakai di sana.
- Pasangan nada (`#pasnada/lv`) dan Perubahan nada (`#sandhi/lv`): `web/lib/nada.js` (murni, dites di
  `test/nada.test.js`), kata HSK 1 sampai tingkat itu dari `dict.json`. Set HSK sudah menulis 不/一 dengan nada yang
  diucapkan (bú kèqi, yíyàng), jadi pinyin kartu adalah jawabannya; kata yang tidak mengikuti aturan (一流 yīliú, 一一)
  dilewati. 3 + 3 hanya untuk dua nada 3 (deret tiga bergantung pengelompokan). 2 + 3 tidak pernah ditawarkan bersama
  3 + 3 karena bunyinya sama. Statistik per pasangan di `S.tonePairs` (tidak ikut sinkron). Nama rute baru yang
  memakai `/lv` harus masuk daftar pengecualian `deckById` di `route()`, kalau tidak dialihkan ke Beranda.
  Pasangan nada, Perubahan nada, dan Kata penggolong memakai `choiceRound()` dan `wordDone()` di `app.js`.
- Bentuk hanzi (`S.set.script`: `'simp'` bawaan atau `'trad'`, ditanyakan di layar pembuka): `web/lib/trad.js`
  (murni, dites di `test/trad.test.js`) dan `web/trad.json`, dibangun ulang dengan `node scripts/trad.js <cedict.json>`
  setelah `dict.json` berubah. Kata dengan dua bentuk tradisional ditentukan artinya di `MEANT`/`MEANT_BY` (后 後, 药 藥, 只 zhī 隻);
  yang memang dua arti (面, 松, 喂, 表) tetap sederhana. Data selalu disimpan sederhana; hanya tampilan yang diubah lewat `zh(text, p)` di `app.js`
  (`hz(c)` memakainya). Hanzi baru yang ditampilkan harus lewat `zh()`, sedangkan `data-w`, pemeriksaan jawaban, latihan
  menulis, komponen hanzi, dan Simulasi HSK tetap sederhana. `trad.json` dimuat saat dibutuhkan, lalu halaman digambar
  ulang. Mode Tradisional memberi kelas `trad` pada `<html>` agar font TC dipakai lebih dulu. Pencarian selalu memakai
  `toSimplified()`.
- Bagikan teks: `SharePlugin.java` (plugin `KartuShare`, intent `ACTION_SEND` text/plain di `AndroidManifest.xml`)
  menyimpan teks sampai web memanggil `take()`. Versi web memakai `share_target` di `manifest.webmanifest`
  (`?title=&text=&url=`). Keduanya masuk ke `openShared()` di `app.js`. Logika murninya (`cleanShared`, `shareKind`) ada
  di `web/lib/share.js`, dites di `test/share.test.js`. Teks diubah ke sederhana dengan `simplified()`
  (`toSimplified` + `keepChar`: hanzi yang ada di kamus tidak diubah).
- Perkiraan nada: `web/lib/tone.js` (murni: YIN `pitchTrack`, `syllableSpans`, `contours`, `classify`,
  `spokenTones`; dites di `test/tone.test.js` dengan suara sintetis). Di aplikasi: `hearRec()`/`toneFb()` di `app.js`, hanya
  bila tombol rekam punya `data-rec-py`. `alternatives()` memberi putusan *kurang jelas*, dan `signalToNoise()` di bawah
  `MIN_SNR` membuat rekaman ditolak sebagai terlalu bising. Ubah ambang hanya setelah mengukur dengan
  `node scripts/tone-eval.js` (rekaman asli), `node scripts/tone-robust.mjs` (kondisi rekaman, perlu ffmpeg dengan rubberband),
  dan `scripts/tone-learner.py` + `scripts/tone-learner-eval.mjs` (pelajar tiruan, perlu praat-parselmouth). Bandingkan juga
  kata yang tidak dipakai untuk menyetel, lalu perbarui angka di README. Tes e2e memakai mikrofon palsu Chromium.
- Kata penggolong (`#liang/lv`): `web/lib/measure.js` (murni, dites di `test/measure.test.js`) dan
  `web/measure.json`. Bangun ulang dengan `node scripts/measure.js <cedict.json>` setelah `dict.json` berubah. Jawaban adalah
  penggolong pertama di CC-CEDICT. Pengecoh tidak boleh muncul bersama penggolong kata itu di entri CC-CEDICT mana pun
  (`co`), dan penggolong wadah (`GROUPS`) tidak saling menjadi pengecoh. Keluarga inti (`KIN`) tidak ditanyakan karena
  memakai 个. Penggolong baru harus ditambahkan ke `CL_INFO` beserta penjelasannya.
- Susun kalimat dan Dikte memakai kalimat `readings.json` lewat `web/lib/sentence.js`; Ujian HSK memakai
  `dict.json` lewat `web/lib/exam.js`. Keduanya murni dan dites di `test/`.
- Ubin Susun kalimat (juga soal urutan di Simulasi) dibuat `chunksOf()`: bilangan + kata penggolong, 第 + bilangan, 星期 + hari,
  X + 们/子/里, reduplikasi, A不A, marga + sebutan (王先生), dan daftar `JOINED` (dicek dengan CC-CEDICT) digabung; partikel tidak
  pernah. `answersOf()` menerima urutan lain hanya untuk tiga pola: orang yang dipanggil di depan atau di belakang (王老师，您好 = 您好，王老师), subjek orang di mana saja di antara keterangan waktu, dan A和B
  bertukar (tidak bila sesudahnya 的, sebutan, atau 家/公司/一家/们/班/学校/大学: 我和爸爸的朋友 bukan 爸爸和我的朋友). Nama tokoh dikenali
  dari glosarium lewat `knowNames()`. Contoh hasilnya bisa dilihat dengan menjalankan `answersOf` pada
  `sentencesOf(readings, lv)`; periksa yang baru sebelum menambah pola.
- `#susun/<id bab>` (mis. `#susun/b3-31`) memakai kalimat satu bab (`sentencesOf(r, lv, id)`, batas 24 kata). Jawab lewat suara:
  `hearZh()` memakai plugin `@capacitor-community/speech-recognition` (v8, cocok dengan Capacitor 8) di APK dan Web Speech API
  di browser. `spokenMatch()` menyamakan homofon lewat `charReadings()` dari dict, angka lewat `numberHan()`. Uji e2e memakai
  pengenal tiruan (`window.__say`).
- Simulasi HSK 3.0: `web/lib/mock.js` (`FORMAT` berisi jumlah soal per bagian dan waktu; ubah di sana bila format
  resmi berbeda). Teks Mendengar dibatasi `LISTEN_MAX` per tingkat (bab cerita terlalu panjang untuk didengar);
  pengecoh arti kalimat diambil dari cerita yang sama dengan panjang terdekat. Ujian yang sedang berjalan disimpan di `S.mockRun` (tidak ikut sinkron), riwayat nilai di `S.mocks`.
- Widget Android: `WordWidget.java` (tampilan) dan `WidgetPlugin.java` (plugin lokal `KartuWidget`, didaftarkan di
  `MainActivity.onCreate`). Aplikasi mengirim 30 kata dan waktu jatuh tempo kartu lewat `pushWidget()`.
- Saat aplikasi Android dibuka: `ScreenPlugin.java` (plugin `KartuScreen`) menahan layar pembuka sampai `ready()` dipanggil, yaitu
  setelah layar pertama tergambar (paling lama 1,5 detik), dan mewarnai yang ada di belakang halaman menurut tema di Pengaturan
  (`theme()`). Warnanya di `res/values/colors.xml` harus sama dengan `--page`. `initialViewportFitValueHint: "cover"` di
  `capacitor.config.json` membuat halaman sejak awal setinggi layar; tanpa itu seluruh halaman melompat sekali setiap kali dibuka.
  Layar pembuka itu memutar 600 ms pertama dari gerak pembuka (Android 12+; di bawahnya kartu logo yang diam), dan halaman
  meneruskannya (lihat *Hong Hong dan gerak*): `start()` menjawab dari milidetik ke berapa dan di mana tengah layar, dan
  `ready({ plays })` menjawab begitu layar pembuka diangkat. `drawable/open_*.xml` dan `interpolator/open_*.xml` dibuat
  `node scripts/start-screen.mjs` dari `web/lib/opening.js` dan `web/lib/hong.js`; jalankan lagi setelah mengubah salah satunya.
  Jangan memakai induk `Theme.SplashScreen` (menampilkan ikon robot bawaan Android). Gaya dan gambar butuh versi di folder dasar,
  bukan hanya di `-v31`: tanpa itu lint menolak rilisnya. Dijaga `test/android.test.js`, `e2e/pembuka.e2e.js`, dan `e2e/gerak.e2e.js`.
- Rekam suara memakai `MediaRecorder`; izin `RECORD_AUDIO` ada di `AndroidManifest.xml`.

## Suara

- `web/lib/audio.js` (murni, dites di `test/audio.test.js`): `audioPlan(hanzi, pinyin, index)` memilih berkas kata
  (`web/audio/w/`), rangkaian suku kata (`web/audio/s/`, sandhi 3-3 diterapkan), atau `null` (TTS). Bacaan kedua dari hanzi
  yang sama bernama dengan angka 2 (`地方2`). Kartu dengan dua bacaan (谁 shéi/shuí) memakai bacaan pertama yang ada.
- Di `app.js` semua bunyi kata lewat `say(h, p)`, jangan `speak(h)`: `speak` hanya untuk kalimat. Tombol
  `sayBtn(text, cls, p)` butuh pinyin supaya kata berbacaan ganda tidak dibaca salah.
- Bunyi harus sesuai pinyin kartu. Berkas di `w/` ada tiga macam: rekaman utuh yang pasti (CC-CEDICT memberi tepat satu
  bacaan dan sama dengan kartu; 不/一 dan 儿 disamakan dulu), rekaman utuh yang bunyinya sudah diperiksa (`whole`), dan kata
  yang disusun dari potongan rekaman kata lain (`made`). `cut` adalah batas kata di rekaman yang punya derau di sampingnya.
  Keempatnya, termasuk rekaman yang salah ucap (`skip`), ditentukan `scripts/audio-pieces.py` dan disimpan di
  `scripts/audio-pieces.json`. Jangan mengubah berkas JSON itu dengan tangan; rekaman yang ternyata salah ucap ditambahkan
  ke `SKIP` di skripnya, lalu skrip dijalankan ulang.
- `scripts/audio-heard.json` didahulukan dari semuanya: kata yang rekamannya terdengar seperti kata lain (任何 "shenhe"). `made`
  berisi potongan lain dari penutur yang sama, `spoken` kata dengan suara buatan Qwen3-TTS (berkasnya dipertahankan
  `scripts/audio.js`; `UCAP=<folder berisi <kata>.wav>` membuatnya baru). Mencarinya: `python3 scripts/voice.py kata <telinga>`
  (±5 menit). Satu pengenal saja sering salah (35 dari 81 tuduhannya keliru): ganti rekaman hanya bila pengenal kedua, misalnya
  Whisper, juga mendengar kata lain. Suku kata tunggal tidak bisa dinilai dengan cara ini.
- Kata di Cari Kata dirangkai dari suku kata, jadi `scripts/audio.js` menyalin suku kata semua kata `web/kamus.txt`. Jalankan lagi
  dengan `--lanjut` bila kamusnya bertambah.
- `sentencePlan(words, index)` menyusun kalimat dari `[[hanzi, pinyin], ...]` bacaan: jeda di tanda baca, sandhi
  3-3 juga antarkata (kata yang berubah dibaca per suku kata karena berkas kata utuh tidak bisa diubah), dan
  `null` bila satu kata saja tidak punya rekaman. Tidak boleh mencampur rekaman dan TTS dalam satu kalimat.
  Dipakai `saySentence()` di app.js hanya bila `S.set.sentVoice === 'rec'` (bawaan TTS). Tombol kalimat:
  `sentBtn(s)` dengan `data-sw`. `scripts/audio.js` ikut menyimpan suku kata yang dibutuhkan kalimat `readings.json`
  (98% kalimat bisa disusun). Suku kata yang tidak ada rekamannya jangan diganti nada lain karena bunyinya salah.
- Setelah menambah kata ke set (`$C` = checkout audio-cmn, `$D` = `cedict.json` dari paket npm `cedict-json`, `$W` = folder
  kerja kosong di luar repo; butuh `ffmpeg` dan `pip install numpy scipy numba praat-parselmouth`):
  1. `python3 scripts/audio-pieces.py $C $D $W` (±10 menit, berikutnya ±1 menit karena `$W` menyimpan hasil hitungan);
  2. `node scripts/audio.js $C $D` (±10 menit, menulis ulang seluruh `web/audio/`; `--lanjut` mempertahankan berkas yang
     sudah ada, cukup bila hanya ada kata atau kalimat baru);
  3. `python3 scripts/audio-pieces.py $C $D $W --check` menilai setiap berkas yang jadi. Setelah mengubah cara memilih
     potongan, bandingkan juga `--measure 1` dan `--measure 2` (kata acak yang disusun tanpa rekamannya sendiri), lalu
     perbarui angkanya di README dan di awal skrip.
- Checkout audio-cmn cukup sparse: `96k/hsk` dan `64k/syllabs`. Jangan memakai `24k-abr`: hampir semua bunyi di atas 4 kHz
  hilang di sana, sehingga s, sh, x, dan c terdengar teredam. Hasilnya MP3 mono 24 kHz (`-q:a 7`, ±40 kbps selagi berbunyi).
  Volume disamakan dengan satu penguatan per berkas; `loudnorm` menaikturunkan volume di dalam kata sependek ini.
- Pemutar mengambil file rekaman utuh dengan `fetch` lalu memutarnya dari blob (`fileUrl` di `app.js`).
  Karena itu `web/sw.js` bisa menyimpannya di cache tersendiri, `kartu-mandarin-audio-vN`, yang tetap ada
  saat aplikasi diperbarui. Permintaan range (dari `<audio src>` biasa) tetap langsung ke jaringan.
  Kalau `scripts/audio.js` dijalankan ulang dan isi rekaman berubah, naikkan juga `AUDIO` di `web/sw.js`.
- Suara perangkat: `web/lib/voice.js` (murni, dites di `test/voice.test.js`). `mandarinVoices(list, native)` membuang suara
  Kanton, dialek, dan suara mainan Apple, dan mengurutkan suara web dari yang paling alami; suara Taiwan hanya bila tidak ada
  suara daratan. `pickVoice()` memilih suara yang bisa jalan tanpa internet bila perangkat luring. Pilihan pengguna disimpan di
  `localStorage['kartu-mandarin.suara']`, tidak ikut sinkron. Di Android, `speak({ voice })` meminta nomor urut di seluruh
  daftar `getSupportedVoices()` (`at`), bukan di daftar yang sudah disaring. `VoicePlugin.java` (plugin `KartuVoice`,
  `settings()`) membuka setelan text-to-speech ponsel.
- Suara perangkat di Android, dua hal yang mudah terlewat. (1) Mesin suara tanpa suara bernama memberi setiap bahasa satu
  suara yang dinamai menurut bahasanya, jadi satu suara Mandarin bisa terdaftar dua kali dengan nama yang sama (zh-CN dan
  zh-Hans-CN; terjadi di vivo X100). Android mencari suara menurut namanya, jadi suara bernama sama dihitung satu; bila hanya
  ada satu suara, Pengaturan menampilkan keterangan dan tombol setelan, tanpa pilihan. (2) Plugin text-to-speech terus memakai
  mesin yang terpilih saat aplikasi dibuka. `KartuVoice.reconnect()` menyambungkannya ke mesin yang terpilih sekarang; dipanggil
  `askPhone()` setiap kali daftar suara diminta, juga saat pengguna kembali dari setelan ponsel (`resume`). Selama belum
  tersambung plugin menolak dengan kode `UNAVAILABLE`: `askPhone()` dan `speak()` menunggu, bukan menganggap suaranya tidak ada.
- Pembicara dialog (`kind` di `speak()`, `saySentence()`, dan `data-kind` tombol kalimat): `actorVoice()` memberi pria suara pria bila perangkat punya satu dan pengguna
  belum memilih suara; selain itu semua memakai suara yang sama, lebih tinggi atau lebih rendah (`HIGH`). Seluruh suara bergeser, jadi nadanya tetap benar. Ini cadangan bila dialog belum punya rekaman.
- Untuk kata tunggal rekaman penutur asli selalu didahulukan (keputusan pemilik): nada suara buatan lebih lemah (MeloTTS, Kokoro v1.0,
  dan Qwen3-TTS terukur benar di 32%, 39%, dan 59–79% kata uji, rekaman asli 90%). Suara buatan hanya untuk kata tanpa rekaman yang
  benar, dan hanya bila dua pengenal mendengar kata yang benar dan nadanya dinilai setara rekaman asli.

### Suara dialog dan bacaan

Dialog HSK 1–4 dan main peran HSK 5–6 dibacakan rekaman, satu suara untuk setiap tokoh. Teks yang diceritakan (bacaan bab, cerita,
bacaan tambahan) dibacakan dua pembaca (`cerita`, `kisah`) yang bergantian per cerita; yang bercerita sebagai "aku" memakai suara
tokohnya (`TELLERS`). Contoh tata bahasa, di menu maupun di pelajaran, dibacakan kedua pembaca itu juga. `scripts/voice.py` membuatnya dengan
Qwen3-TTS (Apache 2.0, gratis, berjalan di komputer sendiri); semua perintahnya di awal skrip itu.

- Suara dirancang dari kalimat uraian (`VOICES`), tidak pernah meniru suara orang sungguhan (penutur rekaman kata, rekaman penerbit,
  siapa pun). Contoh suara setiap tokoh disimpan di `scripts/voices/`, dan setiap kalimat diucapkan menurut contoh itu, jadi
  dialog yang ditulis nanti memakai suara yang sama. Tokoh baru didaftarkan di `SPEAKERS`; dua orang dalam satu dialog tidak
  boleh memakai suara yang sama (diuji).
- **Setelah dialog, main peran, atau bacaan berubah**, jalankan `baris`, `rekam`, `periksa`, `kemas`. Hanya kalimat yang berubah yang direkam;
  `test/spoken.test.js` gagal bila ada kalimat tanpa rekaman. Dengarkan `periksa` baik-baik: yang terdengar lain direkam ulang
  dengan `SEED` lain. `kemas` tidak mengambil ulang kalimat yang sudah terkemas; `LAGI='kalimat|kalimat'` menggantinya.
- Hanzi berbacaan ganda yang ternyata dibaca keliru oleh modelnya ditulis lain hanya untuk modelnya (`READ_AS`: 还盘子 → 环盘子); teks di
  aplikasi tidak berubah. Setelah menambah satu baris di situ, rekam ulang kalimatnya dengan `LAGI`. Hanzi penggantinya bisa berbacaan ganda juga (捲, 乐):
  dengarkan `periksa` untuk rekaman penggantinya.
- Skor CTC untuk hanzi berbacaan ganda condong menurut hanzi dan katanya. Skor rendah baru berarti salah baca bila rekaman dengan homofon di
  tempat hanzi itu (含量 → 含亮) skornya jelas lebih tinggi; kalau sama rendahnya, rekaman yang lama sudah benar.
- Yang terdengar lain oleh SenseVoice belum tentu salah (的/地/得, 您/你, homofon). Tanyakan juga ke pengenal kedua (Whisper), dan periksa sekali
  lagi hasil akhirnya, yaitu MP3 di dalam berkas: konsonan pertama yang lemah baru terdengar keliru di situ.
- Kalimat yang sama di dua tempat memakai satu rekaman, tetapi tanda katanya mengikuti pemotongan kata tempatnya masing-masing (`fits()`, `remark()`).
- Sebagian rekaman mentah diawali sisa contoh suara yang sangat pelan (±0,25 detik): `ghost()` membuangnya, lalu pemeriksa
  memastikan kata pertama masih utuh. Tempo diukur **sesudah** itu: paling cepat 6,6 aksara per detik untuk HSK 1–2 dan 7 untuk
  yang lain. Yang lebih cepat direkam ulang atau dilambatkan (`apad=pad_dur=0.4,rubberband=tempo=…:formant=preserved`; tanpa
  `apad` akhir kalimat terpotong), tidak lebih lambat dari 0,78.
- `web/voice/<cerita>.bin` memuat dialog satu bab dan `web/voice/<cerita>t.bin` teks yang diceritakan ("tokohnya" `#<paragraf>`, dihitung
  dari awal cerita), dan `web/voice/<pola>.bin` contoh satu pola tata bahasa (`exampleOf(pola)`): daftar kalimat beserta posisi setiap katanya, lalu MP3 48 kbps yang bingkainya sama
  besar dan berdiri sendiri. Karena itu giliran bicara, satu kalimat, atau potongan di antara dua tanda baca bisa diambil dari
  berkas yang sama (`spoken()` di `web/lib/spoken.js`). `web/voice.json` memuat sidiknya.
- APK tidak membawa `web/voice/` (`scripts/build.js --apk`). `readyVoices(id)` di `app.js` mengambil kedua berkas satu bab saat dibuka (pelajaran juga berkas polanya), dari
  commit tempat APK itu dibuat, dan menyimpannya di cache `kartu-mandarin-voice-v1`; pelajaran juga mengambil bab berikutnya.
  Latihan yang mencampur banyak bab (Susun, Dikte, Artikan) hanya memakai yang sudah ada. Service worker tidak ikut campur.
- Kalimat contoh di kartu punya tombol dengar sendiri (`exOf(c)` di `app.js`: Kartu, Ulasan, halaman kata). Rekamannya satu berkas per set,
  `web/voice/<id set>.bin`, dicari dari id kartunya (`onCard(c)`); kartu buatan pengguna dibacakan suara perangkat. Ketukan pada `[data-say]` tidak membalik kartu.
- Pembicara ikut di setiap kalimat sebagai `voice` (jenis suara) dan `rec` (`recOf(cerita, tokoh)`, atau `toldOf(cerita, paragraf)` tanpa `voice`): di `data-kind` dan `data-spoken`
  tombol, dan sebagai `by` di `saySentence()`. Tanpa rekaman, atau bila unduhan belum datang dalam 2,5 detik, suara perangkat
  yang membaca. Layar baru yang memperdengarkan dialog atau bacaan harus meneruskan keduanya (`readersOf(cerita)` di `sentence.js`: siapa yang
  membaca setiap paragraf). Teks buatan pengguna tidak punya rekaman. (`data-rec` adalah tombol rekam suara sendiri:
  jangan dipakai untuk hal lain, tombolnya akan membuka mikrofon.)

## Navigasi dan gerak

- Pembukaan pertama (`S.welcome`, hanya untuk data baru) menampilkan `welcomeView()`: pilih tingkat HSK (atau tes penempatan opsional `placementView()`, aturan di `web/lib/placement.js`: per tingkat soal campuran `TYPES` arti/dengar/susun dari `dict.json` dan `readings.json`, 8 soal, ≥7 lulus, ≤4 gagal, 5–6 ditambah 4 soal dan lulus 9/12; pilihan salah dipilih yang panjangnya mirip) lalu target harian;
  semua bab tingkat itu ditambahkan dan set contoh yang belum disentuh dihapus. Tes e2e melewatinya lewat `skipWelcome()`.
- Cari dengan menggambar: `web/lib/hwr.js` (tanpa model, tanpa jaringan) mencocokkan goresan dengan `web/hwr.txt` (garis tengah Make Me A Hanzi, 6 titik per goresan, urut menurut frekuensi jieba; bangun ulang: `node scripts/hwr-data.mjs $S/jb/package/submodules/cppjieba/dict/jieba.dict.utf8`). Berjalan di `web/lib/hwr-worker.js`; `#hw-cands[aria-busy]` bernilai false setelah hasil terbaru tampil (dipakai e2e). Cara menilainya dijelaskan di awal `hwr.js`:
  - `compare()`: bentuk goresan (terpisah dari letak) + letak terhadap geseran goresan-goresan sebelumnya (`drift()`, mendatar di sekitar `NEAR_AT`, supaya bagian yang tergeser dihitung sekali) + sedikit letak di seluruh kotak (`FAR`). Goresan dipasangkan menurut urutan menulis (tabel; `JOIN`, `JOIN3`, `SPLIT`, `SWAP`, `EXTRA`, `MISSING`) dan sekali tanpa melihat urutan (`anyOrder()`); yang termurah dipakai. Gambar yang belum selesai dibandingkan dengan goresan-goresan pertama hanzi yang lebih panjang (`PREFIX`).
  - `readings()`: gambar dibaca sampai tiga cara: apa adanya, dengan 横折 yang dipecah disambung, dan dengan semua goresan yang ujungnya bertemu disambung. Sisi atas dan kanan kotak yang digambar tidak berurutan disambung juga, tetapi hanya bila kotak itu punya sisi kiri.
  - `shortlist()`: nilai kasar untuk semua hanzi (bentuk per kelas goresan), lalu 60 terbaik menurut urutan dan 60 terbaik tanpa urutan dibandingkan sungguhan.
  - Sebelum dan sesudah mengubah apa pun di sana: `node scripts/hwr-eval.mjs <benih>` (±40 detik) dengan benih yang tidak dipakai menyetel. `--with <hwr.js lama>` mengukur versi lain pada gambar yang sama, `--tomoe <berkas>` menambah tulisan manusia (LGPL: hanya untuk mengukur, jangan masuk repo), `--misses` menampilkan yang salah. Konstantanya disetel bersama: yang menolong satu kelompok sering merugikan kelompok lain (`MISSING` kecil menolong sambungan, tetapi hanzi pendek yang sudah selesai lalu terbaca sebagai awal hanzi panjang).
  - Pernah dicoba dan merugikan: melewati cara baca kedua bila tebakan pertama sudah bagus (赐 kalah dari 賜), menyambung sudut di mana saja, dan `JOIN_GAP` 0,8 (日 dengan sisi kiri + atas sekali gores terbaca 自). Tes 锐 di `test/hwr.test.js` memakai dua jejak tulisan asli pengguna yang dulu terbaca 铳 dan 铝.
- Tulis (`writeView`): `S.set.writeFree` memilih mode Bebas: `freePad()` (kanvas di `.tzg.writer`) + `hwrLookup`, benar bila target di 3 teratas; `hwrHas(ch)` (pesan `has` ke worker) mengalihkan hanzi tanpa template ke per goresan. e2e: tunggu `canvas.fpad:not([data-used])` sebelum menggambar hanzi berikutnya.
  Kotaknya sebesar ruang yang tersisa (`fit()`): kata di atasnya dan semua tombol di bawahnya harus tetap terlihat, 220–560 px, dan paling dekat 24 px dari tepi layar, karena geseran dari tepi adalah gerakan Kembali Android. Dihitung ulang hanya bila lebar halaman berubah (ponsel diputar), lalu `writer.updateDimensions()`. Layar lanskap yang pendek memakai dua kolom. Setiap `ask1()` menaikkan `asked`; kode yang menunggu data (`await`, `setTimeout`) wajib memeriksa `live()` dulu, supaya papan dari cara menulis sebelumnya tidak menimpa kotak yang baru.
- Semua papan tulis: goresan yang dimulai dekat tepi layar bisa diambil ponsel sebagai gerakan Kembali. Halaman melihatnya sebagai `pointercancel`, lalu Kembali saat jari diangkat. `strokeCut` mencatatnya: potongan goresan itu dibuang (hanzi-writer diberi `touchend` buatan, kalau tidak goresan berikutnya hilang) dan `androidBack()` mengabaikan satu Kembali itu. Kanvas hanya mengikuti jari yang terakhir menyentuh (`finger`), jadi jempol yang menempel tidak ikut menggambar. e2e memakai sentuhan sungguhan lewat `Input.dispatchTouchEvent`.
  Catatan urutan/arah: `hwrCheck(strokes, ch)` (pesan `check` ke worker) → `strokeCheck()` di `lib/hwr.js`: pasangan goresannya dari `compare()`, jadi urutan lain hanya dianggap salah bila menjelaskan gambar itu jelas lebih baik daripada urutan yang benar (`SWAP` per goresan); goresan yang mirip (三, 川) tidak dituduh terbalik. `order` = goresan yang datang setelah goresan yang seharusnya belakangan, ditambah sisi kotak yang digambar tidak berurutan (`mixed`); `reversed` = goresan > `LONG` (0.25) yang ujungnya terbalik. Diukur dengan gambar tiruan (bukan tulisan orang), termasuk yang bagiannya tidak seimbang: salah tuduh 0%, dua goresan tertukar terdeteksi 99–100%, arah terbalik 100%. Hanya catatan, tidak pernah membuat jawaban salah.
- Versi: `const BUILD = null;` di `web/app.js` diganti `scripts/build.js` dengan `{ series, commit, date }` (seri dari `package.json`, sisanya dari `git log -1`, cadangan `GITHUB_SHA`); build gagal bila baris itu hilang. Pengaturan → Tentang → `#ver`: di Android `Plugins.App.getInfo().version` (versionName) + tanggal + commit; di web "2.0 (web) · tanggal · commit"; dari `web/` "Versi pengembangan".
- APK baru (Android): `checkUpdate()` di `web/app.js` + `web/lib/update.js` membaca `releases/latest` dari API GitHub
  (tanpa token: 60 permintaan/jam per IP), otomatis paling sering tiap 6 jam (saat dibuka dan `App` `resume`), atau
  sekarang lewat tombol Periksa di baris Versi. Hasilnya di localStorage `kartu-mandarin.update` (tidak ikut sinkron/cadangan).
  Kartu di Beranda (di bawah `#pathcard`) bisa ditutup per versi; Pengaturan tetap menawarkannya. Build lokal (`0.0.0`) tidak
  memeriksa. Tautan hanya dipakai bila mengarah ke `github.com/joseyap124/Kartu-Mandarin/`; kalau repo atau nama APK di
  `android.yml` berubah, ubah `RELEASES`/`OWN` di `lib/update.js`.
- `scripts/build.js` menulis `modulepreload` untuk `app.js` dan semua modulnya (`modules()`) serta `preload` untuk `dict.json` ke
  `dist/index.html`, sesudah gaya dan `theme.js`. Tanpa itu peramban baru tahu modulnya setelah `app.js` selesai diunduh. Kunjungan
  pertama di jaringan lambat (1,4 Mbps, jeda 560 ms): layar pertama 8,5 → 5,4 detik. Huruf hanzi (450 KB) dimuat dengan
  `fetchpriority="low"`, supaya tidak mendahului kode.
- Service worker (`web/sw.js`): satu versi aplikasi = satu cache, dipasang utuh dan tidak berubah sesudahnya, jadi halaman
  tidak mendapat berkas dari dua versi. `scripts/build.js` menulis sidik jari setiap berkas (`HASHES`) dan `VERSION`;
  **tidak ada nomor versi yang dinaikkan dengan tangan**. Berkas yang tidak cocok dengan sidik jarinya menggagalkan
  pemasangan, dan versi lama tetap dipakai. Berkas baru yang dimuat aplikasi harus ditulis di `FILES`
  (`test/update.test.js` memeriksa modul `lib/`). `AUDIO` dan `DATA` (`kamus.txt`, `inggris.txt`, `hwr.txt`, `hanzi/*.json`, gambar, set)
  tetap ada antarversi; tiga berkas `.txt` itu diunduh lagi hanya bila isinya berubah. Bila versi baru
  mengambil alih selagi halaman terbuka atau sedang dimuat, `theme.js` mencatatnya di `window.newerVersion`, dan `route()`
  memuat ulang halaman pada layar berikutnya.
- Kebocoran memori: jangan daftarkan pendengar global (`matchMedia`, `window`, `document`) per papan/soal tanpa melepasnya; itu menahan kanvas lama (Dikte bocor 1 kanvas per soal sampai v1.0.172, cek dengan e2e `dikte dan simulasi`). Mengukur dengan Playwright: `page.waitForSelector` dan `queryObjects` menahan elemen (handle DevTools), jadi pakai `locator().waitFor()` / `waitForFunction(() => Boolean(...))` dan `Runtime.releaseObjectGroup`, kalau tidak, ukuran terlihat bocor padahal tidak.
- Mode belajar untuk set tanpa kartu dialihkan ke halaman set (`route()`).
- Cari Kata: papan tulis menempel di bawah (`.hw.dock`, `body.hwdock` menyembunyikan tabbar), terbuka sendiri bila `pointer: coarse`. Kotak cari dibuka kosong kecuali kembali ke sana (`searchKeep`: entri riwayat yang sama, atau ← dari kata yang dibuka dari hasil); teks yang dibagikan lewat `pendingQuery`. Di layar tegak setinggi 820 px atau lebih, papan selebar layar dengan tombol di bawahnya dan menyisakan ±300 px untuk hasil atau soal (Dikte: dari Putar sampai Periksa); di layar lain tombolnya di samping papan. Tebakan teratas papan langsung masuk ke kotak cari (`on.preview` di `handwriting()`; `base`/`guess` di `hwField()`), mengetuk kandidat memakainya. `hwField(input, { change, backLabel, keep })` dipakai Cari, Dikte (hanzi) dan Simulasi (`wh`): butuh `#hw-toggle` dan `#hw` di halaman; `keep` digulir ke atas papan saat papan terbuka; `hide()` setelah jawaban diperiksa; `hwOff()` sebelum bagian halaman yang punya papan digambar ulang. ResizeObserver papan lama berhenti sendiri (kalau tidak, ia menghapus padding halaman baru dan guliran terpotong). Pilihan papan/keyboard (`hwOpen`) berlaku untuk satu sesi di semua kotak itu. Jangan beri kelas `.top` pada elemen selain header (gaya header sticky). Kecepatan: `prepareSearch()` (generator, dijalankan `idleRun()` saat menganggur) membuat indeks per hanzi untuk WORDS dan CEDICT serta cache `_pp`/`_ml`, lalu teks gabungan pinyin/arti CEDICT (`textIndex`: kueri latin dicari dengan indexOf, lalu hanya entri yang cocok dinilai; hasil harus identik dengan sapuan penuh, cek dengan membandingkan sebelum/sesudah `prepareSearch` pada banyak kueri); daftar tidak boleh diubah di tempat (indeks disimpan per array di WeakMap). Baris hasil memakai `content-visibility: auto`. Jeda ketik Cari mengikuti lama pencarian terakhir (`runMs`, 40–150 ms). Ukur dengan Playwright + `Emulation.setCPUThrottlingRate` 4× sebelum dan sesudah mengubah pencarian.
- Tombol/gestur Kembali Android ditangani `androidBack()` lewat plugin `@capacitor/app` (`backButton`): tutup dialog/sembulan, lalu ← atau ✕ di header, lalu Beranda; hanya di Beranda aplikasi ditutup. Tanpa plugin itu Android langsung menutup aplikasi.
- Mode belajar (`STUDY` di `app.js`) memakai tombol ✕ Tutup, dan `#fb` tampil sebagai panel bawah (`body.study`).

- Tata letak mengikuti Quizlet/Knowt: header terang sewarna halaman (kecuali kepala empat menu, lihat *Hong Hong dan gerak*), kartu putih berbayang (`--shadow`), dan bilah tab bawah
  (`#tabbar` di `index.html`, diisi `drawTabs()`). Bilah tab hanya tampil di halaman yang ada di `TAB_OF`, tidak di dalam
  mode belajar. Halaman akar tab (Set saya, Belajar, Bacaan, Latihan) tidak punya tombol kembali. Tombol *Buat set* (`.fab`) ada di
  Set saya; jangan menambah `a[href="#read"]` atau `a[href="#latihan"]` lain di beranda (tes e2e mengkliknya).
- Beranda (`homeView`, dipilih pemilik dari tiga mockup): Hong Hong dan sapaannya (tanpa nama aplikasi), kotak cari, kartu bab
  dengan titik-titik pelajarannya dan satu tombol (`pathCard()`; tautannya cukup itu, pelajaran lain dibuka dari petanya), dua angka yang bisa diketuk (perlu diulas, sering salah), hari beruntun dengan minggu
  ini dan target harian (`dayCard()`), tiga set terakhir, lalu Pustaka dan Tata bahasa. Yang ditambahkan harus menjawab "apa yang
  saya kerjakan sekarang"; yang lain tempatnya di tab lain. Hitungan hari ada di `web/lib/days.js` (murni, `test/days.test.js`).
  Tesnya `e2e/beranda.e2e.js`; `skipWelcome()` dan banyak tes menunggu `.tile` di baris setnya.
- Kepala layar: `top(judul, { kicker, back, actions, act })` (`act`: adegan Hong Hong, hanya untuk menu); untuk set `setTop(d, mode, opsi)`, yang menulis jenis latihan, tingkat, dan
  bab di baris kecil di atas judul, sehingga judulnya tidak terpotong. Yang menempel di bawah kepala memakai `var(--head)`
  (tinggi kepala, diisi `underHead()`).
- `<p>` dan `<small>` di dalam `.page` mewarnai tautannya seperti teks biasa. Tautan yang harus berwarna ditaruh di `div`.

- Keluar dari layar: semua jalan (←, Kembali Android, Kembali peramban) lewat `leave()`, yang memanggil `route()`. Layar dengan
  ketikan atau jawaban yang belum dinilai memasang `guard = { msg, dirty(), keep(), drop() }`; `leave()` lalu bertanya dulu.
  Formulir memakai `guardForm(read)` dan memanggil `formSaved()` setelah menyimpan. Isinya juga disimpan di localStorage
  `kartu-mandarin.draft` saat aplikasi disembunyikan, karena Android bisa menutup aplikasi di latar belakang.
- `ask(msg, yes)` memakai satu dialog; pertanyaan yang tertinggal terbuka dihitung Batal.
- `route()` memberi setiap entri riwayat nomor di `history.state.k`. Kembali/maju memulihkan posisi gulir
  halaman daftar dan cerita (`KEEP_SCROLL`) di bingkai pertamanya; kunjungan baru mulai dari atas. Peramban sendiri tidak
  memulihkannya (`scrollRestoration = 'manual'`): ia melakukannya sesaat terlalu awal, di halaman yang sedang ditinggalkan.
  Untuk halaman yang dimuat ulang tempatnya disimpan di `history.state.y`.
- Daftar dan cerita yang sangat panjang (Bacaan, Cari) memakai `content-visibility: auto`: bagian di luar layar belum disusun.
  Tinggi sementaranya harus mendekati yang asli, kalau tidak, Kembali mendarat di tempat lain: cerita menghitungnya di
  `paraHeight()` dan memakai tinggi sebenarnya dari kunjungan sebelumnya (`lastRead`), dan baris kosakatanya di `rowHeight()`
  (tadinya soal di bawahnya bergeser 90 px sesaat setelah halaman melompat ke sana). Mencari kata di `WORDS` untuk
  setiap kata cerita harus lewat `Map`, bukan `find` (dulu 0,5 detik per cerita). Di tes, `innerText` baris di luar layar
  kosong; pakai `textContent`.
- Halaman baru bergeser masuk searah (lihat *Hong Hong dan gerak*). Tombol mengecil sedikit saat ditekan. Tombol utama, dan di
  mode belajar semua yang dipakai menjawab (pilihan, ubin, penilaian, kotak Cocokkan), adalah tuts dengan tepi bawah (`--edge`)
  yang tenggelam di bawah jari. Tombol jawaban jenis baru masuk ke daftar yang sama di `style.css`.

## Hong Hong dan gerak

Maskotnya panda merah Hong Hong (红红), dipilih pemilik dari tiga contoh. Gambarnya buatan sendiri; jangan meniru maskot
aplikasi lain. Sakelarnya `S.set.maskot` (Pengaturan → Tampilan), bawaannya aktif.

- `web/lib/hong.js` (murni, `test/hong.test.js`): gambar SVG `hong(mood)`, suasana `MOODS`, sapaan Beranda `greeting()`, dan
  `moodOf(persen)` (mulai 80 bersorak, 50 senang, 20 menyemangati, di bawahnya ikut sedih). Di Beranda ia `sapa` (lengan
  terangkat, melambai saat diketuk). Geraknya di `style.css`, bagian "Hong Hong" (`hh-*`), dan selalu berakhir: tidak ada yang `infinite`, dan
  "tanda hidup" (`data-k`) hanya sesekali. Hanzi sapaan dan hanzi di tangannya ikut dihitung `scripts/hanzi-font.py`.
- `web/lib/motion.js`: alat gerak (Web Animations API). `move()` memainkan gerak pada elemen yang **sudah** di tempat akhirnya,
  jadi tanpa gerak pun layar benar. `turnTo(way, draw)` menggeser antarlayar dengan view transitions (Chromium 111+; di
  WebView lama halaman baru langsung ada dan hanya bergeser sedikit ke tempatnya). Arahnya dari `depth()` di `app.js`: `maju`,
  `mundur`, atau `ganti` (antartab dan antartingkat). `ganti` tidak memakai view transition: dua gambar yang saling memudar
  membuat seluruh layar meredup sesaat. Isinya langsung ada dan hanya bergeser 16 px (`settle()`).
- `web/lib/pull.js`: lembar dari bawah (`openSheet()`: isi bab, pilih tingkat) mengikuti jari. Ditarik lebih dari seperempat tinggi
  (paling jauh 220 px) atau dijentik ke bawah: tertutup lewat `leaveSheet()`; selain itu kembali. Isinya digulir dulu; hanya tarikan
  yang mulai di puncaknya menggerakkan lembar. Peristiwanya sentuh (`touchmove` tidak pasif, `preventDefault`), bukan pointer, supaya
  peramban tidak mengambil alih. Gelapnya latar mengikuti lewat animasi `::backdrop` yang dijeda. Tanpa pantulan: di bawah lembar tidak
  ada apa-apa. Garis kecil di puncaknya (`.grip`) hanya tampil di layar sentuh. `leaveSheet()` hanya berlaku sekali per lembar: ketukan
  kedua di ✕ dulu mundur satu halaman lagi, keluar dari peta.
- `web/lib/stage.js` mengamati `#app` dan membandingkan layar dengan sebelumnya: bilah kemajuan, soal baru, lembar jawaban,
  baris cerita. Layar di `app.js` tetap digambar utuh dan tidak perlu tahu soal gerak. Layar baru yang soalnya muncul satu per
  satu cukup ditambahkan ke `ON`. Soal berikutnya mendorong soal lama keluar dalam satu gerak (`push()`): yang lama hanya gambar
  di lapisan `.pushout` di luar `#app`, yang baru adalah yang asli dan langsung bisa dijawab; jawaban di tengah geseran
  mengakhirinya (`land()`). Kemajuan dan bagian awal yang sama tetap di tempatnya. Hong Hong di samping soal (`#hong`) berada di luar `#app`; `place()` menyembunyikannya bila
  tidak ada ruang kosong. Ia tidak boleh menutupi teks atau tombol, dan tidak muncul bila ada waktu berjalan, di Tes, Kuis,
  Simulasi, Cocokkan, dan Tulis.
- **Layar tidak pernah kosong, berkedip, melompat, atau digambar ulang tanpa sebab.** Pemilik pernah merasakannya sebagai "macet"
  dan "reload"; `e2e/gerak.e2e.js` menjaganya, bingkai demi bingkai.
  - Layar yang butuh data mengembalikan promise dari fungsi layarnya. `turnTo()` menunggunya paling lama 250 ms sebelum menggeser,
    jadi layar masuk bersama isinya. "Memuat…" memakai kelas `wait` dan baru terlihat bila datanya memang lama.
  - Data yang dibutuhkan ketukan berikutnya dimuat lebih dulu saat aplikasi menganggur (akhir `app.js`), lewat `loadOnce()`. Set
    dari pustaka diambil dari salinan di dalam aplikasi, kecuali pustaka mencatat edisi yang lebih baru (`fetchSet()`).
  - Menggambar layar yang sama sekali lagi memakai `redraw()`, bukan `route()`: tidak ada yang bergerak dan gulirannya tetap.
    Lebih baik lagi ubah bagiannya saja: bintang di halaman set, atau `refill()` di halaman kata, yang hanya menyentuh bagian yang
    berbeda (rekaman suara yang sedang berjalan tidak terputus). `syncDecks()` menggambar ulang hanya bila ada yang baru.
  - Layar pertama digambar sekali dan utuh: `firstScreen()` menunggu `firstNeeds` paling lama 250 ms (800 ms di balik pembuka).
- **Menu** (dipilih pemilik dari tiga contoh: yang ramai). Set saya, Set baru, Bacaan, dan Latihan berkepala warna (`.podium`, warnanya
  di `PODIUM`) dengan Hong Hong yang memegang sesuatu; Beranda tetap dengan sapaannya. Tanpa Hong Hong kepalanya seperti layar lain.
  - `web/lib/scene.js`: yang dipegang (`figure(act)`) dan adegannya (`perform(act, svg)`). `web/lib/arrive.js`: cara setiap menu
    datang (`arrive(menu)`) dan gerak ikon (`MOVES`, untuk bagian `.i1`, `.i2`, … di `ICONS`). Titik putar semua bagian ada di
    `style.css`. Ikon atau adegan baru cukup ditambahkan di sana.
  - Setiap adegan dan ikon berakhir di pose diam gambarnya, jadi tidak ada lompatan di akhir, dan tanpa gerak layarnya sama.
    `keep()` melepas setiap gerak begitu selesai; `route()` mengakhiri sisanya dengan `release()` sebelum layar berikutnya.
  - Isi menu terbaca dan bisa diketuk sejak bingkai pertama; ia hanya datang dari beberapa piksel di sampingnya. Adegannya diputar
    saat menu dibuka (`openMenu()`), bukan saat Kembali dan bukan saat berganti tingkat. Blok yang bergeser harus berhenti di piksel
    bulat (tinggi baris tanpa satuan yang hasilnya bulat), kalau tidak, hurufnya bergeser setengah piksel di akhir.
- **Pembuka** (`web/lib/opening.js`): kartu merah logo, Hong Hong mengintip dari baliknya, melompat ke sapaannya, dan kartunya berbalik
  menjadi kartu bab. ±2 detik; Beranda bisa diketuk setelah ±1,1 detik, dan ketukan sebelum itu mengakhirinya tanpa membuka apa pun.
  - Kartu merahnya (`#open`) sudah ada di `index.html`. `theme.js` memutuskan apakah ada pembuka (`data-open`): hanya di sesi baru, di
    Beranda, bukan pembukaan pertama, dengan Hong Hong, dan tanpa "kurangi gerakan". Bila aplikasi belum siap setelah 4 detik, CSS
    menyembunyikannya dan ia tidak datang lagi.
  - Beranda sudah digambar di bawahnya dan blok-bloknya sendiri yang bergerak, jadi tidak ada yang digambar dua kali. Yang berat atau
    yang bisa menggambar ulang Beranda menunggu `stands` (akhir `app.js`): memuat `readings.json` di tengahnya pernah menahan
    geraknya 150 ms.
- `web/lib/follow.js` menunjukkan apa yang sedang diucapkan: tombol suaranya bergelombang (`.sounding`) dan kata demi kata
  kalimatnya menyala (`.lit`). Ia hanya mendengar tiga peristiwa dari `app.js`: `kartu:say` (`h`, `sentence`, `from`),
  `kartu:word` (`at`, `to`: huruf ke berapa di `h`), dan `kartu:said`. Sumber posisinya: awal setiap rekaman, tanda waktu di rekaman dialog, `onboundary` di web,
  dan `onRangeStart` dari plugin suara Android; suara yang tidak memberi tahu posisinya tidak menyalakan apa pun (jangan ditebak
  dengan waktu). Kalimat dicari di antara `.w`, `ruby`, dan `.u`, jadi kalimat yang digambar cara lain perlu salah satunya; dalam
  hanzi tradisional elemennya membawa bentuk sederhananya di `data-w` atau `data-z`. Pilihan yang masih bisa dipilih tidak pernah
  menyala, karena itu membocorkan jawaban.
- Benar beruntun dihitung `stage.js` selama satu layar latihan; pada 3, 5, 10, dan setiap 5 berikutnya Hong Hong memuji
  (`praise()` di `hong.js`) dalam balon di sampingnya, hanya bila ada ruang untuk Hong Hong. Ia tertidur setelah 40 detik tanpa
  sentuhan dan bangun saat disentuh.
- Di `app.js`: hasil latihan memakai `scoreHtml()` (angka naik, konfeti mulai 80%) dan dilihat dari atas (`fromTop()`), layar
  kosong memakai `emptyArt()`, tempat lain `hongOr(mood, kelas, pengganti)`. Hong Hong `aria-hidden`; yang penting selalu
  tertulis di sampingnya. Paling banyak satu per layar. Cap merah 合格 (`seal`) hanya untuk tes yang lulus, dan deretan hari
  (`weekHtml()`) hanya di hasil pertama setiap hari.
- Kecepatan nomor satu: paling lama ±0,3 detik, dan ketukan berikutnya tidak pernah menunggu. Selama layar bergeser, halaman
  hanyalah gambar yang tidak mendengar ketukan, jadi sentuhan mengakhiri geseran dan ketukannya diteruskan (`touched`/`tapped`).
  Baca `getBoundingClientRect()`/`innerWidth` **sebelum** mengubah DOM; sesudahnya peramban menghitung tata letak sekali lagi.
- Bila HP meminta gerakan dikurangi, animasi berakhir seketika (`.01ms`, karena ada kode yang menunggu akhirnya) dan transisi
  mati (`none`): transisi sesingkat apa pun membuat tulisan di dalam tombol berganti warna satu bingkai setelah tombolnya.
- Yang boleh bergerak hanya `transform` dan `opacity`. `transform` pada `.page` atau `#app` ikut memindahkan anak yang
  `position: fixed` (`#fb`), jadi tanpa view transitions mode belajar tidak bergerak saat masuk.
- Yang menggantikan sesuatu tidak boleh mulai dari transparan (`solid` di `comeIn()`): sesaat layarnya kosong. Memudar hanya untuk
  yang muncul di tempat yang tadinya memang kosong. Yang melintasi seluruh layar memakai kurva `SLIDE`; kurva yang lebih cepat di
  awal sudah melompat jauh di bingkai pertama dan terasa tersendat.
- Geser dengan jari: elemen yang bisa menggulir sendiri (`overflow: auto`, mis. `.face`) butuh `touch-action` **sendiri**; milik
  induknya tidak berlaku, dan peramban lalu mengambil alih geseran (`pointercancel`). Yang terbang ke luar sisi kanan
  melebarkan halaman di ponsel, kecuali ditahan `#app { overflow-x: clip }`. Uji dengan sentuhan asli lewat CDP
  (`Input.dispatchTouchEvent`, lihat `e2e/hong.e2e.js`), bukan dengan tetikus.
- Pemberitahuan (`toast`) di mode belajar menutupi judul di kepala layar saja: bukan ✕, bukan kemajuan, bukan soal, bukan lembar
  jawaban. Paling panjang dua baris di layar 360 px (diperiksa `e2e/tampilan.e2e.js`), dan tidak menahan ketukan.
- Tes: layar baru digambar sesaat **setelah** alamatnya berganti. Buka layar dengan `visit(page, hash)`, atau tunggu sesuatu yang
  hanya ada di layar baru (`.top h1` ada di layar mana pun). Tes yang menggambar garis dengan `page.mouse` atau sentuhan mentah
  menunggu `landed(page)` dulu: `data-way` ada di `<html>` sampai geseran selesai. Beranda pun datang sesaat setelah halamannya
  dimuat: tunggu `.tile`. Soal lama masih ada 260 ms di luar `#app`, jadi pemilih untuk soal diawali `#app ` (`#app .opt`),
  kecuali kartu yang sedang terbang (`.card-wrap.gone`, `.out-r`, `.out-l`), yang memang berada di luar.

## Gambar kartu

- Kartu boleh punya `img`: path SVG di bawah `web/img/` (mis. `img/mesin/齿轮.svg`). Gambar tampil di sisi arti
  dan di daftar kata sebagai mask berwarna `--ink`, jadi ikut tema terang/gelap. Jangan tampilkan di sisi hanzi.
- Gambar Permesinan dibuat oleh `scripts/mesin-img.mjs` (lihat komentarnya). Setelah menambah `img`, naikkan `rev`.
- Set Chengyu dibuat oleh `scripts/chengyu-sets.mjs` (10 set × 20, grup `Chengyu`, id `cy-NN`, tag "Chengyu" di Cari). Pinyin mengikuti gaya kartu HSK (`yìjǔ-liǎngdé`, 一/不 dengan perubahan nadanya). Setelah mengubahnya, naikkan `REV` set itu, lalu jalankan `scripts/check-pinyin.js`, `node scripts/hanzi-data.js`, `npm run dict`, dan `node scripts/trad.js <cedict.json>`.
- Set Laboratorium dibuat oleh `scripts/lab-sets.mjs` (kata, arti, dan kalimat ada di file itu; jalankan ulang setelah mengubahnya, dan naikkan `REV`). Gambarnya dibuat oleh `scripts/lab-img.mjs`, dan `lab-sets.mjs` memberi `img` pada kata yang punya gambar. Setelah menambah kata dengan hanzi baru, jalankan `node scripts/hanzi-data.js`, `npm run dict`, dan `node scripts/trad.js <cedict.json>`. `trad.js` menyusun bentuk tradisional kata yang tidak ada di CC-CEDICT dari bagian-bagiannya (蒸发 + 皿), asalkan setiap bagian hanya punya satu bentuk.

## Kamus (Cari Kata)

- `web/kamus.txt` dibuat ulang dengan `node scripts/cedict.js <cedict.json> <jieba.dict.utf8> <cidict_ts.u8>` (`npm pack cedict-json` dan `npm pack nodejieba`, file di `submodules/cppjieba/dict/`; `cidict_ts.u8` dari cidict.org atau `git clone https://github.com/cloned-doy/cc-cidict`). Arti diambil dari CC-CIDICT (Indonesia); kata yang tidak ada di sana diterjemahkan di `OWN` (kata umum) atau `scripts/cedict-id.tsv` (±1.260 kata jarang, kunci `hanzi|pinyin` dengan pinyin bernada angka; skrip mencetak kunci kata yang belum diterjemahkan). Kata yang masih belum diterjemahkan memakai arti Inggris CC-CEDICT dengan kolom ke-5 `en` (tanda EN di aplikasi); sekarang jumlahnya 0 dan tes menjaganya tetap 0. Jika CC-CEDICT/CC-CIDICT diperbarui dan muncul kata `en` baru, terjemahkan dan tambahkan ke `cedict-id.tsv`. Sisa bahasa Inggris dan terjemahan keliru di dalam CC-CIDICT diperbaiki di `scripts/cedict-fix.tsv` (±1.270 baris `hanzi[|pinyin]`, teks lama, teks baru; teks lama `*` = seluruh arti, teks baru kosong = arti itu dibuang). Skrip berhenti bila teks lama tidak cocok tepat satu kali, jadi perbaikan tidak hilang diam-diam saat CC-CIDICT berubah. Singkatan dan label yang berulang (`(Tw)`, `sb`/`sth`, `see 汉字`, `bound form`, `(computing)`) diganti aturan `LABEL` dan `RULES` di `scripts/cedict.js`. Kata serapan yang lazim (hard disk, jet lag), judul, dan nama dibiarkan. Nama burung mengikuti daftar burung Indonesia bila ada. Satu baris per hanzi + pinyin (arti kata umum dulu, lalu nama). Nama tempat Indonesia yang belum ada di CC-CIDICT ditambahkan di `PLACES` (hanya nama yang lazim dan sudah dicek), dan arti yang menyebut Indonesia didahulukan (泗水: Surabaya dulu). Pencarian arti mengenali kata dasar Indonesia (`idRoots` di `web/lib/search.js`: meN-/peN- dengan peluluhan, ber-/per-/ter-/di-/ke-/se-, -kan/-an/-i, -lah/-kah/-nya); kecocokan kata dasar dinilai 1 (seluruh arti) atau 3,5 (satu kata di arti), di bawah kecocokan persis. Kata HSK dan kata dari set yang artinya persis sama dengan kueri selalu di atas entri kamus (*besar* → 大, bukan 硕). Di pencarian, nama diri di arti yang sama persis dengan kata yang dicari ("Medan, kota di …") didahulukan dari kata umum dan dari kecocokan pinyin. Baris diurutkan dari kata paling umum; urutan ini dipakai untuk peringkat hasil. Dua baris pertama memuat atribusi dan lisensi CC BY-SA 4.0: jangan dihapus.
- Kata buatan Xiaoka ada di `scripts/cedict-tambah.tsv` (±4.560 baris: sehari-hari, peribahasa dan idiom, permesinan, laboratorium; judul `# Sehari-hari: …` menandai frasa, judul lain istilah): `hanzi`, pinyin bernada angka dengan ` | ` di antara kata, arti Indonesia, dan (bila perlu) bentuk tradisional. Skrip berhenti bila katanya sudah ada di kamus. Bacaan kata berhanzi banyak bunyi (长, 重, 行, 还, 调) dan bentuk tradisional 干/发/面/后/里 dibaca ulang dengan mata: penyusun otomatis sering memilih yang salah (查重 `cha2 chong2`, 干性 乾性). Di `kamus.txt` kolom ke-5-nya `xt` (istilah) atau `xf` (frasa, lebih dari satu kata: 几点了). `parseCedict` memberinya `added` dan `phrase`; frasa tidak dihitung sebagai satu kata saat teks dipecah.
- Bentuk tradisional di `kamus.txt` dipilih dari bentuk yang paling banyak dipakai (`forms`, `FORM`, dan `scripts/tw.js` untuk ejaan Taiwan: 裡, 為), bukan dari entri "varian dari …". Ejaan Indonesia dibakukan oleh `BAKU` (cokelat, utang, ekstrem, Prancis, personel) dan aturan awalan me- (mengonsumsi, memopulerkan). Ejaan lama yang biasa diketik orang (perancis, personil, analisa) harus tetap punya baris `= baku` di `utama.txt`, kalau tidak hasilnya kosong.
- Label yang sama di banyak entri dibetulkan oleh `RULES` di `scripts/cedict.js`, bukan satu per satu: "klasifikasi untuk" → "kata penggolong untuk", "(pengucapan)" → "(percakapan)", "(literasi)" → "(sastra)"; `once` membuang arti yang sama persis di satu entri. Semua kata yang bukan kartu di peringkat 1–6.000 (±2.400 kata) sudah dibaca satu per satu; kata yang lebih jarang belum.
- Pinyin bernada, arti tanpa kurung siku, dan hanzi sederhana saja sudah ditulis di `kamus.txt` oleh `scripts/cedict-text.js`
  (`pinyinWord`, `plainDefs`), jadi HP tidak mengubah 126.700 baris lagi. **Bila susunan berkas ini berubah, beri nama baru**
  (dulu `cedict.txt`): service worker memberi salinan lama satu kali kepada kode yang baru.
- Satu huruf Latin (ketikan pertama) hanya mencocokkan kata dari set dan entri kamus yang bunyinya persis itu; mencocokkan arti untuk satu huruf memeriksa seluruh kamus (±300 ms, sekarang ±10 ms).
- Memuat kamus tidak boleh menahan ketukan: `readCedict` dan `prepareSearch` adalah generator, dijalankan `idleRun(gen, wait)`
  sedikit demi sedikit. Kata dari set langsung dicari; kamus baru ikut bila `isPrepared(CED)` (`warmSearch()` lalu `run`).
  Di prosesor empat kali lebih lambat: hasil pertama ±0,7 detik, lengkap ±2,3 detik (tadinya 7 detik dan layar membeku).
- `web/utama.txt` menentukan padanan utama kata Indonesia (`longgar` → 松 宽松 松动) dan ejaan sehari-hari (`nggak` → `= tidak`). Isi hanya kata yang padanan utamanya tidak muncul paling atas dengan sendirinya; hanzi yang bacaannya lebih dari satu ditulis `给|gěi`. Setelah mengubahnya jalankan `SEMUA=1 node --test test/utama.test.js` (setiap baris diperiksa, ±45 detik; tanpa `SEMUA` hanya sebagian). Kata baru di `cedict-tambah.tsv` bisa menggeser hasil teratas yang sudah benar: setelah menambah banyak kata, bandingkan hasil teratas kata-kata umum sebelum dan sesudahnya, dan tambahkan baris di sini bila memburuk.
- Pencarian ada di `web/lib/search.js` (`searchWords(kata, kueri, batas, CED, LEAD)`, `wordsContaining`, `sentencesWith`); penguraian di `web/lib/cedict.js`. Hasil yang artinya tidak terlihat di barisnya membawa `also` ("juga: longgar"). Bila tidak ada hasil, `searchNear` mencari lagi dengan salah ketik yang dibetulkan (`slips`: satu huruf salah, kurang, lebih, atau tertukar), atau memberi padanan kata demi kata untuk kalimat. Kata dengan pemilik atau pelaku (rumahmu, mencintaiku, kuambil) dicari sebagai kata dasarnya (`cores`); bila hanya ada di dalam sebuah kalimat (bantuanmu), kalimat itu tampil dulu, lalu kata dasarnya (`searchBase`). Entri CC-CEDICT untuk kata HSK diganti kata HSK-nya (arti Indonesia), tidak tampil dua kali.
- Peribahasa dengan koma (城门失火，殃及池鱼) juga ditemukan tanpa koma (`bare`, `paused`). Peribahasa Indonesia punya barisnya sendiri di akhir `utama.txt`; yang tidak punya padanan tepat tidak dipaksakan.
- **Kata Inggris** hanya kunci pencarian; arti di layar tetap Indonesia. `web/inggris.txt` (±100.600 baris menurut abjad, `library \t 图书馆 库`, ±1,3 MB terkompresi) dibuat dengan `node scripts/inggris.js <cedict.json>`: jalankan setelah `kamus.txt` atau set kartu berubah (`test/english.test.js` gagal bila ada entri yang tidak dikenal). Urutan yang keliru dibetulkan di `scripts/inggris-tambah.tsv` (`= kata, kata \t 汉字 汉字|pinyin`); kata buatan Xiaoka mendapat Inggrisnya di berkas yang sama (`汉字 \t english; english`). Bentuk -ing/-ed kata kerja (discussing, matched) dan perbandingan (taller, oldest) punya barisnya sendiri, dibuat skrip itu, supaya tidak jatuh ke kata lain (discus). Pencariannya di `web/lib/english.js`: bentuk jamak dan lampau lewat `stems`, ejaan Inggris Raya lewat `american`, bentuk -ly dan -ness lewat `derived` (hanya bila tidak ada yang lain), lalu awal kata dan salah ketik sebagai tebakan (`guess`), yang paling umum menurut `rarity`. Di `searchView`: daftar “Bahasa Inggris “…”” di atas; bila kata itu sendiri kata Indonesia atau pinyin (*air*, *main*, *he*; `isJust`), hanya satu baris tautan; tebakan tampil di bawah hasil yang ada. Berkas ini dimuat setelah kamus, sekali, dan dicari sebagai teks (pencarian biner), tidak diurai.
- Urutan hasil: padanan utama, lalu arti yang disebut lebih dulu di entrinya. Arti ketiga dan seterusnya di kamus turun lebih jauh, karena biasanya jarang dipakai. `finder(kueri, LEAD)` menebalkan bagian arti yang cocok (`wordRow(w, find)`), kecuali di baris yang ketemu lewat pinyinnya. Bila kamus lengkap gagal dimuat, `cedNote()` mengatakannya, dengan tombol Coba lagi.
- Halaman kata punya tab Arti, Hanzi, Kata, Contoh. Jangan meniru nama, teks, atau tampilan aplikasi kamus lain; label dan gaya mengikuti Xiaoka.
- Tombol ＋ (`keepMenu`) menyimpan kata ke set milik pengguna, ke set “Kata dari kamus” (`deck.dict`), atau ke bab Laboratorium/Permesinan. Kartu tambahan di bab pustaka tidak ber-`src`, jadi tetap ada saat bab diperbarui (`mergeDeck`).

## Sinkronisasi Google

- Aturan penggabungan ada di `web/lib/merge.js` (murni, dites di `test/merge.test.js`) dan ditulis di bagian atas berkas itu.
  Teks kartu dan progresnya dipisah: `tt` = kapan teksnya terakhir berubah, `mt` = kapan progresnya. `stamp()` di `save()`
  mengisi keduanya, dan yang terbaru menang sendiri-sendiri. Kartu yang dihapus dicatat di `gone` milik setnya. Set yang
  dihapus dicatat di `S.tomb` lewat `bury()`, bukan dengan mengisi `S.tomb` langsung.
- Set dicocokkan dengan `deckKey()`: `src` untuk set pustaka, `seed` untuk set bawaan, `dict` untuk *Kata dari kamus* (kartu
  dua yang terakhir dicocokkan lewat hanzi + pinyin karena ID-nya acak di tiap perangkat), selain itu `id`.
- Hasil gabungan dimasukkan ke objek set dan kartu yang sudah ada dengan `adopt()`, karena layar belajar yang sedang terbuka
  memegang objek itu. Set yang diperbarui dari pustaka dicatat dengan `accept()`, supaya tidak terbaca sebagai perubahan
  oleh pengguna.
- `syncFiles()` melempar galat bila berkas di Drive gagal diunduh atau datang kosong. Jangan mengunggah setelah itu: salinan di
  Drive akan tertimpa. Berkas yang terunduh tetapi rusak diganti namanya (`rusak-…`), tidak dihapus, lalu berkas baru dibuat.
- Data baru di `S` yang perlu ikut sinkron ditambahkan ke `toSyncFile()` dan `mergeState()`, serta ke `FIELDS` dan
  `restored()` di `web/lib/backup.js`.
- File sinkron: `kartu-mandarin-sync.json` di `appDataFolder` Drive. Web memakai Google Identity Services;
  Android memakai `@capgo/capacitor-social-login`, yang butuh `MainActivity` khusus (jangan dikembalikan ke versi bawaan).
- `GOOGLE_CLIENT_ID` di `web/app.js` adalah Client ID **Web** (bukan rahasia). Tes e2e memalsukan Google dan Drive
  lewat `window.__KARTU_TEST_GOOGLE_ID` dan `page.route`.

## Cadangan dan data dari luar

- `web/lib/backup.js` (murni, dites di `test/backup.test.js`): `makeBackup(S)` menulis isi berkas sinkron ditambah pengaturan
  dan catatan pasangan nada; `readBackup()` juga membaca bentuk lama; `restored()` menggantikan data.
- `clean()` membetulkan jenis setiap bidang dari cadangan dan dari Drive, karena berkasnya bisa rusak atau dibuat orang lain.
  Apa pun dari `S` tetap ditampilkan lewat `esc()`, juga angka.
- `Content-Security-Policy` di `index.html` hanya mengizinkan skrip dari aplikasi sendiri, login Google, dan GoatCounter.
  Karena itu tidak boleh ada `<script>` berisi kode atau atribut `onclick` di HTML (`theme.js` berkas sendiri karena ini).
- Android: `FilePlugin.java` (plugin `KartuFile`, `save({ name, text })` → `{ saved }`) menyimpan cadangan lewat pemilih berkas.
  Teksnya ditulis dulu ke cache dan dibuang dari `PluginCall`, karena keadaan aplikasi yang disimpan Android selagi pemilih
  terbuka dibatasi sekitar 1 MB.

## Tes

- `npm test`: tes unit (node:test).
- `npm run test:e2e`: Playwright di Chromium. Berkas di `e2e/` berjalan bersamaan, masing-masing dengan server sendiri; alat
  bersamanya di `e2e/helpers.js` (`device`, `seed`, `studied`, `sync`, `fakeDrive`, `fakeEar`, `makeSet`, `asAndroid`, …). Tes ini memblokir
  raw.githubusercontent.com supaya memakai salinan lokal. Tes dengan Capacitor tiruan (`isNativePlatform: true`) juga harus
  memblokir atau menjawab api.github.com, karena aplikasi Android mencari APK baru di sana.
- Jawaban dialog (`#dlg-yes`) sampai ke aplikasi sesaat setelah klik. Tunggu akibatnya sebelum membuka halaman lain.
- Perangkat yang sudah masuk ke Drive menyinkronkan sendiri 1,5 detik setelah dibuka. Tunggu itu (`sync.last`) sebelum
  perangkat lain menyinkronkan. Kalau dua sinkronisasi bersilangan, data tetap utuh tetapi baru sampai di sinkronisasi
  berikutnya, dan tesnya gagal hanya saat mesin sibuk.
- `page.reload()` yang menggantung tepat setelah service worker berganti berasal dari Playwright, bukan dari `sw.js`: itu
  terjadi bila sesi DevTools sedang menempel pada worker lama saat worker itu berhenti. Di peramban tanpa DevTools,
  64 pergantian versi (dari 1.0.177 dan antarversi baru) tidak pernah menggantung.
- `e2e/gerak.e2e.js`, `e2e/menu.e2e.js`, dan `e2e/pembuka.e2e.js` melihat bingkai demi bingkai. `device()` membuka aplikasinya dulu, jadi
  pembuka hanya diputar di tes yang menghapus `sessionStorage`. Elemen di dalam SVG punya `className` berupa objek: pakai
  `getAttribute('class')`.
- `e2e/tampilan.e2e.js` membuka 40+ layar dan mengukur kontras semua teks, terang dan gelap (WCAG AA: 4,5:1, teks besar 3:1),
  serta memeriksa bahwa tidak ada yang keluar dari layar selebar 320 px. Layar baru ditambahkan di `tour()` (`e2e/tour.js`). `e2e/tampilan-bab.e2e.js` melakukan hal yang sama
  untuk peta, lembar, dan setiap jenis layar pelajaran (130 layar); alat ukurnya di `e2e/looks.js`. `e2e/pixel.e2e.js` membuka semuanya sekali lagi dalam gaya pixel.
- `e2e/lesson.js` memainkan pelajaran seperti pelajar yang menjawab benar atau salah (`look()`: jenis layar yang terbuka, `answer()`, `play()`). `e2e/bab.e2e.js` menguji peta, lembar, dan perpindahan
  antarpelajaran; `e2e/pelajaran.e2e.js` isi pelajarannya. Jenis layar baru ditambahkan di `look()` dan `answer()`.
- Warna teks: `--t1`…`--t5` untuk nada, `--gold-ink` untuk teks emas (`--gold` terlalu pucat untuk teks di tema terang).

## Rilis

- Push ke `main` hanya menjalankan `android.yml`: uji (memanggil `ci.yml`), lalu web (memanggil `pages.yml`) dan APK. Bila ada
  uji yang gagal, tidak ada yang terbit. Pull request menjalankan `ci.yml` dan membangun APK tanpa menerbitkannya.
- APK hanya dibuat bila isinya berbeda dari rilis terakhir (job `changes`: `web/` tanpa `web/decks/`, `android/`, paket npm,
  konfigurasi Capacitor, `scripts/build.js`), karena setiap rilis meminta semua pengguna memperbarui aplikasi. **Run workflow**
  pada `main` menerbitkan APK tanpa syarat itu.
- `pages.yml` menunggu 10 detik setelah mengunggah berkas web dan mencoba lagi sekali bila gagal, karena berkas yang baru diunggah kadang belum terdaftar. Bila web tetap gagal, *Re-run failed jobs* boleh dipakai
  (setiap percobaan punya nama berkas sendiri), atau **Run workflow** pada *Web (GitHub Pages)*.
- Nomor versi: seri dari `version` di `package.json` (2.0), lalu angka yang naik satu setiap rilis: 2.0.0, 2.0.1, dan seterusnya
  (dihitung job `changes` dari rilis terakhir; jangan dinaikkan dengan tangan). Seri baru, misalnya 2.1, dibuat dengan mengganti
  `version` di `package.json` (dan `package-lock.json`), hanya bila pemilik memintanya. `versionCode` = nomor jalan
  `android.yml`. Jangan mengganti nama berkas workflow itu: nomornya mulai lagi dari 1, dan Android menolak `versionCode` yang
  lebih rendah.
- Halaman rilis selalu memuat cara pasang. Untuk rilis yang membawa hal baru bagi pengguna, tulis juga `rilis/<versi>.md` (mis.
  `rilis/2.0.0.md`) sebelum push: isinya tampil di atasnya.

## Audit UI/UX (skill ui-ux-pro-max)

`.claude/skills/ui-ux-pro-max` dipakai sebagai daftar periksa (`references/quick-reference.md`), bukan untuk mengganti gaya. Audit terakhir: axe-core (`npm i --no-save axe-core`, aturan wcag2a/aa, wcag21aa, wcag22aa, best-practice) di 35 layar, mode terang dan gelap: 0 pelanggaran. Aturan yang dijaga: target sentuh ≥44 px (kecuali kata yang bisa diketuk di dalam teks), satu `.btn.primary` per layar (tombol berulang per baris memakai `.btn sm`), tautan pemilih tingkat memakai `aria-current="page"` (bukan `aria-pressed`, yang hanya untuk `<button>`), `scroll-padding` agar fokus tidak tertutup header/bilah bawah, dan pengurangan gerak global.

## Desain: skill impeccable

`.claude/skills/impeccable` (Apache 2.0, disalin dari github.com/pbakaus/impeccable versi 4.13.8; `npx impeccable install` gagal di sesi cloud karena impeccable.style diblokir). `.claude/settings.json` memasang hook detektornya (setelah Edit/Write dan saat Stop). Mesin detektor diunduh launcher dari GitHub Releases ke `~/.impeccable/`, tidak di-commit. Pemeriksaan penuh: jalankan `PORT=8123 node scripts/serve.js`, lalu `.claude/skills/impeccable/scripts/impeccable detect http://localhost:8123/ "http://localhost:8123/#settings"`. Untuk berkas .css/.js saja detektor hanya memakai regex (hasilnya kurang lengkap).

## Desain: skill dari MengTo/Skills

Empat skill teks dari github.com/MengTo/Skills (MIT, commit e822e1e, disalin tanpa diubah): `no-ai-design-slop` (dipakai saat
mengubah tampilan), `audit-ai-design-slop` (menilai tanpa mengubah), `animation-systems` (gerak), dan `optimize-web-animations`
(gerak yang terus berjalan di luar layar, kebocoran memori). Koleksi lengkapnya 218 MB dan kebanyakan untuk situs promosi, 3D,
dan video, jadi tidak disalin. Bila berbeda, aturan di berkas ini yang berlaku: gerak paling lama ±0,3 detik dan tidak pernah
menahan ketukan (skill menulis 400–800 ms untuk bagian halaman), dan alat ukurnya Playwright, bukan "Codex Browser".

## Desain: skill dari emilkowalski/skills

Sembilan skill teks dari github.com/emilkowalski/skills (MIT, commit 3ee2f06, disalin tanpa diubah): `emil-design-eng` dan
`improve-animations` (gerak antarmuka: kapan perlu, lama, kurva, bisa disela), `choreograph` (gerak beberapa benda sekaligus),
`animation-vocabulary` (nama-nama gerak), `gestures` (geser, seret, jentik), `mobile-native` (web yang terasa seperti aplikasi HP),
`apple-design`, `break-ui` (isi yang ekstrem: teks panjang, kosong, angka besar), dan `fix-layout-shift`. Tidak disalin karena tidak
terpakai di sini: `animate-expo` (React Native), `write-swift`, `ask-sonner`, `pick-ui-library`, `ask-emil`, `learn-taste`,
`prototype`, `ui-research`. Bila berbeda, aturan di berkas ini yang berlaku. `fix-layout-shift` menyuruh memasang
`playwright-core`: tidak perlu, Playwright sudah ada.

Aturan yang diambil dari sana: setiap `:hover` berada di dalam `@media (hover: hover) and (pointer: fine)`, karena di layar sentuh
warna hover tertinggal di tombol setelah diketuk (dijaga `test/css.test.js`). Tombol dan tautan aplikasi tidak bisa terblok saat
ditahan (`@media (hover: none)` di `style.css`), kecuali kata di dalam kalimat (`.w`), yang boleh disalin. Di mode belajar tarikan ke
bawah tidak memuat ulang halaman web (`body.study`, `overscroll-behavior-y`). Isi set buatan pengguna bisa apa saja: kata tanpa
spasi dipatahkan (`overflow-wrap`), dan kalimat di kartu pratinjau memakai huruf lebih kecil (`.hzb.sm`, `.hzb.xs`); dijaga uji
"own sets" di `e2e/tampilan.e2e.js`.

## Nama dan ikon

- Nama aplikasi Xiaoka 小卡 (dulu Kartu Mandarin); ID paket Android tetap `com.joseyap.kartumandarin` karena login Google
  dan pembaruan APK bergantung padanya. Repo juga tetap bernama Kartu-Mandarin.
- Logo dipilih pemilik: Hong Hong mengintip dari balik kartu merah bertulisan 清, di latar emas. Jangan menggantinya tanpa diminta.
- Semua ikon (web, adaptif Android, ikon bertema satu warna, ikon lama) dibuat `node scripts/app-icon.mjs` dari satu gambar
  SVG di skrip itu. Ubah gambarnya di sana, jangan mengedit PNG satu per satu. Ikon notifikasi pengingat (`ic_stat_xiaoka`, satu warna: Android
  hanya melihat bagian yang transparan) disebut di `capacitor.config.json`. `test/ikon.test.js` memeriksa semua ukurannya ada.
- Statistik kunjungan web: `web/lib/stats.js` (GoatCounter, satu hitungan per kunjungan, hanya di web, bisa dimatikan di Pengaturan; DNT/GPC dihormati). Jangan menambah data lain (rute, kata yang dicari, id set) ke hitungan tanpa persetujuan pemilik. Kode situs `GOATCOUNTER` diisi pemilik; jangan menebaknya.
- Flashcard: `#card` bukan tombol (agar tombol bintang/suara/kata di dalamnya tidak bersarang); membalik lewat ketuk kartu, Spasi, atau `#flipb` (`.vh-focus`, tampil saat fokus keyboard). Sisi yang membelakangi diberi `inert`. Spasi/Enter pada tombol yang difokus dengan Tab (`:focus-visible`) menekan tombol itu, bukan membalik kartu.
