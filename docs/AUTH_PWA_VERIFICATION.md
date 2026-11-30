# Verifikasi auth, PWA dan pemulihan offline

1 Desember 2026. Implementasi lokal, belum dipush/deploy. Versi yang sedang
dihosting tidak berubah oleh catatan ini. Temuan awal dan syarat penerimaan ada
di [AUTH_PWA_PLAN.md](AUTH_PWA_PLAN.md).

## Kemampuan yang ditambahkan

- Gate sesi guru memakai empat state: checking, authenticated, unauthenticated
  dan error. Fetch modul tidak menentukan apakah pengguna sudah login.
- Pemeriksaan identitas dibagi antar-route guru. Respons lama dibatalkan saat
  batas sesi berubah; 401 terlindungi mengosongkan identitas, sedangkan 403 dan
  kegagalan jaringan tidak dianggap login kedaluwarsa.
- Skeleton auth/modul/siswa memiliki status aksesibel, tidak menerima fokus,
  dan menghormati reduced-motion. Resource memiliki retry tersendiri.
- Build menghasilkan manifest, ikon, shell publik dan precache beridentitas
  build. Worker tidak menyimpan API, media privat, laporan atau mutasi.
- Pembaruan menunggu persetujuan dua tahap seluruh tab. Ujian aktif, draft
  siswa/koreksi, tab tidak dikenal dan tab tidak merespons menunda aktivasi.
  Tidak ada reload atau penghapusan draft otomatis.
- Peserta menyiapkan snapshot terenkripsi secara eksplisit. Kode acak menjadi
  sumber kunci AES-GCM melalui PBKDF2; kunci tidak disimpan terbuka. Identitas,
  soal, draft dan media berada dalam ciphertext, bukan indeks IDB.
- Refresh offline meminta kode lokal dan menjelaskan sesi server belum
  diverifikasi. Pengiriman memeriksa identitas, status, tenggat dan revisi server
  terlebih dahulu. Bukti pengumpulan hanya berasal dari respons server.
- Kesiapan offline mensyaratkan media lengkap, penulisan/read-back berhasil,
  shell worker dengan build yang cocok, penyimpanan persisten serta konfirmasi
  kode sudah disimpan. Kegagalan menyediakan unduh draft, bukan klaim siap.

## Hasil pengujian

| Pemeriksaan | Hasil terverifikasi |
| --- | --- |
| Lint dan TypeScript | Lulus |
| Build produksi static export dan postbuild PWA | Lulus |
| Demo, termasuk panel versi dan teks 200% | 17 lulus |
| Guru, auth, skeleton modul, font/fallback dan draft koreksi | 35 lulus pada preview produksi dengan API tiruan |
| Modul API/database/file | 60 lulus pada PostgreSQL sementara port 55437 |
| Live API/browser | 7 lulus pada database sementara yang sama |
| Browser modul guru | 5 lulus pada database sementara yang sama |
| Metadata frontend/backend | 6 lulus |
| Unit worker/precache | 9 lulus |
| Unit snapshot/enkripsi/media/storage | 5 lulus |
| Browser PWA dan pemulihan offline | 15 lulus, termasuk 320 px/teks 200%, reduced-motion dan axe |

Total 159 skenario otomatis lulus pada rangkaian verifikasi ini. Tombol persiapan
offline yang meluap pada 320 px/teks 200% diperbaiki; pengulangan 15 skenario
produksi lulus. Artefak PWA terakhir ber-ID `291102037411e4872638891c`,
berisi 10 shell publik dan 59 aset. ID ini adalah artefak uji, bukan deployment.

Suite PWA menggunakan Google Chrome desktop dan build produksi yang disajikan
preview Cloudflare lokal. Fixture media, identitas, kode, dan receipt sepenuhnya
sintetis. Izin penyimpanan persisten di sebagian skenario diemulasikan supaya
hasil deterministik; ini bukan bukti retensi data pada perangkat fisik.

Ada dua timeout `page.goto` saat suite guru memakai Next dev pada salinan sumber
bersama symlink dependensi. Pengulangan terhadap preview produksi menghapus
ketergantungan kompilasi dev dan seluruh 35 skenario lulus. Kegagalan awal karena
locator status/alert ambigu diperbaiki dengan target semantik yang spesifik.

Server pengembangan pengguna tidak dihentikan. Pengujian final memakai salinan
sumber di `.private/auth-pwa-verification/`; artefak lokalnya berada pada
`.local/auth-pwa-verification/` di dalam salinan itu. Database uji bukan database
local/QA yang berisi roster nyata, dan bukan Supabase produksi/demo.

## Menjalankan ulang

```sh
npm run test:build-info
npm run test:pwa:unit
npm run test:offline:unit
npm run build
TEACHER_TEST_PRODUCTION=1 npm run test:teacher
npm run test:pwa
```

Untuk suite database, arahkan `TEST_DATABASE_URL` ke database
`ruang_ujian_qa` loopback yang dapat dibuang. Integrasi reseed sintetis memerlukan
`RESEED_TEST_DATABASE_URL` ke instance port 55437 yang sama. Jangan memakai
database berisi ujian nyata. `LIVE_TEST_FRONTEND_PORT` dan `LIVE_TEST_API_PORT`
memisahkan port suite live dari server pengguna.

## Gate yang tetap terbuka

- Instalasi dan offline pada Chrome Android serta Safari iOS perangkat fisik.
- Pembaca layar, kebijakan penyimpanan/eviction dan ketahanan saat perangkat mati.
- Pilot produksi, uji beban dan latihan restore backup.
- Deployment frontend/backend berikut verifikasi metadata runtime setiap env.

Kunjungan pertama tanpa jaringan/cache tidak dapat memuat aplikasi. Login baru,
memulai percobaan, tindakan guru dan pengumpulan final tetap memerlukan server.
Tidak ada Background Sync atau antrean replay mutasi generik.

## Penyesuaian setelah simulasi peserta

Tampilan teknis dipindahkan ke bantuan pendamping setelah pengguna menegaskan
peserta adalah anak SD yang memakai ponsel. Pengulangan mobile/PWA 16 tes dan
live QA 7 tes lulus. Simulasi browser pada dua peserta roster lokal beserta
batas izin storage dicatat di [LOCAL_REAL_SIMULATION.md](LOCAL_REAL_SIMULATION.md).
Angka 159 di atas adalah rangkaian sebelumnya, bukan klaim seluruh skenario
diulang setelah setiap penyesuaian copy.
