# Panduan modul guru

Delapan modul memakai API server dan PostgreSQL. URL lokal: `http://localhost:3000/guru`. Akun pengelola awal masuk dengan kata sandi yang sudah tersedia dan username kosong. Akun individual memakai username serta kata sandi masing-masing. Kredensial tidak dicatat di dokumentasi atau riwayat tindakan.

## Peserta dan kelas

Buka **Peserta & kelas**, pilih IV-A, lalu tambah siswa atau unggah `.xlsx`. Kolom: `Nomor`, `Nama`, dan `Kelas` (opsional). Nomor disimpan sebagai teks agar `01` tidak berubah menjadi `1`; untuk sel angka Excel gunakan format `00` atau simpan sebagai teks. Batas impor 500 siswa dan ukuran berkas 2 MB. Formula tidak diterima.

Pratinjau menandai nomor ganda, data kosong, dan nomor yang sudah terdaftar. Data baru masuk setelah tombol simpan ditekan. Jika ingin memperbarui data lama, pilih opsi pembaruan secara eksplisit. Siswa dapat dinonaktifkan tanpa menghapus bukti ujian. Saat membuat sesi dari Monitoring, centang **Gunakan roster master kelas paket ini**; identitas pada sesi menjadi snapshot dan tidak berubah ketika master diedit. Maksimal 100 peserta per sesi.

## Bank soal dan sesi

Buka **Bank soal**, buat paket, isi mata pelajaran, kelas, durasi, soal, dan bobot. PG memerlukan pilihan serta kunci; soal tertulis memerlukan rubrik. Simpan paket pertama sebelum mengunggah gambar PNG/JPEG/WebP (maksimal 2 MB per gambar). Tambahkan deskripsi gambar. Pratinjau dapat menyembunyikan atau menampilkan kunci.

Simpan perubahan sebagai versi baru. Sesi yang sudah ada tetap menggunakan versi sebelumnya. Paket dapat diarsipkan agar tidak dipilih untuk sesi baru.

Di **Sesi ujian**, cari kode atau judul, lihat sesi aktif/arsip, dan periksa checklist. Simpan kartu akses sebelum membuka sesi; PIN hanya tampil pada respons pembuatan/reset. Duplikasi membuat sesi, peserta, dan PIN baru dengan versi soal yang sama. Tindakan buka/tutup, publikasi, serta arsip tetap divalidasi server. Kesiapan publikasi menjelaskan percobaan yang belum difinalisasi dan jawaban yang belum dinilai.

Kartu kini dapat diunduh sebagai **PDF A4 siap cetak**, 6 kartu per halaman dengan
garis potong dan QR yang mengisi kode ujian otomatis. Untuk kartu lama, pilih
berkas `.txt` pada halaman Sesi ujian tanpa mengganti PIN. Periksa URL aplikasi
dan cetak 100%; lihat [panduan kartu akses dan bukti pengujian](ACCESS_CARDS_GUIDE.md).
Fitur ini diverifikasi lokal, bukan konfirmasi deployment.

## Monitoring dan koreksi

Monitoring menampilkan ringkasan status, pencarian nomor/nama, filter peserta, progres jawaban tersimpan, serta waktu pembaruan. Saat polling gagal, data terakhir dipertahankan dan diberi pesan. Jawaban tersimpan bukan indikator bahwa siswa sedang online.

Buka **Hasil & laporan**, pilih sesi, lalu **Koreksi** pada peserta. Halaman khusus mendukung navigasi siswa/soal, filter belum dinilai, gambar, rubrik, bobot, dan progres. Nilai nol harus diisi `0`; kolom kosong berarti belum dinilai. Perubahan baru tersimpan setelah server mengonfirmasi.

Navigasi keluar saat draft berubah meminta konfirmasi; penutupan tab memakai peringatan browser. Jika revisi bertabrakan, muat versi server untuk rekonsiliasi. Bagian tanpa konflik digabungkan; untuk soal yang sama pilih nilai server atau perubahan sendiri, lalu simpan kembali. Jangan menutup tab sebelum draft penting diterima server. Hasil yang sudah terbit memerlukan penarikan publikasi sebelum koreksi diubah.

## Hasil, laporan dan remedial

Rekap memisahkan poin PG dan manual. Nilai akhir dihitung `(poin diperoleh / poin maksimum) × 100`, hanya setelah dikumpulkan dan koreksi lengkap. Nilai nol berbeda dari belum tersedia.

