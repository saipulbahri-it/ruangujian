# Rilis ujian Pancasila IV-A

Target pengguna: ujian peserta sungguhan pada `https://ruang-ujian-sd.pages.dev` (produksi, branch `main`) dan `https://staging.ruang-ujian-sd.pages.dev` (preview, branch `staging`), 30 November 2026 pukul 21.00 WIB. Domain `ruang-ujian.pages.dev` dipakai aplikasi lain dan ditolak Cloudflare, sehingga proyek Pages baru dibuat dengan nama `ruang-ujian-sd`. Proyek lama tetap tersedia sebagai fallback.

## Paket soal

- [x] Impor dokumen `bank-soal/sd/Soal_SAS_Pendidikan_Pancasila_IV-A_2026.docx`.
- [x] Pertahankan urutan 40 soal: 30 PG, 5 isian, 5 uraian.
- [x] Pertahankan urutan opsi A–D meski dokumen menyusun A/C dan B/D dalam dua kolom.
- [x] Sertakan empat gambar pada soal 4, 12, 14, dan 26; gambar header tidak diimpor.
- [x] Pisahkan kunci dan rubrik dari dokumen kunci. Bagian kunci yang juga tertanam pada akhir dokumen soal tidak masuk payload peserta.
- [x] Validasi skor maksimum 80; PG maksimal 30 dan tertulis maksimal 50.
- [x] Impor produksi: 1 paket ujian dan 4 media tanpa `DELETE`/`DROP`.
- [ ] Guru memeriksa seluruh soal, gambar, kunci, rubrik, dan durasi sebelum membuka sesi produksi.

Checksum SHA-256 sumber: `78f4f473a01927184a4fd0a69b9c84fa1667c9aa27f748735ba6c81112be341c`. Importer menghasilkan data dan SQL di `.private/import/`, yang diabaikan Git. Dokumen asli dan kunci tidak disalin ke `public/` atau bundle frontend.

## Implementasi dan pengujian lokal

- [x] Cloudflare Pages static export + Pages Functions sebagai proxy API.
- [x] Backend TypeScript untuk Supabase Edge Functions dan PostgreSQL.
- [x] Skema privat `ruang_ujian`, RLS aktif; hak akses `anon`/`authenticated` dicabut.
- [x] Login guru dan PIN individual peserta, cookie HttpOnly, revocation PIN, serta pembatasan percobaan login.
- [x] Sesi draft/open/closed; roster dibuat guru dan kartu akses diunduh sebelum sesi dibuka.
- [x] Timer server, revisi jawaban, transaksi dengan row lock, dan submit idempoten.
- [x] Bukti pengumpulan hanya setelah commit database; retry identik mengembalikan bukti yang sama.
- [x] Koneksi putus: jawaban lokal dipertahankan; konflik tidak menimpa data server otomatis.
- [x] Jawaban terlambat ditolak; finalisasi setelah tenggat hanya memakai data yang telah diterima server.
- [x] Skor PG server, koreksi manual, publikasi setelah lengkap, dan ekspor arsip JSON guru.
- [x] Lint, typecheck, build static, 15 regresi demo serta 7 pengujian API/browser/PostgreSQL lokal.
- [x] Perbaikan review: database uji terisolasi, salinan lokal tetap berisi jawaban setelah submit, autosave tidak mematikan input, origin pengujian eksplisit.
- [x] Pemisahan env `local`, `qa`, dan `production` beserta database dan kredensial guru masing-masing.
- [x] Screenshot guru desktop, soal bergambar mobile, dan bukti pengumpulan ditinjau di `.local/qa-live/`.

Profil `qa` memakai PostgreSQL 14 database `ruang_ujian_qa` pada port 55436, bukan proyek Supabase terkelola. Profil `local` memakai `ruang_ujian_local`; keduanya memiliki kredensial guru sendiri. `scripts/local-api.ts` memilih file `.private/local.vars` atau `.private/qa.vars` melalui `RUANG_UJIAN_ENV`, tidak membaca URL database produksi, dan menolak target selain kedua database uji. Tujuh skenario live mencakup: isolasi database; API auth/akses silang/revisi/idempotensi/koreksi/publikasi; browser siswa offline/refresh/submit/salinan lokal; autosave tanpa kehilangan fokus; CSRF/submit paralel/tenggat/revocation; UI guru; serta pemeriksaan skema/RLS.

