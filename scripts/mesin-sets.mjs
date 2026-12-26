// Builds the newer Permesinan chapters (web/decks/mesin/mesin-06 … ) and their entries in
// web/decks/index.json, after mesin-01 … mesin-05 (written by hand earlier, left as they are).
//   node scripts/mesin-sets.mjs
// Words, meanings and sentences written for this app. Check the pinyin afterwards with
// scripts/check-pinyin.js. A word with a picture (web/img/mesin/<hanzi>.svg) gets "img".
// Bump REV when a set changes, so installed copies are updated.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const REV = 3;
const DESC = 'Kosakata teknik mesin dan bengkel, dengan kalimat contoh';

// [hanzi, pinyin, meaning, sentence, pinyin of the sentence, translation]
const SETS = [
  ['mesin-06', 'Listrik & kendali', '电', [
    ['电机', 'diànjī', 'motor listrik', '这台电机的功率是五千瓦。', 'Zhè tái diànjī de gōnglǜ shì wǔ qiānwǎ.', 'Daya motor ini 5 kilowatt.'],
    ['变频器', 'biànpínqì', 'inverter (pengatur frekuensi)', '用变频器可以调电机的转速。', 'Yòng biànpínqì kěyǐ tiáo diànjī de zhuànsù.', 'Kecepatan putar motor dapat diatur dengan inverter.'],
    ['继电器', 'jìdiànqì', 'relai', '继电器坏了，机器启动不了。', 'Jìdiànqì huài le, jīqì qǐdòng bu liǎo.', 'Relainya rusak, mesin tidak bisa dinyalakan.'],
    ['接触器', 'jiēchùqì', 'kontaktor', '接触器有响声，要检查一下。', 'Jiēchùqì yǒu xiǎngshēng, yào jiǎnchá yíxià.', 'Kontaktor berbunyi, perlu diperiksa.'],
    ['断路器', 'duànlùqì', 'pemutus sirkuit (MCB)', '电流太大，断路器跳了。', 'Diànliú tài dà, duànlùqì tiào le.', 'Arus terlalu besar, pemutus sirkuitnya turun.'],
    ['开关', 'kāiguān', 'sakelar', '开关在机器的左边。', 'Kāiguān zài jīqì de zuǒbian.', 'Sakelarnya ada di sisi kiri mesin.'],
    ['按钮', 'ànniǔ', 'tombol', '按绿色按钮启动机器。', 'Àn lǜsè ànniǔ qǐdòng jīqì.', 'Tekan tombol hijau untuk menyalakan mesin.'],
    ['急停按钮', 'jítíng ànniǔ', 'tombol berhenti darurat', '有危险就按急停按钮。', 'Yǒu wēixiǎn jiù àn jítíng ànniǔ.', 'Jika ada bahaya, tekan tombol berhenti darurat.'],
    ['传感器', 'chuángǎnqì', 'sensor', '温度传感器坏了，读数不对。', 'Wēndù chuángǎnqì huài le, dúshù bú duì.', 'Sensor suhunya rusak, pembacaannya salah.'],
    ['控制柜', 'kòngzhìguì', 'panel kontrol', '控制柜的门要关好。', 'Kòngzhìguì de mén yào guān hǎo.', 'Pintu panel kontrol harus ditutup rapat.'],
    ['电缆', 'diànlǎn', 'kabel daya', '别把电缆放在路上，会被车压坏。', 'Bié bǎ diànlǎn fàng zài lù shang, huì bèi chē yāhuài.', 'Jangan taruh kabel di jalan, nanti rusak dilindas kendaraan.'],
    ['接地', 'jiēdì', 'pembumian (grounding)', '机器外壳一定要接地。', 'Jīqì wàiké yídìng yào jiēdì.', 'Rangka luar mesin harus dibumikan.'],
    ['保险丝', 'bǎoxiǎnsī', 'sekring', '保险丝烧了，要换一个。', 'Bǎoxiǎnsī shāo le, yào huàn yí ge.', 'Sekringnya putus, harus diganti.'],
    ['指示灯', 'zhǐshìdēng', 'lampu indikator', '红色指示灯亮了，说明有故障。', 'Hóngsè zhǐshìdēng liàng le, shuōmíng yǒu gùzhàng.', 'Lampu indikator merah menyala, artinya ada gangguan.'],
    ['伺服电机', 'sìfú diànjī', 'motor servo', '伺服电机的定位很准。', 'Sìfú diànjī de dìngwèi hěn zhǔn.', 'Pemosisian motor servo sangat presisi.'],
    ['限位开关', 'xiànwèi kāiguān', 'limit switch (sakelar batas)', '限位开关让工作台停在正确的位置。', 'Xiànwèi kāiguān ràng gōngzuòtái tíng zài zhèngquè de wèizhi.', 'Limit switch membuat meja kerja berhenti di posisi yang tepat.'],
    ['电磁阀', 'diàncífá', 'katup solenoid', '电磁阀通电以后就打开。', 'Diàncífá tōngdiàn yǐhòu jiù dǎkāi.', 'Katup solenoid terbuka setelah dialiri listrik.'],
    ['可编程控制器', 'kěbiānchéng kòngzhìqì', 'PLC (pengendali terprogram)', '这条线用可编程控制器控制。', 'Zhè tiáo xiàn yòng kěbiānchéng kòngzhìqì kòngzhì.', 'Lini ini dikendalikan dengan PLC.'],
    ['程序', 'chéngxù', 'program', '换产品以前要改程序。', 'Huàn chǎnpǐn yǐqián yào gǎi chéngxù.', 'Sebelum ganti produk, programnya harus diubah.'],
    ['断电', 'duàndiàn', 'memutus listrik, listrik padam', '维修以前一定要先断电。', 'Wéixiū yǐqián yídìng yào xiān duàndiàn.', 'Sebelum perbaikan, listrik harus diputus terlebih dahulu.'],
    ['短路', 'duǎnlù', 'korsleting', '电线破了，可能会短路。', 'Diànxiàn pò le, kěnéng huì duǎnlù.', 'Kabelnya terkelupas, bisa terjadi korsleting.'],
  ]],
  ['mesin-07', 'Hidrolik & pneumatik', '压', [
    ['液压泵', 'yèyābèng', 'pompa hidrolik', '液压泵的声音不正常。', 'Yèyābèng de shēngyīn bú zhèngcháng.', 'Suara pompa hidrolik tidak normal.'],
    ['液压油', 'yèyāyóu', 'oli hidrolik', '液压油太脏了，要换新的。', 'Yèyāyóu tài zāng le, yào huàn xīn de.', 'Oli hidroliknya terlalu kotor, harus diganti.'],
    ['油缸', 'yóugāng', 'silinder hidrolik', '油缸推动工作台前进。', 'Yóugāng tuīdòng gōngzuòtái qiánjìn.', 'Silinder hidrolik mendorong meja kerja maju.'],
    ['油箱', 'yóuxiāng', 'tangki oli', '检查一下油箱里的油位。', 'Jiǎnchá yíxià yóuxiāng li de yóuwèi.', 'Periksa ketinggian oli di dalam tangki.'],
    ['油管', 'yóuguǎn', 'selang oli', '这根油管漏油了。', 'Zhè gēn yóuguǎn lòu yóu le.', 'Selang oli ini bocor.'],
    ['压力', 'yālì', 'tekanan', '系统的压力太低了。', 'Xìtǒng de yālì tài dī le.', 'Tekanan sistem terlalu rendah.'],
    ['压力表', 'yālìbiǎo', 'pengukur tekanan (manometer)', '压力表显示八兆帕。', 'Yālìbiǎo xiǎnshì bā zhàopà.', 'Manometer menunjukkan 8 megapascal.'],
    ['溢流阀', 'yìliúfá', 'katup pelepas tekanan', '溢流阀可以保护系统不超压。', 'Yìliúfá kěyǐ bǎohù xìtǒng bù chāo yā.', 'Katup pelepas melindungi sistem dari tekanan berlebih.'],
    ['换向阀', 'huànxiàngfá', 'katup pengarah aliran', '换向阀改变油的方向。', 'Huànxiàngfá gǎibiàn yóu de fāngxiàng.', 'Katup pengarah mengubah arah aliran oli.'],
    ['节流阀', 'jiéliúfá', 'katup pengatur aliran (throttle)', '调节流阀可以改变速度。', 'Tiáo jiéliúfá kěyǐ gǎibiàn sùdù.', 'Kecepatan dapat diubah dengan mengatur katup throttle.'],
    ['过滤器', 'guòlǜqì', 'filter, saringan', '过滤器堵了，油流不过去。', 'Guòlǜqì dǔ le, yóu liú bu guòqu.', 'Filternya tersumbat, oli tidak bisa mengalir.'],
    ['空压机', 'kōngyājī', 'kompresor udara', '空压机每天要放一次水。', 'Kōngyājī měi tiān yào fàng yí cì shuǐ.', 'Air di kompresor udara harus dibuang sekali sehari.'],
    ['储气罐', 'chǔqìguàn', 'tangki udara', '储气罐的压力不能超过规定。', 'Chǔqìguàn de yālì bù néng chāoguò guīdìng.', 'Tekanan tangki udara tidak boleh melebihi batas.'],
    ['气管', 'qìguǎn', 'selang udara', '气管的接头漏气了。', 'Qìguǎn de jiētóu lòu qì le.', 'Sambungan selang udaranya bocor.'],
    ['接头', 'jiētóu', 'sambungan, fitting', '把接头拧紧，就不会漏了。', 'Bǎ jiētóu nǐng jǐn, jiù bú huì lòu le.', 'Kencangkan sambungannya, maka tidak akan bocor.'],
    ['漏气', 'lòuqì', 'bocor udara', '听到嘶嘶的声音，可能是漏气。', 'Tīngdào sīsī de shēngyīn, kěnéng shì lòuqì.', 'Kalau terdengar desis, mungkin ada kebocoran udara.'],
    ['流量', 'liúliàng', 'debit, laju aliran', '流量太小，油缸动得很慢。', 'Liúliàng tài xiǎo, yóugāng dòng de hěn màn.', 'Debitnya terlalu kecil, silinder bergerak lambat.'],
    ['气压', 'qìyā', 'tekanan udara', '气压不够，夹具夹不紧。', 'Qìyā bú gòu, jiājù jiā bu jǐn.', 'Tekanan udara kurang, penjepitnya tidak mencengkeram kuat.'],
    ['夹具', 'jiājù', 'jig, penjepit benda kerja', '把工件放进夹具里。', 'Bǎ gōngjiàn fàng jìn jiājù li.', 'Masukkan benda kerja ke dalam jig.'],
    ['排气', 'páiqì', 'membuang udara (bleeding)', '换油以后要给系统排气。', 'Huàn yóu yǐhòu yào gěi xìtǒng páiqì.', 'Setelah ganti oli, udara dalam sistem harus dibuang.'],
  ]],
  ['mesin-08', 'Material', '钢', [
    ['材料', 'cáiliào', 'bahan, material', '这个零件用什么材料做？', 'Zhège língjiàn yòng shénme cáiliào zuò?', 'Komponen ini dibuat dari bahan apa?'],
    ['钢', 'gāng', 'baja', '这根轴是用钢做的。', 'Zhè gēn zhóu shì yòng gāng zuò de.', 'Poros ini terbuat dari baja.'],
    ['不锈钢', 'búxiùgāng', 'baja tahan karat', '不锈钢在水里也不生锈。', 'Búxiùgāng zài shuǐ li yě bù shēngxiù.', 'Baja tahan karat tidak berkarat walaupun di air.'],
    ['碳钢', 'tàngāng', 'baja karbon', '碳钢便宜，但是容易生锈。', 'Tàngāng piányi, dànshì róngyì shēngxiù.', 'Baja karbon murah, tetapi mudah berkarat.'],
    ['铸铁', 'zhùtiě', 'besi cor', '机床的床身是铸铁的。', 'Jīchuáng de chuángshēn shì zhùtiě de.', 'Badan mesin perkakas terbuat dari besi cor.'],
    ['铝合金', 'lǚhéjīn', 'paduan aluminium', '铝合金又轻又结实。', 'Lǚhéjīn yòu qīng yòu jiēshi.', 'Paduan aluminium ringan dan kuat.'],
    ['黄铜', 'huángtóng', 'kuningan', '这个阀门是黄铜做的。', 'Zhège fámén shì huángtóng zuò de.', 'Katup ini terbuat dari kuningan.'],
    ['橡胶', 'xiàngjiāo', 'karet', '橡胶垫可以减少振动。', 'Xiàngjiāo diàn kěyǐ jiǎnshǎo zhèndòng.', 'Bantalan karet dapat mengurangi getaran.'],
    ['硬度', 'yìngdù', 'kekerasan', '淬火以后，钢的硬度提高了。', 'Cuìhuǒ yǐhòu, gāng de yìngdù tígāo le.', 'Setelah dikeraskan, kekerasan baja meningkat.'],
    ['强度', 'qiángdù', 'kekuatan', '这种钢的强度很高。', 'Zhè zhǒng gāng de qiángdù hěn gāo.', 'Kekuatan baja jenis ini sangat tinggi.'],
    ['韧性', 'rènxìng', 'ketangguhan', '韧性好的材料不容易断。', 'Rènxìng hǎo de cáiliào bù róngyì duàn.', 'Bahan yang tangguh tidak mudah patah.'],
    ['回火', 'huíhuǒ', 'temper (penemperan)', '淬火以后一般还要回火。', 'Cuìhuǒ yǐhòu yìbān hái yào huíhuǒ.', 'Setelah dikeraskan, biasanya masih perlu ditemper.'],
    ['退火', 'tuìhuǒ', 'anil (pelunakan)', '退火可以让钢变软。', 'Tuìhuǒ kěyǐ ràng gāng biàn ruǎn.', 'Anil dapat membuat baja menjadi lunak.'],
    ['腐蚀', 'fǔshí', 'korosi', '海水对钢的腐蚀很严重。', 'Hǎishuǐ duì gāng de fǔshí hěn yánzhòng.', 'Korosi air laut terhadap baja sangat parah.'],
    ['镀锌', 'dùxīn', 'galvanis (lapis seng)', '镀锌的螺栓不容易生锈。', 'Dùxīn de luóshuān bù róngyì shēngxiù.', 'Baut galvanis tidak mudah berkarat.'],
    ['涂层', 'túcéng', 'lapisan (coating)', '刀具表面有一层涂层。', 'Dāojù biǎomiàn yǒu yì céng túcéng.', 'Permukaan alat potong memiliki lapisan coating.'],
    ['钢板', 'gāngbǎn', 'pelat baja', '这块钢板有五毫米厚。', 'Zhè kuài gāngbǎn yǒu wǔ háomǐ hòu.', 'Pelat baja ini tebalnya lima milimeter.'],
    ['钢管', 'gāngguǎn', 'pipa baja', '这根钢管长六米。', 'Zhè gēn gāngguǎn cháng liù mǐ.', 'Pipa baja ini panjangnya enam meter.'],
    ['规格', 'guīgé', 'spesifikasi, ukuran standar', '这批螺丝的规格不对。', 'Zhè pī luósī de guīgé bú duì.', 'Spesifikasi sekrup batch ini salah.'],
    ['型号', 'xínghào', 'tipe, model', '请告诉我轴承的型号。', 'Qǐng gàosu wǒ zhóuchéng de xínghào.', 'Tolong beri tahu saya tipe bantalannya.'],
  ]],
  ['mesin-09', 'Gambar teknik & ukuran', '图', [
    ['尺寸', 'chǐcùn', 'ukuran, dimensi', '图纸上的尺寸都是毫米。', 'Túzhǐ shang de chǐcùn dōu shì háomǐ.', 'Semua ukuran pada gambar dalam milimeter.'],
    ['毫米', 'háomǐ', 'milimeter', '孔的直径是十毫米。', 'Kǒng de zhíjìng shì shí háomǐ.', 'Diameter lubangnya sepuluh milimeter.'],
    ['直径', 'zhíjìng', 'diameter', '量一下这根轴的直径。', 'Liáng yíxià zhè gēn zhóu de zhíjìng.', 'Ukur diameter poros ini.'],
    ['半径', 'bànjìng', 'jari-jari', '这个圆的半径是二十毫米。', 'Zhège yuán de bànjìng shì èrshí háomǐ.', 'Jari-jari lingkaran ini 20 milimeter.'],
    ['厚度', 'hòudù', 'ketebalan', '钢板的厚度不一样。', 'Gāngbǎn de hòudù bù yíyàng.', 'Ketebalan pelat bajanya tidak sama.'],
    ['长度', 'chángdù', 'panjang', '这根管子的长度不够。', 'Zhè gēn guǎnzi de chángdù bú gòu.', 'Panjang pipa ini tidak cukup.'],
    ['角度', 'jiǎodù', 'sudut', '把角度调到四十五度。', 'Bǎ jiǎodù tiáo dào sìshíwǔ dù.', 'Atur sudutnya ke 45 derajat.'],
    ['比例', 'bǐlì', 'skala, perbandingan', '这张图的比例是一比二。', 'Zhè zhāng tú de bǐlì shì yī bǐ èr.', 'Skala gambar ini satu banding dua.'],
    ['视图', 'shìtú', 'tampak (proyeksi)', '零件图一般有三个视图。', 'Língjiàntú yìbān yǒu sān ge shìtú.', 'Gambar komponen biasanya memiliki tiga tampak.'],
    ['剖视图', 'pōushìtú', 'gambar potongan', '看剖视图才能看清里面的结构。', 'Kàn pōushìtú cái néng kàn qīng lǐmiàn de jiégòu.', 'Struktur bagian dalam baru terlihat jelas pada gambar potongan.'],
    ['结构', 'jiégòu', 'struktur, konstruksi', '这台机器的结构很简单。', 'Zhè tái jīqì de jiégòu hěn jiǎndān.', 'Konstruksi mesin ini sangat sederhana.'],
    ['孔', 'kǒng', 'lubang', '在钢板上钻四个孔。', 'Zài gāngbǎn shang zuàn sì ge kǒng.', 'Bor empat lubang di pelat baja.'],
    ['螺纹', 'luówén', 'ulir', '螺纹坏了，螺母拧不进去。', 'Luówén huài le, luómǔ nǐng bu jìnqu.', 'Ulirnya rusak, mur tidak bisa masuk.'],
    ['圆角', 'yuánjiǎo', 'sudut bulat (fillet)', '锋利的边要做成圆角。', 'Fēnglì de biān yào zuò chéng yuánjiǎo.', 'Tepi yang tajam harus dibuat membulat.'],
    ['表面粗糙度', 'biǎomiàn cūcāodù', 'kekasaran permukaan', '这个零件对表面粗糙度的要求很高。', 'Zhège língjiàn duì biǎomiàn cūcāodù de yāoqiú hěn gāo.', 'Komponen ini menuntut kekasaran permukaan yang ketat.'],
    ['标注', 'biāozhù', 'mencantumkan (ukuran, keterangan)', '图上没有标注这个尺寸。', 'Tú shang méiyǒu biāozhù zhège chǐcùn.', 'Ukuran ini tidak dicantumkan pada gambar.'],
    ['中心线', 'zhōngxīnxiàn', 'garis sumbu', '先画中心线，再画圆。', 'Xiān huà zhōngxīnxiàn, zài huà yuán.', 'Gambar garis sumbu dulu, lalu gambar lingkaran.'],
    ['偏差', 'piānchā', 'penyimpangan, deviasi', '实际尺寸和图纸有偏差。', 'Shíjì chǐcùn hé túzhǐ yǒu piānchā.', 'Ukuran aktual menyimpang dari gambar.'],
    ['配合', 'pèihé', 'suaian (fit)', '轴和孔的配合太紧了。', 'Zhóu hé kǒng de pèihé tài jǐn le.', 'Suaian poros dan lubang terlalu sesak.'],
    ['画图', 'huàtú', 'menggambar (teknik)', '他用电脑画图。', 'Tā yòng diànnǎo huàtú.', 'Dia menggambar dengan komputer.'],
  ]],
  ['mesin-10', 'Produksi & gudang', '产', [
    ['生产线', 'shēngchǎnxiàn', 'lini produksi', '这条生产线一天能做五百件。', 'Zhè tiáo shēngchǎnxiàn yì tiān néng zuò wǔbǎi jiàn.', 'Lini produksi ini dapat membuat 500 buah per hari.'],
    ['工序', 'gōngxù', 'tahap proses', '这个零件要经过五道工序。', 'Zhège língjiàn yào jīngguò wǔ dào gōngxù.', 'Komponen ini harus melalui lima tahap proses.'],
    ['工件', 'gōngjiàn', 'benda kerja', '把工件夹紧再开机。', 'Bǎ gōngjiàn jiā jǐn zài kāijī.', 'Jepit benda kerja dengan kuat sebelum menyalakan mesin.'],
    ['产量', 'chǎnliàng', 'hasil produksi', '这个月的产量比上个月高。', 'Zhège yuè de chǎnliàng bǐ shàng ge yuè gāo.', 'Hasil produksi bulan ini lebih tinggi daripada bulan lalu.'],
    ['质检', 'zhìjiǎn', 'pemeriksaan mutu (QC)', '每个零件都要经过质检。', 'Měi ge língjiàn dōu yào jīngguò zhìjiǎn.', 'Setiap komponen harus melalui pemeriksaan mutu.'],
    ['合格', 'hégé', 'memenuhi syarat, lolos', '这批产品全部合格。', 'Zhè pī chǎnpǐn quánbù hégé.', 'Seluruh produk batch ini lolos.'],
    ['不合格', 'bù hégé', 'tidak memenuhi syarat', '不合格的零件放在红箱子里。', 'Bù hégé de língjiàn fàng zài hóng xiāngzi li.', 'Komponen yang tidak lolos ditaruh di kotak merah.'],
    ['返工', 'fǎngōng', 'pengerjaan ulang (rework)', '尺寸不对，这些要返工。', 'Chǐcùn bú duì, zhèxiē yào fǎngōng.', 'Ukurannya salah, ini harus dikerjakan ulang.'],
    ['废品', 'fèipǐn', 'produk cacat (scrap)', '今天的废品太多了。', 'Jīntiān de fèipǐn tài duō le.', 'Produk cacat hari ini terlalu banyak.'],
    ['订单', 'dìngdān', 'pesanan (order)', '我们接到了一个大订单。', 'Wǒmen jiēdào le yí ge dà dìngdān.', 'Kami menerima pesanan besar.'],
    ['交货', 'jiāohuò', 'menyerahkan barang (pengiriman)', '下星期五必须交货。', 'Xià xīngqīwǔ bìxū jiāohuò.', 'Barang harus diserahkan Jumat depan.'],
    ['仓库', 'cāngkù', 'gudang', '把成品送到仓库。', 'Bǎ chéngpǐn sòng dào cāngkù.', 'Kirim produk jadi ke gudang.'],
    ['成品', 'chéngpǐn', 'produk jadi', '成品要包装好再出厂。', 'Chéngpǐn yào bāozhuāng hǎo zài chūchǎng.', 'Produk jadi harus dikemas dengan baik sebelum keluar pabrik.'],
    ['原材料', 'yuáncáiliào', 'bahan baku', '原材料不够了，要快点订。', 'Yuáncáiliào bú gòu le, yào kuài diǎn dìng.', 'Bahan baku kurang, harus segera dipesan.'],
    ['叉车', 'chāchē', 'forklift', '用叉车把箱子搬到车上。', 'Yòng chāchē bǎ xiāngzi bān dào chē shang.', 'Pindahkan kotak ke truk dengan forklift.'],
    ['吊车', 'diàochē', 'derek (crane)', '这台机器太重，要用吊车。', 'Zhè tái jīqì tài zhòng, yào yòng diàochē.', 'Mesin ini terlalu berat, harus memakai derek.'],
    ['托盘', 'tuōpán', 'palet', '一个托盘放四十箱。', 'Yí ge tuōpán fàng sìshí xiāng.', 'Satu palet memuat empat puluh kotak.'],
    ['换班', 'huànbān', 'ganti sif', '我们晚上八点换班。', 'Wǒmen wǎnshang bā diǎn huànbān.', 'Kami ganti sif pukul delapan malam.'],
    ['加班', 'jiābān', 'lembur', '订单太多，这个星期要加班。', 'Dìngdān tài duō, zhège xīngqī yào jiābān.', 'Pesanan terlalu banyak, minggu ini harus lembur.'],
    ['班长', 'bānzhǎng', 'kepala regu', '有问题先找班长。', 'Yǒu wèntí xiān zhǎo bānzhǎng.', 'Jika ada masalah, temui kepala regu dulu.'],
  ]],
];

