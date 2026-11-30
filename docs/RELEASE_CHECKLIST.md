# Rilis ujian Pancasila IV-A

Target pengguna: ujian peserta sungguhan pada `https://ruang-ujian.pages.dev`, 30 November 2026 pukul 21.00 WIB. Dokumen ini mencatat hasil lokal dan pekerjaan produksi yang belum selesai. Belum dinyatakan siap dipakai peserta.

## Paket soal

- [x] Impor dokumen `bank-soal/sd/Soal_SAS_Pendidikan_Pancasila_IV-A_2026.docx`.
- [x] Pertahankan urutan 40 soal: 30 PG, 5 isian, 5 uraian.
- [x] Pertahankan urutan opsi A–D meski dokumen menyusun A/C dan B/D dalam dua kolom.
- [x] Sertakan empat gambar pada soal 4, 12, 14, dan 26; gambar header tidak diimpor.
- [x] Pisahkan kunci dan rubrik dari dokumen kunci. Bagian kunci yang juga tertanam pada akhir dokumen soal tidak masuk payload peserta.
- [x] Validasi skor maksimum 80; PG maksimal 30 dan tertulis maksimal 50.
- [ ] Guru memeriksa seluruh soal, gambar, kunci, rubrik, dan durasi sebelum membuka sesi produksi.

Checksum SHA-256 sumber: `78f4f473a01927184a4fd0a69b9c84fa1667c9aa27f748735ba6c81112be341c`. Importer menghasilkan data dan SQL di `.private/import/`, yang diabaikan Git. Dokumen asli dan kunci tidak disalin ke `public/` atau bundle frontend.

## Implementasi dan pengujian lokal

- [x] Cloudflare Pages static export + Pages Functions sebagai proxy API.
- [x] Backend TypeScript untuk Supabase Edge Functions dan PostgreSQL.
- [x] Skema privat `ruang_ujian`, RLS aktif; hak akses `anon`/`authenticated` dicabut. Data tidak diekspos melalui Supabase Data API.
- [x] Login guru dan PIN individual peserta, cookie HttpOnly, revocation PIN, serta pembatasan percobaan login.
- [x] Sesi draft/open/closed; roster dibuat guru dan kartu akses diunduh sebelum sesi dibuka.
- [x] Timer server, revisi jawaban, transaksi dengan row lock, dan submit idempoten.
- [x] Bukti pengumpulan hanya setelah commit database; retry identik mengembalikan bukti yang sama.
- [x] Koneksi putus: jawaban lokal dipertahankan; konflik tidak menimpa data server otomatis.
- [x] Jawaban terlambat ditolak; finalisasi setelah tenggat hanya memakai data yang telah diterima server.
- [x] Skor PG server, koreksi manual, publikasi setelah lengkap, dan ekspor arsip JSON guru.
- [x] Lint, typecheck, build static, 15 regresi demo serta 5 pengujian API/browser/PostgreSQL lokal.
- [x] Screenshot guru desktop, soal bergambar mobile, dan bukti pengumpulan ditinjau di `.local/qa-live/`.

Pengujian lokal menggunakan PostgreSQL 14 pada port 55436, bukan proyek Supabase terkelola. Lima skenario live mencakup: API auth/akses silang/revisi/idempotensi/koreksi/publikasi; browser siswa offline/refresh/submit; CSRF/submit paralel/tenggat/revocation; UI guru; serta pemeriksaan skema/RLS. Keberhasilan lokal belum membuktikan perilaku runtime Edge produksi.

## Gerbang deployment yang masih terbuka

- [ ] Akses admin proyek Supabase tujuan tersedia. `.env.local` mengarah ke `hyegkcsezfiawhudctor`, tetapi plugin menolak akses proyek itu; koneksi hanya menampilkan organisasi `SaibaPNA`. Publishable key tidak cukup untuk migrasi/deployment.
- [ ] Biaya proyek diperiksa untuk organisasi tujuan; biaya nonnol disetujui sebelum membuat proyek.
- [ ] Buat proyek Supabase Ruang Ujian yang terpisah, lalu verifikasi status sehat.
- [ ] Terapkan migrasi di `supabase/migrations/` pada proyek tujuan yang sudah diverifikasi.
- [ ] Impor `.private/import/catalog.sql`, verifikasi jumlah soal/media dan akses anonim, lalu jalankan advisor Supabase.
- [ ] Buat akses produksi memakai `node scripts/setup-access.mjs --production` dan `node scripts/prepare-server-config.mjs`.
- [ ] Terapkan `.private/import/app-config.sql` hanya ke proyek Ruang Ujian; jangan tampilkan secret pada log/chat.
- [ ] Deploy `supabase/functions/ruang-ujian-api/` bersama dependensi `server/` dan `src/lib/live-types.ts`. Function memakai autentikasi aplikasi sendiri; gateway JWT boleh dimatikan untuk endpoint login ini.
- [ ] Buat/verifikasi Pages project `ruang-ujian`, set binding `SUPABASE_API_URL` ke URL function tersebut, dan deploy `out/` + Functions.
- [ ] Uji HTTP/HTTPS, login, cookie, soal/gambar, autosave dan submit/retry pada domain produksi.
- [ ] Uji ekspor dan pemulihan backup, kapasitas peserta yang direncanakan, serta koreksi/publikasi pada proyek tujuan.
- [ ] Masukkan roster peserta sebenarnya, simpan kartu akses dengan aman, dan pastikan hanya guru berwenang menerima akses guru.
- [ ] Guru menyetujui pilot sebelum membuka sesi produksi. Jangan membuka sesi hanya karena jam target sudah tiba.

## Catatan operasi

Sesi dimulai sebagai draft. PIN hanya tampil saat dibuat atau diganti, dan disimpan sebagai hash dalam database. Penggantian PIN mencabut sesi login peserta, tetapi mempertahankan jawaban. Finalisasi guru setelah sesi ditutup tidak memasukkan jawaban lokal yang belum diterima server. Arsip JSON adalah fitur awal; Excel/PDF dan remedial belum diimplementasikan pada backend ini.

Untuk uji lokal yang sudah disiapkan di Mac ini: `npm run dev:api`, lalu `npm run build` dan `npm start -- --binding SUPABASE_API_URL=http://127.0.0.1:8790`. Buka `http://127.0.0.1:8788`. Akses guru lokal berada pada `.private/teacher-local.txt`, tidak masuk Git. Pengujian mengasumsikan database lokal diinisialisasi dengan `server/schema.sql` dan `.private/import/catalog.sql`.
