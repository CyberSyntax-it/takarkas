# TakarKas (v3.0)

Kasir (POS), Kalkulator HPP, Omnichannel Order Hub, **Pembukuan Otomatis (Jurnal Kas, Laba Rugi & BEP)**, **Buku Kasbon (Utang & Piutang)**, **Rekonsiliasi Shift & Petty Cash**, **Printer Thermal Bluetooth (58mm/80mm)**, dan Asisten Keuangan AI untuk UMKM Indonesia.
Sub-tema: **Economy & Digital Empowerment (SDG 8: Pekerjaan Layak dan Pertumbuhan Ekonomi)**.

## Masalah yang diselesaikan

Banyak warung kopi dan kedai kecil merasa "ramai tapi uangnya ke mana". Penyebab umumnya:

- harga jual ditebak tanpa menghitung modal per porsi (HPP);
- harga di GoFood/GrabFood/ShopeeFood sama dengan harga kasir, padahal aplikasi memotong sekitar 20%;
- biaya harian (es batu, gas, listrik) tidak dicatat, jadi "untung" yang terlihat palsu;
- uang di laci tidak pernah dicocokkan.

TakarKas menunjukkan **untung bersih yang jujur** (omzet - modal bahan - potongan aplikasi - biaya harian) dan membantu keputusan sederhana: naikkan harga, pilih menu andalan, cek laci. Usaha mikro yang tahu untung riilnya lebih mungkin bertahan, menambah pekerja, dan naik kelas. Inilah kaitannya dengan SDG 8.

## Menjalankan dan menguji

```bash
npm install          # membuat package-lock.json (kunci versi dependensi)
npm run dev          # http://localhost:5173
npm test             # Vitest: rumus, keamanan, reducer & izin peran
npm run build        # hasil di dist/ (tanpa source map)
npm run preview      # coba build + service worker
npm audit --omit=dev # periksa kerentanan dependensi
```

Node.js 18+. **Produksi wajib HTTPS**: Web Crypto (enkripsi & PIN) hanya jalan di HTTPS atau `localhost`.

Pasang header keamanan di hosting:

- **Netlify / Cloudflare Pages**: `public/_headers` sudah ikut tersalin ke `dist/`.
- **Vercel**: `vercel.json` sudah tersedia di akar proyek.
- Build juga menyisipkan `<meta http-equiv="Content-Security-Policy">` sebagai cadangan. `frame-ancestors` hanya berlaku lewat header.
- Setelah deploy, buka DevTools → Console. Bila ada pelanggaran CSP `style-src` dari Recharts, tambahkan `'unsafe-inline'` hanya pada `style-src` (jangan pernah `'unsafe-eval'`).

## Fitur per modul

**A. Kalkulator HPP & Katalog**: form racik HPP dengan bahan dinamis, *Bantu hitung* dari harga beli kemasan (180.000 ÷ 1000 g × 18 g = Rp3.240), biaya tambahan, total HPP real-time beserta batang porsi tiap bahan, target margin 30/50/70% atau persen manual atau harga manual (saling sinkron), rekomendasi harga offline dan online ("Pelanggan bayar → potongan → Anda terima → untung"), peringatan Rugi/Tipis, serta pencegahan harga online di bawah offline. Katalog berupa tabel (desktop) atau kartu (HP) dengan cari, filter kategori, Edit/Duplikat/Hapus. Hapus memakai konfirmasi bernama + PIN Pemilik.

**B. Kasir & Omnichannel Hub**: katalog seperti etalase (ubin inisial, lencana jumlah, badge margin khusus Pemilik), keranjang tersimpan terenkripsi (bertahan saat refresh/terkunci), diskon Rp/% (kasir maks 10%, di atasnya butuh PIN Pemilik), catatan/nama pelanggan, Tunai (numpad layar di HP, Uang Pas langsung bayar, 20rb/50rb/100rb, Kurang/Kembalian) atau QRIS (simulasi). Struk digital dengan kirim ke WhatsApp (nomor dinormalisasi, tidak disimpan) dan salin teks. Tombol **Simulasi Order Online Masuk**: toast, bunyi Web Audio, terima/tolak dengan alasan, dan riwayat pesanan.

