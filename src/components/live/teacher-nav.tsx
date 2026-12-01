"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useTeacherSessionRoute } from "./teacher-session-route";
import { Monitor, ClipboardList, Users, LibraryBig, ClipboardCheck, ShieldCheck } from "lucide-react";
const links = [
  { href: "/guru", label: "Monitoring", icon: Monitor },
  { href: "/guru/sesi", label: "Sesi ujian", icon: ClipboardList },
  { href: "/guru/kelas", label: "Peserta & kelas", icon: Users },
  { href: "/guru/bank-soal", label: "Bank soal", icon: LibraryBig },
  { href: "/guru/hasil", label: "Hasil & laporan", icon: ClipboardCheck },
  { href: "/guru/akun", label: "Akun & riwayat", icon: ShieldCheck },
];
export function TeacherNav() {
  const path = usePathname();
  const route = useTeacherSessionRoute();
  return (
    <nav
      aria-label="Modul guru"
      className="border-y border-border bg-card"
    >
      <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-1 px-4 py-1.5 sm:grid-cols-3 sm:px-6 lg:grid-cols-6">
        {links.map(({ href, label, icon: NavIcon }) => {
          const active = href === "/guru" ? path === href :
            path === href || path.startsWith(`${href}/`) ||
            (href === "/guru/hasil" && path.startsWith("/guru/koreksi"));
          return (
            <li key={href} className="min-w-0">
              <Link href={route.href(href)} aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-sm font-semibold transition-colors active:translate-y-px",
                  active ? "border-primary bg-primary text-primary-foreground" :
                    "border-transparent text-muted-foreground hover:border-border hover:bg-accent hover:text-accent-foreground",
                )}>
                <NavIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="min-w-0 break-words">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
