# RUANG UJIAN

Catatan repositori: disalin dari `docs/PRD_Ruang_Ujian_v1.0.md` pada branch `docs/prd`. Berkas sumber S1–S4 dan versi Word/PDF berada di branch tersebut. Status prototipe di bawah adalah keterangan dalam dokumen sumber, bukan hasil verifikasi pada branch ini. Dokumen teknis pendamping di folder ini merupakan rancangan awal.

**Product Requirements Document (PRD) — Platform Ujian Digital Sekolah**

| Informasi | Keterangan |
|---|---|
| Versi | 1.0 |
| Tanggal | 30 November 2026 |
| Status | Draft untuk persetujuan |
| Platform | Responsive Web App / PWA (usulan) |
| Target awal | SD/MI; pilot kelas IV-A |
| Pengembangan | SMP, SMA, dan lembaga pendidikan |

## 1. Executive Summary

Ruang Ujian adalah platform ujian digital berbasis web yang membantu sekolah mengelola bank soal, menyelenggarakan ujian, mengumpulkan jawaban, melakukan koreksi, menghitung nilai, serta menyajikan laporan hasil belajar secara terintegrasi. Produk mengutamakan kemudahan siswa SD, efisiensi guru, dan pengelolaan terpusat. Penggunaan meliputi ulangan harian, asesmen formatif dan sumatif, SAS, STS, latihan, serta evaluasi pembelajaran lainnya.

## 2. Visi dan prinsip produk

Menjadi platform ujian digital sekolah yang sederhana, terjangkau, aman, dan mudah digunakan. Prinsip: mobile-first, ramah anak, hemat kuota, tidak wajib instalasi, mendukung perangkat berspesifikasi rendah, meminimalkan administrasi guru, serta melindungi data siswa.

## 3. Latar belakang dan masalah

Prototipe Panel Koreksi Guru sudah memiliki koreksi pilihan ganda, penilaian manual, ekspor Excel, dan pratinjau PDF. Namun, pengumpulan pada panel tersebut masih berbasis impor JSON, bukan alur server terintegrasi. Rencana sebelumnya mengusulkan sesi ujian berkode dan penyimpanan terpusat [S1–S3].

| Masalah | Solusi |
|---|---|
| Ujian kertas dan koreksi manual | Ujian digital, koreksi otomatis/semiotomatis |
| Jawaban tersebar dan berisiko hilang | Database terpusat, autosave dan sinkronisasi |
| Rekap manual | Excel seluruh siswa dan per siswa |
| Pengarsipan sulit | Pratinjau dan cetak/simpan PDF individual |
| UI mobile terlalu besar | Desain ringkas, satu soal per layar |
| Koneksi tidak stabil | Antrean offline dan status sinkronisasi |
| Monitoring peserta terbatas | Dashboard sesi dan status peserta |

## 4. Target pengguna

| Pengguna | Kebutuhan utama |
|---|---|
| Siswa | Masuk dengan mudah, mengerjakan, mengirim jawaban, melihat hasil pribadi |
| Guru | Menyusun soal, menjalankan sesi, monitoring, koreksi, publikasi dan laporan |
| Admin sekolah | Mengelola identitas sekolah, guru, siswa, kelas dan mata pelajaran |
| Super Admin (ekspansi) | Mengelola platform, institusi dan operasional tanpa akses otomatis ke jawaban siswa |

## 5. Tujuan dan indikator keberhasilan

| Indikator | Target usulan |
|---|---|
| Keberhasilan pengumpulan | ≥ 99,9% dari percobaan pengumpulan valid pada kondisi uji |
| Efisiensi koreksi | Pengurangan waktu kerja 70% dibanding proses awal yang diukur |
| Waktu masuk ujian | ≤ 30 detik setelah mendapat kode dan identitas akses |
| Kehilangan jawaban | 0 pada skenario penerimaan yang diuji |

Target di atas belum merupakan capaian aktual; definisi pengukuran dan baseline harus disepakati saat pilot.

## 6. Ruang lingkup dan prioritas

P0 = wajib untuk MVP; P1 = peningkatan berikutnya; P2 = ekspansi lanjutan.

| Prioritas | Modul |
|---|---|
| P0 | Autentikasi; data sekolah, guru, siswa, kelas, mapel; bank soal; sesi dan token; timer; autosave; monitoring; koreksi; remedial; Excel dan PDF |
| P1 | Impor Word/Excel, QR, Google Sign-In guru, 2FA admin, analisis butir soal, tipe soal tambahan |
| P2 | Multi-sekolah, AI, portal orang tua, integrasi e-Rapor, marketplace, adaptive assessment, white label |