**C. Dashboard & Menu Engineering**: 5 kartu metrik per periode (Hari ini/7/30 hari) dengan perbandingan periode sebelumnya, grafik Omzet-HPP-Laba per jam atau per hari, donut komposisi channel berlabel nominal dan persen, Menu Engineering 4 kategori dengan tombol *Atur Harga*, serta Asisten Keuangan (maks 3 saran, termasuk pola janggal seperti void berulang dan kas kurang berulang).

**D. Riwayat, Opex & Tutup Kasir**: buku kas per tanggal (filter satu hari/rentang, channel, cari ID/pelanggan) dengan baris total, struk ulang, dan void (alasan + PIN Pemilik). Ada catatan Opex. Tutup kasir 3 langkah dengan hitung pecahan dan status COCOK/LEBIH/KURANG; kasir menghitung tanpa melihat ekspektasi dan hasilnya langsung terkunci. Laporan bisa diunduh sebagai CSV untuk Excel Indonesia (`;`, BOM, angka mentah, baris total) dan dicetak sebagai laporan A4 dengan area tanda tangan.

**Asisten AI (di perangkat, khusus Pemilik)**: tombol *Asisten AI* di header dan kartu ringkas di Dashboard. Semua berjalan **di perangkat**, tanpa internet dan tanpa mengirim data, sehingga tetap sesuai prinsip offline-first dan "data milik pengguna". Isinya statistik dan aturan, bukan model bahasa online:

- **Tanya**: chat bahasa Indonesia. Pemahaman bahasanya ringan: normalisasi, kamus singkatan ("brp", "omset", "hr ini"), skor kata kunci untuk 18 jenis pertanyaan, pembaca periode (hari ini/kemarin/minggu ini/minggu lalu/30 hari), dan pencocokan nama menu yang tahan salah ketik (Levenshtein). Angka jawaban dihitung dengan rumus `calc.js` yang sama, jadi tidak mengarang. Riwayat chat hanya di memori.
- **Prediksi**: porsi & omzet besok atau 7 hari ke depan per menu.
  - Model: Simple Exponential Smoothing (α 0,3) × faktor hari-dalam-minggu.
  - Kisaran 80% diambil dari galat historis.
  - Akurasi dilaporkan jujur lewat backtest 7 hari (1 − WAPE). Butuh minimal 5 hari data.
  - Ada **saran belanja bahan**: biaya per bahan, plus jumlah kemasan bila "Bantu hitung" diisi.
- **Saran**: harga baru untuk menu bermargin tipis atau di bawah modal (naik maksimal 20% sekali jalan), lengkap dengan perkiraan tambahan untung per minggu (skenario optimis & hati-hati, asumsi elastisitas 1). Juga perbaikan harga online, menu untung tebal yang perlu dipromosikan, dan **paket bundling** dari pasangan menu yang sering dibeli bersama (*association rules*: support, confidence, lift).
- **Kejanggalan**: skor-z robust (median & MAD) untuk omzet harian yang anjlok/melonjak dan diskon tidak wajar, void berulang, kas laci kurang berulang, serta penjualan menu yang turun lebih dari 50%.
- Kode: `src/lib/ai/` (`chat.js`, `prediksi.js`, `saran.js`, `anomali.js`), diuji di `tests/ai.test.js`.

**Lintas modul**: Pengaturan (khusus Pemilik), Backup & Pulihkan, Reset ke Data Demo, Mulai dari Nol, banner Mode Data Contoh, ukuran teks Normal/Besar/Sangat Besar, tur singkat, PWA dan indikator offline.

## Rumus (bagian 3, semua di `src/lib/`)

