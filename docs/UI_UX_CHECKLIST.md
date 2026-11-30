# Checklist UI/UX Tailwind

Untuk ujian peserta SD di ponsel, gunakan [temuan dan task plan darurat](UI_UX_PESERTA_SD_TASK_PLAN.md) sebagai prioritas. Bukti iterasi sebelumnya di bawah tidak menggantikan smoke test versi perbaikan.

Rencana tindak lanjut audit terbaru berada di [task plan redesign UI/UX](UI_UX_REDESIGN_PLAN.md). Tanda selesai di bawah mencatat hasil iterasi sebelumnya dan perlu diuji ulang untuk setiap layar yang berubah.

Pemeriksaan iterasi 1 pada 30 November 2026: Chrome desktop dan viewport mobile emulasi. Checklist ini mencakup alur demo lokal.

- [x] Warna dan tipografi memakai theme Tailwind; spacing/radius memakai skala Tailwind dan komponen bersama.
- [x] Konten utama jelas; aksi utama dan sekunder dapat dibedakan.
- [x] Navigasi memiliki tujuan nyata dan status halaman aktif.
- [x] Layout diperiksa pada 320, 390, 768, dan 1440 px tanpa overflow halaman.
- [x] Tombol/input/select minimal 44 px; radio/checkbox memiliki label sentuh luas dan navigasi bawah tetap memungkinkan isi terakhir dijangkau.
- [x] Label form terlihat, error berupa teks, serta validasi mencegah data tidak sah.
- [x] Keyboard: skip link, focus terlihat, radio/checkbox native, dialog Tab/Shift+Tab, Escape, dan pengembalian focus.
- [x] Keadaan loading, kosong, dan gagal tersedia untuk data lokal.
- [x] Kontras teks utama/sekunder serta tombol dan indikator focus dihitung.
- [x] Informasi status tidak mengandalkan warna saja.
- [x] Transisi menghormati reduced-motion; tidak ada autoplay.
- [x] Pembesaran teks 200% diperiksa di bank soal, termasuk sidebar; teks panjang membungkus.
- [x] Aksi navigasi, filter, CRUD, draft, pengerjaan, review, penyelesaian, restart, dan recovery diuji melalui browser.
- [x] Simulasi tidak mengklaim sinkronisasi atau pengumpulan server.
- [x] Lint, typecheck, 15 skenario browser, dan build lulus.

## Bukti

`tests/workspace.spec.ts` menguji alur dan keadaan gagal. `tests/visual.spec.ts` menghasilkan screenshot dashboard, bank soal, pembuat draft, siswa, dialog, dan pembesaran teks pada `.local/qa/`. Screenshot desktop/mobile ditinjau secara visual; temuan sidebar saat pembesaran teks sudah diperbaiki. Jalankan `npm test` untuk membuat ulang bukti.

Kontras dihitung dengan luminansi relatif WCAG: ink/paper 11,98:1; muted/white 6,07:1; muted/paper 5,56:1; white/forest 10,80:1; white/leaf 4,90:1; forest/lime 8,74:1; danger/white 7,44:1. Batas kontrol terhadap putih 3,63:1 dan terhadap paper 3,33:1 (ambang nonteks 3:1).

## Iterasi ujian nyata

- [x] Halaman masuk memakai kode sesi, nomor peserta, dan PIN dengan label terlihat.
- [x] Soal asli dan gambar tampil pada layar mobile; navigasi 40 nomor memuat status dijawab/ragu-ragu.
- [x] Jawaban lokal, pengiriman, kegagalan koneksi, dan bukti server memakai status yang berbeda.
- [x] Pengumpulan memerlukan konfirmasi; bukti tetap tampil setelah refresh dan dapat diunduh.
- [x] Panel guru terlindungi, menyediakan tinjauan soal/kunci, roster, pembukaan/penutupan sesi, dan monitoring.
- [x] Screenshot live guru desktop, soal gambar mobile dan bukti penerimaan ditinjau di `.local/qa-live/`.
- [x] Lima skenario live API/browser/PostgreSQL lulus; layout guru 320 px dan siswa 390 px diperiksa tanpa overflow.
- [ ] Verifikasi domain produksi, perangkat fisik, pembaca layar, dan pilot guru setelah proyek Supabase dapat diakses.

## Batas verifikasi produksi

Belum menyatakan kepatuhan WCAG menyeluruh. Pengujian perangkat fisik, pembaca layar, server, dan Supabase tetap membutuhkan pekerjaan lanjutan.

## Redesign login peserta dan guru — 30 November 2026

