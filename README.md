# SICOR · Digital Scoring Tapak Suci

Aplikasi satu arena dengan Meja Dewan, Tablet Juri, dan Layar Arena dari frontend SICOR. Express melayani frontend dan API dari origin yang sama. PostgreSQL menyimpan partai aktif, input juri, dan hasil terkunci.

## Menjalankan

Siapkan database PostgreSQL. Dari root repo, jalankan:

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
2. Gunakan **Buat partai** untuk memasukkan data acara dan pesilat, lalu bagikan tautan Tablet Juri dari Meja Dewan. Jika memakai jaringan lokal, pastikan perangkat bisa menjangkau alamat IP server.
3. Buka `/layar` untuk Layar Arena. Setiap perangkat membaca snapshot PostgreSQL melalui API secara berkala, sekitar setiap 700 ms saat koneksi berjalan. Snapshot menyatukan partai dan nilai dari transaksi database yang sama. Timer memakai status dan sisa waktu dari server.
4. Tinjau input yang belum disahkan sebelum mengunci hasil. Arsip hasil dapat diunduh sebagai CSV.

Arena baru dimulai tanpa partai, pesilat, atau skor contoh. Browser juri dapat menyimpan antrean saat koneksi putus. Meja Dewan dan Layar Arena tetap mengambil skor sah dari database.

Mode kesepakatan mencatat satu skor untuk dua posisi juri yang cocok pada sudut, tombol, dan babak yang sama dalam jendela yang dipilih. Mode tinjauan menunggu pengesahan Meja Dewan. Input tertunda tetap tercatat untuk tinjauan. Tombol dan bobot mengikuti rancangan SICOR.

## Deploy ke Vercel

Gunakan `apps/server` sebagai Root Directory. Build menghasilkan Prisma Client. Jika ada migrasi baru, jalankan `npx prisma migrate deploy` dari `apps/server` dengan `DATABASE_URL` mengarah ke koneksi PostgreSQL langsung sebelum deploy. Production membutuhkan `DATABASE_URL`, `ADMIN_PASSWORD`, dan `JWT_SECRET`. Kode admin hanya disimpan di environment server atau penyimpanan kredensial lokal.

Mode SICOR memakai endpoint `/api/state`, `/api/score`, dan `/api/admin`. Tabel lama dan endpoint aplikasi sebelumnya tetap tersedia bagi pemanggil yang sudah menggunakannya. Data partai SICOR dimulai di tabel terpisah. Arsip dari database SQLite proyek asal dapat tetap dibuka lewat proyek asal.

Untuk demo dengan kode yang sama bagi Meja Dewan dan semua Tablet Juri, set `SICOR_SHARED_JUDGE_CODE=1`. Juri memilih posisi pada formulir login lalu memasukkan `ADMIN_PASSWORD`. Jika mode ini dimatikan, juri masuk dengan kode yang dibagikan Meja Dewan.
