# Silat Scoring

Aplikasi skor pertandingan pencak silat. Express melayani frontend dan REST API dari origin yang sama. Socket.IO menyinkronkan babak, waktu, dan skor antarpanel. Data tersimpan di PostgreSQL.

## Menjalankan di jaringan lokal

Siapkan database PostgreSQL, lalu jalankan dari direktori proyek.

```sh
cd apps/server
npm ci
```

Buat `apps/server/.env` dan isi koneksi PostgreSQL serta secret untuk sesi pairing.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/silat_scoring
JWT_SECRET=ganti-dengan-secret-acak-yang-panjang
PORT=4000
```

```sh
npx prisma generate
npx prisma migrate deploy
npm run dev
```

Buka `http://localhost:4000/admin`. Untuk pairing dari perangkat lain, buka panel admin melalui alamat IP LAN server, misalnya `http://192.168.1.10:4000/admin`, sebelum membuat QR. Tablet dan layar harus bisa menjangkau alamat itu.

1. Di `/admin`, buat turnamen, dua pesilat, aturan nilai, pertandingan, dan babak.
2. Buat kode pairing sesuai peran. Pindai QR atau masukkan kode pada `/juri` untuk perangkat juri atau wasit, dan pada `/layar` untuk layar skor.
3. Admin atau wasit memulai babak. Juri mengirim nilai, wasit mencatat pelanggaran atau membatalkan nilai, dan layar menampilkan pembaruan. Admin atau wasit mengakhiri babak dan menetapkan hasil.

Total skor mengikuti perhitungan backend saat ini, yaitu penjumlahan nilai aktif dari juri. Timer berhenti di nol dan operator mengakhiri babak secara manual.


## Deploy ke Vercel

Gunakan `apps/server` sebagai Root Directory dan aktifkan Fluid Compute. Production membutuhkan PostgreSQL dengan `DATABASE_URL`, `JWT_SECRET` unik, dan `ADMIN_PASSWORD` yang panjang dan acak. Build menghasilkan Prisma Client dan menerapkan migrasi ke database deployment.

Administrator masuk ke `/admin` dengan nama pengguna `admin` dan password dari `ADMIN_PASSWORD`. Perangkat juri, wasit, dan layar menggunakan kode pairing. Simpan password admin dan secret hanya di environment Vercel atau penyimpanan kredensial lokal.

Vercel menerima Socket.IO melalui WebSocket. Instance mengikuti perubahan pertandingan melalui PostgreSQL, dan klien menyambung ulang ketika koneksi berakhir. Gambar tema yang baru diunggah disimpan di PostgreSQL dengan batas 4 MB.