- [x] Kedua halaman memakai kerangka bersama: latar hijau, ilustrasi siswa, kartu putih, serta identitas Ibu Nadia Karlina, S.Pd., Gr., kelas IV-A SDN 53 Banda Aceh.
- [x] Judul Ruang Ujian, nama guru, dan identitas kelas berada di atas ilustrasi pada desktop serta di atas kartu form pada mobile, tanpa pengulangan identitas di dalam kartu.
- [x] Login guru diperiksa pada 320, 390, 768, dan 1440 px tanpa overflow horizontal; tombol masuk terlihat tanpa scroll pada viewport tinggi 844 px.
- [x] Kata sandi dapat ditampilkan/disembunyikan; nilai tetap utuh, termasuk spasi. Form dan tombol dinonaktifkan selama pemeriksaan sesi/pengiriman.
- [x] Error login mendapat fokus dan dibersihkan saat input berubah; gangguan koneksi menampilkan petunjuk untuk mencoba kembali.
- [x] Skip link memindahkan fokus ke kartu login; dialog bantuan mendukung Tab, Escape, dan pengembalian fokus. Teks 200% tidak memotong kontrol header.
- [x] Alur masuk dengan Enter, kegagalan kredensial, kegagalan jaringan, masuk berhasil, serta keluar guru lulus dengan API tiruan lokal.
- [x] Pemeriksaan otomatis axe pada login guru tidak menemukan pelanggaran untuk aturan WCAG 2 A/AA dan 2.1 AA yang dijalankan; tidak ada error JavaScript halaman.
- [x] Regresi login peserta, lint, typecheck, dan build lulus setelah komponen login dipakai bersama.

Bukti lokal: `.local/teacher-login/results.json`, screenshot `.local/teacher-login/teacher-*.png`, serta `.local/login-green/results.json`. Pemeriksaan ini menggunakan respons API tiruan dan tidak menguji autentikasi server produksi atau perangkat fisik.

## Adopsi shadcn/ui Maia Emerald — 30 November 2026

Referensi, asal komponen dan penyesuaian tema: [SHADCN_UI.md](SHADCN_UI.md). Pemeriksaan ini mencakup working tree setelah migrasi UI, menggunakan respons API tiruan.

- [x] Komponen berasal dari registry resmi base-maia, memakai Inter lokal dan Lucide; warna hijau serta identitas kelas tetap digunakan.
- [x] Login peserta/guru menggunakan Card, Button, Input, Label, dan Dialog. Regresi PIN/kata sandi, error, koneksi gagal, bantuan, masuk dan keluar diperiksa.
- [x] Monitoring memiliki ringkasan roster, pencarian/filter, 10 peserta per halaman, waktu pembaruan dan pesan kegagalan polling yang mempertahankan data terakhir.
- [x] Tab memisahkan peserta, paket soal dan tindakan sesi. Kontrak API dan pemeriksaan publikasi di server dipertahankan.
- [x] Koreksi membuka soal tertulis belum dinilai, menampilkan gambar/rubrik, menavigasi per soal, membedakan nol dari belum dinilai, dan melindungi perubahan saat ditutup.
- [x] Konflik koreksi mempertahankan input; pesan berhasil tidak ditampilkan untuk perubahan berikutnya yang belum tersimpan.
- [x] Keyboard dialog, Escape dan pemulihan fokus diuji; halaman guru diperiksa pada 320, 390, 768 dan 1440 px. Pada teks 200%, tombol simpan panel koreksi tetap dapat dijangkau dan tidak melewati batas horizontal viewport.
- [x] Axe tidak menemukan pelanggaran pada aturan WCAG 2 A/AA serta 2.1 AA yang dijalankan pada monitoring dan panel koreksi. Warna teks sekunder diperkuat setelah temuan kontras pada background abu-abu.
- [x] Sembilan skenario `npm run test:teacher` lulus. Lint, typecheck, dan build lulus.

Screenshot: `.local/shadcn/monitor-*.png`, `grade-desktop.png`, `grade-mobile.png`, `grade-zoom200.png`. Pemeriksaan tidak mencakup perangkat fisik, pembaca layar, uji beban, atau pengujian database/autentikasi produksi. Status tersebut merupakan cakupan migrasi komponen awal; implementasi modul berikutnya dicatat di bawah.


## Modul guru dengan API nyata — 30 November 2026

- [x] Navigasi Monitoring, Sesi, Peserta & kelas, Bank soal, Hasil, dan Akun konsisten; tema forest/paper menyatu dengan login.
- [x] Impor Excel membutuhkan pratinjau/validasi dan konfirmasi simpan; duplikat ditandai sebelum server menerima data.
- [x] Kartu PIN baru tetap tampil setelah daftar sesi diperbarui. Arsip dan checklist membedakan kesiapan pembukaan dari publikasi.
- [x] Koreksi punya URL khusus, navigasi siswa/soal, progres, gambar, filter belum dinilai, perlindungan draft, dan rekonsiliasi konflik yang mempertahankan bagian guru lain.
- [x] Rekap membedakan nol dan belum dinilai; Excel/PDF berasal dari snapshot server. Remedial menampilkan riwayat nilai sumber.
- [x] Akun individual dan penugasan diperiksa melalui login browser nyata; tindakan administrasi ditolak untuk akun guru biasa.
- [x] Lima halaman modul diperiksa pada 320/390/1440 px; axe tidak menemukan pelanggaran aturan WCAG 2 A/AA dan 2.1 AA yang dijalankan.
- [x] PDF unduhan dirender dan ditinjau visual, termasuk teks Unicode serta pemenggalan jawaban panjang.
- [ ] Uji perangkat fisik, pembaca layar, uji beban serta pilot kelas dan produksi.

Bukti: `.local/module-verification/`; rincian task, API/database dan batas penerimaan: [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md).
