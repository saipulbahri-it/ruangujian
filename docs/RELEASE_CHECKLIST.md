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
- [ ] Terapkan migrasi modul guru dan uji Excel/PDF, remedial, koreksi serta publikasi pada proyek tujuan.
- [ ] Uji backup/restore dan kapasitas peserta pada proyek tujuan.
- [ ] Masukkan roster peserta sebenarnya, simpan kartu akses dengan aman, dan pastikan hanya guru berwenang menerima akses guru.
- [ ] Guru menyetujui pilot sebelum membuka sesi produksi. Jangan membuka sesi hanya karena jam target sudah tiba.

## Catatan operasi

### Demo terisolasi (30 November 2026)

- [x] Branch `demo` menyajikan <https://demo.ruang-ujian-sd.pages.dev> dengan database Supabase terpisah `whdknkbhbffrbkmpgsuz`.
- [x] Migrasi dasar dan modul guru diterapkan hanya pada demo; data produksi tidak disalin.
- [x] Secret Pages Preview `SUPABASE_API_URL_DEMO` diarahkan ke Edge Function demo dan deployment diulang.
- [x] Verifikasi awal demo: health/login/logout `200`, kata sandi salah `401`, origin asing `403`. Setelah reseed, identitas guru `nadia`, 31 siswa aktif dan penolakan masuk sebelum jadwal juga terverifikasi.
- [x] Kata sandi database demo dirotasi dan token setup sementara dicabut; nilai rahasia tidak dicantumkan dalam catatan ini.
- [ ] Pilot peserta lengkap, backup/restore, dan kapasitas demo belum diuji. Gate produksi/preview di atas tetap terbuka; verifikasi demo bukan persetujuan rilis produksi.

### Reseed semua env — jadwal dikonfirmasi pengguna

- [x] Pengguna memilih **Selasa, 1 Desember 2026 08.00 WIB**, bukan Senin, dan mengizinkan penghapusan sesi/jawaban lama setelah backup.
- [x] Snapshot data, kolom, indeks dan constraint keempat database disimpan dengan izin 0600 di `.private/reseed-dec01/backups/` sebelum migrasi/penghapusan.
- [x] Akun individual `nadia` ditugaskan ke IV-A, memakai hash tersendiri sesuai secret setiap env; nilai kata sandi tidak dicantumkan di Git.
- [x] Reseed paket asli 40 soal/4 gambar dan 31 siswa dari Excel; seluruh siswa aktif IV-A menjadi peserta, terhubung lewat `student_id`.
- [x] Sesi pengganti **FF1D5D6D** dibuat pada local, QA, demo dan produksi; produksi/staging/dev berbagi sesi yang sama di satu database.
- [x] `scheduled_at=1796086800000` ditegakkan saat join dan start, termasuk bagi sesi login yang sudah ada; mulai otomatis diizinkan saat waktu server mencapai jadwal.
- [x] 19 pengujian modul termasuk 8 regresi jadwal lulus hanya pada database QA; lint, typecheck, build juga lulus. Pengujian otomatis tidak dijalankan terhadap produksi.
- [x] Edge Functions diperbarui pada project demo dan produksi. Frontend melalui deploy langsung: demo `cc1dfa0b`, staging `f9c1b346`, dev `eb6d3391`, produksi `605bbcbf`.
- [x] Backend lokal/QA di-restart dan pembatas jadwalnya diverifikasi; kedua token sementara operasi (Supabase dan Cloudflare) dicabut dan file token dihapus.
- [x] Sumber modul guru, migrasi dan penjaga jadwal disertakan dalam perubahan Git ini. Riwayat deployment langsung di atas tetap dicatat sebagai working-tree deployment, bukan bukti bahwa backend mengikuti push Git secara otomatis.
- [ ] Restore backup, beban peserta, dan pilot end-to-end produksi tetap belum diverifikasi. Durasi adalah 90 menit dari mulai masing-masing peserta, bukan cutoff bersama pukul 09.30.

### Gerbang commit setelah review

