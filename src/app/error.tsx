"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <h1 className="text-2xl font-bold">Halaman belum dapat ditampilkan</h1>
      <p role="alert" className="my-5 text-muted">
        Muat ulang halaman untuk mencoba kembali. Jawaban yang sudah tersimpan
        tetap dipertahankan; periksa status pengiriman setelah halaman terbuka.
      </p>
      <button className="btn btn-primary" onClick={reset}>
        Coba lagi
      </button>
    </main>
  );
}
