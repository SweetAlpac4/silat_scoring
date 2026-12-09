# Struktur dan Fitur Web SICOR

SICOR adalah aplikasi penilaian pertandingan Tapak Suci. Meja Dewan mengatur partai dan menetapkan hasil, Tablet Juri mencatat nilai dan penalti, lalu Layar Arena menampilkan skor resmi kepada penonton. Versi ini menangani satu partai aktif pada satu arena.

## Halaman dan peran pengguna

| Halaman | Alamat | Pengguna dan akses | Kegunaan |
| --- | --- | --- | --- |
| Beranda | `/` | Semua pengguna | Menjelaskan fungsi SICOR dan menyediakan tautan ke Meja Dewan, Tablet Juri, dan Layar Arena. |
| Meja Dewan | `/admin` | Dewan atau operator pertandingan, masuk dengan kode akses dewan | Menyiapkan partai, mengendalikan babak, meninjau input juri, mengunci hasil, dan mengunduh rekap. |
| Tablet Juri | `/juri` | Juri, masuk dengan kode sesuai posisi atau memakai tautan dari dewan | Mencatat nilai dan penalti untuk kedua sudut dan memantau status pengiriman input sendiri. |
| Layar Arena | `/layar` | Petugas layar dan penonton, terbuka tanpa kode | Menayangkan data partai, skor resmi, waktu, status pertandingan, dan hasil akhir. |

Formulir masuk berada di halaman Meja Dewan dan Tablet Juri masing-masing. Formulir juri memiliki pilihan posisi **Juri 1–4**. Posisi yang dapat mencatat nilai mengikuti jumlah juri yang ditetapkan untuk partai.

## Fitur Meja Dewan

| Fitur | Kegunaan |
| --- | --- |
| Buat partai | Mencatat nama acara, arena, nomor partai, kategori, serta nama dan kontingen pesilat di sudut kuning dan biru. |
| Atur partai | Menentukan jumlah babak, durasi tiap babak, jumlah juri, dan cara pengesahan nilai. Pengaturan dapat disunting selama babak pertama masih siap dimulai dan belum ada input. |
| Bagikan akses juri | Menyalin tautan sesuai posisi juri dan memantau status keterhubungan tablet. |
| Ubah nama juri | Menetapkan nama tiap posisi untuk partai aktif. Input baru menyimpan nama yang tercatat saat server menerima kiriman. |
| Kendalikan babak | Memulai, menjeda, melanjutkan, dan menyiapkan babak berikutnya. Skor partai diteruskan ke babak berikutnya. |
| Pantau aktivitas | Melihat input terbaru, semua input, atau hanya input yang menunggu. Setiap catatan memuat sudut, jenis input, posisi juri, babak, waktu, dan status. |
| Sahkan atau batalkan input | Menyelesaikan tinjauan nilai dan penalti. Jika input bagian dari satu kesepakatan, pembatalannya berlaku untuk seluruh kelompok input. |
| Tetapkan dan kunci hasil | Memilih pemenang sudut kuning, pemenang sudut biru, atau hasil seri. Semua input yang menunggu harus ditinjau sebelum skor dan hasil dikunci. |
| Buka arsip dan ekspor CSV | Melihat skor akhir, hasil, dan waktu penetapan. CSV berisi rekap partai yang sudah dikunci. |
| Ekspor Excel | Mengunduh sheet **Hasil Partai** dan **Juri**. Sheet Juri memuat posisi, nama, sudut, teknik, nilai input, nilai sah, dan status. |
| Pratinjau Layar Arena | Melihat susunan papan skor di Meja Dewan dan membuka tampilan penonton di tab baru. |

Partai baru dapat disiapkan setelah hasil partai aktif dikunci.

## Fitur Tablet Juri

- **Kirim nilai dan penalti.** Juri memilih sudut kuning atau biru, lalu menekan tombol untuk jenis input yang sesuai. Tombol tersedia saat babak berjalan dan posisi juri aktif.
- **Pantau pertandingan.** Tablet menampilkan pesilat, kontingen, skor sah, babak, waktu tersisa, dan status pertandingan.
- **Lihat identitas juri.** Nama yang diatur dewan tampil di bawah posisi juri.
- **Lihat input sendiri.** Juri dapat memeriksa status input dan jumlah kiriman yang masih mengantre.
- **Kirim ulang setelah koneksi pulih.** Input disimpan di browser tablet sebelum dikirim. Kiriman yang tertunda masuk ke tinjauan dewan. Pengiriman ulang untuk input yang sama tidak menggandakan nilai.
- **Lihat kiriman yang gagal.** Tablet menampilkan rincian input yang ditolak server agar juri dapat mencatatnya dan memberi tahu dewan.

### Cara pengesahan nilai

| Mode | Cara kerja |
| --- | --- |
| Kesepakatan dua juri | Sistem mengesahkan satu nilai atau penalti jika dua posisi juri berbeda mengirim jenis input yang sama untuk sudut dan babak yang sama dalam jendela waktu yang dipilih. |
| Tinjauan manual | Setiap input menunggu pengesahan atau pembatalan dari Meja Dewan. |

Hanya input berstatus **Sah** yang masuk ke skor resmi. Status **Konfirmasi** menandai kiriman yang mendukung nilai yang sama. Input **Menunggu** dapat ditinjau dewan, sedangkan input **Dibatalkan** tidak ikut dihitung.

## Fitur Layar Arena

- Menampilkan nama acara, arena, nomor partai, kategori, nama pesilat, dan kontingen kedua sudut.
- Menampilkan skor resmi, babak aktif, waktu tersisa, dan status pertandingan.
- Menampilkan hasil akhir dan penanda pemenang, atau status seri, setelah dewan mengunci hasil.
- Menyediakan mode layar penuh untuk monitor atau proyektor.
- Menampilkan informasi saat belum ada partai aktif. Jika koneksi terputus setelah data diterima, layar menandai kondisi tersebut dan tetap menunjukkan skor terakhir.

## Alur satu partai

1. Dewan masuk, mengisi data pertandingan, memilih cara pengesahan, lalu menyimpan partai.
2. Dewan mengisi nama juri dan membagikan tautan ke posisi yang aktif. Petugas membuka Layar Arena.
3. Dewan memulai babak. Juri mengirim nilai dan penalti. Skor resmi diperbarui setelah input disahkan.
4. Dewan menjeda, melanjutkan, atau menyiapkan babak berikutnya sesuai kondisi pertandingan.
5. Dewan meninjau input yang masih menunggu, memilih hasil, lalu menguncinya. Layar Arena memperlihatkan hasil resmi dan dewan dapat mengunduh rekap.
