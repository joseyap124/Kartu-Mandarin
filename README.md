<p align="center"><img src="web/icons/icon-192.png" width="96" alt="Kartu Mandarin"></p>

# Kartu Mandarin

Aplikasi flashcard untuk belajar bahasa Mandarin, mirip **Quizlet** dan **Knowt**. Tersedia sebagai **APK Android** dan **aplikasi web/PWA**. Setiap hanzi ditulis di kotak latihan 田字格, dan pinyin serta hanzi diwarnai sesuai nadanya.

## Fitur

| Mode | Isi |
|---|---|
| **Kartu** | Kartu bolak-balik. Geser ke kanan untuk *Tahu* dan ke kiri untuk *Masih belajar*, lalu ulangi kartu yang belum. Bisa diacak, dan sisi depannya bisa hanzi atau arti. |
| **Belajar** | Ronde berisi 7 kartu. Kartu baru muncul sebagai pilihan ganda. Setelah benar, kartu yang sama ditanyakan lagi dengan menulis pinyin. Ada tombol "Jawabanku benar" untuk menimpa penilaian. |
| **Tes** | Soal campuran: pilihan ganda (hanzi → arti dan arti → hanzi), benar/salah, tulis pinyin, dan tulis arti. Hasilnya berupa nilai dan daftar kartu yang salah. |
| **Cocokkan** | Pasangkan 6 hanzi dengan artinya secepat mungkin. Setiap salah pasang menambah 1 detik, dan rekor waktu disimpan per set. |
| **Dengar** | Aplikasi membacakan kata, lalu kamu pilih hanzi yang terdengar atau tulis pinyinnya. Pilihan jawabannya tidak pernah berbunyi sama (他/她/它 tidak muncul bersama). Ada tombol *Pelan*. |
| **Nada** | Dengarkan kata, lalu pilih nada setiap suku kata (1–4 atau netral). Perubahan nada 不/一 dan nada 3 yang dibaca nada 2 sebelum nada 3 juga diterima. |
| **Tulis** | Tulis hanzi goresan demi goresan di kotak 田字格. Goresan yang salah ditolak, dan setelah 3 kali salah muncul petunjuk. Ada tombol *Lihat contoh* (animasi urutan goresan) dan *Bayangan*. |
| **Ketuk kata** | Di kalimat contoh, sentuh sebuah kata untuk melihat pinyin dan artinya (kamus dari 5400 kata HSK + set milikmu). |
| **Ulasan** | Pengulangan berjarak (SM-2 yang disederhanakan, seperti Anki atau ulasan Knowt). Tombolnya Lagi, Sulit, Baik, dan Mudah, masing-masing dengan jadwal berikutnya. Kartu yang jatuh tempo dari semua set bisa diulas sekaligus dari beranda. |

Khusus Mandarin:

- **Warna nada**: nada 1 merah, 2 oranye, 3 hijau, 4 biru, netral abu-abu, baik pada pinyin maupun hanzi.
- **Pinyin dengan angka**: `ni3 hao3` otomatis menjadi `nǐ hǎo`, dan `lv4` atau `nu:3` menjadi `lǜ` atau `nǚ`.
- **Jawaban pinyin fleksibel**: bisa ditulis dengan tanda nada atau angka, dengan atau tanpa spasi. Angka nada netral boleh dihilangkan. Perubahan nada 不 dan 一 (mis. `bù`/`bú`) diterima dua-duanya. Ada juga opsi untuk mengabaikan nada.
- **Suara**: lafal zh-CN lewat text-to-speech HP, dengan tombol 🔊 di setiap kartu. Opsi **Suara otomatis** (chip di mode Kartu, atau Pengaturan) membacakan hanzi setiap kali kartu muncul atau dibalik. Di Android, kalau suara Mandarin belum ada, buka Setelan → Text-to-speech dan unduh bahasa Mandarin.
- **Impor dari Quizlet/Knowt/Excel**: tempel satu kartu per baris dengan kolom dipisah Tab atau `|`, urutannya `hanzi | pinyin | arti | contoh`.
- Bintangi kartu untuk dipelajari terpisah, hitung hari beruntun, gunakan mode gelap, dan simpan atau pulihkan cadangan (salin teks atau file `.json`).

Ada dua set contoh untuk mulai: **HSK 1: kata dasar** (30 kata) dan **Angka dasar**.

### Pustaka HSK 3.0