MVP fokus pada satu sekolah. Aplikasi native, proctoring invasif, dan penilaian final otomatis oleh AI tidak termasuk MVP.

## 7. Role dan permission

| Hak akses | Super Admin | Admin sekolah | Guru | Siswa |
|---|---|---|---|---|
| Kelola platform | Ya | — | — | — |
| Kelola sekolah | Ya | Sendiri | — | — |
| Kelola guru | — | Ya | — | — |
| Kelola siswa/kelas | — | Ya | Terbatas | — |
| Buat soal dan ujian | — | — | Ya | — |
| Monitor sesi | — | Ya | Ya | — |
| Koreksi dan publikasi | — | — | Ya | — |
| Ekspor laporan | — | Ya | Ya | — |
| Mengerjakan ujian | — | — | — | Ya |
| Melihat hasil pribadi | — | — | — | Ya |

Guru hanya mengakses kelas dan mata pelajaran yang ditugaskan. Admin terbatas pada sekolahnya. Super Admin tidak otomatis berwenang membaca isi jawaban. Seluruh aturan ditegakkan di server.

## 8. Arsitektur informasi

- Platform: sekolah, pengaturan, audit log, layanan.
- Admin: dashboard, guru, siswa, kelas, mata pelajaran, laporan.
- Guru: dashboard, bank soal, ujian, sesi, monitoring, koreksi, laporan.
- Siswa: masuk, konfirmasi identitas, petunjuk, pengerjaan, tinjau, pengumpulan, hasil pribadi.

## 9. Functional Requirements

### 9.1 Autentikasi

| ID | Requirement | Prioritas |
|---|---|---|
| AUTH-01 | Login guru dan admin | P0 |
| AUTH-02 | Akses siswa melalui kode sesi, identitas dan PIN individual | P0 |
| AUTH-03 | Reset password guru/admin | P0 |
| AUTH-04 | Role-based access control | P0 |
| AUTH-05 | Logout dan pengakhiran sesi autentikasi | P0 |
| AUTH-06 | Google Sign-In guru | P1 |
| AUTH-07 | QR Code akses ujian | P1 |
| AUTH-08 | Autentikasi dua faktor admin | P1 |

### 9.2 Manajemen akademik

Admin mengelola profil/logo sekolah, tahun ajaran, semester, guru, siswa, rombongan belajar, mata pelajaran, penugasan, kenaikan kelas dan keaktifan. Data siswa minimal: ID internal, nama, nomor absen, kelas, status aktif. NIS/NISN hanya bila diperlukan.

### 9.3 Bank soal

Guru dapat membuat, mengedit, menduplikasi, mengelompokkan, menggunakan kembali dan mengarsipkan soal. Metadata mencakup mapel, tingkat kelas, materi, pertanyaan, pilihan jawaban, kunci, bobot, rubrik, media dan versi. Ujian memakai snapshot soal sehingga perubahan bank tidak mengubah ujian yang sudah diterbitkan.

| Jenis soal | Koreksi | Prioritas |
|---|---|---|
| Pilihan ganda | Otomatis | P0 |
| Isian singkat | Manual; aturan jawaban opsional | P0 |
| Uraian | Manual | P0 |
| Soal bergambar | Sesuai tipe dasar | P0 |
| Benar/salah, PG kompleks, menjodohkan | Otomatis | P1 |
| Drag and drop, audio | Sesuai tipe | P2 |

### 9.4 Exam Builder

| Konfigurasi | Contoh / aturan |
|---|---|
| Nama, tahun, semester | SAS Ganjil, 2026/2027 |
| Mata pelajaran dan kelas | Pendidikan Pancasila, IV-A |
| Jumlah dan bobot soal | 40 soal; dapat dikonfigurasi |
| Durasi dan jadwal | Contoh 90 menit; diatur guru |
| Token sesi | Unik, dapat dicabut/kedaluwarsa |
| Pengacakan soal/opsi | Opsional, urutan stabil per percobaan |
| Batas percobaan | Default 1; remedial atas izin guru |
| Publikasi | Manual setelah koreksi lengkap |

