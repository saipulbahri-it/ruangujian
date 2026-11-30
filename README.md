# Ruang Ujian

Platform ujian sekolah dengan frontend Next.js/Tailwind untuk Cloudflare Pages dan backend Supabase Edge Functions/PostgreSQL. Proyek Pages `ruang-ujian-sd` terhubung ke GitHub: produksi `https://ruang-ujian-sd.pages.dev` (branch `main`), preview `https://staging.ruang-ujian-sd.pages.dev` (branch `staging`). Hostname `ruang-ujian.pages.dev` dipakai pihak lain. Keduanya memakai Supabase project `hyegkcsezfiawhudctor`.

## Alur ujian nyata

- `/`: peserta masuk dengan kode sesi, nomor peserta, dan PIN individual dari guru.
- `/ujian`: konfirmasi identitas, pengerjaan satu soal per layar, jawaban lokal dan sinkronisasi server, tinjau, lalu bukti pengumpulan.
- `/guru`: login guru, tinjau soal/kunci, buat roster dan sesi, unduh kartu akses, buka/tutup sesi, monitoring, koreksi dan publikasi nilai.

Paket asli Pancasila IV-A 2026/2027 berisi 40 soal (30 PG, 5 isian, 5 uraian) dan empat gambar soal. Kunci disimpan di server terpisah dari payload siswa. Durasi awal 90 menit dapat diatur guru saat membuat sesi. Alur sudah diuji dengan PostgreSQL lokal dan diverifikasi di Supabase produksi untuk health, login guru, daftar soal, serta gambar. Ujian peserta lengkap masih menunggu roster dan persetujuan guru.

## URL dan akses login

| Profil       | Halaman peserta                             | Halaman guru                                    | Kata sandi guru                   |
| ------------ | ------------------------------------------- | ----------------------------------------------- | --------------------------------- |
| `production` | `https://ruang-ujian-sd.pages.dev/`         | `https://ruang-ujian-sd.pages.dev/guru`         | `.private/teacher-production.txt` |
| `preview`    | `https://staging.ruang-ujian-sd.pages.dev/` | `https://staging.ruang-ujian-sd.pages.dev/guru` | `.private/teacher-production.txt` |
| `local`      | `http://localhost:3000/`                    | `http://localhost:3000/guru`                    | `.private/teacher-local.txt`      |
| `qa`         | `http://127.0.0.1:8788/`                    | `http://127.0.0.1:8788/guru`                    | `.private/teacher-qa.txt`         |

Production dan Preview memakai database serta `app_config` yang sama, sehingga kata sandi guru produksi berlaku untuk keduanya. File kata sandi berada di `.private/` dan sengaja tidak masuk Git; jangan menyalin nilainya ke README, log, atau tiket. Untuk peserta, buka halaman peserta lalu masukkan **kode sesi**, **nomor peserta**, dan **PIN individual** dari kartu akses yang diunduh guru di `/guru`. Sesi produksi belum berisi roster asli; jangan memakai kode sesi uji `18E09B20` untuk ujian nyata.

## Pengembangan

Gunakan Node.js 22+, npm, serta PostgreSQL pada `127.0.0.1:55436`. Tiga profil lingkungan tidak saling memakai file atau database:

| Profil                 | Frontend                                    | Backend lokal                             | Database                        | Origin                             |
| ---------------------- | ------------------------------------------- | ----------------------------------------- | ------------------------------- | ---------------------------------- |
| `local`                | `.env.local`                                | `.private/local.vars` (`:8790`)           | `ruang_ujian_local`             | `http://localhost:3000`            |
| `qa` (testing/demo/QA) | `NEXT_PUBLIC_APP_MODE=demo` dari Playwright | `.private/qa.vars` (`:8791`)              | `ruang_ujian_qa`                | `http://127.0.0.1:8788`            |
| `production`           | secret Cloudflare Pages                     | `.private/production.vars` → `app_config` | Supabase `hyegkcsezfiawhudctor` | `https://ruang-ujian-sd.pages.dev` |

File `.dev.vars` hanya kompatibilitas lama untuk Wrangler dan tidak berisi URL database. `SUPABASE_DB_URL` produksi hanya ada sebagai secret Supabase Edge, bukan di file mana pun dalam repo.

Siapkan lingkungan:

```sh
npm ci
npm run import:exam
npm run setup:access
npm run setup:access:qa
npm run dev:api
```

Importer membutuhkan dua dokumen asli di `bank-soal/sd/`, yang sengaja tidak masuk Git. Data hasil impor, kata sandi guru, dan file `.vars` disimpan di `.private/`, juga diabaikan Git. Kedua database lokal diinisialisasi dari `server/schema.sql` dan `.private/import/catalog.sql`. `assertSafeDatabaseUrl` menolak target produksi, host Supabase, dan database selain `ruang_ujian_local`/`ruang_ujian_qa`.

Untuk pengembangan lokal dengan Pages di port 3000:

```sh
npm run dev:api
npm run dev
```

Untuk menyerupai Pages pada profil QA:

```sh
npm run dev:api:qa
npm run build
npm start -- --binding SUPABASE_API_URL=http://127.0.0.1:8791
```

Buka `http://127.0.0.1:8788`. Akses guru lokal ada di `.private/teacher-local.txt`, QA di `.private/teacher-qa.txt`, produksi di `.private/teacher-production.txt`. Jangan memakai kredensial satu profil untuk profil lain. Untuk origin selain default, set `LOCAL_APP_ORIGIN` saat menjalankan `dev:api`.

`npm run dev:demo` memakai `NEXT_PUBLIC_APP_MODE=demo`; data demo hanya tersimpan di browser dan tidak mengirim ke server. Mode produksi tidak merilis halaman demo.

## Pemeriksaan

```sh
npm run lint
npm run typecheck
npm run build
npm run test:live
npm test
```

`test:live` memakai profil `qa` dan menjalankan tujuh skenario API/browser/PostgreSQL melalui port 8788 dan backend lokal 8791 dengan database `ruang_ujian_qa`. Port 8790 hanya untuk profil `local`. `npm test` menjalankan 15 regresi demo pada port 3100 dengan profil `qa`. Playwright memakai Google Chrome lokal. Bukti gambar berada di `.local/qa-live/` dan `.local/qa/`; trace kegagalan berada di `test-results/`. Jangan menjalankan build dan dev/test Next.js secara bersamaan karena keduanya memakai `.next/`.

## Deployment dan batas saat ini

Ikuti [checklist rilis](docs/RELEASE_CHECKLIST.md). Migrasi PostgreSQL berada di `supabase/migrations/`; backend produksi membaca `SUPABASE_DB_URL` yang disediakan Supabase Edge. Config autentikasi aplikasi berada di skema privat `ruang_ujian.app_config`, disiapkan dari `.private/production.vars` yang tidak memuat URL database. Pages hanya memerlukan URL backend pada binding `SUPABASE_API_URL`; kredensial database tidak pernah masuk frontend.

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
