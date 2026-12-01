"use client";

import Link from "next/link";
import { Logo } from "../shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { TeacherNav } from "./teacher-nav";

/** Identical header and navigation geometry across every teacher route. */
export function TeacherHeader({
  name, onLogout, busy = false,
}: { name: string; onLogout: () => void; busy?: boolean }) {
  return (
    <header className="bg-card">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
        <Logo />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <p className="min-w-0 break-words text-sm font-medium">{name}</p>
          <Link href="/" className={buttonVariants({ variant: "ghost" })}>Halaman peserta</Link>
          <Button variant="outline" data-teacher-logout disabled={busy} onClick={onLogout}>Keluar guru</Button>
        </div>
      </div>
      <TeacherNav />
    </header>
  );
}