Menu **Pustaka** berisi semua 5400 kata HSK 3.0 (silabus 2025), tingkat 1–6. Kata dibagi menjadi 178 bab per tema, misalnya *HSK 1 · Bab 2: Orang & Keluarga*. Setiap bab berisi paling banyak 50 kata dari satu tingkat, dan urutannya HSK 1 → 6. Bab bisa ditambahkan satu per satu, atau satu tingkat sekaligus.

Daftar katanya berasal dari [`hsk3.1-syllabus`](https://www.npmjs.com/package/hsk3.1-syllabus) (MIT). **Arti dalam bahasa Indonesia diterjemahkan oleh Claude**, jadi mungkin ada yang keliru. Laporkan atau perbaiki di `web/decks/hsk/`.

### Set otomatis dari repo

Set di `web/decks/` muncul sendiri di aplikasi. Saat dibuka dengan internet, aplikasi membaca `web/decks/index.json` dari repo ini. Set dengan `auto: true` langsung ditambahkan. Kalau `rev` sebuah set naik, isi kartunya diperbarui tanpa menghapus progres. Set yang kamu hapus tidak akan ditambahkan lagi. Cara menambah set dijelaskan di [`CLAUDE.md`](CLAUDE.md).

## Pasang di Android (APK)

1. Buka halaman **[Releases](https://github.com/joseyap124/kartu-mandarin/releases)** dari HP.
2. Unduh file **`KartuMandarin-1.0.x.apk`** yang paling atas.
3. Buka file tersebut. Kalau Android bertanya, izinkan **"Instal aplikasi tidak dikenal"**.

Setiap kali `main` diperbarui, GitHub Actions otomatis membangun APK baru. APK itu bisa dipasang di atas versi lama tanpa kehilangan data. Aplikasi ini terpisah dari Grow, dengan ID `com.joseyap.kartumandarin`.

> Data tersimpan di HP itu sendiri. Buat cadangan di **Pengaturan → Cadangan** sebelum ganti HP.

## Web / PWA

```bash
npm install
npm start          # http://localhost:5174
```

Versi web diterbitkan otomatis ke GitHub Pages oleh workflow `pages.yml`, di **https://joseyap124.github.io/kartu-mandarin/**. Workflow itu baru jalan setelah **Settings → Pages → Source: GitHub Actions** diaktifkan sekali. Di Chrome Android, buka alamat itu lalu pilih ⋮ → **Tambahkan ke layar utama** supaya bisa dipakai tanpa internet. `npm run build` juga menghasilkan folder `dist/` yang bisa diunggah ke hosting statis lain (Netlify, Cloudflare Pages).

## Pengembangan

| Perintah | Fungsi |
|---|---|
| `npm test` | Tes logika: pinyin, pengulangan berjarak, pemeriksa jawaban, impor, sinkron set, latihan nada/dengar, validasi semua file HSK, dan data goresan |
| `npm run test:e2e` | Tes di Chromium untuk semua mode belajar, editor, cadangan, Pustaka, suara otomatis, Dengar, Nada, dan Tulis (menggambar goresan sungguhan) |
| `npm run android:sync` | Build web lalu salin ke proyek Android |
| `npm run android:apk` | APK debug (butuh Android SDK) |

Struktur:

- `web/lib/`: logika murni yang dites (`pinyin.js`, `srs.js`, `answer.js`, `decks.js`, `sync.js`).
- `web/app.js`: semua layar. Rutenya memakai hash, jadi tombol kembali Android berfungsi.
- `web/decks/`: set dari repo (`index.json` dan file set).
- `android/`: proyek Capacitor 8 dengan plugin `@capacitor-community/text-to-speech`.

APK ditandatangani dengan `android/app/kartu-sideload.keystore` yang sengaja di-commit supaya setiap build bisa dipasang di atas versi sebelumnya. Kunci ini **tidak rahasia**. Untuk Play Store, buat kunci sendiri lalu isi secret `KARTU_KEYSTORE_BASE64` dan `KARTU_KEYSTORE_PASSWORD`.

Urutan goresan memakai [Hanzi Writer](https://github.com/chanind/hanzi-writer) (MIT, `web/vendor/`). Data goresan untuk semua hanzi di `web/decks` (1940 hanzi) disertakan di `web/hanzi/` supaya bisa dipakai tanpa internet. Data itu berasal dari [Make Me A Hanzi](https://github.com/skishore/makemeahanzi) dengan lisensi Arphic Public License (`web/hanzi/ARPHICPL.TXT`). Hanzi lain diambil dari jsDelivr saat dibutuhkan.

Font antarmuka: Plus Jakarta Sans (SIL Open Font License, `web/fonts/OFL.txt`). Hanzi memakai font CJK bawaan perangkat.
