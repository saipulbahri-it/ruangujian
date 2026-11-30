# Temuan dan task plan darurat UI/UX peserta SD

Status: rencana perbaikan, bukan bukti implementasi atau izin deployment.
Target: sebelum ujian pagi ini. Waktu tersisa dan batas rilis harus dikonfirmasi
oleh penanggung jawab ujian; dokumen ini tidak menetapkan ulang jadwal sesi.

## Tujuan

Peserta menggunakan ponsel dan cukup memahami alur berikut:

**Masuk → Periksa nama → Mulai menjawab → Jawab soal → Kumpulkan → Selesai.**

Pertahankan identitas visual dan komponen yang ada. Jangan redesign aplikasi
guru, mengganti sistem desain, atau menambah fitur sebelum ujian.

## Dasar temuan dan batas verifikasi

- Review sumber lokal dan Chrome dengan viewport 320, 360, 390, dan 768 px,
  tinggi 844 px, memakai API dan identitas sintetis; bukan data siswa nyata.
- Pada baseline audit, tombol Mulai ujian berada sekitar 1.514 px dari atas dan
  pertanyaan pertama sekitar 1.208 px dari atas pada viewport 390 × 844 px.
  Angka tersebut adalah pengukuran tata letak baseline, bukan hasil versi akhir.
- Login, bantuan, tampilkan PIN, pilihan jawaban, autosave, navigasi soal,
  konfirmasi, serta pengumpulan diuji menggunakan API tiruan.
- Simulasi kegagalan jaringan mempertahankan jawaban yang dipilih dan tidak
  menampilkan bukti pengumpulan palsu. Tidak ada error JavaScript pada skenario
  audit yang berhasil dijalankan.
- Tidak ditemukan overflow horizontal pada ukuran yang diuji. Tombol login
  setinggi 48 px dan tombol navigasi 44 px pada baseline.
- Ponsel fisik, keyboard layar, PWA produksi, backend produksi, beban peserta,
  dan uji langsung bersama anak belum diverifikasi dalam audit ini.
- Saat penulisan rencana, komponen `student-support-dialog.tsx` dan integrasi
  bantuan mulai terlihat pada working tree. Ini indikasi implementasi parsial,
  bukan bukti masalah sudah selesai. Semua task tetap terbuka sampai diuji.
- Temuan baseline tidak membuktikan bahwa versi yang sedang dihosting sama
  dengan sumber lokal. Verifikasi artefak rilis diperlukan.

## Temuan

| ID | Prioritas | Masalah dan dampak | Lokasi sumber |
| --- | --- | --- | --- |
| F01 | P0 | Pengaturan offline/pemulihan muncul sebelum pertanyaan. Anak harus menggulir untuk menemukan soal saat waktu sudah berjalan. | `src/components/live/student.tsx`, panel kesiapan offline dan `AttemptScreen` |
| F02 | P0 | Konfirmasi peserta terlalu panjang: pemulihan perangkat dan petunjuk teknis mendahului tombol mulai. | `src/components/live/student.tsx`, konfirmasi peserta |
| F03 | P0 | Istilah server, snapshot, shell worker, persisten, autentikasi, revisi, draft, dan finalisasi membebani anak, terutama ketika terjadi gangguan. | `student.tsx`, `student-offline-recovery.tsx`, `src/lib/live-api.ts` |
| F04 | P0 | Tindakan buang salinan/keluar dan pilihan konflik data terlalu mudah dijangkau dalam alur anak. Salah memilih dapat menghilangkan atau mengganti jawaban. | `student-offline-recovery.tsx`, dialog keluar dan panel konflik di `student.tsx` |
| F05 | P0 | Tinjau jawaban lebih menonjol daripada Lanjut. Navigasi menjadi dua baris pada 320 px; peserta dapat berpindah tanpa membaca soal yang masih di bawah layar. | `student.tsx`, navigasi pengerjaan |
| F06 | P0 | Konfirmasi dan halaman selesai masih berpusat pada istilah serta bukti teknis, bukan kepastian sederhana bahwa jawaban terkumpul. | `student.tsx`, dialog pengumpulan dan receipt |
| F07 | P1 | Informasi versi/commit/backend dan penawaran pemasangan/pembaruan aplikasi menambah pilihan yang tidak diperlukan peserta. | `src/components/build-information.tsx`, `src/components/pwa/pwa-provider.tsx`, `src/app/layout.tsx` |
| F08 | P1 | Istilah kode sesi, nomor peserta, dan PIN memerlukan konsistensi dengan kartu akses; petunjuk login belum menyebut semua isian pada ringkasan awal. | `src/components/live/join.tsx` dan kartu akses guru |

