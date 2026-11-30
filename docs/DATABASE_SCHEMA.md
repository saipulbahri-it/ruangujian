# Skema Database Ruang Ujian

## Catatan migrasi dan operasi terbaru

- `exam_sessions.scheduled_at` nullable bigint menetapkan waktu awal akses dalam epoch milidetik; aturan join/start ditegakkan backend menggunakan waktu server.
- Runner lokal dan fase migrasi reseed berbagi `scripts/migration-history.ts`. Skema lama yang lengkap dapat diadopsi ke `ruang_ujian.schema_migrations` tanpa mengulang DDL/backfill; skema parsial ditolak.
- Reseed memakai fingerprint snapshot yang dihitung PostgreSQL, diperiksa ulang setelah exclusive lock dalam transaksi penghapusan yang sama. Perubahan data sejak backup menolak operasi.
- `ruang_ujian.operational_reseed_receipts` dibuat hanya saat operasi reseed dan menyimpan identitas backup yang sudah dipakai. Tabel ini menggunakan RLS dan tidak tersedia bagi `PUBLIC`, `anon`, atau `authenticated`.
- Backup format lama yang hanya memiliki checksum berkas tidak lagi cukup untuk reseed; operator wajib mengambil snapshot baru. Backup bukan bukti bahwa restore telah diuji.

Status: model konseptual target berdasarkan [PRD](PRD.md). Implementasi awal single-school berada di `supabase/migrations/20261130105201_live_exam_postgresql.sql` dan `server/schema.sql`: skema privat `ruang_ujian`, RLS aktif, tanpa akses anon/authenticated. Implementasi ini mencakup paket soal, media, sesi, roster, sesi autentikasi aplikasi, percobaan/jawaban, koreksi, hasil dan audit; cakupan target akademik/multi-sekolah di bawah belum lengkap. PostgreSQL lokal sudah diuji; proyek Supabase tujuan belum dimigrasi.

## Kelompok entitas

| Kelompok | Tabel yang direncanakan | Relasi utama |
|---|---|---|
| Institusi dan akses | `schools`, `users`, `roles`, `school_memberships` | Pengguna memiliki keanggotaan dan peran pada sekolah |
| Periode | `academic_years`, `semesters` | Semester berada dalam tahun ajaran sekolah |
| Akademik | `teachers`, `students`, `classrooms`, `enrollments`, `subjects`, `teaching_assignments` | Enrollment menghubungkan siswa dan kelas; penugasan menghubungkan guru, kelas, dan mapel |
| Bank soal | `question_banks`, `questions`, `question_options`, `question_versions` | Soal memiliki opsi dan riwayat versi |
| Ujian | `exams`, `exam_questions` | Ujian memiliki snapshot soal, bobot, opsi, dan kunci versi terbit |
| Sesi | `exam_sessions`, `exam_participants` | Sesi menentukan jadwal dan roster peserta sah |
| Pengerjaan | `exam_attempts`, `student_answers` | Peserta memiliki percobaan; setiap percobaan memiliki jawaban per soal |
| Penilaian | `corrections`, `exam_results` | Koreksi terikat jawaban; hasil terikat percobaan |
| Audit | `audit_logs` | Mencatat pelaku, aksi, objek, dan waktu perubahan penting |

## Aturan integritas

- Gunakan primary key dan foreign key untuk setiap relasi; data yang terisolasi sekolah membawa `school_id`.
- Relasi antartabel harus menolak pasangan dari sekolah berbeda, melalui constraint yang sesuai dan otorisasi server/RLS.
- Peserta unik per pasangan sesi dan siswa. Nomor percobaan unik per peserta; jawaban unik per pasangan percobaan dan snapshot soal.
- Jawaban hanya boleh mengacu pada soal dalam ujian percobaan tersebut.
- Snapshot ujian terbit bersifat tetap; perubahan bank soal tidak mengubah ujian yang sedang berjalan.
- Skor manual yang belum dinilai memakai `NULL`; skor nol adalah penilaian sah. Skor harus berada antara nol dan bobot maksimum.
- Submit menyimpan status final, waktu penerimaan, dan bukti pengumpulan secara atomik. Riwayat remedial tetap dipertahankan.
- Revisi jawaban mendukung penolakan penulisan usang; idempotency key harus terikat pelaku dan operasi.

## Keamanan dan indeks

Pisahkan akses soal yang terlihat siswa dari kunci dan data koreksi internal. RLS tidak boleh memberi siswa hak baca kunci jawaban. Simpan PIN/token dengan mekanisme verifikasi yang aman, bukan teks mentah.

Rencanakan indeks untuk sekolah, penugasan guru, sesi, peserta, status percobaan, dan filter laporan. Kebijakan penghapusan serta retensi harus menjaga arsip hasil dan jejak audit sesuai keputusan sekolah.

## Pekerjaan berikutnya

Definisikan kamus kolom, enum status, transisi yang diizinkan, mapping pengguna ke Supabase Auth, aturan penghapusan, serta matriks kebijakan RLS. Implementasikan melalui migrasi di `supabase/` dan uji isolasi antaraktor/sekolah.

## Penambahan modul guru

Migrasi berurutan: `supabase/migrations/20261130151245_teacher_workspace_modules.sql`, setelah baseline `20261130105201`. `server/schema.sql` tetap merepresentasikan baseline; gunakan seluruh rantai migrasi untuk database baru.

- `teacher_accounts` dan `teaching_assignments`: akun individual, hash kata sandi, role/status, scope kelas/mapel. `auth_sessions.teacher_id` nullable untuk kompatibilitas akun pengelola awal.
- `classrooms` dan `students`: master kelas IV-A, nomor unik per kelas, status aktif dan revision. Peserta sesi menyimpan snapshot identitas dan `student_id` opsional.
- `exams.bank_id, version, archived`: grup bank dengan versi unik immutable. Sesi menunjuk ID versi tertentu.
- `exam_sessions.archived,parent_id,kind,run_no`: arsip dan hubungan sesi duplikasi/remedial. `participants.source_participant_id` menghubungkan peserta ke percobaan sebelumnya.
- `audit_logs.actor_id,actor_name,details_json`: identitas pelaku serta perubahan sebelum/sesudah. PIN dan hash kata sandi tidak dimasukkan dalam rincian audit.

Tabel privat memakai RLS, tanpa hak untuk PUBLIC, anon, authenticated. Server mengakses PostgreSQL melalui koneksi backend dan memeriksa izin setiap permintaan; klien tidak membaca tabel melalui Data API. Indeks disediakan untuk relasi guru/siswa/sesi sumber dan audit terbaru. Migrasi ini sudah diuji lokal/QA; penerapan produksi merupakan langkah rilis terpisah.
