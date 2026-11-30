# Kartu akses siap cetak dan QR kode ujian

Status: implementasi lokal dan pengujian otomatis selesai; belum dideploy melalui
pekerjaan ini. Jangan menganggap domain ujian sudah menerima perubahan.

## Membuat kartu

### Kartu baru atau PIN pengganti

Setelah membuat sesi, menduplikasi sesi/remedial, atau mengganti PIN peserta,
dialog **Simpan kartu akses peserta** menyediakan:

- **URL aplikasi untuk QR**, menggunakan alamat halaman masuk aplikasi.
- **Cetak kartu**, menyiapkan pratinjau PDF lalu meminta dialog cetak browser.
- **Pratinjau kartu**, untuk memeriksa tata letak sebelum mencetak.
- **Unduh PDF siap cetak**, dengan nama, kelas/judul bila tersedia, kode ujian,
  nomor peserta, PIN, QR, dan garis potong.
- **Simpan berkas teks**, sebagai cadangan untuk mencetak ulang.

Periksa URL sebelum mengunduh. Gunakan HTTPS domain yang dapat dijangkau ponsel
peserta, bukan localhost, alamat komputer guru, atau URL halaman `/guru`.
Jika membuka aplikasi lewat domain preview, isian awal memakai domain preview;
ubah ke domain tujuan ujian jika diperlukan. Generator tidak memeriksa apakah
domain yang diketik benar-benar menghosting aplikasi.

Guru berwenang dapat membuka kembali kartu dari panel sesi terpilih.

### Mencetak ulang tanpa mengganti PIN

1. Pada **Sesi ujian** (`/guru/sesi`), pilih sesi lalu tekan **Cetak kartu akses**
   di dalam panel detail sesi tersebut. Di Monitoring, tombol berada di panel
   sesi yang dipilih, bukan di header umum atau setiap baris daftar.
2. Aplikasi mengambil kartu dari database untuk sesi terpilih. Tidak perlu
   mengunggah atau memilih berkas.
3. Periksa kode sesi, jumlah peserta, dan URL aplikasi.
4. Pilih **Cetak kartu**. Jika browser tidak membuka dialog cetak, gunakan
   **Unduh PDF siap cetak** dan cetak dari pembaca PDF.

Nama, nomor dan PIN berasal dari endpoint guru
`GET /api/teacher/sessions/:id/access-cards`. Endpoint memeriksa penugasan kelas
dan mata pelajaran sebelum membuka PIN. Respons memakai `no-store, private`;
worker tidak menyimpan API, PIN, atau PDF. Audit mencatat siapa membuka kartu,
ID sesi dan jumlah peserta, tanpa PIN.

Login tetap memeriksa `pin_hash`. Salinan untuk cetak disimpan di
`participants.pin_ciphertext` dengan AES-256-GCM, nonce acak, dan ikatan ke ID
peserta, ID sesi, serta hash PIN aktif. Pembuatan sesi, duplikasi/remedial dan
penggantian PIN menyimpan hash serta ciphertext dalam transaksi yang sama.
Kartu cetak ulang mengikuti PIN aktif, bukan menampilkan PIN yang sudah dicabut.

Kunci `ACCESS_CARD_KEY` berupa 32 byte acak (64 karakter heksadesimal) disimpan
sebagai secret runtime, terpisah dari database dan `AUTH_SECRET`. Jangan taruh
kunci di `app_config`, Git, bundle, atau log. Backup kunci disimpan terpisah dari
backup database. Jangan mengganti kunci begitu saja: ciphertext lama memerlukan
kunci asal atau prosedur re-enkripsi yang diverifikasi.

### Penyiapan sekali untuk sesi lama

Sesi lama hanya memiliki hash yang tidak bisa dibalik menjadi PIN. Pengelola
menyiapkan ciphertext dari kartu yang sudah disimpan, **sekali saat migrasi**,
bukan setiap guru mencetak. Tidak ada upload pada layar cetak.

Perintah lokal/QA:

```sh
npx tsx scripts/prepare-access-cards.ts --profile=local --cards=.private/kartu.txt --apply=true
```

