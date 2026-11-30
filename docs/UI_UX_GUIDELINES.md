# Panduan UI/UX Ruang Ujian

Status: panduan awal dari bagian UI/UX [PRD](PRD.md); belum merupakan hasil uji tampilan atau aksesibilitas.

## Arah visual

Utamakan keterbacaan siswa SD dan efisiensi kerja guru. Tema awal terang, dengan hijau sebagai identitas produk dan aksen untuk tindakan atau status penting.

| Token | Nilai usulan |
|---|---|
| Primary | `#174538` |
| Secondary | `#367D66` |
| Accent | `#DBF18F` |
| Background | `#F3F6EE` |
| Text | `#19362C` |
| Font | Inter Variable dari paket lokal, dengan fallback system UI |

Pilihan font mengikuti implementasi `src/app/globals.css`. Konfigurasi komponen dan token aktual dirinci dalam [catatan shadcn/ui](SHADCN_UI.md). Verifikasi kontras pada pasangan warna yang benar-benar dipakai, termasuk teks tombol, focus, dan status nonaktif.

## Layar siswa

- Mulai dari lebar 320 px tanpa overflow horizontal halaman. Gunakan padding 12–16 px.
- Sajikan satu soal per layar; font soal 16–18 px dan jawaban 16 px.
- Target sentuh minimal 44 × 44 px, dengan jarak antartombol 8 px.
- Tampilkan mapel, nomor soal, progres, dan timer yang mengikuti waktu server.
- Seluruh kartu pilihan dapat disentuh. Pilihan dan navigasi dapat dioperasikan dengan keyboard.
- Navigasi bawah tetap terlihat tanpa menutup isi soal; daftar nomor soal tersedia melalui panel yang dapat dibuka.
- Bedakan soal aktif, kosong, dijawab, dan ragu-ragu memakai label atau ikon selain warna.

## Penyimpanan dan pengumpulan

Gunakan status yang membedakan “Tersimpan di perangkat”, “Menunggu sinkronisasi”, “Tersinkronisasi”, dan “Terkumpul”. Status terkumpul hanya tampil setelah ada bukti penerimaan server.

Konfirmasi pengumpulan menampilkan jumlah soal kosong dan ragu-ragu. Saat offline atau waktu habis, pertahankan jawaban dan jelaskan status pengiriman. Jangan menampilkan kunci atau nilai sementara saat ujian berlangsung.

## Panel guru dan admin

Sediakan filter sesi, kelas, dan mapel. Koreksi menampilkan pertanyaan, jawaban, rubrik, skor maksimum, skor, dan catatan. Tampilkan skor nol berbeda dari belum dinilai. Publikasi hasil hanya tersedia setelah koreksi lengkap.

## Verifikasi tampilan

Uji keyboard, focus yang terlihat, label form, pesan kesalahan, pembaca layar, pembesaran teks, dan kontras teks normal minimal 4,5:1. Periksa perangkat mobile dan desktop, soal panjang/bergambar, loading, kosong, gagal, serta koneksi putus. Target aksesibilitas PRD adalah WCAG 2.2 AA; pencapaiannya harus diuji.
