"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import { AppDialog as Modal } from "./app-dialog";
import { Button } from "@/components/ui/button";

export function PasswordVisibilityIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {visible && <path d="m3 3 18 18" />}
    </svg>
  );
}

export function AuthShell({
  children,
  helpTitle,
  helpContent,
  compact = false,
}: {
  children: ReactNode;
  helpTitle: string;
  helpContent: ReactNode;
  /** Shortens the phone layout so a longer form stays near the first screen. */
  compact?: boolean;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <div className="join-screen relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <svg
        className="pointer-events-none absolute inset-0 -z-10 h-full w-full"
        viewBox="0 0 1440 1000"
        preserveAspectRatio="none"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M760 0c205 0 125 222 352 213 147-6 202-70 328-36V0Z"
          fill="white"
          fillOpacity=".06"
        />
        <path
          d="M0 793c234 158 404-27 585 22 225 60 131 185 381 185H0Z"
          fill="white"
          fillOpacity=".04"
        />
        <path
          d="M920 1000c195-174 273-32 520-104v104Z"
          fill="white"
          fillOpacity=".03"
        />
      </svg>
      <a
        href="#join-form"
        className="sr-only fixed left-4 top-4 z-50 rounded-lg bg-white p-3 text-[#19362c] focus:not-sr-only"
      >
        Langsung ke form masuk
      </a>
      <header className={`mx-auto flex w-full max-w-7xl justify-end px-5 sm:px-8 roomy:py-4 lg:py-5 ${compact ? "py-1.5" : "py-4"}`}>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setHelpOpen(true)}
          className="join-help inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#19362c] hover:bg-[#edf5e8] active:bg-[#e0edda]"
        >
          <span
            className="flex h-4 w-4 items-center justify-center rounded-[5px] border-[1.5px] border-current text-[11px]"
            aria-hidden="true"
          >
            ?
          </span>
          Bantuan
        </Button>
      </header>
      <main className={`relative mx-auto grid w-full max-w-[1180px] flex-1 content-center items-center px-4 pb-8 pt-1 roomy:gap-6 sm:px-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-12 lg:pb-10 lg:pt-0 ${compact ? "gap-3" : "gap-6"}`}>
        <section
          className="min-w-0 text-center text-white"
          aria-labelledby="auth-identity-title"
        >
          <h1
            id="auth-identity-title"
            className={`font-brand font-extrabold leading-tight tracking-[-0.035em] lg:text-[4.25rem] ${compact ? "text-2xl roomy:text-5xl" : "text-4xl sm:text-5xl"}`}
          >
            <span className="text-white">Ruang</span>{" "}
            <span className="text-lime">Ujian</span>
          </h1>
          <p className={`text-sm font-bold leading-snug lg:mt-5 lg:text-xl ${compact ? "roomy:mt-3 roomy:text-base roomy:leading-relaxed" : "mt-3 sm:text-base sm:leading-relaxed"}`}>
            Ibu Nadia Karlina, S.Pd., Gr.
          </p>
          <p className={`text-sm leading-snug lg:mt-2 ${compact ? "max-sm:text-xs roomy:mt-1 roomy:text-base roomy:leading-relaxed" : "mt-1 sm:text-base sm:leading-relaxed"}`}>
            Kelas IV-A · SDN 53 Banda Aceh
          </p>
          <Image
            src="/illustrations/exam-welcome.svg"
            alt=""
            width={640}
            height={430}
            priority
            className="mx-auto mt-6 hidden h-auto w-full max-w-[570px] lg:block"
          />
        </section>
        {children}
      </main>
      <footer className="px-5 pb-5 text-center text-xs leading-relaxed text-white lg:pb-6">
        Ruang Ujian · Belajar dengan semangat, kerjakan dengan jujur.
      </footer>
      {helpOpen && (
        <Modal title={helpTitle} onClose={() => setHelpOpen(false)}>
          {helpContent}
          <Button
            type="button"
            className="mt-6 w-full bg-forest text-white hover:bg-leaf"
            onClick={() => setHelpOpen(false)}
          >
            Kembali ke form masuk
          </Button>
        </Modal>
      )}
    </div>
  );
}
