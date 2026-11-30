# Spesifikasi API Ruang Ujian

Status: rancangan kebutuhan API berdasarkan [PRD](PRD.md). Endpoint belum diimplementasikan; kontrak payload dan autentikasi belum final.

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
