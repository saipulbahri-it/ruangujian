# Deployment semua env — 1 Desember 2026

Sumber rilis: `a205fe20e9cf3c29a06d7f8d3ff7145942bbba56`, termasuk perbaikan backend dari `91a7146`.
Branch `dev`, `demo`, `staging`, dan `main` diselaraskan dengan fast-forward.
Perubahan runtime pada rilis ini melacak dua route bank soal yang sebelumnya terabaikan Git. Auth provider baru, skeleton, dan PWA tetap rencana, bukan fitur yang dirilis.

## Pemeriksaan sebelum rilis

- Review tidak menemukan blocker P1/P2 baru.
- Lint, typecheck, build, dan 97 regresi lulus: 15 demo, 10 workspace guru, 60 modul, 7 live, dan 5 browser modul.
- Semua pengujian database berjalan di instance QA sementara port 55437, terpisah dari database env yang berisi roster nyata.
- Backup hanya-baca dan metadata sebelum rollout tersimpan dengan izin privat di `.private/all-env-deploy/`.
- Skema yang dibutuhkan backend diperiksa pada keempat database. Tidak ada migrasi atau reseed dalam rollout ini.

## Deployment terverifikasi

| Lingkungan | Frontend | Backend |
| --- | --- | --- |
| Local | `http://localhost:3000`, build sumber rilis | API port 8790, kode sumber rilis |
| QA | `http://127.0.0.1:8788`, build sumber rilis | API port 8791, kode sumber rilis |
| Demo | Pages `77c4953e`, alias `demo.ruang-ujian-sd.pages.dev` | Edge `ruang-ujian-api` versi 7, ACTIVE |
| Dev | Pages `f85841c7`, alias `dev.ruang-ujian-sd.pages.dev` | Edge produksi versi 4 |
| Staging | Pages `20827fbc`, alias `staging.ruang-ujian-sd.pages.dev` | Edge produksi versi 4 |
| Production | Pages `6079703a`, `ruang-ujian-sd.pages.dev` | Edge `ruang-ujian-api` versi 4, ACTIVE |

Versi Edge meningkat dari 6 ke 7 pada demo dan dari 3 ke 4 pada produksi. Metadata API Cloudflare mengonfirmasi empat deployment Pages berhasil dan menunjuk commit sumber yang sama.

Pemeriksaan pascadeploy memakai GET saja: health `200`, halaman `/guru/bank-soal` `200`, dan `/api/teacher/me` tanpa cookie `401` di enam lingkungan. Tidak ada tes login/mutasi terhadap database produksi.

Jumlah siswa/peserta/sesi/attempt dan jadwal dibandingkan sebelum/sesudah rollout: seluruh database tetap berisi 31 siswa aktif IV-A, 31 peserta, satu sesi, nol attempt, dengan jadwal yang sama. Rollout tidak mereset jawaban, akses peserta, atau kata sandi.

## Batas dan operasi

- Token sementara Supabase/Cloudflare dibuat untuk operasi ini, kemudian dicabut dan salinan file token dihapus.
- Proses lokal/QA menyajikan salinan sumber rilis yang dibekukan di `.private/all-env-deploy/`, agar perubahan workspace baru tidak ikut terdeploy.
- Perubahan font/tampilan yang muncul setelah review tidak termasuk rilis ini dan dibiarkan belum di-commit.
- Bukti deployment tidak menggantikan persetujuan pilot, uji kapasitas, pembaca layar/perangkat fisik, atau latihan restore backup.
- Commit pencatatan deployment setelahnya hanya mengubah dokumen; identitas sumber runtime di atas tetap menjadi acuan audit.
