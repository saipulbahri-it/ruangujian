# Arsitektur Ruang Ujian

Status per 1 Desember 2026: frontend static export Next.js, API TypeScript, PostgreSQL privat dan hosting Cloudflare Pages sudah diimplementasikan. Riwayat migrasi/deployment produksi dan demo tercatat di [checklist rilis](RELEASE_CHECKLIST.md); layanan tidak diperiksa ulang dalam pembaruan dokumen ini. PWA masih direncanakan dalam [rencana auth dan PWA](AUTH_PWA_PLAN.md). Bagian usulan tetap dibedakan dari implementasi saat ini.

## Riwayat iterasi 1 — workspace demo

Komponen interaktif berada di `src/components/`; halaman App Router di `src/app/`. `src/lib/model.ts` memvalidasi struktur data dengan Zod, sedangkan `src/lib/workspace.ts` menyimpan workspace demo dalam localStorage dan mendengarkan perubahan lintas tab. Data awal buatan untuk demo, tanpa data siswa atau kunci jawaban. Snapshot soal berada pada draft dan percobaan lokal. Penyimpanan lokal ini bukan mekanisme transaksi server atau antrean offline produksi. Workspace lama tetap dipakai oleh mode `NEXT_PUBLIC_APP_MODE=demo` dan pengujian; alur live memakai API berikut.

## Implementasi iterasi 2

Frontend diekspor statis dari Next.js ke `out/` untuk Cloudflare Pages. Pages Functions meneruskan `/api/*` ke Supabase Edge Function melalui binding `SUPABASE_API_URL`. Backend produksi mengakses PostgreSQL melalui `SUPABASE_DB_URL` milik Supabase Edge; migration berada di `supabase/migrations/`.

Lingkungan terpisah: `local` memakai `.private/local.vars` dan database `ruang_ujian_local`, `qa` memakai `.private/qa.vars` dan `ruang_ujian_qa`, sedangkan `production` memakai `.private/production.vars` untuk menyiapkan `app_config` serta secret Cloudflare/Supabase. File produksi tidak menyimpan URL database; validator database menolak target produksi pada profil lokal/QA.

Skema `ruang_ujian` tidak diekspos melalui Data API, RLS aktif, dan akses `anon`/`authenticated` dicabut. API melakukan otorisasi guru/pemilik percobaan, memakai cookie HttpOnly, dan memeriksa origin untuk mutasi. Transaksi dan row lock melindungi revisi/autosave/submit, sedangkan idempotency key mempertahankan bukti penerimaan yang sama pada retry.

Login guru memakai akun individual beserta penugasan kelas/mapel dan akun bootstrap pengelola yang tetap kompatibel. Autentikasi memakai cookie sesi aplikasi dengan hash token di database; Supabase Auth dan multi-sekolah belum diimplementasikan. Modul guru menyediakan master siswa/kelas, bank soal berversi, arsip/duplikasi/remedial, koreksi, Excel/PDF dan audit. Jawaban di browser disimpan sementara dalam localStorage, bukan IndexedDB. Berkas sumber soal/kunci dan hasil impor berada di folder yang diabaikan Git.

## Komponen yang diusulkan

| Komponen                        | Tanggung jawab                                                 |
| ------------------------------- | -------------------------------------------------------------- |
| Next.js (`src/`) dan TypeScript (`server/`) | Halaman siswa/guru dan API serta logika bisnis yang diimplementasikan terpisah dari frontend |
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
- Implementasi satu sekolah membatasi guru melalui penugasan kelas/mapel di server. RLS dan pencabutan hak akses mencegah pembacaan langsung oleh anon/authenticated; isolasi multisekolah masih target pengembangan.
- Akses siswa memakai kode sesi, nomor peserta dan PIN individual, lalu cookie sesi. Backend memverifikasi status sesi, jadwal awal dan kepemilikan percobaan.
- Kredensial server tidak boleh masuk bundle browser. Log tidak memuat PIN, token, atau jawaban siswa.
- Autosave memakai revisi; submit memakai idempotensi dan constraint database agar retry tidak menggandakan hasil.

## Keputusan terbuka

Sesi siswa dan penolakan jawaban lewat tenggat sudah diimplementasikan; finalisasi hanya memakai jawaban yang diterima server. Retensi data, pemulihan penuh saat offline, kapasitas dan uji restore masih perlu diselesaikan. Profil lokal/QA memakai database terpisah; demo terkelola juga terpisah dari produksi. Menurut checklist operasi, staging/dev terkelola masih berbagi database produksi sehingga tidak boleh menjadi sasaran tes mutasi otomatis. Pemisahan database staging tetap pekerjaan lanjutan.