| Angka | Rumus |
|---|---|
| HPP per porsi | Σ biaya bahan + biaya tambahan |
| Margin | (Harga − HPP) ÷ Harga × 100 (dari harga jual, bukan markup) |
| Harga offline | HPP ÷ (1 − margin), **dibulatkan ke atas** kelipatan Rp500, margin dibatasi 0–90% |
| Harga online | Harga offline ÷ (1 − komisi), dibulatkan ke atas Rp500 (komisi tertinggi dari 3 platform) |
| Komisi | Math.round(omzet × tarif); offline = 0 |
| Laba Transaksi | Omzet − HPP − Komisi |
| Laba Kotor periode | Σ Omzet − Σ HPP − Σ Komisi (transaksi selesai saja) |
| Laba Bersih Riil | Laba Kotor − Opex |
| Ekspektasi kas | Modal awal + tunai offline selesai − opex tunai |
| Menu laris | volume ≥ 70% × (total volume ÷ jumlah produk) |

Contoh A (8.000 → 16.000 / 20.000) dan B (7.300 → 15.000 / 19.000) diuji di `tests/rumus.test.js`.

## Keamanan & Model Ancaman

**Dilindungi**

- HP dipinjam, hilang, atau dibuka orang lain: PIN wajib, sesi hanya di memori (refresh = terkunci), kunci otomatis (default 5 menit, dan saat tab tersembunyi lebih dari 5 menit). Saat terkunci, data dihapus dari state dan DOM.
- Data dibaca kasual dari penyimpanan: seluruh data dienkripsi **AES-GCM 256** (IV acak baru setiap tulis). localStorage hanya berisi salt, iterasi, DEK terbungkus, hitungan salah PIN, dan nama toko untuk layar kunci.
- Data diubah manual: autentikasi AES-GCM mendeteksinya, lalu muncul "Data tidak valid atau rusak" dan tawaran Pulihkan/Reset (tidak menimpa diam-diam).
- Kasir yang tergoda curang:
  - `can(peran, aksi)` di `lib/security/roles.js` dicek **di reducer** (`lib/aksi.js`), jadi aksi terlarang ditolak walau dipanggil langsung.
  - Aksi sensitif butuh PIN Pemilik untuk SATU aksi: void, hapus/ubah harga produk, diskon di atas batas, hapus opex, ubah komisi/ambang, restore, reset, ganti PIN.
  - Harga transaksi selalu diambil dari katalog, bukan dari keranjang.
  - Tutup kasir kasir dihitung tanpa melihat ekspektasi dan langsung terkunci.
  - Transaksi tidak bisa diedit atau dihapus.
- Tebak PIN: 5 gagal → jeda 30 dtk, lalu 1 mnt, 5 mnt, 15 mnt, maks 1 jam. Hitungan bertahan walau di-refresh. Aturan yang sama berlaku untuk kode pemulihan dan persetujuan PIN.
- XSS & injeksi:
  - Semua teks dirender sebagai teks React (tanpa `innerHTML`/`eval`).
  - Sanitasi membuang karakter kontrol, tak terlihat, dan bidi, serta membatasi panjang teks dan rentang angka.
  - Sel CSV yang diawali `= + - @ tab CR` diberi `'`.
  - Tautan WhatsApp hanya ke `wa.me` dengan nomor yang sudah divalidasi.
  - Rute hash dicocokkan dengan whitelist.
- File backup berbahaya:
  - Ukuran maksimal 5 MB.
  - JSON yang memuat kunci `__proto__/constructor/prototype` ditolak.
  - Skema divalidasi ketat (tipe, rentang, enum); field asing dibuang dan ID ganda ditolak.
  - Angka transaksi dihitung ulang dari item.
  - Isi dibaca ke area sementara, lalu ringkasannya ditampilkan untuk dikonfirmasi bersama PIN.
  - Ada tombol Urungkan setelah restore.

**Kunci (5A.2 & 5A.6)**: PIN tidak pernah disimpan, termasuk dalam bentuk hash. Skema amplop:

