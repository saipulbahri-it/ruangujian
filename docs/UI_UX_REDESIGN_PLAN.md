# Task plan redesign UI/UX

Tanggal: 30 November 2026. Status awal: rencana implementasi, belum dikerjakan. Plan ini menindaklanjuti audit tampilan pada commit `9aeec8e` dan mencatat perubahan working tree yang masih memerlukan verifikasi. Pembuatan plan tidak mengubah aplikasi atau deployment.

Riwayat pembaruan 30 November 2026: UX-03 selesai diverifikasi lokal, disertai redesign login guru dan identitas kelas pada area ilustrasi. Judul memakai font sans-serif tebal, dengan kata Ruang putih dan Ujian hijau limau. Hasil pemeriksaan tercatat di [checklist UI/UX](UI_UX_CHECKLIST.md). UX-08 juga selesai diverifikasi lokal setelah adopsi shadcn/ui. Pada tahap ini UX-10 mendapat panel koreksi per soal, gambar, status draft, dan perlindungan saat keluar; halaman koreksi ber-URL sendiri saat itu masih terbuka. Rincian implementasi berada di [catatan shadcn/UI](SHADCN_UI.md). Pemeriksaan login pada tahap tersebut memakai API tiruan dan belum mencakup pilot atau autentikasi produksi.

Status per 1 Desember 2026: modul guru berikutnya sudah menyediakan `/guru/koreksi`, dengan penerimaan lokal/QA tercatat pada bagian UX-10 dan [catatan modul guru](TEACHER_MODULE_PLAN.md). Checkbox dan bukti tiap task di bawah tetap menjadi acuan cakupan penerimaan; keberadaan halaman tidak menutup seluruh task redesign. Perbaikan kilatan login, skeleton shadcn/ui dan PWA masih berupa [rencana](AUTH_PWA_PLAN.md). Tidak ada pengujian UI baru dalam pembaruan dokumentasi ini.

Tujuan: siswa SD dapat masuk, mengerjakan, memeriksa, dan mengumpulkan jawaban dengan jelas; guru dapat menemukan peserta dan menilai jawaban tanpa scroll panjang. Pertahankan identitas hijau, tema terang, dan keterbacaan dari [panduan UI/UX](UI_UX_GUIDELINES.md).

## Dasar audit

Audit memakai halaman masuk pada lebar 320, 390, 768, dan 1440 px, serta alur ujian/guru dengan data 32 peserta simulasi. Pengukuran merupakan hasil fixture lokal, bukan ukuran semua perangkat.

| Area | Temuan | Sasaran perubahan |
|---|---|---|
| Masuk mobile | Tombol masuk sekitar posisi 987 px pada lebar 390 px | Form menjadi konten pertama setelah pengantar ringkas |
| Nomor soal | Daftar 40 nomor memakai tinggi sekitar 418 px dan mendorong pertanyaan ke posisi 908 px | Navigasi muncul di panel terpisah tanpa menggeser soal |
| Monitoring | Halaman 32 peserta sekitar 4.700 px tanpa pencarian/filter | Ringkasan, pencarian, filter, dan daftar padat |
| Koreksi | Dialog sekitar 10.000 px; skor manual pertama sekitar posisi 6.000 px | Halaman koreksi langsung membuka soal yang belum dinilai |
| Pengumpulan | Semua soal kosong masih memakai konfirmasi umum | Peringatan dan tindakan sesuai jumlah soal kosong |

Bukti audit lokal berada di `.local/ui-audit/`, yang diabaikan Git. Temuan autosave dan salinan offline dari review kode sedang ditangani di working tree; UX-01 memverifikasi hasilnya sebelum redesign dilanjutkan.

## Urutan dan dependensi

