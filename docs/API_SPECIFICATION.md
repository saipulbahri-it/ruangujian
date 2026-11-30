# Spesifikasi API Ruang Ujian

Status: daftar kebutuhan target berdasarkan [PRD](PRD.md). Endpoint operasional awal sudah diimplementasikan pada `server/api.ts` untuk Supabase Edge dan diuji di PostgreSQL lokal. Rincian API aktif di bawah berbeda dari daftar kebutuhan target; belum di-deploy ke produksi.

## API operasional awal

- `POST /api/teacher/login`, `POST /api/teacher/logout`: sesi akun pengelola dengan cookie HttpOnly.
- `POST /api/exam/join`, `GET /api/student/me`, `POST /api/student/logout`: akses roster/PIN individual.
- `POST /api/attempts/start`, `GET /api/attempts/:id`: mulai/resume milik peserta.
- `POST /api/attempts/:id/answers`: autosave dengan revision.
- `POST /api/attempts/:id/submit`: finalisasi atomik dengan idempotencyKey dan bukti.
- `POST /api/attempts/:id/finalize-expired`: finalisasi hanya data yang sudah diterima server setelah tenggat/penutupan.
- `GET /api/media/:id`: media soal dengan autentikasi dan cakupan percobaan.
- `GET /api/teacher/exams`, `GET /api/teacher/exams/:id`: katalog dan soal/kunci privat guru.
- `GET/POST /api/teacher/sessions`, `POST /api/teacher/sessions/:id/status`: sesi/roster dan buka/tutup.
- `GET /api/teacher/sessions/:id/participants`: monitoring.
- `POST /api/teacher/participants/:id/reset-pin`: ganti PIN dan cabut sesi login.
- `GET /api/teacher/attempts/:id`, `POST /api/teacher/attempts/:id/grade`, `POST /api/teacher/attempts/:id/finalize`: koreksi dan finalisasi guru.
- `POST /api/teacher/sessions/:id/publish`, `POST /api/teacher/sessions/:id/unpublish`: penerbitan/penarikan nilai.
- `GET /api/teacher/sessions/:id/export`: arsip JSON jawaban, bukan Excel/PDF.

Mutasi memerlukan JSON dan header Origin domain aplikasi yang sesuai. Login diverifikasi server; hasil belum terbit tidak dikirim ke siswa. Jenis payload frontend/backend berada di `src/lib/live-types.ts`.

## Endpoint yang direncanakan

| Metode | Path | Pengguna dan fungsi |
|---|---|---|
| POST | `/api/exam/join` | Siswa: validasi kode sesi dan akses individual |
| POST | `/api/attempts` | Siswa: mulai percobaan yang diizinkan |
| GET | `/api/attempts/:id/questions` | Pemilik percobaan: ambil snapshot soal tanpa kunci |
| PATCH | `/api/attempts/:id/answers` | Pemilik percobaan: sinkronisasi jawaban dengan revisi |
| POST | `/api/attempts/:id/submit` | Pemilik percobaan: pengumpulan final yang idempoten |
| GET | `/api/sessions/:id/monitor` | Guru yang ditugaskan/admin sekolah: monitoring |
| POST | `/api/exams` | Guru yang ditugaskan: membuat ujian |
| PATCH | `/api/sessions/:id` | Guru yang berwenang: mengubah sesi |
| PATCH | `/api/corrections/:id` | Guru yang berwenang: menyimpan skor dan catatan |
| POST | `/api/results/publish` | Guru yang berwenang: menerbitkan hasil lengkap |
| GET | `/api/reports/excel` | Guru/admin yang berwenang: ekspor sesuai cakupan |
| GET | `/api/reports/:id/pdf` | Pengguna yang berwenang: laporan individual/halaman cetak |

## Aturan lintas endpoint

- Semua permintaan memvalidasi input, identitas, sekolah, dan kepemilikan/penugasan pada server.
- Join memerlukan kode sesi, identitas peserta, dan PIN/token individual; pesan penolakan tidak membocorkan daftar siswa.
- Waktu server menentukan durasi dan tenggat. Sesi tertutup atau percobaan final menolak mutasi di luar pengecualian resmi.
- Autosave menyertakan identitas soal dan revisi; server mengembalikan revisi yang diterima atau konflik. Penulisan usang tidak boleh diam-diam menimpa jawaban terbaru.
- Submit memakai idempotency key yang terikat peserta dan payload. Retry yang sama mengembalikan bukti yang sama; penggunaan ulang dengan payload berbeda ditolak.
- Submit memfinalisasi data dalam transaksi dan mengembalikan ID bukti, ID percobaan, status, serta waktu penerimaan.
- Kunci jawaban dan data internal penilaian tidak masuk respons pengerjaan siswa.
- Ekspor memeriksa cakupan data dan mencatat audit. Nilai belum terbit tidak tersedia melalui akses hasil siswa.

## Rancangan kesalahan

Gunakan respons JSON dengan `error.code`, `error.message`, dan ID permintaan untuk penelusuran tanpa data sensitif. Rencanakan HTTP 400 untuk payload tidak valid, 401 untuk sesi autentikasi tidak valid, 403 untuk akses ditolak, 404 untuk objek tidak tersedia, 409 untuk konflik revisi/status/idempotensi, dan 429 untuk pembatasan percobaan akses.

## Sebelum implementasi

Tentukan kontrak request/response tiap endpoint, sesi autentikasi siswa, proteksi CSRF bila memakai cookie, pagination/filter, batas ukuran payload, rate limit, dan kode kesalahan bisnis. Tambahkan kontrak baca hasil siswa serta CRUD akademik/bank soal yang masih belum dirinci dalam daftar awal PRD. Verifikasi kontrak melalui pengujian otorisasi, konflik, dan retry.