- Satu kunci data (DEK) dibungkus terpisah oleh kunci turunan PBKDF2-SHA256 (salt 16 byte) dari PIN Pemilik, PIN Kasir, dan **Kode Pemulihan** 20 karakter yang ditampilkan sekali saat setup.
- Iterasi 600.000. Bila perangkat terlalu lambat (perkiraan lebih dari 1 detik), diturunkan otomatis, tetapi tidak pernah di bawah 210.000.
- Ganti PIN hanya membungkus ulang DEK, tanpa mengenkripsi ulang data.
- DEK sesi berupa CryptoKey non-extractable.

**Log aktivitas**: append-only dengan hash chain SHA-256. Halaman Log Aktivitas menampilkan "Rantai log valid / Terdeteksi perubahan". Sifatnya **tamper-evident** (menandai perubahan), **bukan tamper-proof**.

**Yang TIDAK bisa dijamin** (jujur):

- Orang yang memegang perangkat dengan sesi terbuka dan memakai DevTools bisa membaca data di memori.
- PIN 6 angka melawan penyerang yang menyalin isi penyimpanan dan mencoba sejuta kombinasi secara offline: PBKDF2 hanya memperlambat, tidak mustahil. Tetap pakai kunci layar HP.
- **Peran Kasir adalah penghalang pada penggunaan normal, bukan batas kriptografis**, karena PIN Kasir ikut membuka kunci data.
- Tidak ada sinkronisasi antar-perangkat.

**Tahap berikutnya** (untuk multi-perangkat/cabang): backend dengan autentikasi server, RBAC di server, rate limiting, audit log di server, dan backup terenkripsi ke cloud.

## Keputusan desain penting

- Satu sumber kebenaran angka di `src/lib/` (murni, diuji), dipakai Kasir, Dashboard, Riwayat, CSV, dan Cetak.
- Snapshot nama/harga/HPP per item transaksi, sehingga ubah/hapus produk tidak mengubah transaksi lama.
- Setup menawarkan **Menu kosong** (bawaan, untuk usaha sungguhan) atau **Data contoh** (6 produk + 5 transaksi hari ini + 6 hari riwayat, deterministik) untuk demo.
- Harga online memakai tarif komisi tertinggi agar satu harga aman di semua platform.
- Warna kontras AA: emerald #047857 dan amber #B45309 untuk teks kecil. Status selalu disertai ikon/label.

## Panduan UX singkat (pola familiar)

- **Bottom nav 4 tab** ala m-banking. Header: nama toko, lonceng pesanan, gerigi, gembok.
- **Kasir ala etalase** POS: cari, chip kategori, grid ubin, lencana jumlah. Keranjang ala belanja online: bar ringkas lalu bottom sheet, stepper, geser untuk hapus, dan tombol hapus yang terlihat.
- **Numpad layar** ala e-wallet untuk Uang Diterima dan PIN (komponen `Numpad` yang sama).
- **Sukses ala e-wallet**: centang besar, KEMBALIAN besar, "Kirim Struk" / "Transaksi Baru".
- **Pesanan ala aplikasi merchant ojol**: kartu, "2 mnt lalu", Terima besar di kanan, Tolak outline di kiri.
- **Riwayat ala buku kas**: grup per tanggal. Tutup kasir ala tutup shift: wizard 3 langkah.

**Cognitive walkthrough (pengguna baru, HP 360px)**: dari Kasir, ketuk Kopi Susu (1), ketuk Teh Tarik (2), Bayar (3), Uang Pas (4) → selesai. Totalnya **4 ketukan**; setelah produk dipilih cukup 2 ketukan. Titik yang membingungkan beserta perbaikannya:

- "Uang Pas" yang langsung membayar bisa mengejutkan → teks bantu "Uang Pas langsung menyelesaikan pembayaran".
- Kasir tidak tahu kenapa diskon besar ditolak → keterangan batas diskon tampil di bawah kolom diskon.
- Katalog kosong pada toko baru → empty state mengarahkan ke Kalkulator HPP, dan halaman awal Pemilik otomatis HPP.