- [x] Backup harus cocok dengan fingerprint data saat lock penghapusan sudah dipegang, dan tidak dapat dipakai ulang setelah reseed berhasil.
- [x] Runner migrasi bersama mencatat/adopsi skema lengkap; sumber soal tetap terpilih meskipun ada versi lebih tinggi yang diarsipkan.
- [x] Login paralel tidak melewati reset/pencabutan akun; pelanggaran constraint dipetakan setelah rollback tanpa membocorkan SQL atau data privat.
- [x] 97 pengujian lulus: 15 demo, 10 workspace guru, 60 modul, 7 live dan 5 browser modul. Pengujian database memakai instance sementara `127.0.0.1:55437/ruang_ujian_qa`, bukan database env berisi roster nyata.
- [x] Lint, typecheck, build dan pemeriksaan diff/rahasia dilakukan sebelum commit; `docs/AKSES.md`, spreadsheet, kartu akses dan `.private/` tidak dimasukkan ke Git.
- [x] Perbaikan backend pascareview sudah dideploy terpisah ke Edge Function demo versi 7 dan produksi versi 4. Rilis sumber `a205fe2` serta hasil rollout semua env dicatat di [catatan deployment 1 Desember 2026](DEPLOYMENT_20261201.md); push branch sendiri tetap tidak men-deploy Edge.

### Perbaikan login Safari — 1 Desember 2026

- [x] `AbortSignal.any()` dan `.timeout()` diganti dengan `AbortController` plus
  timer pada semua jalur request aplikasi; rincian dan batas verifikasi ada di
  [SAFARI_LOGIN.md](SAFARI_LOGIN.md).
- [x] Commit perbaikan didorong ke `dev`, `demo`, `staging`, dan `main`;
  `build-info.json` dipakai untuk memastikan keempat situs menyajikan commit itu.
- [ ] Uji pada iPhone pelapor selesai. WebKit Playwright bukan pengganti perangkat
  fisik, dan data situs dengan jawaban belum terkirim tidak boleh dihapus.

### Auth/PWA dan informasi versi — perubahan lokal berikutnya

- [x] Implementasi auth bersama, skeleton, fondasi PWA, koordinasi versi dan pemulihan terenkripsi tersedia pada sumber lokal; bukti ada di [AUTH_PWA_VERIFICATION.md](AUTH_PWA_VERIFICATION.md).
- [x] Panel [identitas versi](BUILD_VERSION.md) membedakan commit frontend dari metadata backend dan menandai sumber yang dimodifikasi/tidak diketahui.
- [ ] Commit/review rilis fitur ini, deployment frontend/backend dan konfigurasi metadata backend publik pada setiap env.
- [ ] Uji perangkat fisik Android/iOS, pembaca layar, retensi storage, pilot, beban dan restore backup. Hasil desktop tidak menutup gate ini.

Sesi dimulai sebagai draft. PIN hanya tampil saat dibuat atau diganti, dan disimpan sebagai hash dalam database. Penggantian PIN mencabut sesi login peserta, tetapi mempertahankan jawaban. Finalisasi guru setelah sesi ditutup tidak memasukkan jawaban lokal yang belum diterima server. Arsip JSON, Excel/PDF, akun guru individual dan remedial telah diimplementasikan
untuk verifikasi lokal/QA. Fitur-fitur tersebut belum menjadi syarat lulus rilis
produksi sampai migrasi, deploy, backup/restore dan pengujian lingkungan tujuan
dijalankan.

Pengembangan lokal: `npm run dev:api` memakai `.private/local.vars`, database `ruang_ujian_local`, dan origin `http://localhost:3000`; jalankan `npm run dev` untuk frontend. Uji QA menyerupai Pages: `npm run dev:api:qa` memakai `.private/qa.vars`, database `ruang_ujian_qa`, dan origin `http://127.0.0.1:8788`, lalu `npm run build` dan `npm start -- --binding SUPABASE_API_URL=http://127.0.0.1:8791`. Port 8790 dikhususkan untuk profil `local`. Akses guru lokal, QA, dan produksi berturut-turut ada di `.private/teacher-local.txt`, `.private/teacher-qa.txt`, dan `.private/teacher-production.txt`. Semua tidak masuk Git dan tidak boleh dicetak ke log.

Riwayat token: token akses sementara awal dibuat 30 November 2026 dengan tanggal kedaluwarsa yang direncanakan 7 Desember 2026. Catatan reseed di atas menyatakan kedua token operasi Supabase/Cloudflare dicabut dan file token dihapus; tanggal kedaluwarsa awal tidak membuktikan token masih aktif. Status token tidak diperiksa ulang pada pembaruan dokumen 1 Desember 2026. Situs dan deploy otomatis lewat Git tidak bergantung pada token lokal; administrasi berikutnya memerlukan kredensial aktif yang diverifikasi saat operasi.