Perintah menolak target produksi, membuat backup privat, mengunci sesi/peserta,
dan memeriksa semua PIN terhadap hash aktif sebelum menulis. Kartu kurang,
duplikat, atau PIN yang sudah diganti membatalkan seluruh penyiapan. Hash,
cookie login, jawaban, nilai dan jadwal tidak diubah. Pengulangan dengan kartu
yang sama tidak menulis ulang ciphertext.

Untuk produksi/demo, gunakan prosedur operator yang memverifikasi project,
backup, snapshot hash aktif, secret runtime dan transaksi penuh. Jangan menjalankan
reseed. Jika kartu lama tidak tersedia, beri tahu pengelola; aplikasi tidak
mereset PIN otomatis hanya agar tombol cetak berhasil.

## Cara mencetak dan membagikan

- Kertas **A4 portrait**, satu sisi, ukuran asli **100%**.
- PDF memuat **6 kartu per halaman** (2 kolom × 3 baris), tiap kartu 93 × 86 mm,
  dengan margin tepi 10 mm dan jarak antarkartu 4 mm.
- Jangan memakai pengaturan beberapa halaman PDF dalam satu lembar printer.
- Gunting mengikuti garis putus-putus. Sisakan ruang putih di sekeliling QR.
- Coba cetak satu lembar, pindai QR dengan ponsel peserta, dan periksa URL serta
  kode yang terisi sebelum mencetak seluruh kelas.
- Bagikan kartu satu per satu kepada peserta yang sesuai. PDF/TXT berisi PIN
  terbuka: jangan unggah ke situs umum atau kirim seluruh berkas ke grup kelas.

Jika font/PDF gagal dimuat, simpan berkas teks sebelum menutup dialog dan coba
kembali. Pesan siap PDF hanya berarti berkas berhasil dibuat di browser,
bukan konfirmasi printer sudah mencetak.

Tombol Cetak kartu memanggil fungsi cetak pada pratinjau PDF, bukan mencetak
seluruh halaman aplikasi atau daftar PIN di belakang dialog. Pratinjau tersimpan
sebagai URL blob lokal sementara; URL dicabut saat alamat berubah atau dialog
ditutup. CSP hanya ditambah izin frame `blob:`, tetap menolak embedding aplikasi
melalui `frame-ancestors 'none'` dan X-Frame-Options DENY.

## Perilaku QR

Contoh sintetis:

```text
https://ujian.example/?sesi=CONTOH01
```

QR hanya memuat alamat aplikasi dan kode ujian. Kolom **Kode ujian** terisi
otomatis, masih bisa diedit, dan menampilkan petunjuk untuk mengisi nomor/PIN.
Kolom nomor serta PIN tetap kosong. Parameter URL untuk PIN/nomor tidak digunakan
dan tidak ada login atau mulai ujian otomatis.

Kode kosong, tidak valid, lebih dari 40 karakter, atau parameter `sesi` ganda
diabaikan agar peserta bisa mengisi manual. Kode dari URL bukan bukti otorisasi:
login, PIN, identitas, jadwal, status sesi, dan tenggat tetap diperiksa server.

Gunakan halaman masuk tanpa parameter jika QR gagal dipindai, lalu ketik kode,
nomor, dan PIN yang tercetak pada kartu.

## Arah tampilan dan alasan

- ENERGY 1 / RHYTHM 1 / MOTION 1: alat cetak fungsional, tanpa animasi/dekorasi baru.
- Enam kartu per A4 memberi ruang untuk nama panjang, isian terbaca, dan QR 34 mm.
- Kartu hitam-putih menghemat tinta dan tidak bergantung pada warna status.
- Garis putus-putus berfungsi sebagai panduan gunting, bukan dekorasi.
- Noto Sans lokal mengikuti pola PDF proyek dan mendukung nama beraksen yang
  diuji. Nama dibungkus, tidak dipotong dengan elipsis.
- QR vektor memakai koreksi M serta quiet zone 4 modul; tidak diberi logo/gambar.
- Dialog, tombol, label, dan alert memakai komponen aplikasi yang sudah ada.
- Satu tombol di panel sesi terpilih memastikan konteks cetak jelas.
- PDF/QR baru dimuat saat diperlukan agar login peserta tidak memuat pustaka PDF.