## Skrip demo 3 menit

1. Buka aplikasi, isi nama toko, pilih **Data contoh**.
2. Buat PIN Pemilik (coba 123456, lalu lihat ditolak), lewati PIN Kasir, simpan **Kode Pemulihan**, lalu masuk. Dashboard langsung terisi dan banner Mode Data Contoh tampil.
3. Kasir → **Simulasi Order Online Masuk** (bunyi + toast) → tab Pesanan Online → **Terima Pesanan** → struk digital muncul → isi nomor WA → **Kirim Struk**.
4. Dashboard → Laba Bersih Riil dan donut channel berubah → Asisten Keuangan menyebut potongan aplikasi.
5. Menu Engineering → **Roti Bakar Cokelat Keju** ada di *Menu Jebakan* → **Atur Harga** → naikkan margin ke 50% → harga offline/online baru dihitung → Simpan (diminta PIN Pemilik).
6. Riwayat → **Tutup Kasir** → hitung pecahan → lihat COCOK/LEBIH/KURANG → Tutup Kasir.
7. Riwayat → **Download Laporan Harian (.CSV)** → buka di Excel: baris total di paling bawah sama dengan Dashboard.
8. Header → **Asisten AI** → ketik "brp untung hr ini?" lalu "prediksi besok" → tab Saran → **Atur Harga** langsung membuka Kalkulator HPP.

## Hasil uji

- 41 tes unit lulus (termasuk 12 tes AI: prediksi, kejanggalan, saran harga & paket, pemahaman pertanyaan): contoh A/B, pembulatan, komisi, margin HPP 0 / harga 0, normalisasi nomor WA, kas COCOK/LEBIH/KURANG, menu engineering (4 kuadran + volume 0 + seed demo), CSV (BOM, escape, injeksi, total), ringkasPeriode tanpa void, kekuatan PIN, throttling, enkripsi + uji ubah 1 bit, `can()` peran × aksi + penolakan di reducer, sanitize, validasi backup, dan hash chain.
- Uji browser (Chromium, 360 / 768 / 1280 px):
  - setup dengan PIN lemah ditolak dan kode pemulihan tampil;
  - localStorage tanpa nama produk, nominal, atau PIN;
  - 4 ketukan bayar Uang Pas; WA tidak valid ditolak; simulasi → terima/tolak; void dengan PIN;
  - Contoh A di form HPP menghasilkan 16.000 / 20.000, dan input kosong tidak menghasilkan NaN;
  - data hilang dari DOM saat terkunci; login Kasir hanya melihat Kasir & Riwayat, `#/dashboard` dialihkan;
  - 5× PIN salah memicu jeda yang bertahan setelah refresh;
  - tidak ada scroll horizontal; target sentuh minimal 44 px; teks "Sangat Besar" tidak merusak tata letak.
- Belum diuji di lingkungan ini: `npm install/build/audit` dengan Vite asli (tidak ada akses internet saat dibuat). Jalankan perintah di atas sekali di komputer Anda.

## Keterbatasan

- Integrasi GoFood/GrabFood/ShopeeFood dan QRIS bersifat **simulasi sandbox**. Tidak ada koneksi ke server mereka.
- Data tersimpan lokal di satu perangkat. Keamanan sisi klien tidak setara keamanan berbasis server.
- Cetak memakai dialog cetak browser (pilih "Simpan sebagai PDF").

## Catatan folder pratinjau

`scripts/build-preview.mjs`, `preview-shims/`, dan `tests/jalankan-tes.mjs` + `tests/vitest-shim.mjs` hanya dipakai untuk membuat pratinjau satu file dan menjalankan tes tanpa internet. Proyek sebenarnya memakai Vite, Vitest, `lucide-react`, `recharts`, dan `@fontsource`. Folder-folder itu boleh dihapus.
