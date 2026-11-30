# Roadmap Pengembangan Ruang Ujian

Status: rencana awal berdasarkan [PRD](PRD.md). Estimasi 12 minggu bergantung pada kapasitas tim, keputusan teknis, dan hasil pilot; bukan jadwal yang telah disepakati.

| Tahap | Estimasi | Hasil dan syarat penyelesaian |
|---|---|---|
| Fondasi UI | Minggu 1–2 | Stack disepakati, proyek dapat dijalankan, alur siswa dan design system ditinjau pada layar mobile |
| Database dan akses | Minggu 2–3 | Migrasi, autentikasi, data akademik, dan pengujian isolasi sekolah/penugasan |
| Soal dan ujian | Minggu 3–5 | Bank soal, snapshot terbit, sesi, roster, akses individual, dan timer server |
| Penyimpanan dan monitoring | Minggu 5–7 | Autosave lokal, sinkronisasi revisi, submit idempoten, bukti server, serta monitoring sesuai izin |
| Koreksi dan laporan | Minggu 7–8 | PG server-side, koreksi manual, publikasi lengkap, Excel dan PDF yang sesuai data |
| Kandidat rilis | Minggu 9–10 | Pengujian kritis, perangkat/browser, beban 100 peserta, keamanan, serta pemulihan backup |
| Pilot dan rilis | Minggu 11–12 | Simulasi guru, kelompok kecil, pilot kelas IV-A, perbaikan, dan persetujuan guru |

## Urutan dependensi

Tetapkan kontrak data dan otorisasi sebelum API bisnis. Selesaikan snapshot, percobaan, serta transaksi submit sebelum koreksi dan laporan. Pengujian alur offline bergantung pada kebijakan keterlambatan yang disepakati.

## Gerbang rilis MVP

- Seluruh P0 dan skenario kritis PRD lulus dengan bukti pengujian.
- Jawaban bertahan setelah refresh/offline; konflik ditangani dan submit berulang tidak menghasilkan duplikasi.
- Siswa tidak menerima kunci jawaban atau mengakses panel guru; guru terbatas pada penugasannya.
- Koreksi membedakan nol dan belum dinilai; publikasi menolak hasil belum lengkap.
- Excel dapat dibuka dan sesuai data; PDF A4 memuat seluruh soal ujian pilot.
- Tidak ada blocker keamanan atau kehilangan jawaban; backup berhasil dipulihkan dan guru menyetujui pilot.

## Setelah MVP

P1 mencakup impor soal, QR, Google Sign-In guru, 2FA admin, dan analisis butir. P2 mencakup multi-sekolah, portal orang tua, integrasi e-Rapor, serta bantuan AI yang tetap memerlukan keputusan guru.

## Status implementasi — 1 Desember 2026

Frontend dan backend ujian tersedia: static export Next.js/Tailwind, proxy Cloudflare Pages, API Supabase Edge, skema privat PostgreSQL, PIN peserta, autosave, submit idempoten, koreksi dan publikasi. Modul guru sudah mencakup akun/penugasan, master siswa/kelas, bank soal berversi, Excel/PDF dan remedial; bukti lokal/QA historis ada di [catatan modul](TEACHER_MODULE_PLAN.md).

[Checklist rilis](RELEASE_CHECKLIST.md) mencatat migrasi, reseed dan deployment produksi/demo berikutnya. Catatan ini belum diverifikasi ulang terhadap layanan saat pembaruan dokumen. Penerimaan pilot, uji kapasitas, perangkat fisik dan restore backup tetap terbuka. Estimasi awal di atas adalah riwayat rencana, bukan jadwal pekerjaan yang tersisa.

Prioritas lanjutan: [perbaikan auth, skeleton shadcn/ui dan PWA](AUTH_PWA_PLAN.md), menjaga kesesuaian sumber deployment dengan Git, serta gerbang penerimaan rilis. Multi-sekolah, Supabase Auth dan fitur ekspansi tetap belum diimplementasikan.
