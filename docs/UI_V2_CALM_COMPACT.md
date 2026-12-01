# Ruang Ujian UI 2.0 — Calm & Compact (revisi berbasis kode)
Baseline: `09360bd460f8050867e1d9833833a8b2a43b56d6` (dev, 1 Desember 2026). Status: rancangan dan perubahan kepadatan awal; belum diuji runtime. [Mockup target SVG](ui-v2/target.svg).
Dokumen ini melengkapi, bukan menggantikan, UI_UX_REDESIGN_PLAN.md, UI_UX_PESERTA_SD_TASK_PLAN.md, UI_UX_CHECKLIST.md dan TEACHER_MODULE_PLAN.md. Jangan menutup task lama tanpa bukti uji. 

## Prinsip dan batas
- Pertahankan Outfit (brand), Inter (body), forest #174538, leaf #367d66, lime #dbf18f, paper #f3f6ee, ink #19362c, line #d8e1d9, control #788b7c, token shadcn/status eksisting.
- Mobile 320–767px: header ringkas, 16px padding, 8–12px gap, tombol/tap target >=44px, opsi soal >=48px; teks soal 18px. Desktop >=1024px: workspace lebar, tabel, enam destinasi navigasi tetap terlihat. Jangan menambah bottom nav yang menutup soal. Tidak mengganti logo/identitas sekolah.
- Pertahankan auth provider, session query parameters, API, timer server, autosave, conflict, offline encryption, update locks, submit receipt, permission, publish gate, export bytes dan route static export. Tidak menambah route/admin dashboard baru. Semua preview memakai fixture sintetis, bukan PIN/data siswa asli.
- Rute demo tetap demo-only dan tidak boleh mengekspos fungsi demo pada live.

## Inventaris dan target
| Route | Source utama | Target |
|---|---|---|
| / | live/join.tsx, live/auth-shell.tsx, dashboard.tsx | 3 field kode ujian, nomor peserta, PIN; QR prefill, bantuan, login guru; demo dashboard tetap terpisah |
| /ujian | live/student.tsx, student-support-dialog.tsx, student-offline-recovery.tsx, student-exam-skeleton.tsx | identitas/waktu kompak, satu soal, navigator dialog, tinjauan, receipt, nilai terbit, recovery |
| /guru | live/teacher.tsx, teacher-workspace.tsx, teacher-login.tsx | login username/password, monitoring, session selector, 4 statistik, peserta/paket/pengaturan, kartu akses |
| /guru/sesi | live/teacher-sessions.tsx | jadwal, readiness, buka/tutup, publikasi, duplikasi/remedial, kartu akses; pertahankan kontrol dan guard |
| /guru/kelas | live/student-master.tsx | kelas, daftar, pencarian, impor Excel + preview, tambah/edit siswa |
| /guru/bank-soal | live/teacher-bank.tsx | daftar versi, editor, gambar, rubrik/kunci, preview, konfirmasi draft |
| /guru/hasil | live/teacher-results.tsx, lib/teacher-files.ts | filter nama/nomor dan kelengkapan, status publikasi, Excel kelas, Excel lengkap, preview per siswa, PDF individual, riwayat dan koreksi |
| /guru/koreksi | live/teacher-grade-page.tsx, teacher-grading.tsx | filter siswa, navigasi siswa, per soal, skor/rubrik, media, status simpan, perlindungan draft |
| /guru/akun | live/teacher-accounts.tsx | akun/penugasan sesuai role, ubah kata sandi, audit log |
| /offline | app/offline/page.tsx | bantuan dan pemulihan melalui document navigation |
| /bank-soal (demo) | question-bank.tsx | tampilan selaras; tidak tersedia live |
| /ujian/baru (demo) | exam-builder.tsx | editor ringkas; tidak tersedia live |
| /simulasi (demo) | demo-simulation.tsx, student-exam.tsx | simulasi responsif; tidak tersedia live |
State lintas route: loading.tsx, error.tsx, not-found.tsx, PWA provider, build-information. Semua dalam cakupan.
Semua file komponen di atas relatif src/components kecuali app dan lib.

