# Komponen UI shadcn

Ruang guru dan halaman login memakai komponen resmi [shadcn/ui](https://ui.shadcn.com/) dari [preset b7Br7G7Ci](https://ui.shadcn.com/create?preset=b7Br7G7Ci), diperiksa pada 30 November 2026.

## Konfigurasi

- Base UI, style Maia, base color Mist, tema Emerald.
- Inter Variable disajikan dari paket lokal; build tidak memerlukan unduhan font dari Google.
- Judul “Ruang Ujian” pada login dan nama aplikasi di header memakai Outfit Variable berbobot 800: bentuk geometris membulat memberi identitas yang modern dan ramah untuk aplikasi sekolah. Font dimuat melalui `next/font/local` dari `public/fonts/Outfit-Variable.ttf`; lisensi OFL ada di `public/fonts/OFL-Outfit.txt`. Teks isi tetap memakai Inter Variable.
- Ikon Lucide, radius medium, menu default dengan accent subtle.
- Konfigurasi berada di `components.json`; komponen disimpan di `src/components/ui`.
- Sumber diambil dari registry resmi `https://ui.shadcn.com/r/styles/base-maia/{komponen}.json`. Placeholder ikon diganti dengan Lucide dan utilitas `cn` memakai `clsx` serta `tailwind-merge`.
- `src/app/shadcn.css` adalah stylesheet pendukung dari paket resmi shadcn versi 4.23.1, disimpan lokal. Berkas ini menyediakan variant state Base UI, termasuk orientasi tab.
- Lisensi MIT sumber komponen disimpan di `src/components/ui/LICENSE`.

## Penyesuaian Ruang Ujian

Identitas hijau, judul dua warna, nama guru, dan kelas pada area ilustrasi tetap dipakai. Preset Emerald menjadi sumber awal komponen; token ruang kerja kini mengikuti hijau forest `#174538`, latar paper `#F3F6EE`, dan teks `#19362C` agar konsisten dengan login. Token `--muted-foreground` diperkuat menjadi `#56665e` untuk kontras teks di permukaan abu-abu. Warna background muted shadcn dipetakan ke `bg-ui-muted` agar tidak mengubah penggunaan `text-muted` lama pada layar siswa/demo.

Button utama memiliki tinggi minimum 44 px dan teks dapat membungkus saat diperbesar. Input memakai border yang lebih tegas. Animasi komponen mengikuti preferensi reduced-motion. Dialog aplikasi memakai judul aksesibel, penguncian fokus, Escape, dan pemulihan fokus.

## Cakupan penerapan

- Login peserta/guru: Card, Button, Input, Label, serta Dialog untuk bantuan.
- Ruang guru: Card, Badge, Tabs, Table, Input, Progress, Dropdown Menu, serta
  Select shadcn/ui Base UI. Pemilihan sesi, filter, kelas, peran, jenis soal,
  dan kunci jawaban tidak lagi memakai select native.
- Monitoring: ringkasan dari roster yang sama, pencarian/filter, 10 peserta per halaman, timestamp pembaruan dan penanda kegagalan polling. Status online tidak disimpulkan dari jawaban tersimpan.
- Pengaturan sesi: tindakan buka/tutup, ekspor, publikasi dan hapus memakai kontrak API yang tersedia; server tetap menentukan kelayakan tindakan.
- Koreksi: satu soal, gambar, rubrik, skor/catatan, filter soal dan navigasi. Soal tertulis belum dinilai dibuka terlebih dahulu. Tombol simpan dan status tersimpan dipisahkan dari draft; penutupan draft meminta konfirmasi. Hasil terbit tidak dapat diedit dari panel.
- Auth/modul/siswa: primitive Skeleton resmi base-maia memakai token `bg-ui-muted`, `aria-hidden` dan `motion-reduce:animate-none`. Gate data memakai `aria-busy` dan teks status; placeholder tidak menerima fokus. Retry hanya memuat resource yang gagal, tanpa menghapus data/draft yang sudah ada.

Auth provider, skeleton, PWA dan panel identitas build terbaru masih perubahan
lokal, bukan kemampuan yang sudah terdeploy. Hasil dan batas perangkat dicatat di
[AUTH_PWA_VERIFICATION.md](AUTH_PWA_VERIFICATION.md).

Iterasi modul guru menambahkan bank soal server dengan versi immutable, akun individual beserta penugasan, Excel/PDF, remedial, serta halaman `/guru/koreksi`. Rincian implementasi dan bukti penerimaan ada di [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Server menentukan akses, revisi, nilai dan kesiapan publikasi.

## Verifikasi

Jalankan `npm run test:teacher` untuk pengujian UI dengan API tiruan. Semua permintaan `/api/**` pada suite ini diintersep sehingga tidak membaca/menulis database produksi. Suite memeriksa pencarian/filter/pagination, koreksi dan konflik, perlindungan draft, validasi skor, kartu akses/PIN, penolakan publikasi, konfirmasi hapus, kegagalan polling, dialog keyboard, viewport 320–1440 px, serta keterjangkauan tombol saat teks 200%.

Pemeriksaan axe menggunakan tag WCAG 2 A/AA dan 2.1 AA pada monitoring serta panel koreksi. Pemeriksaan otomatis tidak menggantikan uji perangkat fisik, pembaca layar, atau autentikasi/database nyata. Screenshot tersedia di `.local/shadcn/` setelah suite dijalankan.

## Navigasi, badge, dan sesi terpilih

Perubahan lokal berikut mempertahankan tema forest/paper serta komponen yang ada:

- `TeacherHeader` dipakai Monitoring dan seluruh modul. Lebar maksimum, padding,
  identitas, tinggi header, serta menu sama di setiap route.
- Enam menu ditampilkan sebagai grid 2/3/6 kolom sesuai ruang yang tersedia.
  Menu aktif memakai latar solid, label dan `aria-current="page"`, bukan warna
  teks saja. Koreksi menandai menu Hasil & laporan. Ikon mewakili tujuan nyata.
- Font weight menu tetap sama saat aktif/nonaktif. `scrollbar-gutter: stable`
  mencegah perubahan lebar ketika panjang halaman berbeda.
- Sesi terpilih disimpan di `?session=ID` saat memilih dropdown atau kartu sesi.
  Setiap tautan menu membawa ID yang sama, termasuk ke modul yang tidak memakai
  data sesi secara langsung. Refresh dan Back/Forward membaca URL tersebut.
- Pemilihan awal/ID yang tidak tersedia disesuaikan setelah daftar berhasil
  dimuat, dengan `replaceState`; pilihan pengguna memakai `pushState`.
  Tidak ada penulisan URL dari hasil pemuatan yang gagal. ID URL bukan izin akses.
- Header, halaman sesi, Monitoring, serta Hasil memakai satu helper URL. Detail
  koreksi tetap memakai pasangan `session` dan `attempt` yang sesuai; pergantian
  sesi tidak membawa `attempt` lama.

| Variant badge | Warna | Makna |
| --- | --- | --- |
| `success` | Hijau | Terkumpul, lengkap, aktif, hasil terbit |
| `info` | Biru | Mengerjakan, sesi berlangsung, informasi versi paket aktif |
| `warning` | Kuning | Belum dibuka/terbit, belum dinilai, perlu finalisasi |
| `neutral` | Abu-abu | Belum mulai, ditutup, nonaktif, arsip |
| `destructive` | Merah | Masalah/aksi destruktif yang memang perlu perhatian |

Warna status hanya digunakan untuk arti tersebut. Teks tetap wajib. Pasangan
foreground/background untuk empat variant baru diuji dari computed style dan
memenuhi rasio teks minimal 4,5:1 pada layar yang diuji.

### Select dan formulir

Sumber Select diperiksa melalui CLI resmi shadcn (`info`, `docs select`,
`add select --dry-run`, dan `--view`), kemudian diadaptasi ke `@/lib/utils`
serta Base UI yang sudah terpasang. Registry menyarankan paket utilitas `cn`,
tetapi proyek memakai utilitas lokal sehingga dependency itu tidak dipasang.
Dokumentasi shadcn dan Base UI Select dikonsultasikan untuk `items`, label,
hidden input form, serta pengelompokan item.

`TeacherSelect` mengomposisikan primitive resmi, bukan dropdown buatan sendiri.
Trigger minimal 48 px, item minimal 44 px, label panjang membungkus, popup dibatasi
viewport, dan nilai form tetap tersedia melalui nama field. Pilihan kunci A/nilai
nol tidak dianggap kosong. Escape menutup popup Select lebih dahulu, bukan
langsung menutup/membuang formulir dialog di belakangnya.

### Verifikasi iterasi ini

- PASS: lint, typecheck, build static/PWA.
- PASS: 52 skenario browser guru pada preview produksi lokal dengan API tiruan,
  termasuk 9 skenario navigasi/Select baru. Tidak menggunakan database produksi.
- PASS: enam menu dapat diklik, pilihan menu aktif benar, sesi bertahan melalui
  klik kartu/dropdown, pergantian modul, refresh, Back/Forward, serta fallback ID.
- PASS: posisi dan dimensi seluruh sel menu sama antar tujuh route guru pada
  390 dan 1440 px; navigasi muat pada 320/390/768/1440 px.
- PASS: pointer/keyboard Select, kunci A/B, perubahan jenis soal, kelas,
  filter arsip/hasil, peran akun, serta pengiriman `examId` dari FormData.
- PASS: popup di viewport 320 px dengan teks 200%; tidak ada overflow halaman.
- PASS bersyarat: axe pada popup terbuka tidak menemukan masalah pada UI aplikasi
  yang diperiksa setelah mengecualikan hanya `[data-base-ui-focus-guard]`.
  Base UI 1.9 memasukkan sentinel fokus `aria-hidden`/tabbable yang dilaporkan
  axe. Pengecualian ini tidak membuktikan seluruh tree bebas masalah aksesibilitas.
  Tidak ada kontrol aplikasi/opsi Select yang dikecualikan.
- NOT RUN: perangkat fisik, pembaca layar, deployment publik.

Regresi awal menemukan penanganan Escape pada popup bersarang, teks ikon default,
serta locator yang belum menunggu animasi penutupan popup. Komponen/tes diperbaiki
dan seluruh 52 skenario dijalankan ulang hingga lulus. Bukti gambar:
`test-results/teacher/navigation-select-*/nav-mobile.png` dan
`test-results/teacher/navigation-select-*/badges-monitoring.png`.

Frontend lokal yang benar-benar disajikan pada `localhost:3000` telah diperbarui
dari build lama ke artefak `072a0a498851976f8c3874b6`, lalu diverifikasi di tab
pengguna: menu membawa `?session`, tidak ada select native di Monitoring/Sesi,
badge memakai variant semantik, dan sesi tetap sama saat berpindah menu.
Backend, PIN, jadwal, dan data ujian tidak diubah oleh pembaruan frontend ini.