| Tahap | Task | Hasil |
|---|---|---|
| A — fondasi | UX-01 → UX-02 | Baseline dan komponen bersama terverifikasi |
| B — siswa | UX-03, UX-04 → UX-05 → UX-06; UX-07 sepanjang tahap | Masuk dan pengerjaan mobile yang ringkas |
| C — monitoring guru | UX-08 → UX-09 | Peserta dan tindakan sesi mudah ditemukan |
| D — koreksi | UX-10 setelah UX-02 | Halaman koreksi khusus |
| E — penerimaan | UX-11 sepanjang implementasi → UX-12 | Bukti pengujian dan checklist rilis |

UX-03 dan UX-04 dapat diimplementasikan sebagai perubahan terpisah setelah fondasi selesai. Setiap tahap harus memiliki hasil yang dapat ditinjau dan pengujian sesuai cakupannya. Urutan ini tidak menetapkan tanggal penyelesaian.

## Tahap A — fondasi

### UX-01 — Verifikasi baseline dan perbaikan yang sedang masuk

Prioritas: tinggi. Dependensi: tidak ada. Area: `scripts/test-database.ts`, `scripts/local-api.ts`, `playwright.live.config.ts`, `src/components/live/student.tsx`, dan `tests/live/exam.spec.ts`.

- [ ] Catat SHA/working tree yang diuji dan pisahkan perubahan redesign dari perbaikan yang sedang dikerjakan.
- [ ] Pastikan tes menolak database produksi dan memakai database uji terpisah; origin frontend/backend harus cocok.
- [ ] Buktikan pengetikan tetap aktif dan fokus tidak hilang selama autosave yang ditunda oleh jaringan lambat.
- [ ] Buktikan jawaban offline masih dapat diunduh setelah finalisasi server dan refresh, termasuk saat jawaban server berbeda.
- [ ] Jalankan pemeriksaan baseline yang relevan dan simpan hasilnya tanpa mencetak secret/PIN.

Selesai jika kedua regresi peserta lulus pada kode terbaru dan pengujian gagal sebelum menulis apa pun ketika target database tidak aman.

### UX-02 — Rapikan komponen dan aturan Tailwind bersama

Prioritas: tinggi. Dependensi: UX-01. Area: `src/app/globals.css`, `src/components/ui.tsx`, dan komponen live.

- [ ] Tetapkan skala judul, body, label, jarak, radius, serta varian tombol dari token yang ada.
- [ ] Sediakan pola header ringkas, status penyimpanan, empty/error/loading, dan tindakan utama/sekunder.
- [ ] Siapkan dialog/drawer dengan batas tinggi viewport, scroll internal, safe area, Escape, penguncian fokus, serta pengembalian fokus.
- [ ] Periksa ulang kontras bila pasangan warna atau state berubah.

Selesai jika komponen bersama dapat dipakai pada tahap siswa dan guru dengan fokus terlihat, target sentuh minimal 44 × 44 px, dan reduced-motion dihormati.

## Tahap B — alur siswa

### UX-03 — Dahulukan form masuk pada mobile

Prioritas: tinggi. Dependensi: UX-02. Area: `src/components/live/join.tsx`.

- [x] Ringkas pengantar dan tempatkan form kode sesi, nomor peserta, serta PIN sebelum petunjuk panjang pada mobile.
- [x] Pindahkan petunjuk ke bagian yang dapat dibuka tanpa menyembunyikan informasi akses yang diperlukan.
- [x] Tambahkan tampilkan/sembunyikan PIN dengan nama dan state aksesibel; pertahankan input angka dan nomor peserta berawalan nol.
- [x] Hubungkan error dengan field atau form; fokuskan pesan yang membutuhkan tindakan setelah login gagal.

Selesai jika pada viewport 390 × 844 px, kondisi normal tanpa error menampilkan tiga field dan tombol masuk tanpa scroll. Pada 320 px dan pembesaran teks, semua kontrol tetap dapat dijangkau tanpa teks terpotong atau overflow horizontal.

### UX-04 — Ringkas kerangka pengerjaan siswa

Prioritas: tinggi. Dependensi: UX-02. Area: `src/components/live/student.tsx`.

