# Arsitektur Ruang Ujian

Status: rancangan target berdasarkan [PRD](PRD.md). Frontend Next.js/TypeScript/Tailwind sudah dipakai untuk iterasi lokal; Supabase, PWA, dan hosting belum diimplementasikan.

## Implementasi iterasi 1

Komponen interaktif berada di `src/components/`; halaman App Router di `src/app/`. `src/lib/model.ts` memvalidasi struktur data dengan Zod, sedangkan `src/lib/workspace.ts` menyimpan workspace demo dalam localStorage dan mendengarkan perubahan lintas tab. Data awal buatan untuk demo, tanpa data siswa atau kunci jawaban. Snapshot soal berada pada draft dan percobaan lokal. Penyimpanan lokal ini bukan mekanisme transaksi server atau antrean offline produksi. Konfigurasi Supabase belum dibaca oleh aplikasi.

## Implementasi iterasi 2

Frontend diekspor statis dari Next.js ke `out/` untuk Cloudflare Pages. Pages Functions meneruskan `/api/*` ke Supabase Edge Function melalui binding `SUPABASE_API_URL`. Backend produksi mengakses PostgreSQL melalui `SUPABASE_DB_URL` milik Supabase Edge; migration berada di `supabase/migrations/`.

Lingkungan terpisah: `local` memakai `.private/local.vars` dan database `ruang_ujian_local`, `qa` memakai `.private/qa.vars` dan `ruang_ujian_qa`, sedangkan `production` memakai `.private/production.vars` untuk menyiapkan `app_config` serta secret Cloudflare/Supabase. File produksi tidak menyimpan URL database; validator database menolak target produksi pada profil lokal/QA.

Skema `ruang_ujian` tidak diekspos melalui Data API, RLS aktif, dan akses `anon`/`authenticated` dicabut. API melakukan otorisasi guru/pemilik percobaan, memakai cookie HttpOnly, dan memeriksa origin untuk mutasi. Transaksi dan row lock melindungi revisi/autosave/submit, sedangkan idempotency key mempertahankan bukti penerimaan yang sama pada retry.

Login guru awal adalah akun pengelola aplikasi dengan password hash, bukan Supabase Auth. Target multi-sekolah dan penugasan guru belum diimplementasikan. Jawaban di browser disimpan sementara dalam localStorage, bukan IndexedDB. Berkas sumber soal/kunci dan hasil impor berada di folder yang diabaikan Git. Status live deployment dan verifikasi lokal tercatat pada [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

## Komponen yang diusulkan

| Komponen                        | Tanggung jawab                                                 |
| ------------------------------- | -------------------------------------------------------------- |
| Next.js dan TypeScript (`src/`) | Halaman siswa, guru, admin, serta API dan logika bisnis server |
| PostgreSQL melalui Supabase     | Data akademik, snapshot soal, percobaan, jawaban, dan hasil    |
| Supabase Auth                   | Autentikasi guru dan admin                                     |
| Supabase Storage                | Media soal dan berkas dengan pembatasan akses                  |
| Supabase Realtime               | Pembaruan monitoring sesuai izin pengguna                      |
| IndexedDB dan PWA               | Penyimpanan jawaban lokal dan antrean sinkronisasi             |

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
