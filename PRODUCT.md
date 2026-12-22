# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Satu kode web (vanilla ES modules) yang berjalan sebagai PWA di peramban dan sebagai APK Android lewat Capacitor. Di Android ia tetap halaman web dalam WebView, tetapi pengguna memakainya seperti aplikasi Android: tombol Back sistem, notifikasi, widget.

## Users

- **Pelajar** yang belajar Mandarin di sekolah, kursus, atau untuk ujian HSK. Mereka mengikuti bab buku HSK, mengulang kosakata per bab, dan berlatih menjelang ujian.
- **Orang yang ingin belajar Mandarin sendiri**, tanpa kelas, mulai dari nol atau melanjutkan.

Keduanya berbahasa Indonesia. Kebanyakan belajar di ponsel, dalam sesi singkat (perjalanan, jeda, sebelum tidur). Sesi yang lebih panjang (bacaan, simulasi ujian) bisa di ponsel maupun laptop.

## Product Purpose

Membantu penutur bahasa Indonesia menguasai kosakata, pelafalan, dan bacaan Mandarin per tingkat HSK 3.0, dengan kartu, latihan, cerita bertingkat, dan simulasi ujian dalam satu aplikasi gratis. Berhasil berarti pengguna kembali setiap hari, kosakata per bab benar-benar diingat, dan mereka siap menghadapi HSK.

## Positioning

- Seluruh antarmuka dan arti kata dalam bahasa Indonesia baku, bukan terjemahan dari bahasa Inggris.
- Mengikuti struktur HSK 3.0 per bab, dengan cerita bersambung yang ditulis khusus untuk setiap bab dan memakai kosakata bab itu.
- Suara rekaman penutur asli yang selalu sesuai pinyin kartu; pinyin dan hanzi diwarnai sesuai nada.
- Bekerja tanpa akun dan tanpa internet; data milik pengguna (perangkat sendiri atau Google Drive miliknya).

## Operating Context

Dipakai bersama buku pelajaran HSK dan kelas. Ritme harian: ulasan kartu yang jatuh tempo, target harian, pengingat Android. Menjelang ujian: simulasi HSK berwaktu dan kuis kosakata.

## Capabilities and Constraints

- Fitur lengkap ada di README.md (Kartu, Belajar, Tes, Cocokkan, Dengar, Nada, Tulis, Bacaan, Tata bahasa, Latihan kalimat, Simulasi HSK, Statistik, Sinkronisasi).
- Data di localStorage; sinkronisasi lewat Google Drive milik pengguna (pilihan); cadangan berupa satu file.
- APK dipasang manual (sideload), belum di Play Store.
- Teks buku pelajaran dan soal ujian asli tidak boleh disalin; cerita dan soal ditulis sendiri.
- Belum diputuskan: video dengan subtitle.

## Brand Commitments

- Nama: Xiaoka 小卡 (dulu Kartu Mandarin). Ikon: kipas tiga kartu dengan 卡 di latar gelap, dibuat `scripts/app-icon.mjs`. Warna merah `--red: #c8102e`.
- Bahasa: Indonesia baku, menyapa pengguna dengan "Anda", kalimat pendek dan jelas.
- Warna nada (1 magenta, 2 oranye, 3 hijau, 4 biru, netral abu-abu) adalah alat belajar, bukan hiasan; konsisten di semua layar.

## Evidence on Hand

Belum ada testimoni, data pengguna, atau ulasan. Jangan mengarang angka pengguna, kutipan, atau klaim efektivitas.

## Product Principles

1. Belajar dulu, hiasan belakangan: setiap layar membawa pengguna ke latihan secepat mungkin.
2. Akurasi bahasa di atas segalanya: pinyin, nada, arti, dan suara harus benar.
3. Akrab dan tenang: pola antarmuka yang sudah dikenal (Quizlet, Android), tanpa kejutan.
4. Sesi singkat harus terasa lengkap; kemajuan selalu terlihat.

## Accessibility & Inclusion

Target WCAG 2.1 AA untuk kontras dan ukuran sentuh (minimal 44–48 px). Ponsel kelas menengah ke bawah; ukuran unduhan dan kinerja penting. Mode terang dan gelap sama-sama didukung.