- [ ] Gunakan header ringkas untuk mapel, identitas seperlunya, timer, dan akses nomor soal; judul ujian panjang tetap dapat dibaca.
- [ ] Pertahankan satu soal sebagai fokus layar dengan pertanyaan, gambar, pilihan/isian, dan ragu-ragu.
- [ ] Pertahankan navigasi bawah Kembali/Lanjut tanpa menutup jawaban atau status.
- [ ] Tambahkan peringatan waktu dalam bentuk teks saat sisa 5 menit dan saat habis; peringatan tidak merebut fokus saat mengetik.
- [ ] Uji gambar, pertanyaan panjang, keyboard layar mobile, serta perubahan orientasi.

Selesai jika posisi soal tidak terdorong oleh informasi yang berulang, isi terakhir tetap dapat dijangkau, dan timer tetap mengikuti tenggat server setelah refresh.

### UX-05 — Pindahkan nomor soal ke drawer

Prioritas: tinggi. Dependensi: UX-02 dan UX-04. Area: navigasi nomor pada `src/components/live/student.tsx`.

- [ ] Ganti daftar inline dengan bottom sheet mobile atau panel samping desktop.
- [ ] Tampilkan nomor, status aktif/dijawab/kosong/ragu-ragu, legenda, dan jumlah masing-masing status.
- [ ] Sediakan filter semua, kosong, dan ragu-ragu.
- [ ] Setelah nomor dipilih, tutup panel dan pindahkan fokus ke judul soal yang dituju.
- [ ] Escape/tutup mengembalikan fokus ke tombol nomor soal; jawaban tidak berubah saat bernavigasi.

Selesai jika daftar 40 nomor tidak mengubah posisi soal di halaman utama dan dapat dioperasikan penuh dengan sentuh maupun keyboard.

### UX-06 — Perjelas tinjauan dan konfirmasi pengumpulan

Prioritas: tinggi. Dependensi: UX-05 dan UX-07. Area: alur review/submit siswa.

- [ ] Tampilkan jumlah dijawab, kosong, dan ragu-ragu; bedakan jawaban lokal yang masih menunggu pengiriman.
- [ ] Buat nomor kosong/ragu-ragu dapat dipilih untuk kembali ke soal terkait.
- [ ] Gunakan peringatan eksplisit bila ada soal kosong dan label konfirmasi yang menyebut jumlahnya.
- [ ] Untuk seluruh soal kosong, utamakan tindakan kembali memeriksa; pengumpulan tetap mengikuti kebijakan ujian, tanpa mewajibkan semua soal terisi secara diam-diam.
- [ ] Bedakan pengumpulan normal dari finalisasi setelah tenggat yang hanya memakai jawaban server.
- [ ] Pertahankan retry idempoten, bukti penerimaan, unduhan salinan lokal, dan larangan menampilkan keberhasilan sebelum server mengonfirmasi.

Selesai jika kasus 0/40, sebagian kosong, seluruh terisi, offline, respons submit hilang, dan waktu habis memiliki pesan serta tindakan yang tepat.

### UX-07 — Konsistenkan bahasa dan status jawaban

Prioritas: tinggi. Dependensi: UX-01 dan UX-02. Dilakukan sepanjang tahap B.

- [ ] Tetapkan kosakata: “Tersimpan di perangkat — belum terkirim”, “Mengirim jawaban”, “Semua jawaban terkirim”, serta “Jawaban diterima guru”.
- [ ] Tampilkan status penting dekat area jawaban; gunakan teks selain warna dan live region yang tidak mengumumkan timer setiap detik.
- [ ] Pesan gangguan koneksi menjelaskan tindakan yang dapat dilakukan dan mempertahankan jawaban yang sudah diketik.
- [ ] Pertahankan perbedaan data lokal/server, bukti penerimaan, dan status nilai belum/sudah terbit.
- [ ] Pindahkan istilah revisi dan detail teknis ke informasi sekunder yang relevan bagi guru.

