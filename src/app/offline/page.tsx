/* eslint-disable @next/next/no-html-link-for-pages -- Offline recovery requires document navigations, not network-only RSC. */
export const metadata = { title: "Sedang offline" };

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-5 px-6 py-12">
      <p className="text-sm font-semibold text-primary">Ruang Ujian</p>
      <h1 className="text-3xl font-bold">Halaman belum tersedia offline</h1>
      <p>
        Sambungkan internet lalu coba lagi. Hanya kerangka halaman yang disimpan
        aplikasi; sesi guru tetap harus diperiksa oleh server.
      </p>
      <p>
        Ujian hanya dapat dipulihkan bila salinan percobaan telah disiapkan pada
        perangkat ini. Jawaban offline belum dianggap terkumpul sampai server
        mengonfirmasi penerimaannya.
      </p>
      <div className="flex flex-wrap gap-4">
        {/* A document navigation, not an RSC request, works with the offline shell. */}
        <a className="btn btn-primary" href="">Coba lagi</a>
        <a className="btn btn-secondary" href="/">Halaman awal</a>
        <a className="btn btn-secondary" href="/ujian">Pemulihan ujian</a>
      </div>
    </main>
  );
}