P0 = wajib ditangani dan diverifikasi sebelum rilis perbaikan untuk ujian.
P1 = ditunda bila mengganggu penyelesaian P0. Prioritas ini berdasarkan dampak
terhadap peserta dan keamanan jawaban, bukan ukuran perubahan kode.

## Task P0: urutan pengerjaan segera

### SD-01. Ringkas konfirmasi peserta

Menangani F02. Area: `student.tsx`.

- [ ] Tampilkan nama dan kelas sebagai identitas utama; judul ujian, jumlah soal,
  dan waktu sebagai informasi pendukung.
- [ ] Pertahankan pemeriksaan identitas sebelum memulai.
- [ ] Batasi petunjuk utama menjadi kalimat singkat yang membantu anak menjawab.
- [ ] Pindahkan formulir pemulihan ke Bantuan → Untuk guru atau pendamping.
- [ ] Jadikan Mulai menjawab satu-satunya tindakan utama pada konfirmasi.
- [ ] Jika belum boleh mulai, jelaskan alasan yang diketahui dan langkah
  berikutnya. Jangan hanya menampilkan tombol mati tanpa penjelasan.

Lulus jika nama, kelas, dan tombol mulai terlihat tanpa scroll pada 390 × 844 px
dengan teks standar, serta tidak terpotong pada 320 px atau teks diperbesar.
Peringatan penting yang benar-benar terjadi tetap boleh menambah tinggi halaman.

### SD-02. Tampilkan soal lebih dahulu

Menangani F01. Area: `student.tsx`, dialog bantuan.

- [ ] Susun layar: nomor soal dan waktu → pertanyaan → gambar bila ada →
  jawaban → navigasi.
- [ ] Pindahkan pengaturan offline, kode pemulihan, ekspor, dan pemeriksaan
  teknis ke bantuan pendamping; tutup secara default.
- [ ] Jangan meminta anak menyiapkan penyimpanan terenkripsi untuk bisa menjawab.
- [ ] Pertahankan mekanisme simpan, enkripsi, dan pemulihan yang sudah ada.
- [ ] Jangan mengklaim siap offline jika syarat kesiapan belum terpenuhi.

Lulus jika awal pertanyaan pertama langsung terlihat setelah mulai pada
390 × 844 px, tanpa menggulir melewati pengaturan teknis. Soal panjang tetap
boleh digulir; ini bukan kewajiban memuat seluruh soal dalam satu layar.

### SD-03. Sederhanakan pesan dan status secara jujur

Menangani F03. Area: tampilan peserta dan pemetaan error API ke pesan peserta.

- [ ] Gunakan pesan pendek sesuai tabel bahasa di bawah.
- [ ] Bedakan jawaban yang belum terkirim, sudah tersimpan melalui respons
  server, dan sudah dikumpulkan melalui receipt.
- [ ] Jangan menampilkan pesan teknis API mentah sebagai satu-satunya petunjuk
  anak; simpan detail yang diperlukan dalam bantuan pendamping.
- [ ] Berikan langkah berikutnya pada kegagalan: coba lagi, jangan tutup halaman,
  atau panggil guru.
- [ ] Jangan menampilkan peringatan sebagai keadaan normal tanpa masalah.
- [ ] Jangan mengumumkan semua jawaban aman apabila penyimpanan gagal.

Lulus jika peserta tidak perlu memahami istilah implementasi untuk melanjutkan,
dan status berhasil hanya muncul setelah bukti yang sesuai diterima.

