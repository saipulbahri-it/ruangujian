# Simulasi lokal dua peserta dan perbaikan layar anak

1 Desember 2026. Simulasi dijalankan melalui browser samping pada
`http://localhost:3000`, menggunakan database `ruang_ujian_local` loopback.
Tidak memakai mock API untuk pengerjaan/koreksi dua peserta, dan tidak mengubah
Supabase produksi/demo.

## Batas data

Backup lokal dibuat sebelum sesi simulasi. Dua identitas berasal dari roster
asli IV-A, tetapi pengerjaan berada pada sesi terpisah `77B40A54`. Jawaban dan
nilai adalah **hasil simulasi oleh agen**, bukan penilaian kemampuan siswa.

Sesi utama `FF1D5D6D` diperiksa setelah simulasi: ID, kode, status dan jadwal
tetap sama, 31 peserta dan nol percobaan. Sesi lain yang muncul dari pekerjaan
bersamaan tidak diubah atau dihapus.

## Alur yang benar-benar dijalankan

- Membuat sesi dua peserta melalui UI guru dan mengunduh kartu akses privat.
- Membuka sesi, masuk sebagai peserta, memeriksa nama dan mulai ujian.
- Mengisi masing-masing 30 pilihan ganda serta 10 jawaban tertulis lewat UI.
- Memeriksa soal bergambar, navigasi, penanda belum yakin dan penyimpanan otomatis.
- Menghentikan server simulasi lokal, menulis jawaban ke-31, memverifikasi
  ciphertext tersimpan, lalu membuka ulang halaman tanpa server dan memulihkan
  31 jawaban menggunakan kode. Setelah koneksi pulih, jawaban diterima server.
- Memeriksa PIN salah pada peserta kedua dan masuk kembali dengan akses benar.
- Membuka konfirmasi, kembali memeriksa jawaban, lalu mengirim. Kedua percobaan
  memiliki receipt server dan masing-masing 40 jawaban.
- Memeriksa 20 jawaban tertulis beserta rubrik pada UI guru dan menyimpan skor.
- Menutup serta menerbitkan hasil sesi simulasi, bukan sesi utama.
- Mengunduh Excel dan dua PDF. Excel memuat kedua nilai; PDF valid, masing-masing
  tujuh halaman. Nilai yang terbit juga tampil pada halaman hasil peserta kedua.

| Peserta simulasi | PG /30 | Tertulis /50 | Jumlah /80 | Nilai /100 |
| --- | ---: | ---: | ---: | ---: |
| 01 | 29 | 47 | 76 | 95 |
| 02 | 24 | 47 | 71 | 89 |

Perbedaan jawaban disengaja untuk memeriksa perhitungan dan koreksi. Skor 71/80
dibulatkan menjadi 89 sesuai perhitungan aplikasi. Nama, PIN, kode pemulihan,
receipt, cadangan dan laporan lengkap disimpan di `.private/browser-real-simulation/`,
bukan pada Git.

## Penyesuaian untuk anak SD di ponsel

Alur utama menjadi masuk, periksa nama, jawab dan kirim. Pengaturan offline,
kode pemulihan, penghapusan salinan, pergantian peserta dan detail teknis berada
di **Bantuan → Untuk guru atau pendamping**, tertutup secara default.

Panel versi/commit serta tawaran pembaruan tidak tampil pada halaman peserta.
Pengaman update lintas tab tetap berjalan. Halaman soal tidak menyediakan
tautan Beranda yang mudah membuat anak keluar tanpa sengaja.

Tombol Lanjut menjadi tindakan utama; kirim berada di soal terakhir. Pesan
tersimpan, belum terkirim dan selesai dibedakan dengan bahasa singkat.
Perpindahan soal memindahkan fokus dan menggulir ke awal pertanyaan. Setelah
reload online, halaman memilih soal pertama yang belum dijawab, tanpa mengubah
urutan soal atau mengulang waktu.

Lint/TypeScript dan build lulus. Pengulangan terisolasi setelah perubahan mobile:
16 tes PWA/mobile serta 7 tes live QA lulus. Tes mencakup sentuhan, lebar
320/390/768 px, teks 200%, reduced-motion, axe, konflik, pencabutan akses dan
tidak adanya sukses palsu ketika offline. Ini emulasi desktop, bukan ponsel fisik.

## Batas yang ditemukan

Browser samping **menolak izin penyimpanan persisten**. Snapshot berhasil ditulis
dan pemulihan nyata berhasil, tetapi aplikasi tidak menyatakan siap refresh
offline. Retensi data tidak dijamin bila browser menghapus storage.

Simulasi ini membuktikan alur ujian, koreksi, publikasi dan ekspor tersebut,
bukan seluruh CRUD akun/bank soal/remedial. Tindakan destruktif terhadap modul
lain tidak dilakukan hanya demi checklist. Uji anak langsung, keyboard ponsel
fisik, instalasi Android/iOS, kapasitas dan restore tetap memerlukan verifikasi.

Perubahan UI hanya disajikan lokal. Tidak ada commit, push atau deployment
produksi dalam simulasi ini.
