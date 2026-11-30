# Checklist UI/UX Tailwind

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
