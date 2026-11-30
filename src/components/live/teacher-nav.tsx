"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
const links = [
  ["/guru", "Monitoring"],
  ["/guru/sesi", "Sesi ujian"],
  ["/guru/kelas", "Peserta & kelas"],
  ["/guru/bank-soal", "Bank soal"],
  ["/guru/hasil", "Hasil & laporan"],
  ["/guru/akun", "Akun & riwayat"],
];
export function TeacherNav() {
  const path = usePathname();
  return (
    <nav
      aria-label="Modul guru"
      className="flex gap-1 overflow-x-auto border-b border-border bg-white px-4 py-2 sm:px-8"
    >
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
          className={cn(
            "flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm font-medium text-muted-foreground hover:bg-paper hover:text-forest",
            path === href && "bg-paper text-forest",
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
