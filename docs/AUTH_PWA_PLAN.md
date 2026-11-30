# Perbaikan auth, skeleton shadcn/ui, dan PWA

Tanggal: 1 Desember 2026. Status: implementasi lokal tersedia; bukan catatan deployment. Persyaratan dan temuan awal dipertahankan di bawah untuk audit. Hasil otomatis dan batas penerimaan dicatat di [AUTH_PWA_VERIFICATION.md](AUTH_PWA_VERIFICATION.md).

## Tujuan

Refresh halaman guru menampilkan skeleton selama sesi diperiksa, lalu menampilkan ruang guru atau form login sesuai respons server. Aplikasi dapat dipasang sebagai PWA, membuka kerangka halaman saat offline, dan memberi status penyimpanan jawaban yang jelas.

Pekerjaan dilakukan bertahap: auth dan skeleton, fondasi PWA, kemudian pemulihan ujian setelah refresh offline. Setiap tahap memiliki pengujian tersendiri. Istilah “PWA lengkap” hanya digunakan untuk kemampuan yang sudah lulus matriks penerimaan di dokumen ini.

## Temuan awal sebelum implementasi

| Area | Temuan | Dampak |
| --- | --- | --- |
| `src/components/live/teacher.tsx` | `authorized` dimulai dari `false`; tampilan login dipilih sebelum permintaan paket/sesi selesai | Form login sempat muncul pada refresh dengan sesi valid |
| `src/components/live/teacher-module-shell.tsx` | `profile` dimulai dari `null`; pemeriksaan `/teacher/me` dilakukan setelah render | Gejala serupa pada halaman modul guru |
| `src/components/live/teacher-login.tsx` | `ready` menonaktifkan form, tetapi tidak menyembunyikannya | Kondisi memeriksa sesi menyerupai kondisi belum login |
| `src/app/loading.tsx` | Hanya teks memuat | Belum ada skeleton; fallback route juga tidak mencakup seluruh fetch di `useEffect` |
| `src/components/ui/` | Preset shadcn `base-maia` tersedia; komponen Skeleton belum ada | Skeleton perlu ditambahkan mengikuti konfigurasi proyek |
| `src/components/live/student.tsx` | Draft jawaban disimpan di `localStorage`; ada sinkronisasi saat online | Melindungi draft, tetapi belum memulihkan seluruh halaman dan soal setelah refresh offline |
| `next.config.ts` | Menggunakan `output: "export"` | Auth tetap melalui API; rencana tidak bergantung pada SSR atau Server Actions |
| Manifest/service worker | Belum ditemukan pada sumber aplikasi | Instalasi PWA dan cache offline belum diimplementasikan |

Cookie sesi sudah diterbitkan server dengan `HttpOnly`, `SameSite=Lax`, dan `Secure` pada HTTPS. Pemeriksaan masa berlaku dan akun guru aktif dilakukan server. Perbaikan berfokus pada koordinasi state frontend, tanpa mengganti kontrak autentikasi tersebut.

## 1. Perbaikan auth

### State dan perilaku

Gunakan status eksplisit, bukan menyimpulkan kondisi login dari profil `null`.

| Status | Pemicu | Tampilan |
| --- | --- | --- |
| `checking` | Render awal atau pemeriksaan ulang sesi | Skeleton tanpa form login dan tanpa data privat |
| `authenticated` | `/teacher/me` berhasil | Shell guru; data modul dimuat secara terpisah |
| `unauthenticated` | API mengembalikan 401 | Form login; beri pesan bila sesi berakhir |
| `error` | Timeout, jaringan putus, respons tidak valid, atau 5xx | Pesan gagal memeriksa sesi dan tombol Coba lagi |

Respons 403 ditangani sebagai penolakan akses ke sumber daya. Pengguna tidak diarahkan ke login hanya karena tidak memiliki izin untuk satu modul. Gangguan jaringan tidak disamakan dengan sesi kedaluwarsa.

### Implementasi

