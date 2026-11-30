# Arsitektur Ruang Ujian

Status: rancangan awal berdasarkan [PRD](PRD.md), belum diimplementasikan. Pemilihan stack dan hosting perlu ditetapkan sebelum implementasi.

## Komponen yang diusulkan

| Komponen | Tanggung jawab |
|---|---|
| Next.js dan TypeScript (`src/`) | Halaman siswa, guru, admin, serta API dan logika bisnis server |
| PostgreSQL melalui Supabase | Data akademik, snapshot soal, percobaan, jawaban, dan hasil |
| Supabase Auth | Autentikasi guru dan admin |
| Supabase Storage | Media soal dan berkas dengan pembatasan akses |
| Supabase Realtime | Pembaruan monitoring sesuai izin pengguna |
| IndexedDB dan PWA | Penyimpanan jawaban lokal dan antrean sinkronisasi |

`public/` menampung aset publik tanpa rahasia, kunci jawaban, atau data siswa. `supabase/` disiapkan untuk migrasi dan konfigurasi database. `tests/` disiapkan untuk pengujian unit, integrasi, dan alur pengguna.

## Alur ujian

1. Server memvalidasi kode sesi dan akses individual siswa terhadap roster peserta.
2. Server membuat atau melanjutkan percobaan yang diizinkan, lalu mengirim snapshot soal tanpa kunci dan rubrik internal.
3. Browser menyimpan perubahan jawaban secara lokal dan menyinkronkannya dengan pemeriksaan revisi.
4. Server memvalidasi batas waktu, status sesi, dan kepemilikan percobaan sebelum menerima perubahan.
5. Pengumpulan final dilakukan dalam transaksi; browser menampilkan bukti penerimaan server.
6. Server menilai PG; guru menilai jawaban tertulis dan menerbitkan hasil setelah koreksi lengkap.

## Batas kepercayaan

- Server menjadi sumber kebenaran untuk waktu, status sesi, kunci, skor, dan publikasi.
- Otorisasi membatasi sekolah serta penugasan kelas/mapel guru; RLS menjadi lapisan pembatas akses database.
- Akses siswa tidak bergantung pada nama/nomor absen saja. Mekanisme sesi peserta harus dirancang sebelum endpoint siswa dibuat.
- Kredensial server tidak boleh masuk bundle browser. Log tidak memuat PIN, token, atau jawaban siswa.
- Autosave memakai revisi; submit memakai idempotensi dan constraint database agar retry tidak menggandakan hasil.

## Keputusan terbuka

Tetapkan mekanisme sesi siswa, kebijakan keterlambatan saat offline, retensi data lokal/server, lokasi penyimpanan, kapasitas layanan, serta prosedur backup dan pemulihan. Development, staging, dan production harus memakai konfigurasi terpisah.
