# Deployment kartu akses berbasis database — 1 Desember 2026

Sumber rilis: `535168bf2c9de815359f404f25eb92ccb7ccaf8b`
("Lengkapi PWA, autentikasi guru, kartu akses, dan UI modul").

## Masalah yang diperbaiki

Frontend baru sudah menampilkan tombol **Cetak kartu akses** di panel sesi terpilih,
tetapi edge function `ruang-ujian-api` masih versi lama yang belum memiliki route
`GET /api/teacher/sessions/:id/access-cards`. Akibatnya tombol gagal memuat kartu.
Perbaikan dilakukan di backend dan data, tanpa mengubah PIN atau data ujian.

## Perubahan database (aditif, tanpa reseed)

- Menambah kolom `ruang_ujian.participants.pin_ciphertext text` pada database demo dan produksi.
- Menyimpan salinan PIN terenkripsi AES-256-GCM untuk 31 peserta di tiap lingkungan,
  dengan AAD yang mengikat `id`, `session_id`, dan `pin_hash` peserta.
- Kunci enkripsi per lingkungan (`ACCESS_CARD_KEY`, 64 hex) dibuat terpisah dari
  `AUTH_SECRET` dan disimpan privat di `.private/access-card-keys/`.
- Validasi sebelum menulis: setiap PIN dari kartu tersimpan dicocokkan dengan
  `pin_hash` aktif. Tidak ada PIN yang direset.

Pemeriksaan sebelum/sesudah (dibandingkan dengan backup hanya-baca):

| Tabel | Demo | Produksi |
| --- | --- | --- |
| `exam_sessions` | tidak berubah | tidak berubah |
| `participants` (tanpa kolom baru) | tidak berubah | tidak berubah |
| `attempts` | tidak berubah | tidak berubah |
| `exams` | tidak berubah | tidak berubah |
| `media` | tidak berubah | tidak berubah |
| Cakupan kartu | 31/31 | 31/31 |

Sesi nyata tetap `FF1D5D6D` (terbuka, belum dipublikasikan), 31 peserta, 0 attempt,
dengan jadwal yang sama.

## Edge function

| Lingkungan | Sebelum | Sesudah | Status |
| --- | --- | --- | --- |
| Demo (`ruang-ujian-demo`) | versi 7 | versi 9 | ACTIVE |
| Produksi (`saiba Project`) | versi 4 | versi 6 | ACTIVE |

`verify_jwt=false`, `ACCESS_CARD_KEY` diatur sebagai secret edge di kedua proyek.
Nilai kunci dan token tidak dicatat di dokumen ini.

## Frontend (Cloudflare Pages, Git)

Branch `dev`, `demo`, `staging`, dan `main` di-fast-forward ke `535168b`.
`build-info.json` di keempat situs melaporkan commit `535168b` dan `/api/health` `200`.
Commit dokumentasi ini hanya menambah berkas dokumen dan tidak mengubah runtime:

- `https://ruang-ujian-sd.pages.dev` (produksi)
- `https://dev.ruang-ujian-sd.pages.dev`
- `https://staging.ruang-ujian-sd.pages.dev`
- `https://demo.ruang-ujian-sd.pages.dev`

## Verifikasi

- Lint, typecheck, build lulus.
- 98 tes lulus pada `535168b`: 53 guru, 16 PWA, 7 live, 5 browser modul, 17 default.
- Uji browser headless pada `dev`, `demo`, dan produksi: tepat satu tombol
  "Cetak kartu akses" di sesi terpilih, dialog menampilkan **31 PIN** enam digit,
  tanpa pesan kesalahan, dan aksi PDF/print tersedia.
- Uji API terautentikasi pada `dev` (backend produksi) dan `demo`: endpoint
  `access-cards` mengembalikan 31 kredensial untuk `FF1D5D6D`.

## Batas

- Cetak diverifikasi di Chrome headless, bukan printer fisik.
- Perangkat fisik, pembaca layar, dan uji beban/restore produksi tetap di luar cakupan.
- Token Supabase sementara disimpan privat di `.private/` (di luar Git) dan berlaku
  paling lama 24 jam. Kunci `ACCESS_CARD_KEY` wajib dipertahankan agar kartu dapat
  dicetak ulang; kehilangan kunci membuat PIN lama tidak dapat dibuka kembali.