- Tambahkan `TeacherAuthProvider` pada layout `/guru`, dengan satu pemeriksaan `/teacher/me` per pemasangan provider. Layout bertahan saat navigasi antarhalaman guru; hard refresh tetap memeriksa server.
- Pindahkan kepemilikan profil, status, pemeriksaan sesi, login, dan logout ke provider. `TeacherRoom` serta `TeacherModuleShell` membaca sumber identitas yang sama.
- Jalankan fetch paket, sesi, roster, dan modul setelah autentikasi berhasil. Kegagalan pemuatan data tetap berada di ruang guru dan memiliki aksi coba lagi sendiri.
- Hubungkan 401 dari permintaan terlindungi dengan invalidasi auth melalui handler terpusat yang terpasang dan dibersihkan oleh provider. 401 pada percobaan login tetap menjadi error form.
- Batalkan atau abaikan respons lama setelah logout, pergantian akun, atau unmount. Gunakan penanda generasi sesi agar respons akun sebelumnya tidak memulihkan profil/data lama.
- Saat logout berhasil, kosongkan profil dan data privat dalam memori. Sinkronkan pemberitahuan logout antar-tab dengan `BroadcastChannel` dan fallback event penyimpanan tanpa menyimpan token/profil di sana.
- Jika logout gagal karena jaringan, tampilkan kegagalan dan sediakan percobaan ulang; jangan mengklaim cookie server telah dicabut.
- Saat tab aktif kembali atau koneksi pulih, periksa ulang sesi dengan pembatasan permintaan. Deduplicasi pemeriksaan yang sedang berjalan.
- Pertahankan URL tujuan saat login muncul pada tautan langsung, misalnya `/guru/hasil`. Jangan selalu memindahkan pengguna ke `/guru`.
- Simpan token hanya dalam cookie yang dikelola server. Profil lokal dan cache tidak menjadi bukti otorisasi. API tetap memverifikasi setiap tindakan.

Saat offline, kunjungan baru ke halaman guru menampilkan kondisi tidak dapat memverifikasi sesi. Halaman guru yang sudah terbuka boleh mempertahankan data dalam memori dengan penanda belum diperbarui; tindakan yang memerlukan server tidak mengklaim berhasil. Data guru tidak dipersistenkan untuk akses offline pada tahap ini.

## 2. Skeleton shadcn/ui

