# Task plan pengembangan

Prioritas menjelang ujian pagi: [temuan dan task plan darurat UI/UX peserta SD](UI_UX_PESERTA_SD_TASK_PLAN.md). Kerjakan SD-01–SD-07 sebelum rilis perbaikan; status selesai wajib berdasarkan pengujian ulang, bukan checklist iterasi lama.

Iterasi 1: fondasi aplikasi dan alur interaktif lokal. Semua data contoh diberi label demo; tidak memakai bank soal lokal atau data siswa asli. Penyelesaian iterasi ini belum berarti MVP produksi selesai.

## Iterasi 1 — selesai

- [x] T01 — Pasang Next.js App Router, TypeScript, Tailwind, lint, dan tooling pengujian.
- [x] T02 — Buat token desain dan shell responsif guru dengan navigasi nyata.
- [x] T03 — Dashboard yang menghitung ringkasan dari data demo, pencarian/filter ujian, dan keadaan kosong.
- [x] T04 — Bank soal: tambah, edit, hapus, cari/filter, validasi, dan persistensi lokal.
- [x] T05 — Pembuat draft ujian: pilih soal sesuai mapel, nama, kelas, durasi, snapshot, dan validasi.
- [x] T06 — Simulasi siswa: satu soal per layar, navigasi, ragu-ragu, simpan lokal, lanjut setelah refresh, ringkasan, dan penyelesaian demo.
- [x] T07 — Checklist UI/UX Tailwind dan pengujian browser desktop/mobile serta keyboard.
- [x] T08 — Lint, typecheck, build produksi, pengujian alur penting, dan dokumentasi hasil.

Verifikasi: `npm run lint`, `npm run typecheck`, `npm run build`, dan 15 skenario Playwright Chrome. Screenshot desktop/mobile dan pembesaran teks dihasilkan pada `.local/qa/` (diabaikan Git). Detail dan batas pemeriksaan berada di [UI_UX_CHECKLIST.md](UI_UX_CHECKLIST.md).

## Iterasi 2 — soal nyata dan backend PostgreSQL

- [x] T15 — Ekstraksi 40 soal asli, empat gambar, kunci/rubrik privat, serta checksum sumber.
- [x] T16 — Skema PostgreSQL privat dengan RLS dan migration Supabase.
- [x] T17 — API akses guru/peserta, roster, PIN, sesi dan snapshot server.
- [x] T18 — Autosave/revisi, timer server, transaksi dan submit idempoten dengan bukti.
- [x] T19 — Layar peserta serta panel guru; koreksi server dan publikasi yang memerlukan koreksi lengkap.
- [x] T20 — Lima skenario API/browser/PostgreSQL lokal, regresi demo, lint, typecheck dan build.
- [x] T21 — Akses admin proyek Supabase tujuan tersedia dan koneksi pooler diverifikasi.
- [x] T22 — Migrasi, import 40 soal/4 gambar, konfigurasi privat, dan Edge Function di-deploy serta diverifikasi.
- [x] T23 — Deploy Cloudflare Pages Git-connected `ruang-ujian-sd` (`ruang-ujian-sd.pages.dev`) dan verifikasi health/login/gambar di produksi.
- [ ] T24 — Roster sebenarnya, pemeriksaan guru, backup/restore, kapasitas peserta dan persetujuan pilot.

Rincian hasil dan gerbang produksi: [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md). D1 tidak digunakan; target database adalah Supabase PostgreSQL sesuai instruksi pengguna.

## Iterasi berikutnya — belum selesai

Redesign berdasarkan audit UI/UX mengikuti [UI_UX_REDESIGN_PLAN.md](UI_UX_REDESIGN_PLAN.md): UX-01–UX-12, dengan prioritas, dependensi, serta kriteria penerimaan untuk alur siswa, monitoring, dan koreksi guru. UX-03, UX-08, dan redesign login guru sudah diverifikasi lokal. UX-10 kini memiliki halaman koreksi tersendiri, perlindungan draft dan rekonsiliasi konflik; penerimaan modul server dicatat di [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Adopsi komponen dan batas verifikasi dicatat di [SHADCN_UI.md](SHADCN_UI.md).

- [ ] T09 — Supabase Auth dan akses multi-sekolah dengan RLS yang diuji lintas sekolah.
- [ ] T10 — Roster produksi dan alur administrasi akademik lintas kelas/mapel.
- [ ] T11 — Penelaahan ulang IndexedDB/PWA dan kebijakan sinkronisasi/offline produksi.
- [ ] T12 — Monitoring realtime dan indikator aktivitas yang didukung bukti server.
- [ ] T13 — Retensi, penghapusan, pemulihan backup dan audit operasional.
- [ ] T14 — Uji beban, recovery, perangkat fisik, pilot guru/siswa dan persetujuan rilis.

## Arah desain sebelum implementasi

Pengguna utama iterasi ini adalah guru SD yang menyiapkan ujian dan siswa yang mencoba alur pengerjaan. Halaman awal adalah meja kerja guru, dengan daftar ujian sebagai titik fokus; bukan halaman pemasaran.

Palet mengikuti PRD: primary `#174538`, secondary `#367D66`, accent `#DBF18F`, background `#F3F6EE`, text `#19362C`; putih untuk permukaan. System UI dipilih agar tidak memuat font eksternal dan tetap terbaca pada perangkat sekolah. Aksen hanya untuk tindakan utama; hijau tua menyatukan navigasi dan penanda pilihan. Sudut 8 px pada kontrol dan 12 px pada panel; bayangan hanya untuk dialog.

Desktop: sidebar → header ringkas → pengantar dan aksi → ringkasan horizontal → daftar ujian dan panel panduan. Mobile: header → tiga tujuan navigasi dengan ikon di atas label → konten satu kolom. Navigasi dapat bergulir di dalam wadah saat pembesaran teks memerlukannya. Teks rata kiri, angka tabular pada durasi/progres. ENERGY 1, RHYTHM 2, MOTION 1; tanpa animasi otomatis. Identitas berasal dari bingkai hijau dan bentuk lembar jawaban pada logo, dengan angka nomor soal yang punya fungsi navigasi.

Tinjauan arah: daftar ujian dan bank soal lebih tepat daripada hero, statistik peserta fiktif, atau kartu fitur. Ringkasan harus berasal dari data yang tersedia. Tema terang mengikuti PRD; tidak ada kebutuhan tema gelap pada iterasi ini.


## Implementasi delapan modul guru

Rencana G01–G10 dan bukti: [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Panduan: [TEACHER_MODULE_GUIDE.md](TEACHER_MODULE_GUIDE.md). Bank soal server, master siswa/Excel, sesi/arsip, koreksi, laporan Excel/PDF, akun/penugasan/audit dan remedial sudah diimplementasikan lokal/QA. Daftar roadmap T09–T14 di atas mencakup pekerjaan lebih luas (multisekolah, Supabase Auth, retensi, backup, beban, pilot); tidak otomatis dianggap selesai oleh implementasi satu sekolah ini.

Pembaruan 1 Desember 2026: [checklist rilis](RELEASE_CHECKLIST.md) mencatat migrasi/reseed serta deployment produksi/demo setelah implementasi awal. Layanan tidak diperiksa ulang dalam pembaruan dokumentasi ini. Sumber modul guru dan perbaikan review sudah masuk Git; rollout backend/frontend berikutnya harus tetap dicatat terpisah. Penerimaan pilot, kapasitas serta restore backup tetap terbuka. Pekerjaan auth, skeleton shadcn/ui dan PWA mengikuti [rencana tersendiri](AUTH_PWA_PLAN.md) dan belum diimplementasikan.
