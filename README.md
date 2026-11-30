# Ruang Ujian

Platform ujian sekolah dengan frontend Next.js/Tailwind untuk Cloudflare Pages dan backend Supabase Edge Functions/PostgreSQL. Proyek Pages `ruang-ujian-sd` terhubung ke GitHub: produksi `https://ruang-ujian-sd.pages.dev` (branch `main`), preview `https://staging.ruang-ujian-sd.pages.dev` (branch `staging`). Hostname `ruang-ujian.pages.dev` dipakai pihak lain. Keduanya memakai Supabase project `hyegkcsezfiawhudctor`.

## Alur ujian nyata

- `/`: peserta masuk dengan kode sesi, nomor peserta, dan PIN individual dari guru.
- `/ujian`: konfirmasi identitas, pengerjaan satu soal per layar, jawaban lokal dan sinkronisasi server, tinjau, lalu bukti pengumpulan.
- `/guru`: login guru, tinjau soal/kunci, buat roster dan sesi, unduh kartu akses, buka/tutup sesi, monitoring, koreksi dan publikasi nilai.

Paket asli Pancasila IV-A 2026/2027 berisi 40 soal (30 PG, 5 isian, 5 uraian) dan empat gambar soal. Kunci disimpan di server terpisah dari payload siswa. Durasi awal 90 menit dapat diatur guru saat membuat sesi. Alur sudah diuji dengan PostgreSQL lokal dan diverifikasi di Supabase produksi untuk health, login guru, daftar soal, serta gambar. Ujian peserta lengkap masih menunggu roster dan persetujuan guru.

## Pengembangan

Gunakan Node.js 22+, npm, serta PostgreSQL untuk pengujian API lokal.

```sh
npm ci
npm run import:exam
node scripts/setup-access.mjs
npm run dev:api
```

Importer membutuhkan dua dokumen asli di `bank-soal/sd/`, yang sengaja tidak masuk Git. Data hasil impor dan akses guru disimpan di `.private/`, juga diabaikan Git. Database lokal pada Mac pengembangan memakai port 55436, skema `ruang_ujian`, dan diinisialisasi dengan `server/schema.sql` serta `.private/import/catalog.sql`.

Di terminal lain:

```sh
npm run build
npm start -- --binding SUPABASE_API_URL=http://127.0.0.1:8790
```

Buka `http://127.0.0.1:8788`. Akses guru lokal tersimpan di `.private/teacher-local.txt`. Jangan memakai kredensial lokal untuk produksi.

`npm run dev` menjalankan frontend Next.js pada port 3000, tanpa proxy API. Untuk workspace demo iterasi pertama, gunakan `npm run dev:demo`; data demo hanya tersimpan dalam browser dan tidak dikirim ke server. Mode produksi tidak merilis halaman demo bank soal/pembuat draft/simulasi.

## Pemeriksaan

```sh
npm run lint
npm run typecheck
npm run build
npm run test:live
npm test
```

`test:live` menjalankan lima skenario API/browser/PostgreSQL melalui port 8788 dan backend lokal 8790. `npm test` menjalankan 15 regresi demo pada port 3100. Playwright memakai Google Chrome lokal. Bukti gambar berada di `.local/qa-live/` dan `.local/qa/`; trace kegagalan berada di `test-results/`. Jangan menjalankan build dan dev/test Next.js secara bersamaan karena keduanya memakai `.next/`.

## Deployment dan batas saat ini

Ikuti [checklist rilis](docs/RELEASE_CHECKLIST.md). Migrasi PostgreSQL berada di `supabase/migrations/`; backend membaca `SUPABASE_DB_URL` yang disediakan Supabase Edge. Config autentikasi aplikasi berada di skema privat `ruang_ujian.app_config`. Pages hanya memerlukan URL backend pada binding `SUPABASE_API_URL`; kredensial database tidak pernah masuk frontend.

Tersedia koreksi PG server, koreksi tertulis manual, publikasi dan ekspor arsip JSON. Excel/PDF, remedial, isolasi multi-sekolah, Supabase Auth untuk akun guru individual, pemulihan backup teruji, dan uji kapasitas produksi masih merupakan pekerjaan berikutnya. Login guru awal memakai satu akun pengelola yang dilindungi password; akses siswa memakai roster dan PIN individual.

## Dokumentasi

- [PRD](docs/PRD.md)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Skema database](docs/DATABASE_SCHEMA.md)
- [UI/UX](docs/UI_UX_GUIDELINES.md)
- [Spesifikasi API](docs/API_SPECIFICATION.md)
- [Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Task plan](docs/TASKS.md)
- [Checklist UI/UX Tailwind](docs/UI_UX_CHECKLIST.md)
- [Checklist rilis](docs/RELEASE_CHECKLIST.md)

Dokumen rancangan awal tetap menjadi acuan pengembangan; implementasi iterasi ujian nyata memiliki cakupan yang dijelaskan dalam checklist rilis. Paket Word/PDF dan prototipe historis berada di branch `docs/prd`.
