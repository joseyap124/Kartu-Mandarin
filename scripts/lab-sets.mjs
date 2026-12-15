// Builds the Laboratorium sets (web/decks/lab/lab-0N.json) and their entries in web/decks/index.json.
//   node scripts/lab-sets.mjs
// Words, meanings and sentences written for this app. Check the pinyin afterwards with
// scripts/check-pinyin.js. A word with a picture (web/img/lab/<hanzi>.svg, from scripts/lab-img.mjs)
// gets "img". Bump REV when a set changes, so installed copies are updated.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const REV = 1;
const DESC = 'Kosakata laboratorium umum dan kimia, dengan kalimat contoh';

// [hanzi, pinyin, meaning, sentence, pinyin of the sentence, translation]
const SETS = [
  ['lab-01', 'Alat gelas & dasar', '杯', [
    ['实验室', 'shíyànshì', 'laboratorium', '我们下午去实验室做实验。', 'Wǒmen xiàwǔ qù shíyànshì zuò shíyàn.', 'Sore ini kami ke laboratorium untuk melakukan percobaan.'],
    ['实验', 'shíyàn', 'percobaan, eksperimen', '这个实验需要两个小时。', 'Zhège shíyàn xūyào liǎng ge xiǎoshí.', 'Percobaan ini memerlukan dua jam.'],
    ['烧杯', 'shāobēi', 'gelas kimia (beaker)', '把水倒进烧杯里。', 'Bǎ shuǐ dào jìn shāobēi li.', 'Tuang air ke dalam gelas kimia.'],
    ['试管', 'shìguǎn', 'tabung reaksi', '试管里的液体变红了。', 'Shìguǎn li de yètǐ biàn hóng le.', 'Cairan di dalam tabung reaksi berubah merah.'],
    ['试管架', 'shìguǎnjià', 'rak tabung reaksi', '用完的试管放回试管架。', 'Yòng wán de shìguǎn fàng huí shìguǎnjià.', 'Tabung reaksi yang sudah dipakai dikembalikan ke rak.'],
    ['试管夹', 'shìguǎnjiā', 'penjepit tabung reaksi', '加热试管的时候要用试管夹。', 'Jiārè shìguǎn de shíhou yào yòng shìguǎnjiā.', 'Saat memanaskan tabung reaksi, pakailah penjepit tabung.'],
    ['量筒', 'liángtǒng', 'gelas ukur', '用量筒量五十毫升水。', 'Yòng liángtǒng liáng wǔshí háoshēng shuǐ.', 'Ukur 50 mililiter air dengan gelas ukur.'],
    ['锥形瓶', 'zhuīxíngpíng', 'labu Erlenmeyer', '滴定的时候，溶液放在锥形瓶里。', 'Dīdìng de shíhou, róngyè fàng zài zhuīxíngpíng li.', 'Saat titrasi, larutannya ditaruh di labu Erlenmeyer.'],
    ['烧瓶', 'shāopíng', 'labu (alas bulat)', '烧瓶放在铁架台上加热。', 'Shāopíng fàng zài tiějiàtái shang jiārè.', 'Labu dipanaskan di atas statif.'],
    ['容量瓶', 'róngliàngpíng', 'labu ukur', '用容量瓶配一百毫升溶液。', 'Yòng róngliàngpíng pèi yìbǎi háoshēng róngyè.', 'Buat 100 mililiter larutan dengan labu ukur.'],
    ['滴管', 'dīguǎn', 'pipet tetes', '用滴管加两滴试剂。', 'Yòng dīguǎn jiā liǎng dī shìjì.', 'Tambahkan dua tetes pereaksi dengan pipet tetes.'],
    ['移液管', 'yíyèguǎn', 'pipet volumetrik', '移液管用之前要先洗干净。', 'Yíyèguǎn yòng zhīqián yào xiān xǐ gānjìng.', 'Pipet volumetrik harus dicuci bersih sebelum dipakai.'],
    ['漏斗', 'lòudǒu', 'corong', '用漏斗把液体倒进瓶子里。', 'Yòng lòudǒu bǎ yètǐ dào jìn píngzi li.', 'Tuang cairan ke dalam botol dengan corong.'],
    ['玻璃棒', 'bōlibàng', 'batang pengaduk kaca', '用玻璃棒慢慢搅拌。', 'Yòng bōlibàng mànmàn jiǎobàn.', 'Aduk perlahan dengan batang kaca.'],
    ['培养皿', 'péiyǎngmǐn', 'cawan petri', '培养皿要盖好盖子。', 'Péiyǎngmǐn yào gài hǎo gàizi.', 'Cawan petri harus ditutup rapat.'],
    ['酒精灯', 'jiǔjīngdēng', 'lampu spiritus', '酒精灯用完要盖上灯帽。', 'Jiǔjīngdēng yòng wán yào gài shang dēngmào.', 'Setelah dipakai, lampu spiritus harus ditutup.'],
    ['铁架台', 'tiějiàtái', 'statif', '把漏斗固定在铁架台上。', 'Bǎ lòudǒu gùdìng zài tiějiàtái shang.', 'Pasang corong pada statif.'],
    ['研钵', 'yánbō', 'lumpang (mortar)', '先在研钵里把固体研碎。', 'Xiān zài yánbō li bǎ gùtǐ yán suì.', 'Haluskan dulu padatannya di dalam lumpang.'],
    ['蒸发皿', 'zhēngfāmǐn', 'cawan penguap', '把溶液倒进蒸发皿里加热。', 'Bǎ róngyè dào jìn zhēngfāmǐn li jiārè.', 'Tuang larutan ke cawan penguap, lalu panaskan.'],
    ['坩埚', 'gānguō', 'krus (cawan lebur)', '坩埚很耐高温。', 'Gānguō hěn nài gāowēn.', 'Krus sangat tahan suhu tinggi.'],
    ['洗瓶', 'xǐpíng', 'botol semprot', '用洗瓶冲一下烧杯。', 'Yòng xǐpíng chōng yíxià shāobēi.', 'Bilas gelas kimia dengan botol semprot.'],
  ]],
  ['lab-02', 'Alat ukur & instrumen', '仪', [
    ['仪器', 'yíqì', 'instrumen, alat', '这台仪器很贵，要小心使用。', 'Zhè tái yíqì hěn guì, yào xiǎoxīn shǐyòng.', 'Instrumen ini mahal, pakailah dengan hati-hati.'],
    ['天平', 'tiānpíng', 'neraca', '用天平称一下这个样品。', 'Yòng tiānpíng chēng yíxià zhège yàngpǐn.', 'Timbang sampel ini dengan neraca.'],
    ['电子天平', 'diànzǐ tiānpíng', 'neraca digital', '电子天平可以称到零点一毫克。', 'Diànzǐ tiānpíng kěyǐ chēng dào líng diǎn yī háokè.', 'Neraca digital bisa menimbang sampai 0,1 miligram.'],
    ['称量', 'chēngliáng', 'menimbang', '称量以前，先把天平归零。', 'Chēngliáng yǐqián, xiān bǎ tiānpíng guī líng.', 'Sebelum menimbang, nolkan dulu neracanya.'],
    ['温度计', 'wēndùjì', 'termometer', '温度计显示八十度。', 'Wēndùjì xiǎnshì bāshí dù.', 'Termometer menunjukkan 80 derajat.'],
    ['显微镜', 'xiǎnwēijìng', 'mikroskop', '在显微镜下可以看到细胞。', 'Zài xiǎnwēijìng xià kěyǐ kàn dào xìbāo.', 'Di bawah mikroskop sel-sel bisa terlihat.'],
    ['放大镜', 'fàngdàjìng', 'kaca pembesar', '用放大镜看看这些晶体。', 'Yòng fàngdàjìng kànkan zhèxiē jīngtǐ.', 'Lihatlah kristal-kristal ini dengan kaca pembesar.'],
    ['离心机', 'líxīnjī', 'sentrifus', '离心机转的时候不能打开盖子。', 'Líxīnjī zhuàn de shíhou bù néng dǎkāi gàizi.', 'Tutup sentrifus tidak boleh dibuka saat berputar.'],
    ['烘箱', 'hōngxiāng', 'oven pengering', '把玻璃仪器放进烘箱里烘干。', 'Bǎ bōli yíqì fàng jìn hōngxiāng li hōnggān.', 'Masukkan alat-alat kaca ke oven untuk dikeringkan.'],
    ['通风橱', 'tōngfēngchú', 'lemari asam (fume hood)', '有气味的实验要在通风橱里做。', 'Yǒu qìwèi de shíyàn yào zài tōngfēngchú li zuò.', 'Percobaan yang berbau harus dilakukan di lemari asam.'],
    ['水浴锅', 'shuǐyùguō', 'penangas air', '把试管放在水浴锅里加热。', 'Bǎ shìguǎn fàng zài shuǐyùguō li jiārè.', 'Panaskan tabung reaksi di penangas air.'],
    ['搅拌器', 'jiǎobànqì', 'pengaduk (alat)', '搅拌器开得太快，溶液溅出来了。', 'Jiǎobànqì kāi de tài kuài, róngyè jiàn chulai le.', 'Pengaduknya terlalu cepat, larutannya memercik keluar.'],
    ['酸度计', 'suāndùjì', 'pH meter', '用酸度计测一下溶液的酸碱度。', 'Yòng suāndùjì cè yíxià róngyè de suānjiǎndù.', 'Ukur pH larutan dengan pH meter.'],
    ['秒表', 'miǎobiǎo', 'stopwatch', '用秒表记反应的时间。', 'Yòng miǎobiǎo jì fǎnyìng de shíjiān.', 'Catat waktu reaksinya dengan stopwatch.'],
    ['刻度', 'kèdù', 'skala, garis ukur', '读刻度的时候，视线要和液面保持水平。', 'Dú kèdù de shíhou, shìxiàn yào hé yèmiàn bǎochí shuǐpíng.', 'Saat membaca skala, mata harus sejajar dengan permukaan cairan.'],
    ['读数', 'dúshù', 'hasil bacaan (alat ukur)', '请把读数写在记录本上。', 'Qǐng bǎ dúshù xiě zài jìlùběn shang.', 'Tolong tulis hasil bacaannya di buku catatan.'],
    ['测量', 'cèliáng', 'mengukur', '我们测量了三次，取平均值。', 'Wǒmen cèliáng le sān cì, qǔ píngjūnzhí.', 'Kami mengukur tiga kali dan mengambil rata-ratanya.'],
    ['校准', 'jiàozhǔn', 'kalibrasi', '这台天平需要重新校准。', 'Zhè tái tiānpíng xūyào chóngxīn jiàozhǔn.', 'Neraca ini perlu dikalibrasi ulang.'],
    ['误差', 'wùchā', 'galat, kesalahan ukur', '这次实验的误差很小。', 'Zhè cì shíyàn de wùchā hěn xiǎo.', 'Galat percobaan kali ini sangat kecil.'],
    ['精确', 'jīngquè', 'akurat, teliti', '这个数据不够精确。', 'Zhège shùjù bú gòu jīngquè.', 'Data ini kurang akurat.'],
  ]],
  ['lab-03', 'Keselamatan', '安', [
    ['实验服', 'shíyànfú', 'jas laboratorium', '进实验室以前要穿好实验服。', 'Jìn shíyànshì yǐqián yào chuān hǎo shíyànfú.', 'Sebelum masuk laboratorium, kenakan jas lab.'],
    ['护目镜', 'hùmùjìng', 'kacamata pelindung', '做实验的时候一定要戴护目镜。', 'Zuò shíyàn de shíhou yídìng yào dài hùmùjìng.', 'Saat melakukan percobaan wajib memakai kacamata pelindung.'],
    ['手套', 'shǒutào', 'sarung tangan', '拿酸的时候要戴手套。', 'Ná suān de shíhou yào dài shǒutào.', 'Pakai sarung tangan saat memegang asam.'],
    ['口罩', 'kǒuzhào', 'masker', '这种粉末很细，请戴口罩。', 'Zhè zhǒng fěnmò hěn xì, qǐng dài kǒuzhào.', 'Bubuk ini sangat halus, tolong pakai masker.'],
    ['灭火器', 'mièhuǒqì', 'alat pemadam api', '灭火器就在门旁边。', 'Mièhuǒqì jiù zài mén pángbiān.', 'Alat pemadam api ada di samping pintu.'],
    ['洗眼器', 'xǐyǎnqì', 'pencuci mata darurat', '试剂进了眼睛，马上用洗眼器冲洗。', 'Shìjì jìn le yǎnjing, mǎshàng yòng xǐyǎnqì chōngxǐ.', 'Jika pereaksi masuk ke mata, segera bilas dengan pencuci mata.'],
    ['急救箱', 'jíjiùxiāng', 'kotak P3K', '急救箱里有纱布和药。', 'Jíjiùxiāng li yǒu shābù hé yào.', 'Di kotak P3K ada kain kasa dan obat.'],
    ['安全', 'ānquán', 'aman; keselamatan', '安全第一，不要在实验室里跑。', 'Ānquán dì-yī, bú yào zài shíyànshì li pǎo.', 'Keselamatan nomor satu, jangan berlari di laboratorium.'],
    ['危险', 'wēixiǎn', 'berbahaya', '这种试剂很危险，不能用手碰。', 'Zhè zhǒng shìjì hěn wēixiǎn, bù néng yòng shǒu pèng.', 'Pereaksi ini sangat berbahaya, jangan disentuh dengan tangan.'],
    ['有毒', 'yǒudú', 'beracun', '瓶子上写着“有毒”。', 'Píngzi shang xiě zhe “yǒudú”.', 'Di botol itu tertulis "beracun".'],
    ['易燃', 'yìrán', 'mudah terbakar', '酒精是易燃的，要远离火。', 'Jiǔjīng shì yìrán de, yào yuǎnlí huǒ.', 'Alkohol mudah terbakar, jauhkan dari api.'],
    ['腐蚀性', 'fǔshíxìng', 'korosif', '浓硫酸有很强的腐蚀性。', 'Nóng liúsuān yǒu hěn qiáng de fǔshíxìng.', 'Asam sulfat pekat sangat korosif.'],
    ['废液', 'fèiyè', 'limbah cair', '废液不能倒进水池里。', 'Fèiyè bù néng dào jìn shuǐchí li.', 'Limbah cair tidak boleh dibuang ke bak cuci.'],
    ['通风', 'tōngfēng', 'ventilasi; berventilasi', '实验室要保持通风。', 'Shíyànshì yào bǎochí tōngfēng.', 'Laboratorium harus selalu berventilasi.'],
    ['泄漏', 'xièlòu', 'bocor, kebocoran', '发现气体泄漏，马上关上阀门。', 'Fāxiàn qìtǐ xièlòu, mǎshàng guān shang fámén.', 'Jika ada kebocoran gas, segera tutup katupnya.'],
    ['标签', 'biāoqiān', 'label', '每个瓶子都要贴上标签。', 'Měi ge píngzi dōu yào tiē shang biāoqiān.', 'Setiap botol harus diberi label.'],
    ['消毒', 'xiāodú', 'disinfeksi, mensterilkan', '用过的工具要先消毒。', 'Yòng guo de gōngjù yào xiān xiāodú.', 'Alat yang sudah dipakai harus didisinfeksi dulu.'],
    ['注意', 'zhùyì', 'memperhatikan, berhati-hati', '加热的时候要注意安全。', 'Jiārè de shíhou yào zhùyì ānquán.', 'Saat memanaskan, perhatikan keselamatan.'],
  ]],
  ['lab-04', 'Kimia: zat & larutan', '液', [
    ['化学', 'huàxué', 'kimia', '我对化学很感兴趣。', 'Wǒ duì huàxué hěn gǎn xìngqù.', 'Saya sangat tertarik pada kimia.'],
    ['物质', 'wùzhì', 'zat, materi', '这种物质在水里不溶解。', 'Zhè zhǒng wùzhì zài shuǐ li bù róngjiě.', 'Zat ini tidak larut dalam air.'],
    ['元素', 'yuánsù', 'unsur', '水由氢和氧两种元素组成。', 'Shuǐ yóu qīng hé yǎng liǎng zhǒng yuánsù zǔchéng.', 'Air tersusun dari dua unsur, hidrogen dan oksigen.'],
    ['原子', 'yuánzǐ', 'atom', '一个水分子有三个原子。', 'Yí ge shuǐ fēnzǐ yǒu sān ge yuánzǐ.', 'Satu molekul air memiliki tiga atom.'],
    ['分子', 'fēnzǐ', 'molekul', '气体分子运动得很快。', 'Qìtǐ fēnzǐ yùndòng de hěn kuài.', 'Molekul gas bergerak sangat cepat.'],
    ['离子', 'lízǐ', 'ion', '盐在水里会变成离子。', 'Yán zài shuǐ li huì biàn chéng lízǐ.', 'Di dalam air, garam terurai menjadi ion.'],
    ['化合物', 'huàhéwù', 'senyawa', '水是一种化合物。', 'Shuǐ shì yì zhǒng huàhéwù.', 'Air adalah sebuah senyawa.'],
    ['混合物', 'hùnhéwù', 'campuran', '空气是一种混合物。', 'Kōngqì shì yì zhǒng hùnhéwù.', 'Udara adalah sebuah campuran.'],
    ['固体', 'gùtǐ', 'padatan, zat padat', '冰是一种固体。', 'Bīng shì yì zhǒng gùtǐ.', 'Es adalah zat padat.'],
    ['液体', 'yètǐ', 'cairan, zat cair', '这种液体没有颜色。', 'Zhè zhǒng yètǐ méiyǒu yánsè.', 'Cairan ini tidak berwarna.'],
    ['气体', 'qìtǐ', 'gas', '反应的时候放出了一种气体。', 'Fǎnyìng de shíhou fàng chu le yì zhǒng qìtǐ.', 'Saat bereaksi, keluar sejenis gas.'],
    ['溶液', 'róngyè', 'larutan', '溶液的颜色变深了。', 'Róngyè de yánsè biàn shēn le.', 'Warna larutannya menjadi lebih pekat.'],
    ['溶剂', 'róngjì', 'pelarut', '水是最常用的溶剂。', 'Shuǐ shì zuì chángyòng de róngjì.', 'Air adalah pelarut yang paling umum.'],
    ['溶质', 'róngzhì', 'zat terlarut', '盐水里的盐是溶质。', 'Yánshuǐ li de yán shì róngzhì.', 'Garam di dalam air garam adalah zat terlarut.'],
    ['浓度', 'nóngdù', 'konsentrasi', '这瓶溶液的浓度太高了。', 'Zhè píng róngyè de nóngdù tài gāo le.', 'Konsentrasi larutan di botol ini terlalu tinggi.'],
    ['酸', 'suān', 'asam', '柠檬汁里有酸。', 'Níngméngzhī li yǒu suān.', 'Air jeruk lemon mengandung asam.'],
    ['碱', 'jiǎn', 'basa', '酸和碱会发生反应。', 'Suān hé jiǎn huì fāshēng fǎnyìng.', 'Asam dan basa akan bereaksi.'],
    ['盐', 'yán', 'garam', '酸和碱反应生成盐和水。', 'Suān hé jiǎn fǎnyìng shēngchéng yán hé shuǐ.', 'Asam dan basa bereaksi menghasilkan garam dan air.'],
    ['晶体', 'jīngtǐ', 'kristal', '溶液冷却以后出现了白色的晶体。', 'Róngyè lěngquè yǐhòu chūxiàn le báisè de jīngtǐ.', 'Setelah larutan didinginkan, muncul kristal putih.'],
    ['质量', 'zhìliàng', 'massa (juga: mutu)', '反应前后物质的总质量不变。', 'Fǎnyìng qián hòu wùzhì de zǒng zhìliàng bú biàn.', 'Massa total zat sebelum dan sesudah reaksi tidak berubah.'],
    ['体积', 'tǐjī', 'volume', '气体的体积随着温度变化。', 'Qìtǐ de tǐjī suízhe wēndù biànhuà.', 'Volume gas berubah mengikuti suhu.'],
  ]],
  ['lab-05', 'Kimia: reaksi & proses', '反', [
    ['化学反应', 'huàxué fǎnyìng', 'reaksi kimia', '铁生锈是一种化学反应。', 'Tiě shēng xiù shì yì zhǒng huàxué fǎnyìng.', 'Besi berkarat adalah sebuah reaksi kimia.'],
    ['反应', 'fǎnyìng', 'reaksi; bereaksi', '这个反应放出很多热。', 'Zhège fǎnyìng fàng chu hěn duō rè.', 'Reaksi ini melepaskan banyak panas.'],
    ['试剂', 'shìjì', 'pereaksi, reagen', '试剂用完了，要再买一瓶。', 'Shìjì yòng wán le, yào zài mǎi yì píng.', 'Pereaksinya habis, perlu beli sebotol lagi.'],
    ['催化剂', 'cuīhuàjì', 'katalis', '加了催化剂，反应快多了。', 'Jiā le cuīhuàjì, fǎnyìng kuài duō le.', 'Setelah ditambah katalis, reaksinya jauh lebih cepat.'],
    ['氧化', 'yǎnghuà', 'oksidasi', '苹果切开以后会慢慢氧化。', 'Píngguǒ qiē kāi yǐhòu huì mànmàn yǎnghuà.', 'Apel yang dipotong lama-lama teroksidasi.'],
    ['还原', 'huányuán', 'reduksi', '氧化和还原总是同时发生。', 'Yǎnghuà hé huányuán zǒngshì tóngshí fāshēng.', 'Oksidasi dan reduksi selalu terjadi bersamaan.'],
    ['中和', 'zhōnghé', 'menetralkan, netralisasi', '用碱来中和多余的酸。', 'Yòng jiǎn lái zhōnghé duōyú de suān.', 'Gunakan basa untuk menetralkan asam yang berlebih.'],
    ['沉淀', 'chéndiàn', 'endapan; mengendap', '试管底部有白色沉淀。', 'Shìguǎn dǐbù yǒu báisè chéndiàn.', 'Ada endapan putih di dasar tabung reaksi.'],
    ['加热', 'jiārè', 'memanaskan', '用小火慢慢加热。', 'Yòng xiǎo huǒ mànmàn jiārè.', 'Panaskan perlahan dengan api kecil.'],
    ['冷却', 'lěngquè', 'mendinginkan; mendingin', '等溶液冷却以后再过滤。', 'Děng róngyè lěngquè yǐhòu zài guòlǜ.', 'Tunggu larutan dingin, baru disaring.'],
    ['溶解', 'róngjiě', 'melarutkan; larut', '糖在热水里溶解得很快。', 'Táng zài rè shuǐ li róngjiě de hěn kuài.', 'Gula larut dengan cepat di air panas.'],
    ['稀释', 'xīshì', 'mengencerkan', '把浓溶液稀释十倍。', 'Bǎ nóng róngyè xīshì shí bèi.', 'Encerkan larutan pekat itu sepuluh kali.'],
    ['过滤', 'guòlǜ', 'menyaring, filtrasi', '用滤纸过滤这个混合物。', 'Yòng lǜzhǐ guòlǜ zhège hùnhéwù.', 'Saring campuran ini dengan kertas saring.'],
    ['蒸发', 'zhēngfā', 'menguap; menguapkan', '水蒸发以后，盐留在了蒸发皿里。', 'Shuǐ zhēngfā yǐhòu, yán liú zài le zhēngfāmǐn li.', 'Setelah airnya menguap, garamnya tertinggal di cawan.'],
    ['蒸馏', 'zhēngliú', 'distilasi, penyulingan', '用蒸馏的方法分离酒精和水。', 'Yòng zhēngliú de fāngfǎ fēnlí jiǔjīng hé shuǐ.', 'Pisahkan alkohol dan air dengan cara distilasi.'],
    ['滴定', 'dīdìng', 'titrasi', '滴定的时候要慢慢加碱。', 'Dīdìng de shíhou yào mànmàn jiā jiǎn.', 'Saat titrasi, tambahkan basa sedikit demi sedikit.'],
    ['指示剂', 'zhǐshìjì', 'indikator', '加几滴指示剂，溶液变成了粉红色。', 'Jiā jǐ dī zhǐshìjì, róngyè biàn chéng le fěnhóngsè.', 'Setelah ditetesi indikator, larutan menjadi merah muda.'],
    ['燃烧', 'ránshāo', 'pembakaran; terbakar', '镁燃烧的时候发出很亮的光。', 'Měi ránshāo de shíhou fāchū hěn liàng de guāng.', 'Magnesium yang terbakar memancarkan cahaya sangat terang.'],
    ['结晶', 'jiéjīng', 'kristalisasi; mengkristal', '溶液慢慢冷却，盐就结晶了。', 'Róngyè mànmàn lěngquè, yán jiù jiéjīng le.', 'Larutan didinginkan perlahan, lalu garamnya mengkristal.'],
    ['观察', 'guānchá', 'mengamati', '仔细观察颜色有什么变化。', 'Zǐxì guānchá yánsè yǒu shénme biànhuà.', 'Amati dengan teliti perubahan warnanya.'],
    ['记录', 'jìlù', 'mencatat; catatan', '把实验结果记录下来。', 'Bǎ shíyàn jiéguǒ jìlù xialai.', 'Catat hasil percobaannya.'],
  ]],
  ['lab-06', 'Kimia: unsur & senyawa umum', '氧', [
    ['氢', 'qīng', 'hidrogen', '氢是最轻的元素。', 'Qīng shì zuì qīng de yuánsù.', 'Hidrogen adalah unsur paling ringan.'],
    ['氧', 'yǎng', 'oksigen (unsur)', '燃烧需要氧。', 'Ránshāo xūyào yǎng.', 'Pembakaran memerlukan oksigen.'],
    ['碳', 'tàn', 'karbon', '钻石是由碳组成的。', 'Zuànshí shì yóu tàn zǔchéng de.', 'Intan tersusun dari karbon.'],
    ['氮', 'dàn', 'nitrogen', '空气里大部分是氮。', 'Kōngqì li dà bùfen shì dàn.', 'Sebagian besar udara adalah nitrogen.'],
    ['钠', 'nà', 'natrium', '钠放进水里会发生剧烈的反应。', 'Nà fàng jìn shuǐ li huì fāshēng jùliè de fǎnyìng.', 'Natrium yang dimasukkan ke air bereaksi dengan hebat.'],
    ['氯', 'lǜ', 'klorin', '游泳池的水里有氯。', 'Yóuyǒngchí de shuǐ li yǒu lǜ.', 'Air kolam renang mengandung klorin.'],
    ['铁', 'tiě', 'besi', '铁在潮湿的空气里容易生锈。', 'Tiě zài cháoshī de kōngqì li róngyì shēng xiù.', 'Besi mudah berkarat di udara lembap.'],
    ['铜', 'tóng', 'tembaga', '铜的导电性很好。', 'Tóng de dǎodiànxìng hěn hǎo.', 'Tembaga sangat baik menghantarkan listrik.'],
    ['氧气', 'yǎngqì', 'gas oksigen', '这个反应产生了氧气。', 'Zhège fǎnyìng chǎnshēng le yǎngqì.', 'Reaksi ini menghasilkan gas oksigen.'],
    ['二氧化碳', 'èryǎnghuàtàn', 'karbon dioksida', '我们呼出的气体里有二氧化碳。', 'Wǒmen hūchū de qìtǐ li yǒu èryǎnghuàtàn.', 'Udara yang kita embuskan mengandung karbon dioksida.'],
    ['氯化钠', 'lǜhuànà', 'natrium klorida', '食盐的主要成分是氯化钠。', 'Shíyán de zhǔyào chéngfèn shì lǜhuànà.', 'Komponen utama garam dapur adalah natrium klorida.'],
    ['盐酸', 'yánsuān', 'asam klorida', '盐酸和铁反应会放出氢气。', 'Yánsuān hé tiě fǎnyìng huì fàng chu qīngqì.', 'Asam klorida bereaksi dengan besi melepaskan gas hidrogen.'],
    ['硫酸', 'liúsuān', 'asam sulfat', '稀释硫酸的时候，要把酸慢慢倒进水里。', 'Xīshì liúsuān de shíhou, yào bǎ suān mànmàn dào jìn shuǐ li.', 'Saat mengencerkan asam sulfat, tuang asamnya perlahan ke dalam air.'],
    ['氢氧化钠', 'qīngyǎnghuànà', 'natrium hidroksida', '氢氧化钠是一种强碱。', 'Qīngyǎnghuànà shì yì zhǒng qiáng jiǎn.', 'Natrium hidroksida adalah basa kuat.'],
    ['氨水', 'ānshuǐ', 'larutan amonia', '氨水的气味很刺鼻。', 'Ānshuǐ de qìwèi hěn cìbí.', 'Bau larutan amonia sangat menyengat.'],
    ['酒精', 'jiǔjīng', 'alkohol (etanol)', '用酒精擦一下桌子。', 'Yòng jiǔjīng cā yíxià zhuōzi.', 'Lap meja dengan alkohol.'],
    ['蒸馏水', 'zhēngliúshuǐ', 'air suling', '配溶液要用蒸馏水。', 'Pèi róngyè yào yòng zhēngliúshuǐ.', 'Untuk membuat larutan, pakailah air suling.'],
    ['石蕊', 'shíruǐ', 'lakmus', '石蕊遇到酸会变红。', 'Shíruǐ yù dào suān huì biàn hóng.', 'Lakmus berubah merah bila terkena asam.'],
    ['酚酞', 'fēntài', 'fenolftalein', '酚酞遇到碱会变成红色。', 'Fēntài yù dào jiǎn huì biàn chéng hóngsè.', 'Fenolftalein berubah merah bila terkena basa.'],
    ['滤纸', 'lǜzhǐ', 'kertas saring', '把滤纸折好，放进漏斗里。', 'Bǎ lǜzhǐ zhé hǎo, fàng jìn lòudǒu li.', 'Lipat kertas saring, lalu masukkan ke corong.'],
  ]],
];

