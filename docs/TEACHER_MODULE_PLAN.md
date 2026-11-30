# Implementasi modul guru

Tanggal mulai: 30 November 2026. Target: delapan modul guru bekerja dengan API PostgreSQL, UI shadcn yang sudah tersedia, dan pengujian lokal. Deployment serta migrasi produksi tidak termasuk eksekusi lokal ini.

| Task | Modul | Penerimaan | Status |
|---|---|---|---|
| G01 | Fondasi data dan akses | Migrasi privat, RLS, scope penugasan guru, data lama tetap terbaca, pengujian menolak database produksi | Selesai lokal/QA |
| G02 | Peserta dan kelas | Master kelas/siswa, tambah/edit/nonaktifkan, impor Excel dengan preview/duplikat, roster dapat digunakan kembali | Selesai lokal/QA |
| G03 | Bank soal | Paket/soal/kunci/rubrik/bobot/gambar, versi baru immutable, arsip dan pratinjau, sesi lama tidak berubah | Selesai lokal/QA |
| G04 | Sesi ujian | Daftar aktif/arsip, duplikasi, checklist pembukaan dan kesiapan publikasi, server menolak transisi tidak sah | Selesai lokal/QA |
| G05 | Koreksi | Halaman khusus kompatibel static export, navigasi siswa/soal, gambar/progres, draft aman, pemulihan konflik tanpa menimpa nilai terbaru | Selesai lokal/QA |
| G06 | Monitoring | Ringkasan, pencarian/filter, progres server, pembaruan terakhir dan penanda data lama | Selesai lokal/QA |
| G07 | Hasil/laporan | Rekap 0–100 dengan status belum dinilai, PG/manual, unduhan Excel kelas dan PDF individual | Selesai lokal/QA |
| G08 | Akun dan riwayat | Akun individual, penugasan kelas/mapel, pencabutan sesi, audit aktor dan perubahan nilai/tindakan | Selesai lokal/QA |
| G09 | Remedial | Sesi/percobaan baru terkait sumber, riwayat nilai dan jawaban awal dipertahankan | Selesai lokal/QA |
| G10 | Penerimaan | API nyata pada PostgreSQL QA, isolasi akun, file Excel/PDF dibuka kembali, browser desktop/mobile, lint/typecheck/build | Selesai lokal/QA |

## Keputusan implementasi

- Implementasi tetap satu sekolah. Penugasan individual dibatasi kelas dan mata pelajaran di server. Pengelola utama yang sudah tersedia menjadi administrator bootstrap; akun guru baru memakai username dan kata sandi individual.
- Paket soal menyimpan versi immutable. Pengeditan menghasilkan ID versi baru; sesi yang ada tetap menunjuk paket versinya.
- Nama dan nomor peserta pada sesi adalah snapshot. Master siswa dapat berubah tanpa mengubah identitas pada bukti ujian sebelumnya.
- Remedial membuat sesi dan peserta baru yang menunjuk sumber sebelumnya. Data sumber yang sudah memiliki remedial tidak boleh dihapus.
- Nilai 0 berbeda dari belum dinilai. Rekap final 0–100 hanya ditampilkan ketika koreksi lengkap; server tetap menentukan publikasi.
- Tidak mengimpor berkas siswa sebenarnya atau menjalankan migrasi produksi otomatis. Fixture pengujian memakai siswa contoh.

## Bukti historis penerimaan lokal/QA — 30 November 2026

- `npm run test:modules`: 11 skenario lulus pada PostgreSQL QA; scope akun dan versi terbaru, pencabutan sesi, duplikat master, snapshot, nilai/remedial, gambar, RLS, PG delapan pilihan, serta Excel/PDF.
- `npm run test:modules:browser`: 5 skenario lulus pada API QA nyata. Impor/master roster, duplikasi/arsip, bank/gambar/versi, konflik/draft/koreksi/unduhan/remedial, akun individual.
- Lima halaman modul diperiksa pada 320, 390 dan 1440 px tanpa overflow halaman. Axe tidak menemukan pelanggaran aturan WCAG 2 A/AA dan 2.1 AA yang dijalankan.
- Excel hasil unduhan dibuka kembali; nilai 0, 100 dan kosong diperiksa. PDF contoh serta hasil unduhan browser dirender ke PNG dan ditinjau visual: Unicode, nilai nol, pemenggalan halaman, jawaban panjang.
- Migrasi sudah diterapkan pada `ruang_ujian_qa` dan `ruang_ujian_local`. Smoke login + enam endpoint modul pada port 3000 lulus.
- `npm run test:teacher`: 10 skenario lulus, termasuk sesi terbaru diarsipkan, monitoring/filter, koreksi, draft/konflik, PIN, keyboard, responsif dan teks 200%.
- `npm run test:live`: 7 skenario lulus (40 soal asli, gambar, offline, refresh, autosave/fokus, CSRF, konkurensi submit, koreksi/publikasi dan RLS).
- `npm test`: 15 skenario demo lulus. Login peserta/guru pada 320/390/768/1440 px lulus tanpa overflow, tombol masuk terlihat, axe nol pelanggaran yang diuji.
- Lint, typecheck dan build static export lulus. Total 48 skenario unik lulus; dua alur master/koreksi diulang setelah perbaikan terakhir. Kolom skor halaman koreksi terlihat pada viewport desktop 1440 × 1000 tanpa melewati PG.
- Lima halaman modul pada port 3000 dibuka ulang melalui login lokal: HTTP 200, navigasi/judul sesuai, tanpa error JavaScript.
- Log, screenshot dan ekspor contoh: `.local/module-verification/`. Tidak memuat kredensial pada log yang dibuat implementasi ini.

## Batas verifikasi dan rilis

Pada akhir implementasi lokal/QA awal, produksi belum dimigrasikan atau di-deploy dan berkas siswa sebenarnya belum diimpor. Batas tersebut menjelaskan cakupan bukti historis di atas.

Pembaruan dokumentasi 1 Desember 2026: [checklist operasi](RELEASE_CHECKLIST.md#reseed-semua-env--jadwal-dikonfirmasi-pengguna) mencatat migrasi/reseed pada local, QA, demo dan produksi, impor 31 siswa, akun individual beserta penugasan, dan deployment backend/frontend berikutnya. Catatan itu juga memuat pengujian jadwal setelah suite awal; total 48 skenario di atas bukan inventaris suite terbaru. Layanan dan hasil tes tidak diperiksa ulang dalam pembaruan dokumen ini.

Pengujian perangkat fisik, pembaca layar, beban serentak, restore backup dan pilot tetap belum dinyatakan lulus. Sistem masih satu sekolah dengan akun individual dan akun bootstrap pengelola; Supabase Auth multisekolah belum diimplementasikan. Sumber modul dan perbaikan review sudah masuk Git; deployment backend tidak otomatis mengikuti push Pages dan harus dicatat pada checklist. Lihat [panduan modul](TEACHER_MODULE_GUIDE.md) untuk operasi serta urutan rilis.
