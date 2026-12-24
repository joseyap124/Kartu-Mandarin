// Names and everyday words that the example sentences use but no set contains. Without them a sentence was cut inside
// the word, and a tap explained the wrong thing: 北京 gave 北 "utara", 乐队 gave 乐 lè "gembira".
// Only for the words that can be tapped (exHtml, ownPassage, showWord); the word page and Cari Kata use the full dictionary.
// One line per word: hanzi, pinyin, meaning.
const LIST = `
北京|Běijīng|Beijing, ibu kota Tiongkok
上海|Shànghǎi|Shanghai, kota di Tiongkok
广州|Guǎngzhōu|Guangzhou, kota di Tiongkok selatan
广东|Guǎngdōng|Guangdong, provinsi di Tiongkok selatan
杭州|Hángzhōu|Hangzhou, kota di Tiongkok timur
苏州|Sūzhōu|Suzhou, kota di Tiongkok timur
成都|Chéngdū|Chengdu, ibu kota provinsi Sichuan
西安|Xī'ān|Xi'an, kota tua di Tiongkok barat laut
云南|Yúnnán|Yunnan, provinsi di Tiongkok barat daya
海淀|Hǎidiàn|Haidian, distrik di Beijing
长城|Chángchéng|Tembok Besar Tiongkok
故宫|Gùgōng|Kota Terlarang, bekas istana kaisar di Beijing
印度尼西亚|Yìndùníxīyà|Indonesia
印尼|Yìnní|Indonesia
印尼语|Yìnníyǔ|bahasa Indonesia
雅加达|Yǎjiādá|Jakarta
日本|Rìběn|Jepang
日语|Rìyǔ|bahasa Jepang
英语|Yīngyǔ|bahasa Inggris
美国|Měiguó|Amerika Serikat
法国|Fǎguó|Prancis
加拿大|Jiānádà|Kanada
澳大利亚|Àodàlìyà|Australia
巴西|Bāxī|Brasil
纽约|Niǔyuē|New York
加利福尼亚|Jiālìfúníyà|California
东南亚|Dōngnányà|Asia Tenggara
大卫|Dàwèi|David (nama orang)
孔子|Kǒngzǐ|Konfusius
秦始皇|Qín Shǐhuáng|Qin Shi Huang, kaisar pertama Tiongkok
唐朝|Tángcháo|Dinasti Tang (618–907)
唐代|Tángdài|zaman Dinasti Tang (618–907)
唐诗|Tángshī|puisi zaman Dinasti Tang
春节|Chūnjié|Tahun Baru Imlek
元宵节|Yuánxiāojié|Cap Go Meh, hari ke-15 setelah Imlek
清明节|Qīngmíngjié|Cheng Beng, hari ziarah ke makam leluhur
端午节|Duānwǔjié|Peh Cun, perayaan makan bakcang
中秋|Zhōngqiū|pertengahan musim gugur
中秋节|Zhōngqiūjié|Festival Kue Bulan
正月|zhēngyuè|bulan pertama penanggalan Imlek
周一|zhōuyī|hari Senin
周五|zhōuwǔ|hari Jumat
周六|zhōuliù|hari Sabtu
周日|zhōurì|hari Minggu
今晚|jīnwǎn|malam ini, nanti malam
昨晚|zuówǎn|tadi malam, semalam
月末|yuèmò|akhir bulan
早日|zǎorì|secepatnya
晴天|qíngtiān|hari cerah
阴天|yīntiān|hari mendung
前边|qiánbian|di depan
东边|dōngbian|sebelah timur
南边|nánbian|sebelah selatan
西边|xībian|sebelah barat
北边|běibian|sebelah utara
外头|wàitou|di luar
海边|hǎibiān|tepi laut, pantai
河边|hébiān|tepi sungai
高处|gāochù|tempat tinggi
远处|yuǎnchù|kejauhan
底部|dǐbù|bagian bawah, dasar
国外|guówài|luar negeri
全国|quánguó|seluruh negeri
全家|quánjiā|sekeluarga
乡下|xiāngxia|desa, kampung
村子|cūnzi|desa
小镇|xiǎozhèn|kota kecil
县城|xiànchéng|ibu kota kabupaten
小路|xiǎolù|jalan kecil
大桥|dàqiáo|jembatan besar
大海|dàhǎi|laut, samudra
海水|hǎishuǐ|air laut
河面|hémiàn|permukaan sungai
湖面|húmiàn|permukaan danau
火山|huǒshān|gunung berapi
雪山|xuěshān|gunung bersalju
雪地|xuědì|tanah bersalju
水灾|shuǐzāi|bencana banjir
日出|rìchū|matahari terbit
雷鸣|léimíng|guntur menggelegar
电闪雷鸣|diànshǎn-léimíng|kilat menyambar dan guntur menggelegar
宇宙|yǔzhòu|alam semesta
熊猫|xióngmāo|panda
长颈鹿|chángjǐnglù|jerapah
恐龙|kǒnglóng|dinosaurus
公鸡|gōngjī|ayam jago
母鸡|mǔjī|ayam betina
蚊子|wénzi|nyamuk
萤火虫|yínghuǒchóng|kunang-kunang
树叶|shùyè|daun
树枝|shùzhī|ranting, dahan
落叶|luòyè|daun gugur
果树|guǒshù|pohon buah
桃树|táoshù|pohon persik
樱花|yīnghuā|bunga sakura
花丛|huācóng|rumpun bunga
花香|huāxiāng|harum bunga
青草|qīngcǎo|rumput hijau
麦子|màizi|gandum
蘑菇|mógu|jamur
胡萝卜|húluóbo|wortel
火龙果|huǒlóngguǒ|buah naga
可乐|kělè|kola (minuman)
面条|miàntiáo|mi
炒饭|chǎofàn|nasi goreng
饭菜|fàncài|nasi dan lauk, makanan
饭量|fànliàng|porsi makan
凉拌|liángbàn|dicampur bumbu, disajikan dingin
牛排|niúpái|bistik
汉堡|hànbǎo|hamburger
川菜|chuāncài|masakan Sichuan
盐水|yánshuǐ|air garam
食盐|shíyán|garam dapur
柠檬汁|níngméngzhī|air perasan lemon
香味|xiāngwèi|aroma sedap
热气|rèqì|uap panas
厨艺|chúyì|keterampilan memasak
挑食|tiāoshí|pilih-pilih makanan
野餐|yěcān|piknik
喝醉|hēzuì|mabuk
抽烟|chōuyān|merokok
吸烟|xīyān|merokok
钱包|qiánbāo|dompet
车票|chēpiào|tiket kereta atau bus
鞋子|xiézi|sepatu
鞋带|xiédài|tali sepatu
扣子|kòuzi|kancing
校服|xiàofú|seragam sekolah
正装|zhèngzhuāng|pakaian resmi
时装|shízhuāng|busana, mode
布料|bùliào|kain
发型|fàxíng|gaya rambut
刀叉|dāochā|pisau dan garpu
盖子|gàizi|tutup (wadah)
篮子|lánzi|keranjang
篮筐|lánkuāng|ring basket, keranjang
绳子|shéngzi|tali
木板|mùbǎn|papan kayu
木棍|mùgùn|tongkat kayu
书桌|shūzhuō|meja belajar, meja tulis
架子|jiàzi|rak
柱子|zhùzi|tiang
蜡烛|làzhú|lilin
打火机|dǎhuǒjī|pemantik, korek api gas
电灯|diàndēng|lampu listrik
灯泡|dēngpào|bola lampu
电线|diànxiàn|kabel listrik
微波炉|wēibōlú|oven microwave
硬盘|yìngpán|hard disk
吉他|jítā|gitar
风筝|fēngzheng|layang-layang
风车|fēngchē|kincir angin
贺卡|hèkǎ|kartu ucapan
春联|chūnlián|sajak berpasangan yang ditempel di pintu saat Imlek
钻石|zuànshí|berlian, intan
硬币|yìngbì|uang logam
代金券|dàijīnquàn|voucer belanja
屋顶|wūdǐng|atap
天花板|tiānhuābǎn|langit-langit
水管|shuǐguǎn|pipa air
管子|guǎnzi|pipa, selang
水池|shuǐchí|kolam, bak air
池子|chízi|kolam, bak
前台|qiántái|resepsionis
会场|huìchǎng|tempat acara, ruang rapat
考场|kǎochǎng|ruang ujian
礼堂|lǐtáng|aula
皇宫|huánggōng|istana kaisar
寺庙|sìmiào|kuil, kelenteng
古墓|gǔmù|makam kuno
雕像|diāoxiàng|patung
实体店|shítǐdiàn|toko fisik
房地产|fángdìchǎn|properti, real estat
红灯|hóngdēng|lampu merah
公交|gōngjiāo|bus kota, angkutan umum
单车|dānchē|sepeda
卡车|kǎchē|truk
车窗|chēchuāng|jendela mobil atau kereta
车道|chēdào|lajur jalan
车流|chēliú|arus kendaraan
堵塞|dǔsè|macet, tersumbat
超载|chāozài|kelebihan muatan
导航|dǎoháng|navigasi, penunjuk arah
小偷|xiǎotōu|pencuri
女孩|nǚhái|anak perempuan, gadis
女孩子|nǚháizi|anak perempuan, gadis
双胞胎|shuāngbāotāi|anak kembar
同龄人|tónglíngrén|teman sebaya
园丁|yuándīng|tukang kebun
来宾|láibīn|tamu undangan
社长|shèzhǎng|ketua klub, direktur penerbit
新生|xīnshēng|siswa baru, mahasiswa baru
宇航员|yǔhángyuán|astronaut
仙人|xiānrén|dewa, makhluk abadi
人选|rénxuǎn|calon yang dipilih
男女|nánnǚ|laki-laki dan perempuan
男女生|nánnǚshēng|siswa laki-laki dan perempuan
家族|jiāzú|keluarga besar, marga
警方|jǐngfāng|pihak kepolisian
甲方|jiǎfāng|pihak pertama (dalam kontrak)
乙方|yǐfāng|pihak kedua (dalam kontrak)
乐队|yuèduì|band, kelompok musik
合唱团|héchàngtuán|paduan suara
专辑|zhuānjí|album musik
生词|shēngcí|kata baru
用语|yòngyǔ|ungkapan, istilah
造句|zàojù|membuat kalimat
批改|pīgǎi|memeriksa dan mengoreksi
听讲|tīngjiǎng|menyimak pelajaran
口试|kǒushì|ujian lisan
识字|shízì|bisa membaca, melek huruf
读物|dúwù|bacaan
丛书|cóngshū|seri buku
审阅|shěnyuè|memeriksa naskah
头版|tóubǎn|halaman depan koran
播出|bōchū|disiarkan
帖子|tiězi|unggahan di forum
废话|fèihuà|omong kosong
玩笑|wánxiào|gurauan
谣言|yáoyán|desas-desus, kabar bohong
大声|dàshēng|dengan suara keras
小声|xiǎoshēng|dengan suara pelan
欢呼|huānhū|bersorak gembira
欢呼声|huānhūshēng|sorak-sorai
手艺|shǒuyì|keahlian tangan
双手|shuāngshǒu|kedua tangan
大拇指|dàmǔzhǐ|ibu jari, jempol
胸口|xiōngkǒu|dada
肠胃|chángwèi|pencernaan, usus dan lambung
心跳|xīntiào|detak jantung
眼神|yǎnshén|sorot mata
视线|shìxiàn|pandangan mata
体质|tǐzhì|daya tahan tubuh, kondisi tubuh
流血|liúxuè|berdarah
扭伤|niǔshāng|terkilir
药片|yàopiàn|tablet obat
病魔|bìngmó|penyakit berat
长大|zhǎngdà|tumbuh besar, menjadi dewasa
抓住|zhuāzhù|menangkap, memegang erat
张开|zhāngkāi|membuka (mulut, tangan)
坐下|zuòxià|duduk
摔倒|shuāidǎo|terjatuh
跌倒|diēdǎo|terjatuh
搅拌|jiǎobàn|mengaduk
追赶|zhuīgǎn|mengejar
发呆|fādāi|melamun
露面|lòumiàn|muncul di depan umum
露天|lùtiān|di tempat terbuka
祭拜|jìbài|bersembahyang untuk leluhur
疼爱|téng'ài|menyayangi
介意|jièyì|keberatan
得罪|dézuì|menyinggung perasaan
让步|ràngbù|mengalah
听从|tīngcóng|menuruti
做人|zuòrén|bersikap, membawa diri
守时|shǒushí|tepat waktu
好心|hǎoxīn|baik hati
好使|hǎoshǐ|berfungsi baik, enak dipakai
开朗|kāilǎng|ceria, periang
优雅|yōuyǎ|anggun
纯洁|chúnjié|murni, polos
光荣|guāngróng|terhormat, membanggakan
邪恶|xié'è|jahat
灵敏|língmǐn|peka, tajam
旺盛|wàngshèng|subur, penuh semangat
辽阔|liáokuò|luas membentang
光滑|guānghuá|halus, licin
粗糙|cūcāo|kasar
锋利|fēnglì|tajam
可观|kěguān|cukup besar
弯弯曲曲|wānwānqūqū|berkelok-kelok
紫色|zǐsè|warna ungu
粉色|fěnsè|warna merah muda
品德|pǐndé|budi pekerti
真理|zhēnlǐ|kebenaran
万事|wànshì|segala hal
国事|guóshì|urusan negara
困境|kùnjìng|keadaan sulit
出路|chūlù|jalan keluar
捷径|jiéjìng|jalan pintas
止境|zhǐjìng|batas akhir
嫌疑|xiányí|kecurigaan
犯罪|fànzuì|melakukan kejahatan
判决|pànjué|putusan pengadilan
任命|rènmìng|mengangkat ke jabatan
评为|píngwéi|dinobatkan sebagai
新婚|xīnhūn|baru menikah
失踪|shīzōng|hilang (orang)
失踪者|shīzōngzhě|orang hilang
前线|qiánxiàn|garis depan
胜仗|shèngzhàng|kemenangan perang
商界|shāngjiè|dunia usaha
预算|yùsuàn|anggaran
付款|fùkuǎn|membayar
转账|zhuǎnzhàng|transfer uang
原价|yuánjià|harga asli
份额|fèn'é|pangsa, bagian
裁员|cáiyuán|mengurangi karyawan, PHK
年会|niánhuì|acara tahunan
展品|zhǎnpǐn|barang pameran
盛产|shèngchǎn|banyak menghasilkan
星级|xīngjí|tingkat bintang
入场|rùchǎng|masuk ke tempat acara
热潮|rècháo|tren besar, demam
复苏|fùsū|pulih kembali
震撼|zhènhàn|mengguncang, sangat mengesankan
延缓|yánhuǎn|memperlambat
迎面|yíngmiàn|dari arah depan
随地|suídì|di sembarang tempat
照常|zhàocháng|seperti biasa
室内|shìnèi|dalam ruangan
供水|gōngshuǐ|memasok air
废水|fèishuǐ|air limbah
出厂|chūchǎng|keluar dari pabrik
停产|tíngchǎn|berhenti berproduksi
床身|chuángshēn|badan mesin
外壳|wàiké|rangka luar, casing
平面|píngmiàn|bidang datar
重物|zhòngwù|benda berat
拉力|lālì|gaya tarik
弹力|tánlì|gaya pegas, kelenturan
垫片|diànpiàn|gasket, ring
铁丝|tiěsī|kawat besi
铁钉|tiědīng|paku besi
老化|lǎohuà|aus karena usia
油位|yóuwèi|tinggi permukaan oli
通电|tōngdiàn|dialiri listrik
导电性|dǎodiànxìng|daya hantar listrik
波形|bōxíng|bentuk gelombang
安培|ānpéi|ampere
兆帕|zhàopà|megapascal
千瓦|qiānwǎ|kilowatt
毫克|háokè|miligram
微升|wēishēng|mikroliter
编号|biānhào|nomor, penomoran
器材|qìcái|peralatan
活性|huóxìng|keaktifan (zat)
转化|zhuǎnhuà|berubah menjadi bentuk lain
液面|yèmiàn|permukaan cairan
粉末|fěnmò|serbuk
酸碱度|suānjiǎndù|derajat keasaman, pH
碘酒|diǎnjiǔ|larutan yodium
氢气|qīngqì|gas hidrogen
刺鼻|cìbí|menyengat (bau)
呼出|hūchū|mengembuskan
纱布|shābù|kain kasa
灯帽|dēngmào|tutup lampu spiritus
冲洗|chōngxǐ|membilas
烘干|hōnggān|mengeringkan dengan panas
`;

/** 北京 → [['Běijīng', 'Beijing, ibu kota Tiongkok']], the same rows as in the dictionary of the sets. */
export const EXTRA = new Map(LIST.trim().split('\n').map((line) => {
  const [h, p, m] = line.split('|');
  return [h, [[p, m]]];
}));