mkdirSync(join(root, 'web', 'decks', 'lab'), { recursive: true });
const indexPath = join(root, 'web', 'decks', 'index.json');
const index = JSON.parse(readFileSync(indexPath, 'utf8'));
const keep = index.decks.filter((e) => !String(e.id).startsWith('lab-'));
const added = [];
for (const [id, name, mark, words] of SETS) {
  const title = `Laboratorium · ${name}`;
  const cards = words.map(([h, p, m, zh, zhp, tr], k) => {
    const c = { id: String(k + 1), h, p, m, ex: `${zh} ${zhp} — ${tr}` };
    if (existsSync(join(root, 'web', 'img', 'lab', `${h}.svg`))) c.img = `img/lab/${h}.svg`;
    return c;
  });
  writeFileSync(join(root, 'web', 'decks', 'lab', `${id}.json`), `${JSON.stringify({ id, title, desc: DESC, rev: REV, cards }, null, 1)}\n`);
  added.push({ id, file: `lab/${id}.json`, title, desc: DESC, count: cards.length, rev: REV, auto: false, group: 'Laboratorium', mark });
}
index.decks = [...keep, ...added];
writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);
console.log(added.map((a) => `${a.id}: ${a.count} kata, ${JSON.parse(readFileSync(join(root, 'web', 'decks', a.file), 'utf8')).cards.filter((c) => c.img).length} gambar`).join('\n'));