Gunakan komponen [Skeleton resmi shadcn/ui](https://ui.shadcn.com/docs/components/base/skeleton), mengikuti preset `base-maia`, utilitas `cn`, dan token warna yang tercantum di `components.json` serta `docs/SHADCN_UI.md`. Penambahan komponen harus terarah agar tidak menimpa komponen UI yang telah disesuaikan.

### Komponen dan penempatan

| Komponen usulan | Penggunaan |
| --- | --- |
| `src/components/ui/skeleton.tsx` | Primitive Skeleton yang dipakai bersama |
| `TeacherAuthSkeleton` | Header netral, area navigasi, judul, ringkasan dan area konten saat memeriksa sesi |
| `TeacherModuleSkeleton` | Tabel/form/ringkasan mengikuti jenis modul setelah auth valid |
| `StudentExamSkeleton` | Placeholder judul, navigasi soal, area soal dan jawaban selama pemulihan online |

Ketentuan tampilan:

- Terapkan gate skeleton langsung pada status auth/fetch. `loading.tsx` menjadi fallback tambahan saat navigasi route, bukan satu-satunya penanganan loading.
- Pertahankan ukuran area utama mendekati konten akhir agar halaman tidak bergeser besar. Header sebelum verifikasi tidak menampilkan nama guru atau kontrol akun aktif.
- Skeleton memiliki `aria-hidden="true"`; wadah memiliki `aria-busy="true"` dan satu teks `role="status"`, misalnya “Memeriksa sesi guru…”.
- Skeleton tidak memiliki kontrol yang bisa difokuskan. Hormati `prefers-reduced-motion` dengan menonaktifkan animasi pulse.
- Tampilkan skeleton segera tanpa jeda buatan. Akhiri ketika hasil tersedia; setelah timeout tampilkan error dan Coba lagi, bukan skeleton tanpa batas.
- Loading ulang roster/filter hanya mengganti area terkait. Jangan mengosongkan seluruh halaman atau menghilangkan draft yang sedang diedit.
- Verifikasi pada lebar 320, 390, 768, dan 1440 px serta pembesaran teks 200%.

## 3. Fondasi PWA

### Manifest dan instalasi

- Tambahkan manifest statis di `public/manifest.webmanifest` dan tautkan melalui metadata layout. Pilihan statis mengikuti arsitektur export yang sudah ada.
- Tetapkan `id`, nama aplikasi, `short_name`, `start_url: "/"`, `scope: "/"`, `display: "standalone"`, bahasa Indonesia, serta warna latar/tema dari identitas aplikasi.
- Tambahkan ikon PNG 192 dan 512, ikon maskable dengan ruang aman, serta Apple touch icon. Gunakan identitas ikon aplikasi yang sudah tersedia sebagai sumber.
- Tambahkan metadata viewport/theme color sesuai API Next.js yang terpasang. Verifikasi manifest dan ikon benar-benar masuk ke hasil build.
- Sediakan aksi instalasi bila `beforeinstallprompt` tersedia; sembunyikan setelah terpasang. Pada iOS sediakan petunjuk Add to Home Screen yang sesuai kemampuan browser.
- Produksi menggunakan HTTPS. Jangan menjadikan tombol instalasi khusus atau dukungan push sebagai syarat tunggal penerimaan PWA. Dukungan instalasi berbeda antarbrowser, sebagaimana dijelaskan dalam [panduan MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

### Service worker dan cache

Mulai dengan service worker berukuran kecil di `public/sw.js` dan registrasi melalui komponen client. Tambahkan langkah build untuk menghasilkan daftar aset statis dari output `out/`, bukan daftar chunk yang ditulis manual. Jalankan setelah `next build`, lalu verifikasi file service worker final tersedia sebelum preview atau publikasi.

| Jenis permintaan | Strategi |
| --- | --- |
| JS/CSS/font/aset publik yang masuk daftar build | Precache dengan versi build; cache-first untuk aset bernama hash |
| Navigasi dokumen | Network-first dengan batas waktu singkat; fallback ke halaman statis route yang sudah di-precache |
| Route tidak dikenal | Halaman offline generik; jangan mengembalikan HTML halaman lain seolah route tersebut tersedia |
| Payload navigasi Next.js/RSC | Network-only pada tahap awal; navigasi offline dapat beralih ke pemuatan dokumen penuh untuk route yang tersedia |
| `/api/**`, termasuk media yang dilindungi | Network-only; jangan disimpan oleh service worker |
| POST/PUT/PATCH/DELETE | Network-only; tidak masuk antrean replay generik |
| Ekspor nilai, kartu akses, PIN, kunci jawaban | Tidak disimpan di cache PWA |

Daftar precache hanya mencakup shell publik, halaman statis tanpa data privat, font, dan ilustrasi. Tahap ini tidak membuat ujian otomatis dapat dipulihkan penuh saat offline. Kebijakan cache dipisahkan menurut jenis sumber daya, mengikuti [panduan caching MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching).

- Tambahkan halaman `/offline` yang menjelaskan keterbatasan dan aksi coba lagi; halaman ini ikut precache.
- Registrasi service worker hanya pada build produksi/preview yang ditujukan untuk pengujian PWA. Mode dev biasa tidak mendaftarkan worker.
- Atur header service worker agar diperiksa ulang, MIME JavaScript yang benar, dan kebijakan manifest sesuai hosting. Pertahankan routing `/api/*` di `public/_routes.json`.
- Cache diberi namespace aplikasi dan versi build. Pembersihan hanya menyentuh cache aplikasi sendiri.

### Pembaruan aplikasi

- Worker baru menunggu; tampilkan pemberitahuan versi tersedia tanpa reload otomatis.
- Saat ujian aktif atau draft belum terkirim, tunda aktivasi dan pemuatan ulang. Koordinasikan status dengan seluruh tab yang dikontrol worker.
- Hindari `skipWaiting`/`clientsClaim` tanpa koordinasi karena tab lama masih dapat memakai chunk versi sebelumnya.
- Bersihkan cache versi lama setelah worker baru aktif dan kondisi tab aman. Gagal memperbarui tidak boleh menghapus draft atau versi cache yang masih dipakai.
- Uji perpindahan build A ke B pada beberapa tab, termasuk tab ujian aktif dan tab guru.

## 4. Pemulihan ujian setelah refresh offline

Tahap ini terpisah karena kode sekarang hanya mempersistenkan draft, sedangkan `/student/me` dan soal masih diperlukan untuk membangun ulang halaman. Targetnya melanjutkan percobaan yang sudah dibuka online pada perangkat yang sama.

- Tambahkan penyimpanan IndexedDB berisi snapshot soal peserta, media yang telah diizinkan server, ID percobaan/peserta, versi snapshot, tenggat, acuan waktu server, dan draft. Jangan menyimpan kunci, rubrik guru, cookie, atau token.
- Snapshot berasal dari payload peserta yang telah disaring server. Media disalin secara eksplisit ke penyimpanan percobaan; service worker tetap tidak meng-cache `/api/media/**` secara umum.
- Beri indikator “Siap dilanjutkan offline” hanya setelah shell, snapshot, dan seluruh media yang dibutuhkan berhasil tersimpan. Bila penyimpanan penuh/gagal, tampilkan keterbatasan yang sebenarnya.
- Jika refresh online, verifikasi identitas lebih dahulu sebelum menghubungkan snapshot dengan akun aktif. Snapshot akun/percobaan lain tidak boleh dipilih otomatis.
- Jika refresh offline, tampilkan layar pemulihan percobaan tersimpan dan penjelasan bahwa sesi server belum diverifikasi. Pemulihan ini merupakan akses ke salinan di perangkat, bukan autentikasi server baru.
- Untuk perangkat bersama, pemulihan offline memerlukan kode pemulihan lokal yang dibuat saat persiapan online; simpan snapshot terenkripsi dan jangan persist kuncinya dalam bentuk terbuka. Pengguna yang tidak memiliki kode menunggu online. Mekanisme ini tidak memberikan izin menulis ke server.
- Migrasikan draft `localStorage` secara bertahap setelah identitas cocok. Verifikasi penulisan penyimpanan baru berhasil sebelum membersihkan salinan lama; jangan kehilangan draft bila migrasi gagal.
- Pertahankan revisi jawaban, idempotency key pengumpulan, dan penanganan konflik yang sudah ada. Saat online kembali, verifikasi sesi dan status percobaan sebelum sinkronisasi.
- Server tetap menentukan tenggat, pencabutan akses, dan bukti pengumpulan. Setelah reload offline, acuan jam lokal bersifat perkiraan; perubahan jam tidak menambah waktu yang diakui server.
- Pengumpulan final memerlukan respons server. Saat offline gunakan pesan “Belum terkumpul”; sediakan simpan/unduh salinan, tanpa membuat bukti penerimaan lokal.
- Logout/pergantian peserta membersihkan snapshot privat yang terkait setelah menyelesaikan perlindungan draft belum terkirim. Beri pilihan mengirim, mengunduh, atau secara eksplisit membuang draft; jangan menghapus diam-diam.

Login baru, mulai percobaan baru, koreksi guru, publikasi nilai, dan perubahan sesi tetap memerlukan koneksi. Background Sync dan push notification dapat ditambahkan kemudian; keduanya tidak menjadi ketergantungan agar jawaban tersimpan.

## 5. Urutan pekerjaan

| ID | Prioritas | Pekerjaan | Ketergantungan | Bukti selesai |
| --- | --- | --- | --- | --- |
| A01 | P0 | Provider auth bersama, pemisahan state auth/data, penanganan 401/403/error | Tidak ada | Refresh dan tautan langsung tidak menampilkan login saat pemeriksaan tertunda |
| A02 | P0 | Invalidasi, respons lama, logout dan koordinasi tab | A01 | Data akun lama tidak kembali setelah pergantian sesi |
| S01 | P0 | Primitive Skeleton shadcn dan fallback auth/modul/siswa | A01 | Screenshot, keyboard, reduced-motion dan axe |
| P01 | P1 | Manifest, ikon, metadata dan petunjuk instalasi | Tidak ada | Manifest valid dan uji instalasi perangkat/browser sasaran |
| P02 | P1 | Precache hasil build, navigasi offline, halaman offline dan header | P01 | Build produksi dapat membuka shell setelah jaringan diputus |
| P03 | P1 | Siklus pembaruan versi dan koordinasi tab | P02 | Build A ke B tidak mengganggu ujian/draft |
| O01 | P2 | Snapshot IndexedDB, media, migrasi draft dan kode pemulihan | A01, P02 | Percobaan siap offline dapat dipulihkan setelah reload tanpa jaringan |
| O02 | P2 | Rekonsiliasi online, isolasi akun dan pembersihan snapshot | O01, A02 | Konflik, sesi dicabut dan akun berbeda ditangani tanpa kehilangan draft |
| Q01 | P0–P2 | Regresi dan dokumentasi sesuai tahap | Setiap tahap terkait | Hasil, screenshot/trace dan batas verifikasi dicatat |

## 6. Matriks penerimaan

Matriks berikut menetapkan hasil yang wajib, bukan klaim seluruh perangkat sudah lulus. Pengujian otomatis auth, PWA produksi dan pemulihan terenkripsi sudah dijalankan dengan fixture sintetis/QA sementara. Instalasi Android/iOS fisik, pembaca layar dan pilot produksi masih belum diuji; lihat [rincian bukti](AUTH_PWA_VERIFICATION.md).

| Skenario | Hasil yang wajib |
| --- | --- |
| Refresh `/guru` dengan sesi valid; respons ditahan 3 detik | Skeleton terlihat; form login tidak pernah masuk DOM selama `checking`; ruang guru tampil setelah verifikasi |
| Refresh seluruh route guru dan buka tautan langsung | Gate auth konsisten, URL tujuan bertahan, request identitas tidak berulang pada setiap navigasi |
| Tanpa cookie / sesi kedaluwarsa / akun dicabut | Respons 401 menampilkan login dan mengosongkan data privat dalam memori |
| Endpoint modul mengembalikan 403 | Pesan akses ditolak; sesi tetap valid |
| `/teacher/me` timeout, 5xx atau respons rusak | Pesan error dan Coba lagi; tidak mengaku pengguna belum login |
| Paket/sesi gagal setelah identitas valid | Shell guru bertahan; error berada pada area data |
| Logout ketika fetch lama masih berjalan; logout dari tab lain | Respons lama diabaikan; tidak ada pemulihan profil/data akun lama |
| Skeleton pada mobile, teks 200%, keyboard, reduced-motion | Tidak overflow; tidak ada fokus pada placeholder; status aksesibel; animasi dihentikan sesuai preferensi |
| Manifest dan instalasi pada HTTPS | Ikon, nama, scope, start URL dan mode standalone benar pada browser yang mendukung |
| Kunjungan pertama tanpa internet dan tanpa cache | Tidak menjanjikan aplikasi dapat dimuat; keterbatasan kunjungan pertama dicatat |
| Buka shell yang sudah disiapkan lalu offline/reload | Shell atau halaman offline yang tepat terbuka; guru tidak dianggap terautentikasi dari cache |
| Inspeksi Cache Storage dan permintaan API | Tidak ada respons API privat, PIN, kunci, laporan atau mutasi dalam cache/antrean worker |
| Build A ke B dengan beberapa tab dan ujian aktif | Tidak reload otomatis; draft bertahan; pembaruan baru diterapkan saat aman |
| Percobaan siap offline lalu putus koneksi dan reload | Snapshot dipulihkan dengan kode lokal; soal/media lengkap; edit tetap tersimpan |
| Snapshot belum lengkap / storage penuh / kode salah | Tidak mengklaim siap offline; ada pesan dan jalan pemulihan tanpa menimpa draft |
| Koneksi kembali setelah revisi berubah, tenggat lewat, atau sesi dicabut | Server menentukan hasil; konflik terlihat; salinan lokal dapat diselamatkan |
| Ganti peserta pada perangkat bersama | Tidak menampilkan snapshot peserta sebelumnya; pembersihan mengikuti keputusan draft |
| Submit offline lalu online | Tidak ada bukti palsu; bukti hanya muncul dari server; retry tidak menggandakan pengumpulan |

Untuk membuktikan tidak ada kilatan login, pasang pengamatan DOM sebelum navigasi dan tahan respons auth. Assertion setelah halaman selesai dimuat saja tidak cukup menangkap form yang sempat tampil.

## 7. Verifikasi dan dokumentasi

- Jalankan lint, typecheck dan build setelah implementasi. Periksa isi `out/`, manifest, daftar precache dan header hasil hosting.
- Perluas `tests/teacher/` untuk state auth, skeleton dan respons terlambat memakai API tiruan. Gunakan `tests/modules/` serta QA lokal untuk kontrak sesi, pencabutan akses, dan regresi izin.
- Tambahkan suite PWA khusus pada build produksi yang disajikan melalui preview Cloudflare Pages lokal. Suite harus mengizinkan service worker; jangan menyimpulkan keberhasilan dari `next dev`.
- Gunakan konteks browser bersih per skenario cache dan versi build berbeda untuk pengujian update. Catat versi browser serta dukungan instalasi yang benar-benar diuji.
- Jalankan regresi `test:teacher`, `test:live`, `test:modules` dan `test:modules:browser` sesuai area perubahan; database tetap menggunakan profil lokal/QA yang dijaga skrip proyek.
- Uji instalasi dan offline di Chrome Android serta Safari iOS pada perangkat fisik sebelum mengklaim keduanya didukung. Pengujian browser desktop tidak menggantikan bukti ini.
- Simpan trace, screenshot dan hasil di `.local/auth-pwa-verification/`; gunakan fixture sintetis dan catat kegagalan maupun skenario yang belum dijalankan.
- Perbarui `docs/SHADCN_UI.md`, panduan guru, README, dan checklist rilis setelah kemampuan terkait lulus. Bedakan “simpan draft”, “shell offline”, dan “pulihkan ujian offline”.

## Referensi

- Panduan Next.js versi terpasang: `node_modules/next/dist/docs/01-app/02-guides/progressive-web-apps.md` dan panduan manifest di direktori yang sama.
- [Skeleton shadcn/ui](https://ui.shadcn.com/docs/components/base/skeleton).
- [MDN: instalasi PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).
- [MDN: strategi cache PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching).

## 8. Pemetaan implementasi

| ID | Lokasi implementasi |
| --- | --- |
| A01–A02 | Layout guru, `TeacherAuthProvider`, pembatas generasi permintaan dan handler 401 di `live-api.ts` |
| S01 | Primitive Skeleton resmi base-maia, skeleton auth/modul/siswa, retry resource tanpa membuang data yang sudah dimuat |
| P01–P02 | Manifest/ikon, metadata root, `PwaProvider`, `/offline`, worker dan `scripts/build-pwa.mjs` |
| P03 | Persetujuan dua tahap seluruh tab, status keselamatan siswa/draft koreksi, worker menunggu dan cache versi lama dipertahankan |
| O01–O02 | Snapshot peserta ber-allowlist, IndexedDB terenkripsi AES-GCM/PBKDF2, kode pemulihan, verifikasi identitas/revisi/tenggat sebelum sinkronisasi |
| Q01 | Suite auth/modul/PWA/offline, pemeriksaan build dan dokumentasi penerimaan lokal |

Panel versi dan commit dijelaskan terpisah dalam [BUILD_VERSION.md](BUILD_VERSION.md). Perubahan ini tidak memerlukan migrasi atau reseed, dan belum dipush atau dideploy.