Guru dapat melakukan pratinjau sebagai siswa sebelum menerbitkan ujian. Validasi jumlah soal, bobot positif, kunci PG dan rubrik tertulis dilakukan sebelum publikasi.

### 9.5 Sesi ujian

Alur: Draft → Terjadwal → Berlangsung → Ditutup → Koreksi → Publikasi hasil. Guru dapat membuka, menutup, memperpanjang, membatalkan dan membuka ulang sesi. Sesi tertutup menolak pengumpulan baru kecuali melalui kebijakan pengecualian yang sah. Remedial membuat percobaan baru dan mempertahankan riwayat sebelumnya.

### 9.6 Pengerjaan siswa

1. Buka tautan Ruang Ujian dan masukkan kode sesi serta akses individual.
2. Konfirmasi identitas dan kelas; baca petunjuk.
3. Mulai ujian; jawab soal, tandai ragu-ragu, pindah nomor soal.
4. Periksa ringkasan jawaban dan soal kosong.
5. Konfirmasi pengumpulan final.
6. Terima bukti pengumpulan dari server dan lihat hasil ketika diterbitkan.

Nama dan nomor absen bukan autentikasi yang cukup. Validasi peserta terhadap daftar kelas dan PIN/token individual. Tidak diperlukan email pribadi siswa. Timer berbasis waktu server; pemuatan ulang tidak mengulang waktu. Pengumpulan final tidak dapat diubah siswa.

## 10. UI/UX Design Requirements

### 10.1 Design system

Arah visual: clean, modern, minimalis, ramah anak. Palet mempertahankan identitas hijau prototipe. Font: Plus Jakarta Sans, Inter, atau system UI.

| Token | Nilai |
|---|---|
| Primary | #174538 |
| Secondary | #367D66 |
| Accent | #DBF18F |
| Background | #F3F6EE |
| Text | #19362C |

### 10.2 Mobile-first

| Komponen | Standar desain |
|---|---|
| Lebar layar minimum | 320 px |
| Padding halaman | 12–16 px |
| Font pertanyaan / jawaban | 16–18 px / 16 px |
| Font informasi | 12–14 px |
| Tombol utama / target sentuh | 44–48 px / minimal 44 × 44 px |
| Jarak antartombol | 8 px |
| Radius | 8–12 px |
| Header | Ringkas, tampilkan mapel dan timer |
| Navigasi | Sticky bottom; nomor soal melalui bottom sheet |
| Scroll | Tanpa overflow horizontal halaman |
| Kontras teks normal | Minimal 4,5:1 |
| Tema awal | Light mode |

### 10.3 Konsep layar siswa (wireframe teks)

```text
RUANG UJIAN             45:00
Pendidikan Pancasila
Soal 1/40       12 dijawab
[ Progress bar ]  [Nomor soal]

1. Lambang sila pertama adalah ...
( ) A. Bintang
( ) B. Rantai
( ) C. Pohon beringin
( ) D. Kepala banteng
[ ] Ragu-ragu
Status: tersinkronisasi

[ Kembali ]         [ Lanjut ]
```

Satu soal per layar; seluruh kartu pilihan dapat disentuh. Navigasi nomor soal membedakan dijawab, ragu-ragu, kosong dan aktif melalui warna serta label/ikon. Soal panjang dapat digulir tanpa tertutup navigasi bawah. Konfirmasi pengumpulan menampilkan jumlah soal kosong dan ragu-ragu. Jangan menampilkan kunci atau nilai sementara saat ujian aktif.

## 11. Dashboard guru

Dashboard menyajikan sesi aktif, total peserta, belum mulai, sedang ujian, sudah mengumpulkan, status koneksi terakhir, progres, dan antrean koreksi. Filter berdasarkan sesi, kelas dan mapel. Contoh ilustrasi: 32 peserta, 24 mengumpulkan (75%), 6 sedang ujian, 2 belum mulai.

Aksi cepat: buat ujian, bank soal, koreksi, laporan. Guru dapat membuka/menutup sesi, memberi izin remedial individual, melihat detail peserta dan mengunduh laporan. Status koneksi didasarkan pada waktu aktivitas terakhir, bukan klaim pemantauan terus-menerus.

## 12. Koreksi dan penilaian

Pilihan ganda dinilai di server menggunakan kunci dan bobot snapshot. Guru melihat pertanyaan, jawaban, rubrik, skor maksimum dan catatan; koreksi manual tersimpan di database. Sistem menolak skor di luar rentang dan membedakan skor nol dari belum dinilai.