## Deployment produksi dan preview

- [x] Supabase project `hyegkcsezfiawhudctor`; migrasi menghasilkan 9 tabel di schema `ruang_ujian` dengan RLS aktif.
- [x] Koneksi DB memakai transaction pooler `aws-1-ap-southeast-1.pooler.supabase.com:6543`; direct DB tidak terjangkau dari Mac.
- [x] Edge Function `ruang-ujian-api` di-deploy dengan `--no-verify-jwt` karena proxy Pages tidak mengirim header Authorization.
- [x] Rahasia produksi disimpan di `.private/production.vars` dan secret Supabase Edge; file produksi tidak memuat URL database. File `local`/`qa` juga terabaikan Git dan tidak ada kredensial terlacak di repo.
- [x] `app_config` produksi memakai origin `https://ruang-ujian-sd.pages.dev`.
- [x] Cloudflare Pages project `ruang-ujian-sd` terhubung ke `saipulbahri-it/ruangujian`, production branch `main`, auto deploy aktif.
- [x] Build command `npm run build`, output `out`, secret `SUPABASE_API_URL` diset untuk Production dan Preview.
- [x] Verifikasi produksi: `/api/health` `{"ok":true}`, login guru berhasil, daftar ujian 40 soal/90 menit, gambar `HTTP 200 image/jpeg`, origin asing ditolak.
- [x] Preview/staging memakai database Supabase yang sama dengan produksi; sesi, peserta, dan hasil bersama.
- [x] Kode `ecc5a40` sudah di-push ke `dev`, `main`, dan `staging`; Production dan Preview mendeploy otomatis dan menyajikan aset commit tersebut.
- [ ] Uji alur peserta lengkap (masuk, autosave, submit, bukti) di produksi dan preview setelah roster dibuat.
- [ ] Uji ekspor, backup/restore, kapasitas peserta, koreksi, dan publikasi pada proyek tujuan.
- [ ] Masukkan roster peserta sebenarnya, simpan kartu akses dengan aman, dan pastikan hanya guru berwenang menerima akses guru.
- [ ] Guru menyetujui pilot sebelum membuka sesi produksi. Jangan membuka sesi hanya karena jam target sudah tiba.

## Catatan operasi

Sesi dimulai sebagai draft. PIN hanya tampil saat dibuat atau diganti, dan disimpan sebagai hash dalam database. Penggantian PIN mencabut sesi login peserta, tetapi mempertahankan jawaban. Finalisasi guru setelah sesi ditutup tidak memasukkan jawaban lokal yang belum diterima server. Arsip JSON adalah fitur awal; Excel/PDF dan remedial belum diimplementasikan pada backend ini.

Pengembangan lokal: `npm run dev:api` memakai `.private/local.vars`, database `ruang_ujian_local`, dan origin `http://localhost:3000`; jalankan `npm run dev` untuk frontend. Uji QA menyerupai Pages: `npm run dev:api:qa` memakai `.private/qa.vars`, database `ruang_ujian_qa`, dan origin `http://127.0.0.1:8788`, lalu `npm run build` dan `npm start -- --binding SUPABASE_API_URL=http://127.0.0.1:8791`. Port 8790 dikhususkan untuk profil `local`. Akses guru lokal, QA, dan produksi berturut-turut ada di `.private/teacher-local.txt`, `.private/teacher-qa.txt`, dan `.private/teacher-production.txt`. Semua tidak masuk Git dan tidak boleh dicetak ke log.

Token akses sementara Supabase dan Cloudflare dibuat 30 November 2026 dan kedaluwarsa 7 Desember 2026. Situs dan deploy otomatis lewat Git tidak bergantung pada token lokal; administrasi melalui Wrangler CLI atau Supabase CLI memerlukan token baru setelah masa berlaku habis.
