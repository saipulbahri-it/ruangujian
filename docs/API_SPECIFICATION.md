# Spesifikasi API Ruang Ujian

Status per 1 Desember 2026: API operasional diimplementasikan pada `server/api.ts` dan `server/teacher-modules.ts` untuk Supabase Edge, dengan pengujian lokal/QA. Riwayat deployment backend dasar dan modul guru tersedia di [checklist rilis](RELEASE_CHECKLIST.md); ketersediaan endpoint produksi tidak diperiksa ulang dalam pembaruan dokumen ini. Perubahan backend tetap memerlukan deployment Edge terpisah dari Pages. Daftar kebutuhan target [PRD](PRD.md) dipisahkan dari kontrak yang diimplementasikan.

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

## Penyempurnaan kontrak target

Endpoint operasional sudah memiliki sesi cookie, pemeriksaan Origin untuk mutasi, validasi payload, pembatasan login dan kode kesalahan. Lengkapi contoh request/response, pagination/filter serta pemetaan endpoint target PRD ke kontrak aktual. CRUD master/bank soal dan laporan yang sudah tersedia dirinci di bagian modul guru berikut. Verifikasi perubahan kontrak melalui pengujian otorisasi, konflik dan retry.

## Modul guru tambahan — 30 November 2026

Implementasi dan penerimaan lokal: [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Panduan penggunaan: [TEACHER_MODULE_GUIDE.md](TEACHER_MODULE_GUIDE.md). Semua endpoint berikut memerlukan cookie guru, dan POST memerlukan Origin aplikasi yang sesuai. Guru individual dibatasi penugasan kelas/mapel; administrasi akun hanya untuk pengelola.

| Metode | Endpoint `/api` | Data / hasil utama |
|---|---|---|
| POST | `/teacher/login` | `{ username?: string, password }`; username kosong memakai akun bootstrap lama |
| GET | `/teacher/me` | `id, name, role, assignments[]` |
| POST | `/teacher/me/password` | `currentPassword, password`; verifikasi lama dan cabut seluruh sesi akun |
| GET/POST | `/teacher/classrooms` | Daftar kelas yang dapat diakses / pengelola menambahkan `{name}` |
| GET | `/teacher/students?classroom=IV-A` | Master siswa beserta status dan revision |
| POST | `/teacher/students` | `{students:[{id?,code,name,classroom,active?,revision?}],updateExisting?}`; validasi seluruh batch sebelum perubahan |
| GET/POST | `/teacher/accounts` | Daftar aman tanpa hash / simpan `id?,username,name,password?,role,active,assignments[]`; ubah akun mencabut sesi |
| GET | `/teacher/audit` | Maksimal 200 terbaru, pelaku dan rincian; guru hanya tindakan sendiri |
| GET/POST | `/teacher/banks` | Versi terbaru tiap bank / paket pertama |
| GET/POST | `/teacher/banks/:id` | Snapshot versi / simpan versi baru dengan `version` yang sesuai head |
| GET | `/teacher/banks/:id/versions` | Versi yang dapat diakses |
| POST | `/teacher/banks/:id/archive` | `{archived:0|1}`; arsip seluruh versi bank |
| POST | `/teacher/media` | `{examId,mime,base64}`; PNG/JPEG/WebP, maksimal 2 MB decoded |
| GET | `/teacher/sessions/:id/readiness` | `canOpen,openReasons,canPublish,publishReasons,participants,started,incomplete,pending` |
| POST | `/teacher/sessions/:id/archive` | `{archived:0|1}`; menolak sesi terbuka |
| POST | `/teacher/sessions/:id/duplicate` | `{kind:'duplicate'|'remedial',duration?,participantIds?}`; kartu PIN sekali tampil |
| GET | `/teacher/sessions/:id/results` | Snapshot soal/kunci, poin PG/manual, pending, nilai 0–100 atau null, riwayat nilai sumber |

Body paket: `title,subject,classroom,duration,version?,questions[],answerKey`. Soal berisi `id,number,type,prompt,options,maxScore,media:[{id,alt}]`. Kunci per ID berisi `correctIndex` untuk PG atau `rubric` untuk soal tertulis. Penyimpanan versi tidak mengubah snapshot sesi lama. Gambar hanya dapat dibaca guru yang berwenang atau peserta pada snapshot yang mereferensikannya.

Pembuatan sesi lama menerima `studentId` opsional pada tiap peserta. Server memeriksa master aktif beserta kecocokan kelas, nama, dan nomor; identitas kemudian disalin ke snapshot peserta. Remedial membutuhkan sesi sumber tertutup, peserta sudah mengumpulkan, dan koreksi lengkap. Jawaban/nilai sumber tetap tersedia.

Konflik koreksi menggunakan `GRADE_CONFLICT`, konflik paket `BANK_CONFLICT`, dan konflik master `STUDENT_CONFLICT` dengan status 409. Klien mempertahankan draft saat konflik dan meminta versi terbaru untuk rekonsiliasi. Konflik paket menolak simpan tanpa mengubah sesi lama. Nilai manual mengikuti bobot maksimum per soal sampai 100; publikasi tetap memerlukan koreksi lengkap.

### Jadwal dan konkurensi

- `exam_sessions.scheduled_at` berisi batas awal masuk/mulai berupa epoch milidetik, atau `NULL` untuk perilaku tanpa jadwal.
- Join memverifikasi kredensial terlebih dahulu. Sebelum jadwal, kredensial benar menghasilkan HTTP 409 `SESSION_NOT_STARTED` dengan `detail.scheduledAt` dan `detail.serverNow`; kredensial salah tetap menghasilkan 401 tanpa metadata jadwal.
- `POST /attempts/start` mengunci sesi dan memeriksa waktu server, termasuk untuk cookie siswa yang sudah ada. Login sesi tertutup tetap dapat dipakai untuk mengambil bukti pengumpulan.
- Login guru individual mengunci akun sampai penerbitan sesi selesai. Perubahan akun/sandi diserialkan sebelum autentikasi agar pencabutan sesi tidak terlewati login paralel dan tidak terjadi deadlock upgrade lock.
- Pelanggaran constraint SQL dipetakan setelah rollback: `23505` menjadi 409 `DUPLICATE`, `23503` menjadi 400 `INVALID_REFERENCE`. SQL, hash, dan detail internal database tidak dikirim ke klien.
