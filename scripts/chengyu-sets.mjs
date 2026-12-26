// Builds the Chengyu sets (web/decks/chengyu/cy-0N.json) and their entries in web/decks/index.json.
//   node scripts/chengyu-sets.mjs
// 100 common four-character idioms, none of them already in the HSK lists. Meanings, literal
// meanings and sentences written for this app. Pinyin as in HSK cards (yìjǔ-liǎngdé, 一 and 不 with
// their tone change); check it afterwards with scripts/check-pinyin.js. Bump REV when a set changes.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const REV = 3;
const DESC = 'Chengyu (ungkapan empat hanzi) dengan arti, makna harfiah, dan kalimat contoh';

// [hanzi, pinyin, meaning (literal meaning), sentence, pinyin of the sentence, translation]
const SETS = [
  ['cy-01', 'Belajar & usaha', '学', [
    ['一举两得', 'yìjǔ-liǎngdé', 'sekali dayung dua pulau terlampaui (harfiah: satu tindakan, dua hasil)', '骑自行车上班既省钱又锻炼身体，真是一举两得。', 'Qí zìxíngchē shàngbān jì shěng qián yòu duànliàn shēntǐ, zhēn shì yìjǔ-liǎngdé.', 'Bersepeda ke kantor menghemat uang sekaligus berolahraga; sekali dayung dua pulau terlampaui.'],
    ['半途而废', 'bàntú-érfèi', 'berhenti di tengah jalan (harfiah: setengah jalan lalu ditinggalkan)', '学汉语不能半途而废。', 'Xué Hànyǔ bù néng bàntú-érfèi.', 'Belajar bahasa Mandarin jangan berhenti di tengah jalan.'],
    ['熟能生巧', 'shúnéng-shēngqiǎo', 'alah bisa karena biasa (harfiah: kebiasaan melahirkan kecakapan)', '写汉字没有捷径，熟能生巧。', 'Xiě Hànzì méiyǒu jiéjìng, shúnéng-shēngqiǎo.', 'Menulis hanzi tidak ada jalan pintas; alah bisa karena biasa.'],
    ['温故知新', 'wēngù-zhīxīn', 'mengulang yang lama untuk memahami yang baru (harfiah: menghangatkan yang lama, mengetahui yang baru)', '考试前要温故知新，把学过的课复习一遍。', 'Kǎoshì qián yào wēngù-zhīxīn, bǎ xuéguo de kè fùxí yí biàn.', 'Sebelum ujian, ulangi pelajaran yang sudah lewat agar paham yang baru.'],
    ['学以致用', 'xuéyǐ-zhìyòng', 'menerapkan apa yang dipelajari (harfiah: belajar untuk dipakai)', '我们应该学以致用，把知识用到工作中。', 'Wǒmen yīnggāi xuéyǐ-zhìyòng, bǎ zhīshi yòng dào gōngzuò zhōng.', 'Kita harus menerapkan ilmu yang dipelajari dalam pekerjaan.'],
    ['废寝忘食', 'fèiqǐn-wàngshí', 'begitu tekun sampai lupa tidur dan makan (harfiah: meninggalkan tidur, melupakan makan)', '为了准备比赛，他每天废寝忘食地练习。', 'Wèile zhǔnbèi bǐsài, tā měitiān fèiqǐn-wàngshí de liànxí.', 'Demi persiapan lomba, setiap hari ia berlatih sampai lupa makan dan tidur.'],
    ['持之以恒', 'chízhī-yǐhéng', 'tekun dan konsisten (harfiah: memegangnya dengan keteguhan)', '锻炼身体贵在持之以恒。', 'Duànliàn shēntǐ guì zài chízhī-yǐhéng.', 'Kunci berolahraga adalah konsisten.'],
    ['精益求精', 'jīngyì-qiújīng', 'terus menyempurnakan yang sudah baik (harfiah: yang halus dibuat lebih halus)', '这位师傅做事精益求精。', 'Zhè wèi shīfu zuò shì jīngyì-qiújīng.', 'Tukang ahli ini selalu menyempurnakan pekerjaannya.'],
    ['循序渐进', 'xúnxù-jiànjìn', 'bertahap, selangkah demi selangkah (harfiah: mengikuti urutan, maju sedikit demi sedikit)', '学外语要循序渐进，不能着急。', 'Xué wàiyǔ yào xúnxù-jiànjìn, bù néng zháojí.', 'Belajar bahasa asing harus bertahap, tidak boleh terburu-buru.'],
    ['全力以赴', 'quánlì-yǐfù', 'mengerahkan segenap tenaga (harfiah: dengan seluruh tenaga menuju ke sana)', '明天的考试，我会全力以赴。', 'Míngtiān de kǎoshì, wǒ huì quánlì-yǐfù.', 'Untuk ujian besok, saya akan berusaha sekuat tenaga.'],
    ['专心致志', 'zhuānxīn-zhìzhì', 'sepenuh perhatian, sangat fokus (harfiah: memusatkan hati, mencurahkan tekad)', '他专心致志地看书，没听见有人叫他。', 'Tā zhuānxīn-zhìzhì de kàn shū, méi tīngjiàn yǒu rén jiào tā.', 'Ia membaca dengan sangat fokus sampai tidak mendengar ada yang memanggilnya.'],
    ['自强不息', 'zìqiáng-bùxī', 'terus berusaha memperbaiki diri tanpa henti (harfiah: menguatkan diri tanpa beristirahat)', '他一直自强不息，终于成功了。', 'Tā yìzhí zìqiáng-bùxī, zhōngyú chénggōng le.', 'Ia terus berjuang tanpa henti dan akhirnya berhasil.'],
    ['不耻下问', 'bùchǐ-xiàwèn', 'tidak malu bertanya kepada siapa pun (harfiah: tidak malu bertanya kepada yang lebih rendah)', '老师也应该不耻下问，向学生学习。', 'Lǎoshī yě yīnggāi bùchǐ-xiàwèn, xiàng xuéshēng xuéxí.', 'Guru pun sebaiknya tidak malu bertanya kepada yang lebih muda dan belajar dari murid.'],
    ['举一反三', 'jǔyī-fǎnsān', 'dari satu contoh memahami banyak hal (harfiah: ditunjukkan satu sudut, tiga sudut lain disimpulkan sendiri)', '学数学要会举一反三。', 'Xué shùxué yào huì jǔyī-fǎnsān.', 'Belajar matematika harus bisa memahami banyak soal dari satu contoh.'],
    ['事半功倍', 'shìbàn-gōngbèi', 'usaha sedikit, hasil berlipat (harfiah: kerja separuh, hasil dua kali)', '方法对了，学习就能事半功倍。', 'Fāngfǎ duì le, xuéxí jiù néng shìbàn-gōngbèi.', 'Dengan cara yang tepat, belajar jadi hemat tenaga tetapi hasilnya berlipat.'],
    ['坚持不懈', 'jiānchí-búxiè', 'gigih tanpa kenal lelah (harfiah: bertahan tanpa mengendur)', '只要坚持不懈，就一定能学好中文。', 'Zhǐyào jiānchí-búxiè, jiù yídìng néng xuéhǎo Zhōngwén.', 'Asal gigih, Anda pasti bisa menguasai bahasa Mandarin.'],
    ['脚踏实地', 'jiǎotà-shídì', 'bekerja sungguh-sungguh dan realistis (harfiah: kaki menginjak tanah yang kokoh)', '做事要脚踏实地，不要只说不做。', 'Zuò shì yào jiǎotà-shídì, búyào zhǐ shuō bú zuò.', 'Bekerjalah dengan sungguh-sungguh, jangan hanya bicara tanpa bertindak.'],
    ['一丝不苟', 'yìsī-bùgǒu', 'sangat teliti, tidak ada yang terlewat (harfiah: sehelai benang pun tidak asal-asalan)', '王老师批改作业一丝不苟。', 'Wáng lǎoshī pīgǎi zuòyè yìsī-bùgǒu.', 'Guru Wang memeriksa PR dengan sangat teliti.'],
    ['勤能补拙', 'qínnéng-bǔzhuō', 'ketekunan menutupi kekurangan bakat (harfiah: rajin dapat menambal kecanggungan)', '我不太聪明，但是我相信勤能补拙。', 'Wǒ bú tài cōngming, dànshì wǒ xiāngxìn qínnéng-bǔzhuō.', 'Saya tidak terlalu pintar, tetapi saya percaya ketekunan bisa menutupi kekurangan.'],
    ['水滴石穿', 'shuǐdī-shíchuān', 'kegigihan kecil lama-lama berhasil (harfiah: tetesan air melubangi batu)', '每天背十个生词，水滴石穿，一年就是三千多个。', 'Měitiān bèi shí ge shēngcí, shuǐdī-shíchuān, yì nián jiù shì sānqiān duō ge.', 'Menghafal sepuluh kata baru setiap hari, sedikit demi sedikit: setahun jadi lebih dari tiga ribu.'],
  ]],
  ['cy-02', 'Sikap & watak', '心', [
    ['实事求是', 'shíshì-qiúshì', 'objektif, berpegang pada fakta (harfiah: dari kenyataan mencari kebenaran)', '写报告要实事求是。', 'Xiě bàogào yào shíshì-qiúshì.', 'Laporan harus ditulis sesuai fakta.'],
    ['小心翼翼', 'xiǎoxīn-yìyì', 'sangat berhati-hati (harfiah: hati kecil, penuh hormat)', '她小心翼翼地把杯子放在桌子上。', 'Tā xiǎoxīn-yìyì de bǎ bēizi fàng zài zhuōzi shang.', 'Ia meletakkan gelas di meja dengan sangat hati-hati.'],
    ['自以为是', 'zìyǐwéishì', 'merasa diri paling benar (harfiah: menganggap diri sendiri benar)', '他太自以为是了，从来不听别人的意见。', 'Tā tài zìyǐwéishì le, cónglái bù tīng biérén de yìjiàn.', 'Ia terlalu merasa benar sendiri, tidak pernah mendengar pendapat orang lain.'],
    ['大公无私', 'dàgōng-wúsī', 'adil tanpa kepentingan pribadi (harfiah: sangat untuk umum, tanpa pamrih)', '法官应该大公无私。', 'Fǎguān yīnggāi dàgōng-wúsī.', 'Hakim harus adil tanpa kepentingan pribadi.'],
    ['心平气和', 'xīnpíng-qìhé', 'tenang dan sabar (harfiah: hati datar, napas teratur)', '我们心平气和地谈一谈吧。', 'Wǒmen xīnpíng-qìhé de tán yi tán ba.', 'Mari kita bicarakan dengan tenang.'],
    ['斤斤计较', 'jīnjīn-jìjiào', 'perhitungan soal hal kecil (harfiah: menghitung setiap jin)', '朋友之间不要斤斤计较。', 'Péngyou zhījiān búyào jīnjīn-jìjiào.', 'Antarteman jangan terlalu perhitungan.'],
    ['见义勇为', 'jiànyì-yǒngwéi', 'berani membela kebenaran (harfiah: melihat yang benar, berani bertindak)', '他见义勇为，帮警察抓住了小偷。', 'Tā jiànyì-yǒngwéi, bāng jǐngchá zhuāzhù le xiǎotōu.', 'Ia berani bertindak dan membantu polisi menangkap pencuri.'],
    ['助人为乐', 'zhùrén-wéilè', 'senang menolong orang (harfiah: menolong orang sebagai kesenangan)', '我的邻居助人为乐，大家都喜欢他。', 'Wǒ de línjū zhùrén-wéilè, dàjiā dōu xǐhuan tā.', 'Tetangga saya senang menolong orang; semua menyukainya.'],
    ['优柔寡断', 'yōuróu-guǎduàn', 'ragu-ragu, tidak tegas (harfiah: lembek dan jarang memutuskan)', '做决定的时候不要优柔寡断。', 'Zuò juédìng de shíhou búyào yōuróu-guǎduàn.', 'Saat mengambil keputusan jangan ragu-ragu.'],
    ['胆小如鼠', 'dǎnxiǎo-rúshǔ', 'sangat penakut (harfiah: nyalinya sekecil tikus)', '他胆小如鼠，晚上不敢一个人出门。', 'Tā dǎnxiǎo-rúshǔ, wǎnshang bù gǎn yí ge rén chūmén.', 'Ia penakut sekali; malam hari tidak berani keluar sendirian.'],
    ['一心一意', 'yìxīn-yíyì', 'sepenuh hati (harfiah: satu hati, satu niat)', '他一心一意地照顾生病的妈妈。', 'Tā yìxīn-yíyì de zhàogù shēngbìng de māma.', 'Ia merawat ibunya yang sakit dengan sepenuh hati.'],
    ['心直口快', 'xīnzhí-kǒukuài', 'blak-blakan, terus terang (harfiah: hati lurus, mulut cepat)', '她心直口快，有时候会得罪人。', 'Tā xīnzhí-kǒukuài, yǒu shíhou huì dézuì rén.', 'Ia blak-blakan, kadang menyinggung orang.'],
    ['骄傲自满', 'jiāo’ào-zìmǎn', 'sombong dan cepat puas diri (harfiah: angkuh dan puas pada diri sendiri)', '取得了好成绩也不能骄傲自满。', 'Qǔdé le hǎo chéngjì yě bù néng jiāo’ào-zìmǎn.', 'Meski meraih nilai bagus, jangan sombong dan cepat puas.'],
    ['谦虚谨慎', 'qiānxū-jǐnshèn', 'rendah hati dan berhati-hati', '他虽然很有名，但是一直谦虚谨慎。', 'Tā suīrán hěn yǒumíng, dànshì yìzhí qiānxū-jǐnshèn.', 'Meski terkenal, ia selalu rendah hati dan berhati-hati.'],
    ['光明磊落', 'guāngmíng-lěiluò', 'jujur dan terbuka (harfiah: terang dan lapang)', '做人要光明磊落。', 'Zuòrén yào guāngmíng-lěiluò.', 'Jadilah orang yang jujur dan terbuka.'],
    ['喜新厌旧', 'xǐxīn-yànjiù', 'suka yang baru, bosan dengan yang lama', '他喜新厌旧，手机才用了半年就想换。', 'Tā xǐxīn-yànjiù, shǒujī cái yòng le bàn nián jiù xiǎng huàn.', 'Ia mudah bosan; ponselnya baru dipakai setengah tahun sudah ingin diganti.'],
    ['粗心大意', 'cūxīn-dàyì', 'ceroboh, tidak teliti (harfiah: hati kasar, niat besar)', '考试的时候千万不要粗心大意。', 'Kǎoshì de shíhou qiānwàn búyào cūxīn-dàyì.', 'Saat ujian jangan sampai ceroboh.'],
    ['目中无人', 'mùzhōng-wúrén', 'congkak, memandang rendah semua orang (harfiah: di matanya tidak ada orang)', '他目中无人，同事都不喜欢他。', 'Tā mùzhōng-wúrén, tóngshì dōu bù xǐhuan tā.', 'Ia congkak; rekan kerjanya tidak menyukainya.'],
    ['宽宏大量', 'kuānhóng-dàliàng', 'berjiwa besar, pemaaf (harfiah: lapang dan berdaya tampung besar)', '他宽宏大量，原谅了我的错误。', 'Tā kuānhóng-dàliàng, yuánliàng le wǒ de cuòwù.', 'Ia berjiwa besar dan memaafkan kesalahan saya.'],
    ['言而有信', 'yán’ér-yǒuxìn', 'menepati janji (harfiah: berkata dan dapat dipercaya)', '做生意要言而有信。', 'Zuò shēngyi yào yán’ér-yǒuxìn.', 'Dalam berbisnis kita harus menepati janji.'],
  ]],
  ['cy-03', 'Salam & pergaulan', '礼', [
    ['万事如意', 'wànshì-rúyì', 'semoga semua urusan lancar sesuai harapan (ucapan; harfiah: sepuluh ribu hal sesuai keinginan)', '祝您新年快乐，万事如意！', 'Zhù nín xīnnián kuàilè, wànshì-rúyì!', 'Selamat tahun baru, semoga semua urusan Anda lancar!'],
    ['恭喜发财', 'gōngxǐ-fācái', 'selamat dan semoga makmur (ucapan Imlek, “Gong Xi Fa Cai”)', '过春节的时候，人们见面常说恭喜发财。', 'Guò Chūnjié de shíhou, rénmen jiànmiàn cháng shuō gōngxǐ-fācái.', 'Saat Imlek, orang-orang biasa mengucapkan “Gong Xi Fa Cai” ketika bertemu.'],
    ['心想事成', 'xīnxiǎng-shìchéng', 'semoga semua keinginan terwujud (ucapan; harfiah: yang dipikirkan hati menjadi kenyataan)', '祝你生日快乐，心想事成！', 'Zhù nǐ shēngrì kuàilè, xīnxiǎng-shìchéng!', 'Selamat ulang tahun, semoga semua keinginanmu terwujud!'],
    ['一路平安', 'yílù-píng’ān', 'selamat jalan (harfiah: sepanjang jalan selamat)', '祝你一路平安，到了给我打电话。', 'Zhù nǐ yílù-píng’ān, dào le gěi wǒ dǎ diànhuà.', 'Selamat jalan, telepon saya setelah sampai.'],
    ['宾至如归', 'bīnzhì-rúguī', 'tamu merasa seperti di rumah sendiri (harfiah: tamu datang seperti pulang)', '这家酒店的服务让人宾至如归。', 'Zhè jiā jiǔdiàn de fúwù ràng rén bīnzhì-rúguī.', 'Layanan hotel ini membuat tamu merasa seperti di rumah sendiri.'],
    ['礼尚往来', 'lǐshàng-wǎnglái', 'kebaikan dibalas kebaikan (harfiah: sopan santun menghargai timbal balik)', '他送了我礼物，礼尚往来，我也回送他一本书。', 'Tā sòng le wǒ lǐwù, lǐshàng-wǎnglái, wǒ yě huísòng tā yì běn shū.', 'Ia memberi saya hadiah; sebagai balasan, saya juga memberinya sebuah buku.'],
    ['久仰大名', 'jiǔyǎng-dàmíng', 'sudah lama mendengar nama Anda (salam sopan saat berkenalan)', '王先生，久仰大名，今天终于见到您了。', 'Wáng xiānsheng, jiǔyǎng-dàmíng, jīntiān zhōngyú jiàndào nín le.', 'Pak Wang, sudah lama saya mendengar nama Anda; hari ini akhirnya kita bertemu.'],
    ['一见如故', 'yíjiàn-rúgù', 'langsung akrab pada pertemuan pertama (harfiah: sekali bertemu seperti kenalan lama)', '我们一见如故，聊了整整一个晚上。', 'Wǒmen yíjiàn-rúgù, liáo le zhěngzhěng yí ge wǎnshang.', 'Kami langsung akrab dan mengobrol semalam suntuk.'],
    ['同甘共苦', 'tónggān-gòngkǔ', 'senasib sepenanggungan (harfiah: bersama merasakan manis dan pahit)', '他们夫妻同甘共苦，一起走过了二十年。', 'Tāmen fūqī tónggān-gòngkǔ, yìqǐ zǒuguòle èrshí nián.', 'Pasangan suami istri itu telah melalui dua puluh tahun bersama dalam suka dan duka.'],
    ['情同手足', 'qíngtóng-shǒuzú', 'akrab seperti saudara kandung (harfiah: perasaannya seperti tangan dan kaki)', '我和他从小一起长大，情同手足。', 'Wǒ hé tā cóngxiǎo yìqǐ zhǎngdà, qíngtóng-shǒuzú.', 'Saya dan dia tumbuh bersama sejak kecil, akrab seperti saudara.'],
    ['患难之交', 'huànnàn-zhījiāo', 'sahabat di masa susah', '我们是患难之交，他帮过我很多次。', 'Wǒmen shì huànnàn-zhījiāo, tā bāngguo wǒ hěn duō cì.', 'Kami bersahabat sejak masa susah; ia sudah sering membantu saya.'],
    ['相敬如宾', 'xiāngjìng-rúbīn', '(suami istri) saling menghormati (harfiah: saling menghormati seperti kepada tamu)', '爷爷奶奶结婚五十年，一直相敬如宾。', 'Yéye nǎinai jiéhūn wǔshí nián, yìzhí xiāngjìng-rúbīn.', 'Kakek dan nenek sudah lima puluh tahun menikah dan selalu saling menghormati.'],
    ['百年好合', 'bǎinián-hǎohé', 'semoga langgeng sampai tua (ucapan pernikahan; harfiah: seratus tahun rukun)', '祝你们新婚快乐，百年好合！', 'Zhù nǐmen xīnhūn kuàilè, bǎinián-hǎohé!', 'Selamat menempuh hidup baru, semoga langgeng sampai tua!'],
    ['后会有期', 'hòuhuì-yǒuqī', 'sampai jumpa lagi lain waktu (harfiah: pertemuan berikutnya ada waktunya)', '今天就聊到这儿吧，后会有期！', 'Jīntiān jiù liáo dào zhèr ba, hòuhuì-yǒuqī!', 'Cukup sampai di sini hari ini; sampai jumpa lagi!'],
    ['不辞而别', 'bùcí-érbié', 'pergi tanpa pamit', '他昨天不辞而别，大家都很担心。', 'Tā zuótiān bùcí-érbié, dàjiā dōu hěn dānxīn.', 'Kemarin ia pergi tanpa pamit; semua orang khawatir.'],
    ['有说有笑', 'yǒushuō-yǒuxiào', 'mengobrol sambil tertawa riang', '同学们有说有笑地走进教室。', 'Tóngxuémen yǒushuō-yǒuxiào de zǒujìn jiàoshì.', 'Para murid masuk kelas sambil mengobrol dan tertawa.'],
    ['七嘴八舌', 'qīzuǐ-bāshé', 'semua orang bicara bersamaan (harfiah: tujuh mulut delapan lidah)', '大家七嘴八舌地讨论周末去哪儿玩儿。', 'Dàjiā qīzuǐ-bāshé de tǎolùn zhōumò qù nǎr wánr.', 'Semua orang ramai bicara bersamaan membahas mau ke mana akhir pekan.'],
    ['热情好客', 'rèqíng-hàokè', 'ramah dan suka menjamu tamu', '这里的人热情好客。', 'Zhèlǐ de rén rèqíng-hàokè.', 'Orang-orang di sini ramah dan suka menjamu tamu.'],
    ['推心置腹', 'tuīxīn-zhìfù', 'berbicara dari hati ke hati (harfiah: menyodorkan hati, menaruh perut)', '我们推心置腹地谈了很久。', 'Wǒmen tuīxīn-zhìfù de tán le hěn jiǔ.', 'Kami lama berbicara dari hati ke hati.'],
    ['宾客盈门', 'bīnkè-yíngmén', 'tamu berdatangan memenuhi rumah', '过年的时候，他家宾客盈门。', 'Guònián de shíhou, tā jiā bīnkè-yíngmén.', 'Saat tahun baru, rumahnya penuh tamu.'],
  ]],
  ['cy-04', 'Keadaan & peristiwa', '事', [
    ['乱七八糟', 'luànqībāzāo', 'berantakan, kacau balau', '他的房间乱七八糟的。', 'Tā de fángjiān luànqībāzāo de.', 'Kamarnya berantakan sekali.'],
    ['莫名其妙', 'mòmíng-qímiào', 'aneh, tanpa alasan yang jelas (harfiah: tak ada yang bisa menjelaskan keanehannya)', '他莫名其妙地生气了。', 'Tā mòmíng-qímiào de shēngqì le.', 'Ia marah tanpa alasan yang jelas.'],
    ['津津有味', 'jīnjīn-yǒuwèi', 'dengan lahap; dengan penuh minat (harfiah: berliur dan ada rasanya)', '孩子们津津有味地听爷爷讲故事。', 'Háizimen jīnjīn-yǒuwèi de tīng yéye jiǎng gùshi.', 'Anak-anak asyik mendengarkan kakek bercerita.'],
    ['迫不及待', 'pòbùjídài', 'tidak sabar lagi (harfiah: terdesak sampai tak bisa menunggu)', '他迫不及待地打开了礼物。', 'Tā pòbùjídài de dǎkāi le lǐwù.', 'Ia tidak sabar membuka hadiahnya.'],
    ['不知不觉', 'bùzhī-bùjué', 'tanpa terasa (harfiah: tanpa tahu, tanpa sadar)', '不知不觉，我在中国已经住了三年。', 'Bùzhī-bùjué, wǒ zài Zhōngguó yǐjīng zhù le sān nián.', 'Tanpa terasa, saya sudah tiga tahun tinggal di Tiongkok.'],
    ['千方百计', 'qiānfāng-bǎijì', 'dengan segala cara (harfiah: seribu cara, seratus siasat)', '他千方百计地帮助我们。', 'Tā qiānfāng-bǎijì de bāngzhù wǒmen.', 'Dia berusaha dengan segala cara untuk membantu kami.'],
    ['层出不穷', 'céngchū-bùqióng', 'terus bermunculan (harfiah: muncul lapis demi lapis tanpa habis)', '新的手机应用层出不穷。', 'Xīn de shǒujī yìngyòng céngchū-bùqióng.', 'Aplikasi ponsel baru terus bermunculan.'],
    ['日新月异', 'rìxīn-yuèyì', 'berubah pesat (harfiah: baru setiap hari, berbeda setiap bulan)', '这座城市的变化日新月异。', 'Zhè zuò chéngshì de biànhuà rìxīn-yuèyì.', 'Kota ini berubah pesat dari hari ke hari.'],
    ['一干二净', 'yìgān-èrjìng', 'bersih tuntas; habis sama sekali', '他把作业忘得一干二净。', 'Tā bǎ zuòyè wàng de yìgān-èrjìng.', 'Ia benar-benar lupa sama sekali soal PR-nya.'],
    ['手忙脚乱', 'shǒumáng-jiǎoluàn', 'kalang kabut (harfiah: tangan sibuk, kaki kacau)', '客人突然来了，妈妈一时手忙脚乱。', 'Kèrén tūrán lái le, māma yìshí shǒumáng-jiǎoluàn.', 'Tamu tiba-tiba datang, ibu pun sempat kalang kabut.'],
    ['恍然大悟', 'huǎngrán-dàwù', 'tiba-tiba tersadar dan paham', '听了老师的解释，我恍然大悟。', 'Tīng le lǎoshī de jiěshì, wǒ huǎngrán-dàwù.', 'Setelah mendengar penjelasan guru, saya tiba-tiba paham.'],
    ['出人意料', 'chūrén-yìliào', 'di luar dugaan (harfiah: keluar dari perkiraan orang)', '比赛的结果出人意料。', 'Bǐsài de jiéguǒ chūrén-yìliào.', 'Hasil pertandingannya di luar dugaan.'],
    ['不可思议', 'bùkě-sīyì', 'sulit dipercaya, luar biasa (harfiah: tak dapat dipikirkan)', '他一个人搬动了这么重的箱子，真是不可思议。', 'Tā yí ge rén bāndòng le zhème zhòng de xiāngzi, zhēn shì bùkě-sīyì.', 'Ia sendirian memindahkan peti seberat ini; sungguh sulit dipercaya.'],
    ['理所当然', 'lǐsuǒ-dāngrán', 'sudah sewajarnya (harfiah: menurut nalar memang harus begitu)', '父母照顾孩子是理所当然的事。', 'Fùmǔ zhàogù háizi shì lǐsuǒ-dāngrán de shì.', 'Orang tua merawat anak adalah hal yang sewajarnya.'],
    ['络绎不绝', 'luòyì-bùjué', 'tak putus-putus (orang, kendaraan)', '来参观的游客络绎不绝。', 'Lái cānguān de yóukè luòyì-bùjué.', 'Wisatawan yang datang berkunjung tak putus-putus.'],
    ['一清二楚', 'yìqīng-èrchǔ', 'sangat jelas', '这件事我记得一清二楚。', 'Zhè jiàn shì wǒ jì de yìqīng-èrchǔ.', 'Saya ingat kejadian ini dengan sangat jelas.'],
    ['雪上加霜', 'xuěshàng-jiāshuāng', 'sudah jatuh tertimpa tangga (harfiah: embun beku di atas salju)', '他丢了工作，又生了病，真是雪上加霜。', 'Tā diū le gōngzuò, yòu shēng le bìng, zhēn shì xuěshàng-jiāshuāng.', 'Ia kehilangan pekerjaan lalu jatuh sakit; sudah jatuh tertimpa tangga.'],
    ['锦上添花', 'jǐnshàng-tiānhuā', 'menambah keindahan pada yang sudah indah (harfiah: menambahkan bunga pada brokat)', '动听的音乐为这部电影锦上添花。', 'Dòngtīng de yīnyuè wèi zhè bù diànyǐng jǐnshàng-tiānhuā.', 'Musik yang indah membuat film ini semakin sempurna.'],
    ['一举一动', 'yìjǔ-yídòng', 'setiap gerak-gerik', '他的一举一动都被记者拍下来了。', 'Tā de yìjǔ-yídòng dōu bèi jìzhě pāi xialai le.', 'Setiap gerak-geriknya dipotret wartawan.'],
    ['半信半疑', 'bànxìn-bànyí', 'setengah percaya setengah ragu', '听了他的话，我半信半疑。', 'Tīng le tā de huà, wǒ bànxìn-bànyí.', 'Mendengar perkataannya, saya setengah percaya setengah ragu.'],
  ]],
  ['cy-05', 'Kisah klasik', '古', [
    ['守株待兔', 'shǒuzhū-dàitù', 'menunggu keberuntungan tanpa berusaha (harfiah: menjaga tunggul pohon menunggu kelinci)', '找工作不能守株待兔，要主动去申请。', 'Zhǎo gōngzuò bù néng shǒuzhū-dàitù, yào zhǔdòng qù shēnqǐng.', 'Mencari kerja tidak bisa hanya menunggu keberuntungan; harus aktif melamar.'],
    ['画蛇添足', 'huàshé-tiānzú', 'berbuat berlebihan sehingga justru merusak (harfiah: menggambar ular lalu menambahkan kaki)', '这篇文章已经很好了，再加这一段就是画蛇添足。', 'Zhè piān wénzhāng yǐjīng hěn hǎo le, zài jiā zhè yí duàn jiù shì huàshé-tiānzú.', 'Artikel ini sudah bagus; menambahkan paragraf ini justru berlebihan.'],
    ['亡羊补牢', 'wángyáng-bǔláo', 'memperbaiki setelah rugi, belum terlambat (harfiah: domba hilang, kandang diperbaiki)', '这次考得不好，亡羊补牢，现在开始努力还来得及。', 'Zhè cì kǎo de bù hǎo, wángyáng-bǔláo, xiànzài kāishǐ nǔlì hái láidejí.', 'Ujian kali ini kurang baik, tetapi belum terlambat; mulai berusaha sekarang masih sempat.'],
    ['对牛弹琴', 'duìniú-tánqín', 'bicara kepada orang yang tidak mengerti (harfiah: memainkan kecapi untuk sapi)', '跟他讲音乐理论，简直是对牛弹琴。', 'Gēn tā jiǎng yīnyuè lǐlùn, jiǎnzhí shì duìniú-tánqín.', 'Menjelaskan teori musik kepadanya sama saja dengan bicara kepada tembok.'],
    ['井底之蛙', 'jǐngdǐ-zhīwā', 'katak dalam tempurung (harfiah: katak di dasar sumur)', '多出去看看世界，不要做井底之蛙。', 'Duō chūqu kànkan shìjiè, búyào zuò jǐngdǐ-zhīwā.', 'Seringlah melihat dunia luar, jangan jadi katak dalam tempurung.'],
    ['掩耳盗铃', 'yǎn’ěr-dàolíng', 'menipu diri sendiri (harfiah: menutup telinga sambil mencuri lonceng)', '不复习就去考试，还说自己没问题，这是掩耳盗铃。', 'Bú fùxí jiù qù kǎoshì, hái shuō zìjǐ méi wèntí, zhè shì yǎn’ěr-dàolíng.', 'Ikut ujian tanpa belajar lalu bilang tidak ada masalah, itu menipu diri sendiri.'],
    ['刻舟求剑', 'kèzhōu-qiújiàn', 'berpikir kaku, tidak menyesuaikan dengan keadaan (harfiah: menandai perahu untuk mencari pedang yang jatuh)', '情况已经变了，还用老办法就是刻舟求剑。', 'Qíngkuàng yǐjīng biàn le, hái yòng lǎo bànfǎ jiù shì kèzhōu-qiújiàn.', 'Keadaan sudah berubah; memakai cara lama sama saja dengan berpikir kaku.'],
    ['拔苗助长', 'bámiáo-zhùzhǎng', 'terlalu memaksa sehingga merusak (harfiah: menarik bibit agar cepat tumbuh)', '让五岁的孩子每天学八个小时，这是拔苗助长。', 'Ràng wǔ suì de háizi měitiān xué bā ge xiǎoshí, zhè shì bámiáo-zhùzhǎng.', 'Menyuruh anak lima tahun belajar delapan jam sehari itu memaksa yang justru merusak.'],
    ['狐假虎威', 'hújiǎ-hǔwēi', 'berlagak berkuasa dengan meminjam pengaruh orang lain (harfiah: rubah meminjam wibawa harimau)', '他仗着老板是他叔叔，在公司里狐假虎威。', 'Tā zhàngzhe lǎobǎn shì tā shūshu, zài gōngsī li hújiǎ-hǔwēi.', 'Karena bosnya adalah pamannya, ia berlagak berkuasa di kantor.'],
    ['杞人忧天', 'qǐrén-yōutiān', 'khawatir tanpa alasan (harfiah: orang negeri Qi takut langit runtuh)', '别杞人忧天了，事情没那么严重。', 'Bié qǐrén-yōutiān le, shìqing méi nàme yánzhòng.', 'Jangan khawatir berlebihan; masalahnya tidak seserius itu.'],
    ['塞翁失马', 'sàiwēng-shīmǎ', 'musibah bisa membawa berkah (harfiah: kakek di perbatasan kehilangan kuda)', '丢了那份工作以后，他找到了更好的，真是塞翁失马。', 'Diū le nà fèn gōngzuò yǐhòu, tā zhǎodào le gèng hǎo de, zhēn shì sàiwēng-shīmǎ.', 'Setelah kehilangan pekerjaan itu, ia mendapat yang lebih baik; musibah ternyata membawa berkah.'],
    ['自相矛盾', 'zìxiāng-máodùn', 'bertentangan dengan diri sendiri (harfiah: tombak dan perisainya sendiri saling bertentangan)', '你刚才说的话和现在说的自相矛盾。', 'Nǐ gāngcái shuō de huà hé xiànzài shuō de zìxiāng-máodùn.', 'Perkataanmu tadi bertentangan dengan yang kamu katakan sekarang.'],
    ['滥竽充数', 'lànyú-chōngshù', 'orang yang tidak cakap ikut-ikutan mengisi jumlah (harfiah: meniup seruling yu asal-asalan agar jumlahnya cukup)', '我唱歌唱得不好，在合唱团里只是滥竽充数。', 'Wǒ chàng gē chàng de bù hǎo, zài héchàngtuán li zhǐshì lànyú-chōngshù.', 'Nyanyian saya tidak bagus; di paduan suara saya hanya ikut mengisi jumlah.'],
    ['画龙点睛', 'huàlóng-diǎnjīng', 'sentuhan akhir yang menghidupkan (harfiah: melukis naga lalu menambahkan matanya)', '最后一句话是整篇文章的画龙点睛之笔。', 'Zuìhòu yí jù huà shì zhěng piān wénzhāng de huàlóng-diǎnjīng zhī bǐ.', 'Kalimat terakhir adalah sentuhan yang menghidupkan seluruh artikel.'],
    ['卧薪尝胆', 'wòxīn-chángdǎn', 'menahan derita demi bangkit kembali (harfiah: tidur di atas kayu bakar dan mencicipi empedu)', '输了比赛以后，他卧薪尝胆，第二年终于拿了冠军。', 'Shū le bǐsài yǐhòu, tā wòxīn-chángdǎn, dì èr nián zhōngyú ná le guànjūn.', 'Setelah kalah, ia berlatih keras menahan derita, dan tahun berikutnya akhirnya juara.'],
    ['破釜沉舟', 'pòfǔ-chénzhōu', 'bertekad bulat tanpa jalan mundur (harfiah: memecahkan periuk, menenggelamkan perahu)', '他破釜沉舟，辞职去创业了。', 'Tā pòfǔ-chénzhōu, cízhí qù chuàngyè le.', 'Dengan tekad bulat, ia berhenti kerja untuk merintis usaha.'],
    ['纸上谈兵', 'zhǐshàng-tánbīng', 'hanya teori tanpa praktik (harfiah: membahas perang di atas kertas)', '只看书不练习，就是纸上谈兵。', 'Zhǐ kàn shū bú liànxí, jiù shì zhǐshàng-tánbīng.', 'Hanya membaca tanpa berlatih adalah teori belaka.'],
    ['胸有成竹', 'xiōngyǒu-chéngzhú', 'sudah punya rencana matang, yakin (harfiah: di dada sudah ada gambar bambu yang jadi)', '他准备得很好，对考试胸有成竹。', 'Tā zhǔnbèi de hěn hǎo, duì kǎoshì xiōngyǒu-chéngzhú.', 'Persiapannya matang; ia yakin menghadapi ujian.'],
    ['三人成虎', 'sānrén-chénghǔ', 'kabar bohong yang diulang banyak orang jadi dipercaya (harfiah: tiga orang bilang ada harimau, jadilah harimau)', '网上的谣言传多了，三人成虎，很多人就信了。', 'Wǎngshàng de yáoyán chuán duō le, sānrén-chénghǔ, hěn duō rén jiù xìn le.', 'Hoaks di internet kalau sering disebar, lama-lama banyak orang percaya.'],
    ['叶公好龙', 'Yègōng-hàolóng', 'mengaku suka sesuatu tetapi takut saat menghadapinya (harfiah: Tuan Ye suka naga)', '他说喜欢狗，可是看见狗就跑，真是叶公好龙。', 'Tā shuō xǐhuan gǒu, kěshì kànjiàn gǒu jiù pǎo, zhēn shì Yègōng-hàolóng.', 'Katanya suka anjing, tetapi lari saat melihat anjing; suka di mulut saja.'],
  ]],
];