Di **Hasil & laporan**, **Unduh Excel kelas** tetap menyediakan ringkasan nilai seperti sebelumnya. Untuk melihat jawaban per soal, gunakan **Pratinjau rekap lengkap** untuk memilih siswa dan memeriksa nomor soal, pertanyaan, gambar soal (jika ada), jawaban, serta skor; tampilan memakai kartu agar soal dan gambar mudah dibaca. **Unduh Excel lengkap** menambahkan lembar **Jawaban per soal** berisi detail setiap siswa dan soal. PDF individual memuat jawaban, kunci/rubrik, skor, catatan, gambar, dan riwayat percobaan. Laporan guru dapat berisi kunci; bagikan sesuai kebutuhan.

Untuk remedial, tutup sesi sumber dan selesaikan koreksi peserta terpilih. Pilih **Buat remedial**, peserta, serta durasi. Peserta menerima PIN baru. Riwayat nilai sebelumnya tetap tersedia; sesi sumber yang memiliki sesi turunan tidak boleh dihapus.

## Akun dan riwayat

Pengelola dapat membuat akun individual, memberi kelas/mapel (gunakan `*` untuk seluruh mapel di kelas itu), mengubah peran, dan menonaktifkan akun. Perubahan akun/penugasan mencabut sesi masuk lama. Guru hanya mengakses kelas/mapel yang ditugaskan, melihat penugasan sendiri, dan mengganti kata sandi setelah memverifikasi kata sandi lama. Kata sandi baru minimal 12 karakter.

Riwayat memuat pelaku, waktu, tindakan sesi serta perubahan skor sebelum/sesudah. Daftar dibatasi 200 tindakan terbaru, dengan pencarian dan 20 tindakan per halaman. Akun guru biasa hanya melihat tindakannya sendiri; pengelola melihat seluruh tindakan. Ini autentikasi aplikasi yang sudah tersedia, bukan integrasi Supabase Auth multisekolah.

## Menjalankan dan memverifikasi lokal

### Perubahan lokal auth/PWA (belum dideploy)

Saat refresh, skeleton tampil sampai server memverifikasi sesi. Gangguan koneksi
menampilkan **Coba lagi**, bukan dianggap logout. Error pemuatan modul dapat
dicoba ulang tanpa memeriksa identitas dari awal. Jika logout gagal, aplikasi
menyatakan sesi server mungkin masih aktif dan menyediakan percobaan ulang.

Pembaruan aplikasi tidak memuat ulang tab otomatis. Selesaikan ujian dan simpan
draft koreksi sebelum menerapkan versi baru; semua tab harus menyatakan aman.
Panel **Informasi versi** membedakan commit frontend dari metadata backend.

Peserta yang memerlukan refresh offline menekan **Siapkan salinan offline** saat
online, menyimpan kode pemulihan secara pribadi, lalu memastikan indikator siap.
Kode diperlukan setelah reload dan bukan pengganti PIN/login server. Tanpa izin
penyimpanan persisten/media lengkap, jangan mengandalkan refresh offline; unduh
draft cadangan. Pengumpulan tetap harus dikonfirmasi server. Lihat
[verifikasi dan batas perangkat](AUTH_PWA_VERIFICATION.md).

```sh
npm run migrate:qa
npm run test:modules
npm run build
npm run test:modules:browser
npm run test:teacher
npm run test:live
```

Migrasi lokal memakai `npm run migrate:local`. Kedua perintah migrasi menolak URL nonloopback dan nama database di luar daftar local/QA. Suite modul menggunakan siswa contoh, tidak mengimpor berkas daftar siswa sebenarnya. API/browser QA menggunakan database lokal yang terpisah dari data ujian pengguna.

## Prasyarat rilis

Terapkan seluruh rantai migrasi secara berurutan: baseline `20261130105201`, modul guru `20261130151245`, lalu jadwal `20261130170000`, sebelum backend yang bergantung padanya dirilis. Endpoint Edge Function mengimpor modul server baru; deploy frontend saja tidak cukup. Untuk perubahan berikutnya, lakukan backup serta verifikasi restore, penerapan migrasi dan Edge Function, lalu frontend Cloudflare Pages, dan uji akun guru serta satu alur siswa pada lingkungan tujuan.

Menurut [checklist rilis](RELEASE_CHECKLIST.md), migrasi/reseed dan deployment produksi/demo sudah dicatat setelah penerimaan lokal awal. Catatan ini tidak diperiksa ulang terhadap layanan dalam pembaruan dokumentasi 1 Desember 2026. Pilot, beban dan restore backup tetap terbuka; deployment bukan persetujuan pilot.