### SD-04. Pisahkan tindakan berisiko dari alur anak

Menangani F04. Area: pemulihan, keluar, dan konflik jawaban.

- [ ] Pindahkan buang salinan, unduh JSON, dan ganti peserta ke bantuan pendamping.
- [ ] Pertahankan konfirmasi sebelum penghapusan; jangan menghapus otomatis.
- [ ] Saat konflik, beri pesan sederhana untuk memanggil guru dan pertahankan
  blokir pengiriman sampai konflik diselesaikan dengan sengaja.
- [ ] Pertahankan perbedaan identitas, larangan akses silang, dan perlindungan
  draft yang belum terkirim.
- [ ] Pastikan bantuan bisa ditutup dan kembali ke soal tanpa kehilangan input.

Lulus jika tidak ada tombol buang jawaban di layar utama, bantuan tetap dapat
menyelamatkan salinan, dan konflik tidak ditimpa otomatis.

Catatan: bagian Untuk guru atau pendamping adalah penyederhanaan tampilan,
bukan autentikasi baru atau pengganti otorisasi server.

### SD-05. Perjelas navigasi dan hierarki tombol

Menangani F05. Area: navigasi dan daftar nomor soal.

- [ ] Gunakan Soal sebelumnya dan tombol utama Soal berikutnya.
- [ ] Pada soal terakhir, jadikan Kumpulkan jawaban sebagai tindakan utama.
- [ ] Sediakan Periksa jawaban sebagai tindakan sekunder bila tetap diperlukan.
- [ ] Tampilkan nomor soal saat ini dan jumlah soal secara jelas.
- [ ] Saat pindah soal, pastikan awal pertanyaan baru terlihat dan fokus
  berpindah secara masuk akal; jangan meninggalkan peserta di bagian bawah soal.
- [ ] Periksa 320 px, landscape, teks 200%, dan keyboard jawaban tertulis:
  navigasi tidak boleh menutupi pilihan atau input terakhir.
- [ ] Pertahankan area sentuh minimal 44 × 44 px sebagai target desain.

Lulus jika anak dapat menjawab lalu melanjutkan tanpa membuka menu atau menebak
tombol utama. Navigasi tetap memuat nomor asli dan urutan soal yang sama.

### SD-06. Buat pengumpulan dan hasil mudah dipahami

Menangani F06. Area: dialog pengumpulan dan halaman selesai.

- [ ] Gunakan judul Kumpulkan jawaban? dan tombol Kumpulkan sekarang.
- [ ] Sebutkan jumlah soal belum dijawab dengan kalimat, bukan hanya tiga angka.
- [ ] Sediakan Periksa lagi yang kembali ke soal tanpa kehilangan jawaban.
- [ ] Pertahankan kemungkinan mengumpulkan dengan soal kosong setelah konfirmasi;
  jangan menambah kewajiban menjawab seluruh soal menjelang ujian.
- [ ] Setelah receipt diterima, tampilkan Jawabanmu sudah terkumpul! beserta
  nama dan status nilai; pindahkan nomor bukti panjang/unduhan ke detail bantuan.
- [ ] Jika pengiriman gagal, jangan tampilkan halaman sukses atau menghapus draft.
- [ ] Jika waktu habis, jelaskan bahwa hanya jawaban yang sudah diterima sistem
  dapat dikumpulkan; jawaban lokal belum terkirim perlu bantuan guru.

Lulus jika pengiriman gagal tidak terlihat seperti keberhasilan, pengulangan
submit tidak membuat pengumpulan ganda, dan halaman selesai bertahan setelah
refresh online melalui data server.

### SD-07. Verifikasi dan keputusan rilis

Dependensi: SD-01 sampai SD-06. Pemilik keputusan: penanggung jawab ujian.

- [ ] Tinjau diff: batasi perubahan pada UI peserta dan pengujian yang relevan.
- [ ] Jalankan lint, typecheck, dan build pada sumber rilis yang sama.
- [ ] Perbarui pengujian ketika label berubah; jangan hapus tes keselamatan
  hanya agar rangkaian uji lulus.