Selesai jika status tidak saling bertentangan pada jaringan normal, lambat, terputus, tersambung kembali, konflik revisi, dan kegagalan penyimpanan perangkat.

## Tahap C — monitoring guru

### UX-08 — Redesign monitoring peserta

Prioritas: tinggi. Dependensi: UX-02. Area: daftar peserta dalam `src/components/live/teacher.tsx`.

- [x] Tampilkan ringkasan total peserta, belum mulai, sedang mengerjakan, dan terkumpul berdasarkan data sesi yang sama.
- [x] Tambahkan pencarian nama/nomor, filter status, serta keadaan hasil pencarian kosong.
- [x] Gunakan tabel ringkas desktop: nomor, nama, progres, status, waktu pengumpulan, dan tindakan; gunakan daftar padat pada mobile.
- [x] Tampilkan waktu pembaruan terakhir dan pesan gagal memuat status; data lama tidak diberi kesan sebagai data terbaru.
- [x] Pertahankan pencarian/filter saat refresh otomatis dan perubahan data peserta; sediakan reset filter saat mengganti sesi.
- [x] Jangan menampilkan status “online” sebelum backend menyediakan bukti aktivitas yang sesuai.

Selesai jika pada fixture 32 peserta, guru dapat menemukan peserta tertentu dan semua peserta belum mengumpulkan melalui pencarian/filter, tanpa menelusuri seluruh daftar.

### UX-09 — Susun tindakan sesi dan kartu akses

Prioritas: sedang. Dependensi: UX-08.

- [ ] Bedakan tindakan sesuai tahap draft, berlangsung, ditutup, koreksi, dan hasil terbit.
- [ ] Pindahkan Ganti PIN dan tindakan jarang dipakai ke menu peserta dengan nama aksesibel.
- [ ] Konfirmasi penutupan sesi menjelaskan dampak dan jumlah peserta yang masih mengerjakan.
- [ ] Jelaskan alasan publikasi belum tersedia, termasuk jumlah jawaban tertulis yang belum dinilai jika datanya tersedia.
- [ ] Pertahankan tampilan PIN sekali, unduhan kartu akses, dan konfirmasi pencabutan sesi saat PIN diganti.
- [ ] Tempatkan ekspor arsip JSON sebagai tindakan sekunder; jangan memberi label Excel/PDF sebelum format tersebut tersedia.

Selesai jika tindakan utama setiap tahap jelas dan guru dapat membedakan perubahan PIN, penutupan sesi, finalisasi jawaban, serta publikasi hasil sebelum mengonfirmasi.

## Tahap D — koreksi guru

### UX-10 — Ganti dialog panjang dengan halaman koreksi

Prioritas: tinggi. Dependensi: UX-02. Area: `GradePanel`, routing App Router, serta API koreksi yang sudah ada.

- [x] Buat halaman koreksi yang kompatibel dengan static export Cloudflare Pages; ID percobaan tetap diverifikasi API server.
- [x] Buka soal tertulis pertama yang belum dinilai; PG otomatis dapat ditinjau dalam bagian terpisah.
- [x] Pada desktop, susun navigasi soal/peserta, jawaban, dan rubrik/skor agar dapat dibandingkan tanpa scroll panjang.
- [x] Pada mobile, tampilkan satu soal tertulis dengan jawaban, rubrik, skor, dan catatan dalam urutan baca yang jelas.
- [x] Tambahkan sebelumnya/berikutnya, filter belum dinilai, progres koreksi, dan aksi simpan yang terjangkau.
- [x] Bedakan skor nol, belum dinilai, perubahan belum tersimpan, sedang menyimpan, berhasil, serta konflik revisi.
- [x] Lindungi perubahan yang belum disimpan saat berganti peserta/halaman. Nilai dianggap tersimpan setelah respons server berhasil.
- [x] Pertahankan pembatasan hasil terbit dan kebutuhan penarikan publikasi sebelum koreksi ulang.

