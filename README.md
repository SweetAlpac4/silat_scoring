# SICOR · Penilaian Lomba

SICOR menyediakan ruang kerja penilaian untuk penyelenggara lomba. Setiap akun mengelola daftar lomba dan peserta secara terpisah.

| Format | Cara menghitung hasil | Contoh |
| --- | --- | --- |
| Rubrik juri | Penyelenggara menentukan kriteria, nilai maksimum, dan bobot. Nilai tiap juri dinormalisasi ke skala 100 dan dirata-ratakan. Peringkat peserta muncul ketika semua juri telah menilai peserta itu. | Tari, debat, karya ilmiah |
| Peringkat angka / waktu | Penyelenggara memasukkan satu hasil per peserta dan memilih urutan terbesar atau terkecil. Satuan bisa ditentukan per lomba, misalnya detik, meter, atau poin. | Kuis, lari, panahan |
| Pertandingan | Penyelenggara memasangkan dua peserta per babak dan memasukkan skor akhir. Skor tertinggi menang dan skor sama dicatat seri. | Badminton, futsal, esports |

Dengan format rubrik, setiap juri mendapat tautan tersendiri. Tautan dapat diganti tanpa menghapus nilai yang sudah dikirim. Penyelenggara dapat membagikan layar hasil sementara, mengunci hasil resmi setelah penilaian lengkap, dan mengunduh CSV. Layar hasil tidak tayang sampai dibagikan. Menghentikan tayangan mencabut tautan layar.

### Mengatur satu atau beberapa lapangan

- Tambahkan lapangan atau kelompok dari halaman lomba. Tetapkan lapangan pada pertandingan, atau kelompok pada peserta dan juri untuk lomba rubrik dan peringkat. Peringkat dihitung per kelompok. Juri yang ditugaskan ke suatu kelompok hanya bisa menilai peserta di kelompoknya.
- Undang panitia melalui tautan sekali pakai. Pilih akses seluruh lomba atau hanya satu lapangan. Pemilik lomba mengatur undangan, publikasi hasil, dan desain monitor.
- Pilih **Grid lapangan** untuk menggabungkan beberapa lapangan dan atur jumlah kolom. Buat **Monitor terpisah** untuk memilih kombinasi lapangan, tata letak, jumlah kolom, dan tema per layar. Tautan tiap monitor aktif setelah layar hasil dibagikan.
- Filter lapangan di dashboard sebelum mengunduh CSV, atau pilih Semua untuk mengunduh rekap lengkap. Untuk rubrik, **CSV nilai juri** memuat nilai per juri dan per kriteria.

### Menjalankan ruang kerja

Dari direktori `apps/server`, jalankan `npm ci`. Isi `.env` dengan koneksi PostgreSQL dan konfigurasi Better Auth berikut.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/sicor
BETTER_AUTH_SECRET=ganti-dengan-secret-acak-minimal-32-karakter
BETTER_AUTH_URL=http://localhost:4000
PORT=4000
```

Gunakan `openssl rand -hex 32` untuk membuat secret. Jalankan `npx prisma generate`, `npx prisma migrate deploy`, lalu `npm run dev`. Buka `http://localhost:4000` untuk mendaftar sebagai penyelenggara atau `/workspace` untuk masuk. Set `BETTER_AUTH_URL` sesuai origin HTTPS saat menggunakan domain sendiri.

