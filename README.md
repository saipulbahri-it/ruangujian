# Ruang Ujian

Ruang Ujian adalah platform ujian digital mobile-first untuk sekolah dasar.
Proyek ini menyediakan alur login peserta, pengerjaan ujian, monitoring guru,
koreksi jawaban, rekap nilai, serta ekspor laporan.

> Status: MVP dan modul guru sudah dideploy. Persetujuan pilot produksi,
> uji kapasitas, dan latihan restore backup masih menjadi gate rilis.

## Fitur utama

### Peserta

- Masuk menggunakan kode sesi, nomor peserta, dan PIN individu.
- Mengerjakan soal satu demi satu atau melalui navigasi soal.
- Menyimpan jawaban lokal dengan sinkronisasi ke server.
- Mempertahankan draft saat koneksi putus; pemulihan refresh offline memerlukan
  persiapan snapshot terenkripsi, media lengkap dan kode pemulihan lokal.
- Meninjau jawaban sebelum pengumpulan final.
- Melihat bukti pengumpulan setelah server menerima jawaban.

### Guru

- Mengelola master kelas dan peserta.
- Membuat, mengarsipkan, dan melihat versi bank soal.
- Membuat sesi ujian dan kartu akses peserta.
- Membuka, menutup, menduplikasi, atau membuat sesi remedial.
- Memantau progres peserta dan status pengumpulan.
- Mengoreksi jawaban tertulis dengan skor dan catatan.
- Melihat rekap nilai serta mengunduh Excel dan PDF.
- Mengelola akun guru, penugasan kelas/mapel, dan riwayat tindakan.

### Auth, PWA dan identitas build

Perubahan lokal terbaru menambahkan skeleton pemeriksaan sesi, shell PWA offline,
pembaruan aman lintas tab, serta pemulihan percobaan terenkripsi. Panel
**Informasi versi** menampilkan identitas frontend dan backend secara terpisah.
Perubahan ini belum dideploy. Batas dan bukti pengujian ada di
[verifikasi auth/PWA](docs/AUTH_PWA_VERIFICATION.md) dan
[identitas build](docs/BUILD_VERSION.md).

## Stack teknologi

| Bagian | Teknologi |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript |
| Styling | Tailwind CSS |
| Komponen UI | Base UI dan komponen bergaya shadcn/ui |
| Backend | TypeScript API handler |
| Database | PostgreSQL |
| Pengujian | Playwright dan axe-core |
| Frontend hosting | Cloudflare Pages |
| Package manager | npm |

## Struktur proyek

```text
.
├── src/               Aplikasi Next.js, komponen, dan utilitas
├── server/            Handler API, autentikasi, dan akses database
├── scripts/           Import data, setup akun, dan migrasi
├── supabase/          Migrasi PostgreSQL
├── tests/             Pengujian demo, live, guru, dan modul
├── bank-soal/         Dokumen soal sumber (tidak dilacak Git)
├── docs/              PRD, arsitektur, API, dan rencana pengembangan
└── public/            Aset statis dan font
```

## Persyaratan

- Node.js 22 atau lebih baru
- npm
- PostgreSQL
- Google Chrome untuk Playwright
- Python 3 bila menggunakan importer soal `.docx`

## Menjalankan secara lokal

1. Instal dependensi:

```sh
npm ci
```

2. Siapkan profil lokal dan database PostgreSQL lokal sebelum migrasi:

```sh
npm run setup:access
```

Konfigurasi dibuat di `.private/local.vars`. Jangan menyalin nilai rahasianya
ke Git atau log.

3. Jalankan migrasi dan backend:

```sh
npm run migrate:local
npm run dev:api
```

4. Pada terminal lain, jalankan frontend:

```sh
npm run dev
```

Buka:

- Peserta: `http://localhost:3000/`
- Guru: `http://localhost:3000/guru`

## Profil lingkungan

| Profil | Frontend | Backend | Database |
| --- | --- | --- | --- |
| Local | `http://localhost:3000` | Port 8790 | `ruang_ujian_local` |
| QA | `http://127.0.0.1:8788` | Port 8791 | `ruang_ujian_qa` |
| Demo | `https://demo.ruang-ujian-sd.pages.dev` | Edge Function demo | Supabase terpisah dari produksi |
| Production / staging / dev | Cloudflare Pages | Edge Function produksi | Database Supabase bersama |

File `.private/`, `.local/`, kata sandi, konfigurasi database, dan berkas
`.vars` tidak dilacak Git. Jangan menulis kredensial ke source code, README,
log, atau dokumentasi.

## Build dan pemeriksaan

```sh
npm run lint
npm run typecheck
npm run build
```

### Pengujian

