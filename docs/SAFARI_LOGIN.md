# Pemeriksaan login Safari iPhone

Status: perbaikan disertakan dalam commit rilis ini dan didorong ke `dev`, `demo`,
`staging`, serta `main`. Cloudflare Pages membangun ulang otomatis per branch.
Verifikasi pada iPhone pelapor tetap wajib setelah build selesai.

## Temuan

`liveApi()` memanggil `AbortSignal.any()` sebelum `fetch()`. API ini baru tersedia
di Safari 17.4; versi sebelumnya gagal sebelum request login dikirim, kemudian
form menampilkan pesan umum. Pengujian sebelum perbaikan mereproduksi kegagalan
dengan menonaktifkan helper tersebut, sedangkan kontrol browser modern berhasil.
Versi iOS dan pesan pada perangkat pelapor belum diketahui, sehingga temuan ini
belum memastikan satu-satunya penyebab insiden di perangkat tersebut.

Cookie tetap first-party: endpoint relatif `/api`, `credentials: same-origin`,
HttpOnly dan SameSite=Lax. Jangan menonaktifkan perlindungan cookie Safari.

## Perbaikan

- `src/lib/request-abort.ts`: memakai AbortController dan timer, tanpa bergantung
  pada `AbortSignal.any()` atau `.timeout()`.
- Tetap membatasi request API/media 25 detik dan metadata 8 detik.
- Membatalkan request lama saat logout/ganti akun; membersihkan timer/listener
  setelah body respons selesai dibaca, gagal, atau dibatalkan.
- Semua pemanggilan helper statis pada source aplikasi dihapus, termasuk media
  offline, monitoring guru dan pemeriksaan versi.
- Tidak mengubah server, PIN, jadwal, data ujian atau aturan otorisasi.

## Rilis

Commit perbaikan ini mendorong ke `dev`, `demo`, `staging`, dan `main` sehingga
keempat situs Pages menerima kode yang sama. Backend tidak berubah: fitur kartu
akses dan metadata rilisnya tetap seperti pada
[catatan deployment kartu akses](DEPLOYMENT_20261201_KARTU_AKSES.md).

Setelah deploy, cek `build-info.json` pada keempat host dan pastikan `commit`
sama dengan commit rilis ini serta `dirty: false`. Jika iPhone masih menampilkan
halaman lama, perbarui PWA/browser tanpa menghapus data situs yang menyimpan
jawaban belum terkirim.

## Verifikasi

- Lint, typecheck, build, dan `git diff --check` berhasil.
- 12 regresi browser melalui `npm run test:safari`: Chrome, WebKit profil iPhone,
  serta WebKit desktop. Masing-masing menguji API normal, tanpa `.any()`, tanpa
  kedua helper, serta penolakan PIN/jadwal.
- Cookie HttpOnly benar-benar diterbitkan server HTTP sintetis loopback dan
  diwajibkan pada request identitas, termasuk sesudah reload. Tidak memakai
  `route.fulfill()` untuk mengklaim kompatibilitas cookie WebKit.
- 8 unit batas waktu/pembatalan/klien API, 5 unit offline termasuk pemuatan media
  tanpa helper statis, serta 53 regresi guru berhasil.
- Server pengujian hanya melayani artefak `out` dan API sintetis. Tidak tersambung
  ke database atau peserta produksi.

WebKit Playwright bukan perangkat iPhone fisik atau mesin Safari lama.
Uji ulang perangkat pelapor setelah deployment tetap diperlukan. Jangan
menghapus data situs pada perangkat yang menyimpan jawaban belum terkirim.
Pembatasan IndexedDB, perpindahan Safari/PWA, dan background/terminasi iOS
memerlukan pemeriksaan terpisah bila keluhan tetap terjadi.
