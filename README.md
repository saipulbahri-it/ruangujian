# Ruang Ujian

Platform ujian digital sekolah untuk pengelolaan soal, pelaksanaan ujian, koreksi, dan laporan hasil belajar. Target awal adalah SD/MI.

Repositori ini berisi struktur awal dan rancangan pengembangan. Aplikasi, migrasi database, dan pengujian belum diimplementasikan. Stack Next.js, TypeScript, dan Supabase masih berupa usulan dalam PRD.

## Struktur proyek

```text
ruang-ujian/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_SCHEMA.md
│   ├── UI_UX_GUIDELINES.md
│   ├── API_SPECIFICATION.md
│   └── DEVELOPMENT_ROADMAP.md
├── src/
├── public/
├── supabase/
├── tests/
├── README.md
└── .env.example
```

## Dokumentasi

- [PRD](docs/PRD.md): kebutuhan produk, prioritas, dan kriteria penerimaan.
- [Arsitektur](docs/ARCHITECTURE.md): pembagian komponen dan alur data.
- [Skema database](docs/DATABASE_SCHEMA.md): entitas, relasi, dan aturan integritas.
- [Panduan UI/UX](docs/UI_UX_GUIDELINES.md): arah visual dan interaksi siswa/guru.
- [Spesifikasi API](docs/API_SPECIFICATION.md): rancangan kontrak API.
- [Roadmap pengembangan](docs/DEVELOPMENT_ROADMAP.md): tahapan dan syarat penyelesaian.

## Persiapan pengembangan

1. Baca PRD dan keputusan yang masih membutuhkan persetujuan.
2. Salin `.env.example` menjadi `.env.local` saat mulai menghubungkan layanan.
3. Isi konfigurasi dari proyek Supabase development; simpan rahasia hanya di lingkungan server.

Belum tersedia perintah instalasi, build, atau menjalankan aplikasi karena `package.json` dan kode aplikasi belum dibuat. Folder kosong memakai `.gitkeep` agar tersimpan di Git.

PRD berasal dari paket dokumentasi pada branch `docs/prd`. Berkas referensi internal dan versi Word/PDF tetap berada di branch tersebut.
