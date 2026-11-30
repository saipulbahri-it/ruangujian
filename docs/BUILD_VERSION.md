# Identitas versi pada UI

Panel **Informasi versi** di footer menampilkan versi aplikasi dari `package.json`,
commit dan branch sumber, ID/waktu build, versi Next.js/React, serta riwayat 12
commit terbaru. Tautan GitHub membuka riwayat lengkap. Riwayat sumber bukan daftar
deployment: commit dokumentasi atau commit yang belum dirilis tidak otomatis
menjadi versi runtime.

`npm run build` membuat metadata publik baru sebelum Next.js membangun aplikasi,
lalu menyiapkan precache PWA. Metadata yang tertanam di bundle sama dengan
`out/build-info.json`; panel tidak mengambil commit terbaru dari GitHub karena
belum tentu itulah kode yang sedang digunakan.

Gunakan perintah npm tersebut, bukan `npx next build/dev` langsung. Konfigurasi
menolak pemanggilan langsung tanpa identitas dari wrapper agar tidak menerbitkan
JSON build lama atau melewatkan postbuild PWA.

- Cloudflare menggunakan `CF_PAGES_COMMIT_SHA` dan `CF_PAGES_BRANCH`.
- Checkout lokal menggunakan Git. Perubahan belum di-commit diberi label
  **modifikasi lokal**, bukan diklaim identik dengan commit.
- Sumber ekspor tanpa Git tidak menebak commit dari checkout induk.
- Lingkungan ditentukan dari hostname yang sedang dibuka; branch sumber
  ditampilkan terpisah. Satu artefak yang dipromosikan tetap memiliki identitas
  build yang sama.
- Metadata hanya berisi field publik yang diizinkan. Token, daftar siswa,
  konfigurasi database, nama file lokal, dan profil pengguna tidak disertakan.

## Backend terpisah

Panel memeriksa `GET /api/health` hanya saat dibuka atau diminta ulang. Health API
baru dapat melaporkan `release.apiVersion`, `appVersion`, `commit`, dan `buildId`.
Tiga field terakhir berasal dari variabel runtime publik yang diatur operator:
`APP_VERSION`, `APP_COMMIT_SHA` (SHA lengkap), serta `APP_BUILD_ID`.

Nilainya harus berasal dari artefak **backend yang benar-benar dideploy**, bukan
HEAD frontend yang kebetulan terbaru. Tidak perlu mengubah database. Backend lama,
metadata yang belum dikonfigurasi, dan koneksi offline ditampilkan secara eksplisit
sebagai belum tersedia/tidak dapat diperiksa. Nomor versi deployment Supabase Edge
tidak ditebak dari commit frontend dan tidak membutuhkan token manajemen di browser.

Pembaruan ini belum mengubah identitas build yang sedang dihosting. Setiap
lingkungan baru akan menampilkan panel setelah perubahan frontend dirilis; field
backend baru memerlukan deployment backend serta pengaturan metadata publiknya.