- [ ] Jalankan regresi peserta, offline, serta PWA yang terdampak pada lingkungan
  terisolasi. Jangan menjalankan suite mutasi terhadap database ujian nyata.
- [ ] Jalankan smoke test wajib di bawah, termasuk setidaknya satu ponsel fisik.
- [ ] Catat versi/commit atau identitas artefak, hasil, dan keterbatasan pengujian.
- [ ] Jika rilis diizinkan, verifikasi artefak yang benar di domain tujuan dan
  lakukan pilot dengan akun/sesi uji yang disetujui, bukan akun peserta nyata.
- [ ] Penanggung jawab memberi keputusan go/no-go setelah melihat bukti.

Dokumen ini tidak mengizinkan commit, push, deployment, pembuatan sesi produksi,
penggantian PIN, atau perubahan jadwal. Tindakan tersebut memerlukan persetujuan.

## P1: sesudah P0 aman

- [ ] SD-08 / F07: sembunyikan informasi commit, backend, dan riwayat teknis dari
  tampilan default peserta. Tetap sediakan akses diagnosis untuk pendamping.
- [ ] SD-09 / F07: jangan menawarkan pemasangan/penerapan pembaruan sebagai tugas
  anak selama mengerjakan. Pertahankan pengaman update antartab dan larangan
  reload otomatis; jangan mematikannya hanya untuk menyembunyikan banner.
- [ ] SD-10 / F08: selaraskan Kode ujian, Nomor peserta, dan PIN dengan kartu akses.
  Jika kartu sudah dibagikan, jangan mengganti label secara sepihak; gunakan
  penjelasan singkat yang menjembatani istilah lama dan baru.
- [ ] SD-11: tambahkan jalan langsung dari ringkasan pengumpulan ke soal kosong.
- [ ] SD-12: uji langsung bersama anak dan tindak lanjuti kebingungan yang terlihat.

## Pedoman bahasa peserta

| Kondisi | Teks yang disarankan | Batas penggunaan |
| --- | --- | --- |
| Belum mulai | Periksa nama dan kelasmu. Sudah benar? Tekan Mulai menjawab. | Identitas sudah berhasil diperiksa. |
| Permintaan simpan berjalan | Menyimpan jawaban… | Benar-benar ada proses simpan/pengiriman. |
| Jawaban terbaru diterima server | Jawaban sudah tersimpan. | Bukan hanya perubahan lokal; cocok dengan draft terbaru. |
| Jawaban belum terkirim | Jawaban belum terkirim. Jangan tutup halaman. | Jangan menyiratkan sudah dikumpulkan. |
| Gangguan yang perlu pendamping | Ada kendala. Panggil gurumu, ya. | Detail pemulihan tetap tersedia bagi pendamping. |
| Meninjau soal kosong | Masih ada {jumlah} soal yang belum dijawab. | Jumlah dihitung dari jawaban sebenarnya. |
| Submit berlangsung | Mengumpulkan jawaban… | Tunggu receipt, bukan sekadar respons penyimpanan. |
| Submit berhasil | Jawabanmu sudah terkumpul! | Hanya setelah receipt server diterima. |
| Waktu habis | Waktu habis. Jawaban yang sudah terkirim dapat dikumpulkan. Jika ada kendala, panggil guru. | Jangan menjanjikan jawaban lokal terlambat diterima. |
| Nilai belum diterbitkan | Nilai belum tersedia. Tunggu kabar dari gurumu. | Gunakan hanya bila status hasil memang belum tersedia; jangan mengarang nilai. |

Jangan gunakan “semua jawaban aman” sebagai pesan umum. Jangan mengganti kata
tanpa memeriksa maknanya: tersimpan tidak sama dengan terkumpul.

## Smoke test wajib sebelum dipakai

Semua kotak berikut masih terbuka untuk versi perbaikan, bukan hasil audit lama.

- [ ] Login benar, PIN salah, PIN terlihat/tersembunyi, dan gangguan login:
  pesan jelas serta akses yang salah tetap ditolak.