Versi ini menyimpan satu set aturan per lomba, mendukung hingga 100 peserta, 20 juri dan 8 kriteria untuk rubrik, atau 200 pertandingan per lomba. Pembayaran langganan, verifikasi email, pemulihan kata sandi, dan bagan eliminasi otomatis belum tersedia. [Integrasi Express Better Auth](https://better-auth.com/docs/integrations/express)

## Arena Tapak Suci

Buka `/sicor` untuk arena Tapak Suci. Dokumentasi di bawah mencakup alur dan konfigurasi arena tersebut.

Aplikasi penilaian pertandingan Tapak Suci untuk satu arena. Meja Dewan mengatur partai, Tablet Juri mengirim nilai dan penalti, dan Layar Arena menampilkan skor resmi. Express melayani frontend dan API dari origin yang sama. PostgreSQL menyimpan partai aktif, input juri, dan hasil terkunci. [Struktur halaman dan fitur](docs/struktur-web-sicor.md)

## Checklist proyek

Versi aktif berjalan di [Vercel](https://silat-scoring.vercel.app/). Checklist ini mengikuti aplikasi di repo ini.

### Fondasi backend dari SweetAlpac4

- [x] Membuat skema dan migrasi PostgreSQL dengan Prisma untuk turnamen, pesilat, aturan nilai, pertandingan, babak, pairing, skor, pelanggaran, audit, dan tema layar. [Skema Prisma](apps/server/prisma/schema.prisma)
- [x] Menyiapkan REST API, pairing perangkat, dan Socket.IO untuk backend awal. [Commit backend awal](https://github.com/SweetAlpac4/silat_scoring/commit/7e2a319)
- [x] Memvalidasi transisi babak dan menolak input skor ketika babak belum berlangsung. [Commit validasi babak](https://github.com/SweetAlpac4/silat_scoring/commit/7f55da9)

### Fitur SICOR yang sudah berjalan

- [x] Menyambungkan Meja Dewan, Tablet Juri, dan Layar Arena ke Express dan PostgreSQL. Arena kosong sampai dewan membuat partai dengan data acara dan pesilat.
- [x] Menyediakan akses dewan dan kode per posisi juri. Mode kode bersama tersedia untuk demo.
- [x] Menyimpan input juri, menangani pengiriman ulang tanpa menggandakan nilai, serta mendukung pengesahan dua juri dan tinjauan manual. Input tertunda masuk ke tinjauan.
- [x] Mengontrol timer, jeda, dan perpindahan babak dari Meja Dewan. Nilai, timer, dan hasil tersinkron melalui snapshot API PostgreSQL yang diambil berkala oleh masing-masing panel.
- [x] Mengunci hasil, menampilkan arsip, dan mengekspor rekap CSV. Data demo lama dikeluarkan dari tampilan dan ekspor operasional.
- [x] Menyatukan tema terang di Beranda, halaman masuk, Meja Dewan, dan Tablet Juri. Beranda memakai lambang, maskot, dan panel merah diagonal. Sidebar dapat diciutkan dan animasi mengikuti preferensi perangkat.
- [x] Membuat monitor selebar layar dengan dua pilihan tema, **Cerah** dan **Gelap**, yang disimpan di browser. Layar memakai latar lapangan yang samar, ornamen Rumoh Aceh, timer di tengah, serta skor kuning dan biru yang menyesuaikan ukuran saat jumlah digit bertambah.
- [x] Menyamakan pratinjau Meja Dewan dengan Layar Arena. Keduanya memakai komponen papan skor yang sama dan mengikuti pilihan tema pada browser yang sama.
- [x] Menambahkan **Ubah nama juri** per posisi. Nama tampil pada daftar tablet dan di Tablet Juri. Tiap input menyimpan nama yang tercatat saat server menerimanya.
- [x] Menambahkan ekspor Excel dengan sheet **Hasil Partai** dan **Juri**. Sheet Juri memuat posisi, nama yang tercatat, babak, sudut, pesilat, teknik, nilai input, nilai sah, dan status pengesahan.
- [x] Menerbitkan aplikasi di Vercel dan menjalankan migrasi di PostgreSQL production. [Situs aktif](https://silat-scoring.vercel.app/)

### Pengujian

- [x] Chromium lokal dengan empat konteks browser, dua instance server, dan satu PostgreSQL. Teruji pembuatan partai dari arena kosong, kesepakatan juri, pengesahan manual, retry tanpa duplikasi, pemulihan layar setelah koneksi putus, timer jeda, penguncian hasil, dan ekspor CSV.
- [x] Pemeriksaan browser pada URL Vercel mencakup akses dewan dan empat posisi juri, serta kondisi arena kosong setelah migrasi. Tampilan responsif diuji dengan emulasi sentuh di HP dan tablet pada orientasi potret dan lanskap.
- [x] Menguji kedua tema monitor, layar penuh, dan skor contoh hingga jutaan pada enam ukuran layar. Pengujian PostgreSQL terpisah mencakup perubahan nama juri, riwayat input, penguncian hasil, dan pemeriksaan isi kedua sheet Excel.
- [ ] Gladi bersih dengan tablet, layar, dan jaringan di venue. Ukur jeda dari ketukan juri sampai skor tampil, termasuk saat beberapa perangkat mengirim bersamaan atau tersambung ulang.
- [ ] Simpan tes integrasi yang bisa diulang dengan database uji terpisah dan jalankan sebagai pemeriksaan sebelum rilis.
- [ ] Hubungkan GitHub ke Vercel untuk deploy otomatis. Versi aktif diterbitkan langsung ke Vercel.

### Pekerjaan yang masih terbuka

- [ ] Sepakati dan uji aturan resmi acara bersama panitia, termasuk bobot teknik, ambang kesepakatan, penalti, hasil seri, dan keputusan khusus. Aturan yang berjalan mengikuti rancangan SICOR saat ini.
- [ ] Pisahkan akses dewan dan juri untuk pertandingan resmi. Tambahkan pengelolaan akun, penugasan juri, dan pencabutan akses jika diperlukan.
- [ ] Uji pencadangan dan pemulihan PostgreSQL, serta prosedur cadangan saat koneksi venue hilang.
- [ ] Tambahkan daftar peserta, jadwal, dan bagan turnamen jika alur acara membutuhkannya. Versi sekarang menangani satu partai aktif pada satu arena.

Login Better Auth, penugasan, audit skor, dan penguncian hasil juga sudah diuji melalui Worker lokal dan Supabase di repo terpisah. Dokumentasi repo itu masih mencatat Broadcast Supabase antarperangkat, pembatasan kanal lintas partai, dan deployment Cloudflare sebagai pekerjaan yang perlu diverifikasi. Versi Vercel memakai Express, PostgreSQL Neon, dan sinkronisasi snapshot API. [README digital-scoring](https://github.com/SweetAlpac4/digiral-scoring/blob/79a8e81/README.md) · [Catatan pengujian digital-scoring](https://github.com/SweetAlpac4/digiral-scoring/blob/79a8e81/docs/TESTING.md)

## Saran prioritas

1. **Tetapkan aturan sebelum mengubah penilaian.** Minta panitia menyetujui contoh kasus untuk dua juri sepakat, penalti, input tertunda, seri, dan penguncian hasil. Jadikan kasus itu skenario uji yang bisa diulang.
2. **Pakai kode terpisah saat pertandingan resmi.** Matikan kode demo bersama, ganti kode dewan, dan bagikan tautan juri sesuai posisi. Simulasikan pergantian perangkat sebelum acara.
3. **Lakukan satu partai penuh di venue.** Ukur waktu sampai skor tampil di layar, putuskan Wi-Fi satu tablet, cek antreannya setelah tersambung, lalu pastikan skor akhir di layar dan di CSV cocok.
4. **Siapkan pemulihan data.** Uji pemulihan PostgreSQL ke database terpisah dan simpan CSV setelah hasil dikunci. Tentukan siapa yang mencatat skor manual bila seluruh arena kehilangan koneksi.

## Menjalankan

Siapkan database PostgreSQL. Jalankan perintah berikut dari root repo.

```sh
cd apps/server
npm ci
```

Buat `apps/server/.env` dengan konfigurasi lokal berikut.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/silat_scoring
ADMIN_PASSWORD=ganti-dengan-kode-admin
JWT_SECRET=ganti-dengan-secret-acak-yang-panjang
PORT=4000
```

```sh
npx prisma generate
npx prisma migrate deploy
npm run dev
```

1. Buka `http://localhost:4000/admin` dan masukkan kode `ADMIN_PASSWORD` pada formulir Meja Dewan.
2. Gunakan **Buat partai** untuk memasukkan data acara dan pesilat. Isi nama melalui **Tablet juri → Ubah nama juri**, lalu bagikan tautan sesuai posisi. Jika memakai jaringan lokal, pastikan perangkat bisa menjangkau alamat IP server.
3. Buka `/layar` untuk Layar Arena. Setiap perangkat membaca snapshot PostgreSQL melalui API secara berkala, sekitar setiap 700 ms saat koneksi berjalan. Snapshot menyatukan partai dan nilai dari transaksi database yang sama. Timer memakai status dan sisa waktu dari server.
4. Tinjau input yang belum disahkan sebelum mengunci hasil. Unduh **CSV** untuk rekap hasil terkunci atau **Excel** untuk hasil partai dan rincian input per juri.

Arena baru dimulai tanpa partai, pesilat, atau skor contoh. Browser juri dapat menyimpan antrean saat koneksi putus. Meja Dewan dan Layar Arena tetap mengambil skor sah dari database.

Mode kesepakatan mencatat satu skor untuk dua posisi juri yang cocok pada sudut, tombol, dan babak yang sama dalam jendela yang dipilih. Mode tinjauan menunggu pengesahan Meja Dewan. Input tertunda tetap tercatat untuk tinjauan. Tombol dan bobot mengikuti rancangan SICOR.

## Deploy ke Vercel

Gunakan `apps/server` sebagai Root Directory. Build menghasilkan Prisma Client. Jika ada migrasi baru, jalankan `npx prisma migrate deploy` dari `apps/server` dengan `DATABASE_URL` mengarah ke koneksi PostgreSQL langsung sebelum deploy. Production membutuhkan `DATABASE_URL`, `ADMIN_PASSWORD`, dan `JWT_SECRET`. Kode admin hanya disimpan di environment server atau penyimpanan kredensial lokal.

Mode SICOR memakai endpoint `/api/state`, `/api/score`, `/api/admin`, dan `/api/export/xlsx` untuk unduhan Excel yang memerlukan akses dewan. Tabel dan endpoint aplikasi sebelumnya tetap tersedia. Data partai SICOR disimpan di tabel terpisah. Arsip dari database SQLite proyek asal dapat tetap dibuka lewat proyek asal.

Untuk demo dengan kode yang sama bagi Meja Dewan dan semua Tablet Juri, set `SICOR_SHARED_JUDGE_CODE=1`. Juri memilih posisi pada formulir login lalu memasukkan `ADMIN_PASSWORD`. Jika mode ini dimatikan, juri masuk dengan kode yang dibagikan Meja Dewan.