Konfigurasi SAS awal [S1–S3]: 30 soal PG × 1 poin = 30; 10 soal isian/uraian × maksimal 5 poin = 50. Total maksimum 80 poin.

**Nilai akhir = (skor perolehan / skor maksimum) × 100**, dibulatkan sesuai kebijakan sekolah (prototipe: bilangan bulat terdekat). Contoh: 25 + 40 = 65/80 → 81. Bobot dapat dikonfigurasi untuk ujian lain. Publikasi hanya setelah koreksi lengkap; perubahan nilai terbit memerlukan audit dan publikasi ulang.

## 13. Reporting dan export

### 13.1 Excel seluruh siswa

Format .xlsx wajib tersedia berdasarkan filter kelas, mapel, sesi, semester, tahun ajaran. Memuat identitas, skor PG, skor tertulis, total, nilai, status koreksi, dan status pengumpulan. Contoh data ilustratif:

| Absen | Nama | PG | Tertulis | Total | Nilai |
|---|---|---|---|---|---|
| 01 | Ahmad | 28 | 45 | 73 | 91 |
| 02 | Aisyah | 30 | 46 | 76 | 95 |
| 03 | Fatimah | 24 | 40 | 64 | 80 |
| 04 | Yusuf | 22 | 38 | 60 | 75 |

### 13.2 Excel per siswa

Workbook berisi sheet rekap identitas/nilai dan sheet rincian jawaban: nomor, tipe, soal, jawaban, skor, skor maksimum, catatan guru. Hasil remedial dapat dipilih per percobaan. Lindungi ekspor dari formula injection dengan memperlakukan teks pengguna sebagai teks literal.

### 13.3 PDF individual

Pratinjau sebelum cetak atau simpan PDF ukuran A4. Isi: identitas dan logo sekolah, tahun ajaran, nama/kelas siswa, mapel, sesi, skor per komponen, nilai, seluruh jawaban dan skor per soal, catatan guru, ruang tanda tangan opsional. Untuk SAS, semua 40 soal wajib tercantum. Kunci jawaban mengikuti kebijakan publikasi. MVP dapat memakai Print CSS; pembuatan PDF server-side merupakan opsi.

### 13.4 Analitik (P1)

Rata-rata, nilai tertinggi/terendah, distribusi, ketercapaian KKTP, kesulitan butir soal, rekomendasi remedial. Data harus sesuai filter dan hanya berdasarkan hasil yang memenuhi kriteria analitik.

## 14. Database Architecture

Database disiapkan untuk isolasi sekolah meskipun MVP satu sekolah.

| Entitas | Fungsi |
|---|---|
| schools, users, roles | Profil sekolah, akun, hak akses |
| school_memberships | Keanggotaan institusi |
| academic_years, semesters | Periode akademik |
| teachers, students | Profil guru dan siswa |
| classrooms, enrollments | Kelas dan keanggotaan |
| subjects, teaching_assignments | Mata pelajaran dan penugasan |
| question_banks, questions | Bank dan data soal |
| question_options, question_versions | Pilihan dan versi soal |
| exams, exam_questions | Konfigurasi dan snapshot ujian |
| exam_sessions, exam_participants | Sesi dan peserta sah |
| exam_attempts, student_answers | Percobaan dan jawaban |
| corrections, exam_results | Koreksi dan hasil |
| audit_logs | Riwayat aktivitas penting |

Relasi: sekolah → kelas → keanggotaan siswa; sekolah → bank soal → versi soal; ujian → snapshot soal dan sesi; sesi → peserta → percobaan → jawaban → koreksi; percobaan → hasil. Terapkan foreign key, school_id pada data terisolasi, unique constraint untuk percobaan dan jawaban, transaksi atomik untuk submit, serta indeks pada filter laporan.

## 15. Technical Architecture

| Layer | Rekomendasi |
|---|---|
| Frontend | Next.js, TypeScript |
| UI | Tailwind CSS, shadcn/ui |
| Backend | Next.js API / Supabase |
| Database | PostgreSQL |
| Authentication / authorization | Supabase Auth, Row Level Security |
| Realtime dan file storage | Supabase Realtime / Storage |
| Offline / PWA | IndexedDB, Service Worker, Web App Manifest |
| Excel | ExcelJS |
| PDF | Print CSS / PDF server-side |
| Hosting | Vercel |
| Monitoring dan source control | Sentry, GitHub |

