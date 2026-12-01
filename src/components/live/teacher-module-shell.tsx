"use client";
import type { ReactNode } from "react";
import { TeacherHeader } from "./teacher-header";
import { useTeacherAuth } from "./teacher-auth";

export function useTeacherIdentity() {
  return useTeacherAuth().profile;
}

export function TeacherModuleShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { profile, logout } = useTeacherAuth();
  return (
    <div className="min-h-dvh bg-paper text-ink">
      <a
        href="#module-content"
        className="sr-only fixed left-4 top-4 z-50 bg-white p-3 focus:not-sr-only"
      >
        Lewati navigasi
      </a>
      <TeacherHeader name={profile.name} onLogout={() => void logout()} />
      <main
        id="module-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl space-y-4 px-4 py-4 sm:px-6 sm:py-5"
      >
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {title}
          </h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">
            {description}
          </p>
        </div>
        {children}
      </main>
    </div>
  );
}
