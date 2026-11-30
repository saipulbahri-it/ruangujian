"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Logo } from "../shell";
import { Notice } from "../ui";
import { liveApi } from "@/lib/live-api";

export function JoinExam() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const form = new FormData(event.currentTarget);
    try {
      await liveApi("/exam/join", {
        sessionCode: form.get("session"),
        participantCode: form.get("participant"),
        pin: form.get("pin"),
      });
      router.push("/ujian");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Belum dapat masuk. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-5 sm:px-7">
          <Logo />
          <Link href="/guru" className="btn btn-secondary">
            Ruang guru
          </Link>
        </div>
      </header>
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-7 md:grid-cols-[1fr_1fr] md:gap-16 md:py-16">
        <section className="md:pt-8">
          <h1 className="max-w-md text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Selamat datang di ruang ujianmu.
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
            Siapkan kode sesi, nomor peserta, dan PIN dari guru. Kerjakan dengan
            tenang dan periksa jawabanmu sebelum dikumpulkan.
          </p>
          <div className="mt-8 border-t border-line pt-5">
            <h2 className="font-semibold">Sebelum mulai</h2>
            <ul className="mt-3 list-disc space-y-3 pl-5 text-sm leading-relaxed text-muted">
              <li>Gunakan perangkat dan browser yang sama sampai selesai.</li>
              <li>Pastikan nama dan kelasmu benar setelah masuk.</li>
              <li>Jaga PIN milikmu dan ikuti petunjuk guru.</li>
            </ul>
          </div>
        </section>
        <section className="panel p-6 sm:p-8" aria-labelledby="join-title">
          <h2 id="join-title" className="text-xl font-bold">
            Masuk ujian
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Data akses diberikan oleh guru untuk setiap peserta.
          </p>
          <form onSubmit={join} className="mt-7 space-y-5">
            <div>
              <label className="label" htmlFor="session-code">
                Kode sesi
              </label>
              <input
                id="session-code"
                name="session"
                required
                maxLength={40}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                className="field uppercase"
                placeholder="Kode dari guru"
              />
            </div>
            <div>
              <label className="label" htmlFor="participant-code">
                Nomor peserta
              </label>
              <input
                id="participant-code"
                name="participant"
                required
                maxLength={20}
                autoComplete="username"
                className="field"
                placeholder="Sesuai kartu akses"
              />
            </div>
            <div>
              <label className="label" htmlFor="participant-pin">
                PIN peserta
              </label>
              <input
                id="participant-pin"
                name="pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                minLength={6}
                maxLength={6}
                required
                autoComplete="current-password"
                className="field"
                placeholder="6 angka"
              />
            </div>
            {error && <Notice>{error}</Notice>}
            <button
              className="btn btn-primary w-full"
              type="submit"
              disabled={busy}
            >
              {busy ? "Memeriksa akses…" : "Masuk ujian"}
            </button>
          </form>
          <p className="mt-5 text-xs leading-relaxed text-muted">
            PIN tidak sesuai atau belum menerima kartu akses? Hubungi guru
            sebelum memulai.
          </p>
        </section>
      </main>
    </div>
  );
}