- [ ] Nama dan kelas sesuai; belum jadwal/sesi tertutup tetap tidak bisa mulai.
- [ ] Setelah mulai, awal soal terlihat tanpa pengaturan teknis di depannya.
- [ ] Pilihan ganda dapat disentuh, diubah, dan tersimpan; soal berikutnya serta
  sebelumnya mempertahankan jawaban.
- [ ] Gambar, isian singkat, dan uraian tampil utuh; keyboard tidak menutup input.
- [ ] Daftar nomor, penanda ragu-ragu, dan jumlah dijawab sesuai data sebenarnya.
- [ ] Putuskan koneksi pada akun uji: jawaban tetap ada, status belum terkirim
  jelas, bantuan bisa dibuka, dan tidak ada sukses palsu.
- [ ] Sambungkan kembali: autosave berjalan tanpa menghilangkan jawaban.
- [ ] Refresh online memulihkan jawaban yang sesuai dan tidak mengulang waktu.
- [ ] Konflik atau identitas berubah tidak mengirim jawaban ke peserta lain.
- [ ] Buka konfirmasi lalu Periksa lagi: input tetap ada.
- [ ] Submit sukses menampilkan receipt; submit gagal tetap menyediakan retry.
- [ ] Waktu habis tidak menerima jawaban baru; salinan belum terkirim tidak
  diklaim sudah diterima dan tetap dapat ditangani pendamping.
- [ ] Bantuan, ekspor, dan perlindungan keluar tetap bekerja tanpa penghapusan
  diam-diam; tidak ada tindakan destruktif di layar utama.
- [ ] Tidak ada overflow pada 320/390 px; teks 200% serta landscape tetap dapat
  digunakan; tombol tidak menutupi bagian jawaban terakhir.
- [ ] Periksa konsol JavaScript dan jaringan: tidak ada error tak tertangani
  atau kegagalan pemuatan soal/gambar yang dibiarkan tanpa penjelasan.

## Batas perubahan dan rencana bila waktu habis

1. Jangan mengubah database, roster, PIN, jadwal, durasi, urutan soal, kunci,
   penilaian, kontrak API, timer server, revisi, atau idempotensi submit.
2. Jangan menghapus enkripsi, pemeriksaan identitas, pengaman update, dan salinan
   belum terkirim demi membuat layar tampak sederhana.
3. Jangan menambah persiapan offline otomatis atau arsitektur sinkronisasi baru
   sebelum ujian. Prioritaskan pemisahan tampilan dari mekanisme yang sudah ada.
4. Hindari rilis di tengah peserta sedang mengerjakan. Jangan meminta refresh
   atau mengaktifkan worker baru secara paksa pada sesi aktif.
5. Jika P0 atau smoke test belum lulus, jangan menyatakan versi perbaikan siap.
   Penanggung jawab memilih penundaan atau metode cadangan yang disetujui;
   pendampingan guru bukan pengganti bukti keselamatan data.
6. Sebelum rilis, identifikasi artefak terakhir yang terverifikasi dan prosedur
   rollback yang kompatibel. Rollback frontend tidak boleh menghapus storage,
   mengubah jawaban, atau diasumsikan aman tanpa memeriksa kompatibilitas PWA.
7. Uji pada staging bukan otomatis terisolasi. Menurut
   [checklist rilis](RELEASE_CHECKLIST.md), preview/staging pernah berbagi database
   produksi. Periksa konfigurasi aktual sebelum menjalankan pengujian mutasi.

## Status dokumen

- PASS: temuan, prioritas, dependensi, kriteria penerimaan, dan batas rilis ditulis.
- NOT RUN: implementasi dan pengujian ulang versi perbaikan belum dibuktikan
  oleh dokumen ini.
- N/A: penulisan rencana ini tidak mengubah UI, backend, atau data ujian.
- Gate pilot, perangkat fisik, beban, serta restore yang sudah terbuka pada
  [checklist rilis](RELEASE_CHECKLIST.md) tidak otomatis ditutup oleh audit UI.