## Tahapan dan acceptance criteria
- [ ] UI-00: baseline lint/typecheck/build, test teacher/live/pwa/demo, inventaris state/permission, screenshot fixture 320/390/768/1440. Database disposable, origin benar, tidak ada secret.
- [ ] UI-01: harmonisasi token/spacing/typography; jangan mengganti warna/brand yang sudah diuji. Kontras WCAG AA, focus visible, 200% zoom, reduced motion.
- [ ] UI-02: teacher header/nav/module shell, workspace, skeleton. Enam destinasi terlihat pada 320–1440; hasil aktif pada koreksi; sesi terpilih tetap terbawa. Compact pass awal di branch ini, pengujian pending.
- [ ] UI-03: login peserta/guru, bantuan, QR prefill, field angka berawalan nol, validasi/error, password visibility. Form normal pada 390x844 dapat diakses tanpa scroll; 320px dan zoom tetap bisa digunakan.
- [ ] UI-04: focus mode. Ringkas timer/progress/question; drawer nomor soal via AppDialog dengan status aktif/terjawab/kosong/ragu, filter, Escape, restore focus, fokus judul saat memilih; timer dan autosave tidak berubah. Uji keyboard, media, teks panjang, konflik, jaringan lambat, expiry, update lock. Compact pass awal di branch ini, pengujian pending.
- [ ] UI-05: konfirmasi kirim, receipt, hasil hanya sesudah publikasi, recovery terenkripsi; offline belum berarti terkumpul. Uji refresh, putus jaringan, draft berbeda, device real Android/iOS.
- [ ] UI-06: sesi dan bank soal, kartu akses (copy/QR/PDF), editor, versi dan draft; preserve readiness, publish, session controls dan permission; long text/wrap.
- [ ] UI-07: monitoring dan koreksi; ringkas filter/pagination, gunakan existing data/model, panel per soal, scoring/rubrik, retry dan dirty guard. Jangan menyembunyikan status finalisasi.
- [ ] UI-08: hasil. Search/filter tetap, grup tindakan tanpa menghapus fungsi; preview lengkap pilih siswa, jawaban PG huruf, jawaban tertulis/detail soal/gambar/skor tetap utuh; Excel kelas dan Excel lengkap tetap, PDF individual, riwayat dan null berbeda dari 0. Jangan mengklaim Excel individual terpisah tersedia bila belum ada.
- [ ] UI-09: kelas, impor Excel preview, akun/penugasan, audit, password, permission. Admin-only actions mengikuti role existing; tidak buat /admin.
- [ ] UI-10: demo route, offline, error/loading/not-found, QA visual/axe; 320/390/768/1440, 200% zoom, no page horizontal overflow, keyboard+screen reader. Tabel lebar hanya scroll di container dengan akses keyboard.
- [ ] UI-11: build/lint/typecheck dan suite regresi relevan lulus, review screenshot actual (bukan mockup), uji perangkat, staging DB terisolasi, smoke test dan rollback. Tidak merge/deploy otomatis atau saat ujian aktif.
## Gate teknis
npm ci; npm run lint; npm run typecheck; npm run build; npm run test:teacher; npm run test:pwa; npm run test; npm run test:live; npm run test:modules dan npm run test:modules:browser hanya di konfigurasi QA/disposable yang sudah diverifikasi. Jalankan npm run test:access-cards serta tes workbook yang tersedia. Periksa tests/teacher/navigation-select.spec.ts, brand-font.spec.ts, modules-loading.spec.ts, tests/pwa/student-mobile.spec.ts, student-offline.spec.ts, tests/live/exam.spec.ts dan tests/modules/files.spec.ts. Jangan menulis ke produksi.
## Status perubahan
Commit awal hanya memperkecil spacing/header, judul guru, statistik monitoring, pilihan soal dan skeleton. Tidak ada perubahan event handler, API, font, CSS global atau database. Mockup SVG adalah target, bukan screenshot aktual. Seluruh gate masih pending sampai eksekusi di lingkungan build yang aman.