Selesai jika pada desktop 1440 × 1000 px, kolom skor untuk soal tertulis pertama tersedia pada tampilan awal setelah halaman koreksi dimuat, tanpa melewati 30 PG. Navigasi dan penyimpanan tetap benar saat guru berpindah peserta.

Penerimaan lokal modul guru: halaman `/guru/koreksi`, konflik/draft/navigasi diuji pada PostgreSQL QA; bukti dan batas ada di [TEACHER_MODULE_PLAN.md](TEACHER_MODULE_PLAN.md). Pilot serta verifikasi perangkat fisik masih terbuka.

## Tahap E — penerimaan

### UX-11 — Audit responsivitas dan aksesibilitas alur baru

Prioritas: tinggi. Dependensi: dijalankan sepanjang UX-03 sampai UX-10.

- [ ] Periksa 320, 390, 768, dan 1440 px, serta pembesaran teks 200% pada halaman yang berubah.
- [ ] Verifikasi target sentuh, focus visible, tab order, label/error, radio native, drawer/dialog, dan pengembalian fokus.
- [ ] Hitung kontras state baru; status harus dapat dikenali tanpa warna.
- [ ] Periksa reduced-motion, loading, kosong, error, nama/judul panjang, soal bergambar, dan seluruh soal kosong.
- [ ] Jalankan pemeriksaan otomatis aksesibilitas disertai pemeriksaan manual keyboard; catat batas pemeriksaannya.
- [ ] Uji keyboard layar pada perangkat mobile dan lakukan uji pembaca layar pada alur inti sebelum mengklaim dukungan tersebut.

Selesai jika bukti hasil dan screenshot tersedia, temuan yang menghalangi pengerjaan/koreksi diperbaiki, serta batas pengujian yang belum dilakukan dicatat secara eksplisit.

### UX-12 — Regresi, pilot, dan pembaruan checklist

Prioritas: tinggi. Dependensi: seluruh task pada tahap yang akan dirilis.

- [ ] Tambahkan pengujian perilaku untuk drawer, review jawaban, filter monitoring, dan koreksi per soal/peserta.
- [ ] Jalankan lint, typecheck, build, serta tes alur yang berubah pada database uji terisolasi.
- [ ] Verifikasi ulang timer, refresh, offline/reconnect, konflik, submit berulang, akses silang, skor nol, dan publikasi yang belum lengkap.
- [ ] Simpan screenshot hasil per tahap dan catat commit yang diuji dalam checklist.
- [ ] Lakukan uji tugas bersama guru dan siswa/perwakilan: masuk, menemukan soal kosong, memahami status jawaban, mencari peserta, dan menilai uraian.
- [ ] Perbarui [checklist UI/UX](UI_UX_CHECKLIST.md) dan [checklist rilis](RELEASE_CHECKLIST.md) hanya berdasarkan bukti terbaru.
- [ ] Verifikasi lingkungan deployment sebelum smoke test. Preview saat ini berbagi database produksi, sehingga bukan lingkungan aman untuk tes mutasi otomatis.
- [ ] Jadwalkan penerapan perubahan pengerjaan siswa di luar sesi ujian aktif; deployment mengikuti otorisasi rilis yang berlaku.

Selesai jika setiap task yang dirilis memenuhi kriterianya dan hasil pilot tercatat. Checklist rilis backend, roster sebenarnya, backup/restore, serta kapasitas peserta tetap menjadi gerbang terpisah.

## Batas lingkup

Plan ini mempertahankan kontrak ID soal, snapshot, otorisasi, aturan tenggat, idempotensi, dan rumus nilai. Perubahan backend pendukung seperti filter/count perlu diuji bila ditambahkan. Penambahan tema gelap, penggantian identitas produk, Excel/PDF, remedial, multi-sekolah, dan migrasi ke IndexedDB mengikuti task pengembangan masing-masing.