mkdirSync(join(root, 'web', 'decks', 'chengyu'), { recursive: true });
const indexPath = join(root, 'web', 'decks', 'index.json');
const index = JSON.parse(readFileSync(indexPath, 'utf8'));
const keep = index.decks.filter((e) => !String(e.id).startsWith('cy-'));
const added = [];
const seen = new Set();
for (const [id, name, mark, words] of SETS) {
  const title = `Chengyu · ${name}`;
  const cards = words.map(([h, p, m, zh, zhp, tr], k) => {
    if (seen.has(h) || [...h].length !== 4) throw new Error(`${h}: dobel atau bukan empat hanzi`);
    seen.add(h);
    return { id: String(k + 1), h, p, m, ex: `${zh} ${zhp} — ${tr}` };
  });
  writeFileSync(join(root, 'web', 'decks', 'chengyu', `${id}.json`), `${JSON.stringify({ id, title, desc: DESC, rev: REV, cards }, null, 1)}\n`);
  added.push({ id, file: `chengyu/${id}.json`, title, desc: DESC, count: cards.length, rev: REV, auto: false, group: 'Chengyu', mark });
}
index.decks = [...keep, ...added];
writeFileSync(indexPath, `${JSON.stringify(index, null, 1)}\n`);
console.log(added.map((a) => `${a.id}: ${a.count} chengyu`).join('\n'));