Alur sistem: smartphone siswa / tablet guru / desktop admin → Next.js PWA melalui HTTPS → API dan business logic → layanan autentikasi, database, storage, realtime. Server menjadi sumber kebenaran untuk status sesi, waktu, hasil dan kunci jawaban. Pisahkan environment development, staging dan production; kelola secret di server. Kapasitas, biaya, batas layanan dan penempatan data perlu diverifikasi sebelum deployment.

## 16. API Requirements

| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/api/exam/join` | Validasi akses peserta |
| POST | `/api/attempts` | Mulai ujian |
| GET | `/api/attempts/:id/questions` | Ambil soal tanpa kunci |
| PATCH | `/api/attempts/:id/answers` | Autosave |
| POST | `/api/attempts/:id/submit` | Pengumpulan final |
| GET | `/api/sessions/:id/monitor` | Monitoring peserta |
| POST | `/api/exams` | Buat ujian |
| PATCH | `/api/sessions/:id` | Atur sesi |
| PATCH | `/api/corrections/:id` | Simpan koreksi |
| POST | `/api/results/publish` | Terbitkan nilai |
| GET | `/api/reports/excel` | Ekspor Excel |
| GET | `/api/reports/:id/pdf` | Laporan PDF |

Semua endpoint memvalidasi input, autentikasi, role dan kepemilikan data. Gunakan idempotency key, unique constraint, transaksi dan versioning pada pengumpulan serta autosave. Kesalahan harus menghasilkan kode dan pesan yang jelas tanpa membocorkan informasi internal. Endpoint PDF dapat mengembalikan data/halaman cetak pada MVP.

## 17. Offline dan autosave

1. Simpan setiap perubahan jawaban ke IndexedDB, terikat pada peserta dan percobaan.
2. Sinkronkan secara berkala dan saat jawaban berubah; gunakan revisi untuk menghindari overwrite data terbaru.
3. Saat offline, siswa tetap dapat menjawab soal yang sudah dimuat. Tampilkan status offline dan antrean.
4. Saat koneksi kembali, retry dengan backoff, validasi versi dan status sesi.
5. Pengumpulan final hanya berhasil setelah server mengirim bukti penerimaan.

Status UI: tersimpan lokal, tersinkronisasi, menunggu pengiriman, terkumpul. Timer menggunakan waktu server; refresh tidak mengatur ulang durasi. Saat batas waktu habis dalam kondisi offline, data dipertahankan dan pengiriman terlambat menunggu kebijakan/izin guru; jangan menjanjikan keberhasilan tanpa konfirmasi. Bersihkan data lokal setelah pengumpulan terverifikasi dan sesuai kebijakan retensi.

## 18. Security dan privacy

| Area | Requirement |
|---|---|
| Transport dan akun | HTTPS, password hashing oleh layanan auth, session expiration |
| Isolasi data | RLS, tenant isolation, otorisasi server |
| Akses ujian | Token unik, expiry, revocation, PIN individual, rate limiting |
| Kunci jawaban | Server-side grading; tidak dikirim ke browser siswa |
| Penyimpanan | Minimalisasi, batas retensi, perlindungan data lokal |
| Audit | Log perubahan sesi, skor, publikasi dan ekspor |
| Backup | Harian dan uji pemulihan berkala |
| Data anak | Persetujuan orang tua/wali sesuai ketentuan, pembatasan tujuan dan akses |
| Ekspor | Otorisasi, audit dan kebijakan penyimpanan berkas |

Perhatikan UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi. Verifikasi kewajiban hukum dan kebijakan sekolah sebelum produksi. Tidak menggunakan webcam, pengenalan wajah, perekaman layar atau pengawasan invasif pada MVP. Jangan mencatat jawaban atau data anak dalam log error yang tidak diperlukan.

## 19. Non-functional Requirements

| Parameter | Target usulan |
|---|---|
| Concurrent users | 100 siswa; ekspansi 1.000+ |
| LCP | ≤ 2,5 detik pada perangkat/jaringan uji yang disepakati |
| API response p95 | ≤ 500 ms pada beban target (endpoint inti) |
| Autosave lokal | Setiap perubahan |
| Sinkronisasi | Maksimal 5 detik pada koneksi normal |
| Uptime | 99,9% |
| Browser | Chrome, Safari, Edge, Firefox |
| Perangkat | Android, iOS, tablet, laptop |
| Accessibility | Target WCAG 2.2 AA |
| Backup RPO / RTO | ≤ 24 jam / ≤ 4 jam |

Target belum diuji. RPO backup reguler tidak berarti kehilangan jawaban aktif diperbolehkan; mekanisme transaksi, redundansi dan sinkronisasi harus melindungi jawaban secara terpisah.

## 20. Acceptance Criteria dan Testing

### Autentikasi dan keamanan

- [ ] Guru/admin berhasil login; siswa tidak dapat mengakses panel guru.
- [ ] Guru tidak dapat melihat kelas di luar penugasan.
- [ ] Kunci jawaban tidak dikirim ke browser siswa.
- [ ] Token salah, kedaluwarsa atau peserta tidak sah ditolak.

### Ujian siswa

- [ ] Ujian nyaman pada layar 320–430 px; tanpa horizontal overflow.
- [ ] Navigasi soal, status ragu-ragu dan jawaban berjalan benar.
- [ ] Jawaban tetap ada setelah refresh dan koneksi terputus.
- [ ] Sinkronisasi berhasil setelah online; konflik versi ditangani.
- [ ] Timer tidak reset setelah refresh; batas waktu dipatuhi.
- [ ] Submit berulang tidak membuat hasil ganda; bukti server tampil.
- [ ] Sesi tertutup menolak pengumpulan baru.
- [ ] Remedial mempertahankan riwayat lama.

### Koreksi dan laporan

- [ ] PG terkoreksi benar berdasarkan snapshot kunci.
- [ ] Skor manual di luar batas ditolak; nol berbeda dari belum dinilai.
- [ ] Koreksi dan catatan tersimpan setelah logout.
- [ ] Nilai akhir sesuai rumus; hasil belum lengkap tidak dipublikasikan.
- [ ] Excel seluruh siswa dan Excel individual dapat dibuka dan sesuai data.
- [ ] PDF memuat semua 40 soal SAS dan tercetak rapi pada A4.

### Infrastruktur

- [ ] Simulasi 100 peserta bersamaan lulus.
- [ ] Backup dapat dipulihkan; RPO/RTO diuji.
- [ ] Tidak ada kerentanan kritis yang diketahui.
- [ ] Pengujian Android, iOS dan browser desktop selesai.

Kriteria rilis: seluruh P0 dan skenario kritis lulus, tidak ada blocker keamanan atau kehilangan jawaban, guru menyetujui hasil pilot.

## 21. Development Roadmap

Estimasi 12 minggu untuk MVP terintegrasi, bergantung pada kapasitas tim dan hasil validasi; bukan komitmen jadwal.

| Minggu | Versi | Deliverable |
|---|---|---|
| 1–2 | V0.1 | Design system dan UI mobile |
| 2–3 | V0.2 | Database, autentikasi dan data akademik |
| 3–5 | V0.3 | Bank soal dan exam engine |
| 5–7 | V0.4 | Autosave dan monitoring |
| 7–8 | V0.5–0.6 | Koreksi, penilaian, Excel dan PDF |
| 9–10 | RC | Testing, security dan perbaikan |
| 11–12 | V1.0 | Pilot dan deployment |
| Setelah MVP | V1.5 | Impor soal, analitik |
| Ekspansi | V2.0 | Multi-sekolah dan AI |

## 22. Pengembangan lanjutan

| Fitur | Deskripsi |
|---|---|
| AI Question Generator | Usulan soal berdasarkan materi, diverifikasi guru |
| AI Correction Assistant | Usulan skor uraian; guru menentukan nilai final |
| Smart Import | Konversi Word/Excel ke bank soal |
| Question Marketplace | Berbagi bank soal dengan kontrol hak akses |
| QR Exam | Akses sesi lewat QR |
| Parent Portal | Akses hasil anak bagi wali terverifikasi |
| WhatsApp Notification | Notifikasi dengan persetujuan |
| Learning Analytics | Analisis perkembangan akademik |
| Adaptive Assessment | Penyesuaian tingkat kesulitan |
| E-Rapor Integration | Integrasi data nilai |
| White Label / SaaS | Branding dan layanan multi-institusi |

AI tidak menjadi penentu akhir nilai. Guru bertanggung jawab atas validasi soal, koreksi dan keputusan akademik.

## 23. Business Model (opsional)

| Paket | Sasaran dan fitur |
|---|---|
| Free | Guru individual: ujian dasar, bank soal, koreksi, ekspor dasar |
| School | Multi-guru, manajemen kelas, laporan lengkap, analitik |
| Enterprise | Multi-sekolah, white label, API, dukungan khusus |

Harga belum ditetapkan. Validasi kebutuhan dan biaya sebelum komersialisasi. Hindari iklan pada ruang pengerjaan siswa.

## 24. Risk Management

| Risiko | Mitigasi |
|---|---|
| Internet putus / jawaban hilang | Autosave lokal, sinkronisasi, bukti server |
| Server kelebihan beban | Load test, optimasi API dan kapasitas |
| Pengumpulan ganda | Idempotency dan unique constraint |
| Kunci bocor / soal berubah | Server-side grading dan snapshot |
| Salah identitas | Validasi roster dan PIN |
| Kesalahan koreksi | Validasi skor, audit dan publikasi ulang |
| Guru kesulitan | Tutorial, onboarding dan pilot |
| Data anak bocor | Isolasi, akses minimal, audit |
| Perangkat rendah | Aset ringan dan UI sederhana |
| Ekspor rusak | Uji workbook, PDF dan rekonsiliasi nilai |

## 25. Strategi peluncuran

| Parameter | Pilot awal |
|---|---|
| Jenjang dan kelas | SD, IV-A |
| Tahun ajaran | 2026/2027, SAS Ganjil |
| Mata pelajaran | Pendidikan Pancasila dan Seni Rupa |
| Jumlah soal / skor maksimum | 40 per mapel / 80 poin |
| Penilaian | Skala 100; koreksi otomatis dan manual |
| Laporan / perangkat | Excel dan PDF / smartphone |

Tahapan: simulasi guru → kelompok kecil siswa → evaluasi UI dan koneksi → uji satu kelas → perbaikan → peluncuran bertahap. Siapkan prosedur cadangan saat ujian, kanal bantuan dan persetujuan guru sebelum rilis.

## 26. Status pengembangan saat ini

| Komponen | Status berdasarkan dokumen |
|---|---|
| Soal Pancasila dan Seni Rupa | Tersedia dalam konteks proyek |
| Panel koreksi HTML dan mobile | Prototipe tersedia |
| Koreksi PG dan tertulis | Tersedia dalam kode prototipe |
| Excel semua siswa dan individual | Tersedia dalam kode prototipe |
| Pratinjau PDF individual | Tersedia dalam kode prototipe |
| Backend, database online, autentikasi | Belum terverifikasi |
| Monitoring realtime | Rencana pengembangan |
| Deployment produksi | Belum terverifikasi |

Panel mobile masih mengimpor JSON. Integrasi server dan pengujian fungsional belum dibuktikan dalam penyusunan PRD ini [S1–S3].

## 27. Keputusan strategis dan persetujuan

Ruang Ujian diarahkan menjadi platform CBT sekolah yang dapat digunakan berulang kali, bukan hanya ujian dua mata pelajaran. Prioritas V1.0: backend/database terintegrasi, UI mobile ringkas, autosave, dashboard guru, koreksi, serta ekspor Excel dan PDF. Tagline usulan: **Ujian Lebih Mudah, Belajar Lebih Bermakna.**

Keputusan yang masih membutuhkan persetujuan: stack Next.js/Supabase dan hosting, PWA, pembagian role, PIN peserta, kebijakan keterlambatan offline, arsitektur multi-tenant, retensi data, target performa, jadwal, model bisnis dan tagline. Durasi contoh serta data siswa ilustratif bukan data operasional.

**Batasan dokumen:** PRD adalah spesifikasi dan rekomendasi, bukan bukti bahwa seluruh fitur sudah diimplementasikan atau diuji. Simulasi interaktif dari versi percakapan disajikan sebagai wireframe, contoh statis dan checklist pada dokumen ini. Ketiga format membawa substansi yang sama.

### Referensi internal

- [S1] Rencana_Pengembangan_Ruang_Ujian_SD.docx — rencana sesi, pengumpulan, penilaian dan laporan (28 November 2026).
- [S2] Panel_Koreksi_Guru.html — prototipe koreksi, ekspor dan PDF (28 November 2026).
- [S3] Panel_Koreksi_Guru_Mobile.html — prototipe optimasi mobile (30 November 2026).
- [S4] Percakapan proyek “Buat Aplikasi Ujian Online” dan PRD Ruang Ujian, November 2026.
