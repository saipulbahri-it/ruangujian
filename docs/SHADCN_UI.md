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
- Ruang guru: Card, Badge, Tabs, Table, Input, Progress dan Dropdown Menu. Select native dipertahankan untuk pemilihan sesi dan filter.
- Monitoring: ringkasan dari roster yang sama, pencarian/filter, 10 peserta per halaman, timestamp pembaruan dan penanda kegagalan polling. Status online tidak disimpulkan dari jawaban tersimpan.
- Pengaturan sesi: tindakan buka/tutup, ekspor, publikasi dan hapus memakai kontrak API yang tersedia; server tetap menentukan kelayakan tindakan.
- Koreksi: satu soal, gambar, rubrik, skor/catatan, filter soal dan navigasi. Soal tertulis belum dinilai dibuka terlebih dahulu. Tombol simpan dan status tersimpan dipisahkan dari draft; penutupan draft meminta konfirmasi. Hasil terbit tidak dapat diedit dari panel.

Iterasi modul guru menambahkan bank soal server dengan versi immutable, akun individual beserta penugasan, Excel/PDF, remedial, serta halaman `/guru/koreksi`. Rincian implementasi dan bukti penerimaan ada di [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Server menentukan akses, revisi, nilai dan kesiapan publikasi.

## Verifikasi

Jalankan `npm run test:teacher` untuk pengujian UI dengan API tiruan. Semua permintaan `/api/**` pada suite ini diintersep sehingga tidak membaca/menulis database produksi. Suite memeriksa pencarian/filter/pagination, koreksi dan konflik, perlindungan draft, validasi skor, kartu akses/PIN, penolakan publikasi, konfirmasi hapus, kegagalan polling, dialog keyboard, viewport 320–1440 px, serta keterjangkauan tombol saat teks 200%.

Pemeriksaan axe menggunakan tag WCAG 2 A/AA dan 2.1 AA pada monitoring serta panel koreksi. Pemeriksaan otomatis tidak menggantikan uji perangkat fisik, pembaca layar, atau autentikasi/database nyata. Screenshot tersedia di `.local/shadcn/` setelah suite dijalankan.
