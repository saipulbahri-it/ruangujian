"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icon";

const links = [
  { href: "/", title: "Ringkasan", icon: "home" },
  { href: "/bank-soal", title: "Bank soal", icon: "book" },
  { href: "/ujian/baru", title: "Buat ujian", icon: "sheet" },
] as const;
export function Logo() {
  return (
    <Link
      href="/"
      className="flex min-h-11 items-center gap-3 font-bold tracking-tight"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-lime text-forest">
        <Icon name="sheet" />
      </span>
      <span className="text-xl">
        ruang<span className="font-normal">ujian</span>
        <span className="sr-only"> — Beranda</span>
      </span>
    </Link>
  );
}
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14.75rem_minmax(0,1fr)]">
      <a
        href="#konten"
        className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-white p-3 text-forest focus:not-sr-only"
      >
        Lewati navigasi
      </a>
      <aside className="flex flex-col bg-forest text-white lg:sticky lg:top-0 lg:h-dvh lg:overflow-y-auto">
        <div className="px-5 pb-4 pt-5 lg:px-7 lg:pb-10 lg:pt-8">
          <Logo />
          <p className="mt-3 text-sm text-white/80">Ruang kerja guru</p>
        </div>
        <nav
          aria-label="Navigasi utama"
          className="grid grid-cols-[repeat(3,minmax(max-content,1fr))] gap-1 overflow-x-auto px-3 pb-3 lg:flex lg:flex-col lg:gap-2 lg:px-4"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
              className={`flex min-h-11 flex-col items-center gap-1 rounded-lg px-2 py-3 text-sm font-medium transition-colors motion-reduce:transition-none lg:flex-row lg:gap-3 lg:px-4 ${path === link.href ? "bg-lime text-forest" : "text-white hover:bg-white/10"}`}
            >
              <Icon name={link.icon} />
              {link.title}
            </Link>
          ))}
        </nav>
        <div className="mx-5 mb-7 mt-auto hidden border-t border-white/25 pt-5 text-sm leading-relaxed lg:block">
          <p className="font-semibold">Versi pengembangan</p>
          <p className="mt-2 text-white/80">
            Data contoh untuk mencoba alur ujian.
          </p>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-4 sm:px-8 lg:px-10">
          <div>
            <p className="text-sm font-semibold">Ruang guru</p>
            <p className="mt-1 text-xs text-muted">
              Tahun ajaran 2026/2027 · Semester ganjil
            </p>
          </div>
          <span className="tag border border-line">Demo lokal</span>
        </header>
        <main
          id="konten"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] px-4 py-7 sm:px-8 lg:px-10 lg:py-10"
        >
          {children}
        </main>
        <footer className="mx-4 border-t border-line py-5 text-xs leading-relaxed text-muted sm:mx-8 lg:mx-10">
          Versi pengembangan · Data contoh tersimpan di browser ini. Belum
          terhubung ke sekolah atau server.
        </footer>
      </div>
    </div>
  );
}