## Bukti verifikasi lokal

| Pemeriksaan | Hasil |
| --- | --- |
| Lint, typecheck, build produksi static export/PWA | PASS |
| Unit URL, query, impor dua format TXT, duplikat, data rusak, round trip | PASS, termasuk dalam 7 pengujian unit |
| Paginasi PDF 1, 6, 7, 31, dan 100 peserta; ukuran A4 dan batas margin | PASS, termasuk dalam pengujian unit |
| Browser produksi lokal: impor, unduh PDF/TXT, URL invalid, font gagal, mobile 320 px, query QR, login manual | PASS, 4 pengujian fitur awal |
| Tombol cetak terlihat dari Monitoring, pemilih berkas, pratinjau PDF, cetak langsung, dan pencabutan blob | PASS, 2 pengujian tambahan; primitive print diintersep, bukan hasil printer fisik |
| Regresi workspace guru: pembuatan sesi, PIN pengganti, dialog, monitoring, koreksi, aksesibilitas/responsif | PASS, 11 pengujian yang dijalankan bersama |
| Pemindaian hasil render PDF pada 150 dpi dengan Apple Vision | PASS, seluruh 6 QR di halaman pertama terbaca persis `https://ujian.example/?sesi=CONTOH01` |
| Peninjauan visual PDF serta ekstraksi teks nama panjang/beraksen | PASS, kartu dan nama tidak terpotong pada fixture yang diperiksa |
| Pemeriksaan browser saat impor/unduh | PASS, tidak ada mutasi API atau error JavaScript pada skenario utama |
| Printer fisik | BLOCKED pada percobaan sebelumnya: antrean diterima, printer offline |
| Hasil kertas/gunting, kamera ponsel fisik, deployment tujuan | NOT RUN |

Seluruh fixture sintetis, bukan kartu/PIN peserta sebenarnya. Artefak lokal:
`.local/access-cards-verification/kartu-contoh.pdf`, `halaman-1.png`, dan `teks.txt`.
Contoh ini bukan kartu untuk dibagikan kepada peserta.

Rangkaian browser sempat gagal pada dua locator alert yang juga mencocokkan
announcer Next.js. Locator dipersempit ke region/form yang sesuai; pengulangan
seluruh 15 skenario lulus.

Setelah penambahan tombol cetak langsung, 17 skenario browser lulus. Pengujian
awal menemukan link tersembunyi di tab pengaturan dan CSP menolak pratinjau blob;
link sempat dipindah ke header Monitoring dan CSP dibatasi untuk mengizinkan blob frame.
Sesuai koreksi pengguna, tombol kini hanya berada pada panel sesi terpilih dan
mengambil kartu dari database. Alur impor per cetak dan tombol header dihapus.
Native print PDF pada Chrome headless sempat crash; regresi kemudian mengintersep
primitive print dan memverifikasi targetnya. Ini bukan bukti dialog OS atau
printer fisik sudah selesai mencetak. Fokus kembali ke tombol Cetak kartu agar
Escape tetap menutup dialog aplikasi setelah pencetakan.

Percobaan fisik sebelumnya mengirim satu halaman contoh ke antrean HP DeskJet
2130, tetapi printer melaporkan offline. Hasil kertas belum terverifikasi.

Pemeriksaan dependency melaporkan dua temuan moderate pada rantai
`exceljs → uuid`, bukan paket QR baru. Tidak dilakukan downgrade/force fix
menjelang ujian; tindak lanjut dependency terpisah tetap diperlukan.

Jalankan ulang:

```sh
npm run test:access-cards
npm run lint
npm run build
npm run typecheck
TEACHER_TEST_PRODUCTION=1 npm run test:teacher -- tests/teacher/access-cards.spec.ts tests/teacher/workspace.spec.ts
```

Pengujian browser di atas menggunakan preview lokal tanpa binding produksi dan
API tiruan. Tidak ada backend, database, jadwal, roster, PIN nyata, atau
deployment yang diubah untuk membuat kartu.