```sh
npm test
npm run test:live
npm run test:teacher
npm run test:modules
npm run test:modules:browser
npm run test:build-info
npm run test:pwa:unit
npm run test:offline:unit
npm run build
TEACHER_TEST_PRODUCTION=1 npm run test:teacher
npm run test:pwa
```

| Perintah | Lingkup |
| --- | --- |
| `npm test` | Regresi aplikasi dalam mode demo |
| `npm run test:live` | Alur ujian API dan browser pada database QA |
| `npm run test:teacher` | Workspace dan interaksi guru |
| `npm run test:modules` | API, database, Excel, dan PDF |
| `npm run test:modules:browser` | Browser pada modul guru dengan API QA |
| `npm run test:build-info` | Metadata publik, pemisahan frontend/backend, tanpa database |
| `npm run test:pwa:unit` | Precache, worker, cache privat dan koordinasi versi sintetis |
| `npm run test:offline:unit` | Enkripsi, media, read-back dan kegagalan penyimpanan sintetis |
| `npm run test:pwa` | Instalasi emulasi, offline dan pemulihan pada preview produksi tanpa database |

Hasil Playwright disimpan di `test-results/`. Bukti lokal dan hasil pemeriksaan
tambahan disimpan di `.local/`, yang tidak dilacak Git.

Untuk menjaga roster QA sehari-hari, pengujian dapat diarahkan ke instance
PostgreSQL sementara melalui `TEST_DATABASE_URL`. Nama database tetap harus
`ruang_ujian_qa`, dengan guard yang menolak target produksi. Backend API profil
QA mengikuti override ini. Pada suite live, gunakan `LIVE_TEST_API_PORT` bila
port 8791 sudah dipakai; server yang sudah berjalan tidak dipakai ulang.

`scripts/reseed-real-exam.ts` adalah operasi pemeliharaan destruktif, **bukan
perintah pengujian**. Operasi ini memerlukan backup dan konfirmasi target;
jangan menjalankannya untuk menyiapkan fixture pengujian.

## Deployment

Migrasi PostgreSQL berada di `supabase/migrations/`. Sebelum rilis, lakukan
urutan berikut:

1. Buat dan verifikasi backup database.
2. Terapkan migrasi pada lingkungan target.
3. Deploy perubahan backend.
4. Deploy frontend Cloudflare Pages.
5. Uji login guru, monitoring, koreksi, dan satu alur peserta.

Frontend saja tidak cukup untuk fitur backend baru. Perubahan migrasi dan
backend harus diterapkan sebelum fitur modul guru dibuka ke produksi.

Lihat [checklist rilis](docs/RELEASE_CHECKLIST.md) untuk daftar verifikasi
dan batas penerimaan rilis.

## Status saat ini

- Backend dan database lokal/QA tersedia untuk pengujian.
- Alur peserta, koreksi, rekap, dan modul guru telah memiliki pengujian lokal/QA.
- Migrasi dan deployment produksi/demo sudah dilakukan; lihat checklist
  untuk riwayat dan status gate yang masih terbuka.
- Frontend dan backend produksi belum dianggap siap untuk pilot kelas.
- Pengujian perangkat fisik, pembaca layar, beban serentak, backup/restore,
  dan pilot dengan siswa asli masih diperlukan.
- Multi-sekolah, Supabase Auth, integrasi e-Rapor, dan fitur AI belum menjadi
  bagian implementasi MVP saat ini.

Rincian penerimaan dan bukti pengujian tersedia di:

- [Panduan modul guru](docs/TEACHER_MODULE_GUIDE.md)
- [Rencana dan bukti modul guru](docs/TEACHER_MODULE_PLAN.md)
- [Checklist UI/UX](docs/UI_UX_CHECKLIST.md)

## Dokumentasi

- [Product Requirements Document](docs/PRD.md)
- [Arsitektur](docs/ARCHITECTURE.md)
- [Skema database](docs/DATABASE_SCHEMA.md)
- [Spesifikasi API](docs/API_SPECIFICATION.md)
- [Panduan UI/UX](docs/UI_UX_GUIDELINES.md)
- [Roadmap pengembangan](docs/DEVELOPMENT_ROADMAP.md)
- [Daftar tugas](docs/TASKS.md)
- [Rencana auth, skeleton shadcn/ui dan PWA](docs/AUTH_PWA_PLAN.md)
- [Checklist rilis](docs/RELEASE_CHECKLIST.md)

Catatan akses operator di `docs/AKSES.md` bersifat lokal dan diabaikan Git.

## Kontribusi

1. Buat branch dari `main`.
2. Pastikan perubahan mencakup pengujian yang sesuai.
3. Jalankan lint, typecheck, dan build sebelum membuat pull request.
4. Jangan mengirim dokumen soal asli, kunci jawaban, kredensial, data siswa,
   file `.env`, atau hasil Playwright.
