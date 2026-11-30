import Link from "next/link";
import { Shell } from "@/components/shell";
export default function NotFound() {
  if (process.env.NEXT_PUBLIC_APP_MODE !== "demo")
    return (
      <main className="mx-auto max-w-xl px-5 py-16">
        <h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1>
        <p className="muted mt-4">
          Buka halaman masuk untuk melanjutkan ujian.
        </p>
        <Link href="/" className="btn btn-primary mt-6">
          Masuk ujian
        </Link>
      </main>
    );
  return (
    <Shell>
      <h1 className="text-3xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-4 text-muted">
        Kembali ke ruang guru untuk melanjutkan persiapan ujian.
      </p>
      <Link href="/" className="btn btn-primary mt-6">
        Buka ruang guru
      </Link>
    </Shell>
  );
}