const indexPath = join(root, 'web', 'decks', 'index.json');
const index = JSON.parse(readFileSync(indexPath, 'utf8'));
const ids = new Set(SETS.map(([id]) => id));
const keep = index.decks.filter((e) => !ids.has(e.id));
const added = [];
for (const [id, name, mark, words] of SETS) {
  const title = `Permesinan · ${name}`;
  const cards = words.map(([h, p, m, zh, zhp, tr], k) => {
    const c = { id: String(k + 1), h, p, m, ex: `${zh} ${zhp} — ${tr}` };
    if (existsSync(join(root, 'web', 'img', 'mesin', `${h}.svg`))) c.img = `img/mesin/${h}.svg`;
    return c;
  });
  writeFileSync(join(root, 'web', 'decks', 'mesin', `${id}.json`), `${JSON.stringify({ id, title, desc: DESC, rev: REV, cards }, null, 1)}\n`);
  added.push({ id, file: `mesin/${id}.json`, title, desc: DESC, count: cards.length, rev: REV, auto: false, group: 'Permesinan', mark });
}
// New chapters go right after the last earlier Permesinan chapter.
const last = keep.map((e) => e.group).lastIndexOf('Permesinan');
index.decks = [...keep.slice(0, last + 1), ...added, ...keep.slice(last + 1)];
writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);
console.log(added.map((a) => `${a.id}: ${a.count} kata`).join('\n'));
