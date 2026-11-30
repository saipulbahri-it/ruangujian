"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AuthShell, PasswordVisibilityIcon } from "./auth-shell";
import { liveApi, LiveApiError } from "@/lib/live-api";

export function JoinExam() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await liveApi("/exam/join", {
        sessionCode: String(form.get("session")).trim().toUpperCase(),
        participantCode: String(form.get("participant")).trim(),
        pin: form.get("pin"),
      });
      router.push("/ujian");
    } catch (e) {
      setError(
        e instanceof LiveApiError && e.code === "NETWORK_ERROR"
          ? "Belum terhubung. Periksa koneksi internetmu, lalu coba lagi."
          : e instanceof Error
            ? e.message
            : "Belum dapat masuk. Coba lagi.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      helpTitle="Bantuan masuk ujian"
      helpContent={
        <>
          <p className="text-sm leading-relaxed text-muted">
            Siapkan kartu akses yang diberikan oleh gurumu.
          </p>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm leading-relaxed">
            <li>
              Masukkan kode sesi dan nomor peserta sesuai kartu akses, termasuk
              angka nol di awal nomor.
            </li>
            <li>
              Masukkan PIN yang terdiri dari 6 angka. Gunakan tombol mata untuk
              memeriksa PIN yang diketik.
            </li>
            <li>
              Setelah masuk, periksa kembali nama dan kelasmu sebelum memulai
              ujian.
            </li>
          </ol>
          <p className="mt-5 rounded-lg bg-paper p-4 text-sm leading-relaxed">
            Jika kode atau PIN tidak sesuai, hubungi guru untuk memeriksa
            aksesmu.
          </p>
        </>
      }
    >
      <Card
        id="join-form"
        tabIndex={-1}
        aria-labelledby="join-title"
        className="join-card gap-0 mx-auto w-full max-w-[460px] rounded-3xl bg-white px-6 py-7 text-[#19362c] sm:px-9 sm:py-9 lg:my-4"
      >
        <div className="text-center">
          <h2
            id="join-title"
            className="text-[1.55rem] font-bold leading-snug tracking-tight sm:text-[1.65rem]"
          >
            Masuk sebagai peserta
          </h2>
          <p
            id="join-description"
            className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-[#56665e]"
          >
            Gunakan kode sesi dan PIN yang diberikan oleh gurumu.
          </p>
        </div>
        <form
          onSubmit={join}
          aria-describedby="join-description"
          aria-busy={busy}
          className="mt-7"
          onChange={() => {
            if (error) setError("");
          }}
        >
          <fieldset disabled={busy} className="space-y-4">
            <legend className="sr-only">Akses peserta ujian</legend>
            <div>
              <Label
                className="mb-2 block text-sm font-semibold"
                htmlFor="session-code"
              >
                Kode sesi
              </Label>
              <Input
                id="session-code"
                name="session"
                required
                maxLength={40}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="off"
                className="min-h-12 rounded-xl border-control bg-white px-4 py-3 text-ink placeholder:text-muted disabled:bg-paper disabled:text-muted uppercase"
                placeholder="Masukkan kode sesi"
                aria-describedby={error ? "join-error" : undefined}
              />
            </div>
            <div>
              <Label
                className="mb-2 block text-sm font-semibold"
                htmlFor="participant-code"
              >
                Nomor peserta
              </Label>
              <Input
                id="participant-code"
                name="participant"
                type="text"
                required
                maxLength={20}
                autoComplete="username"
                spellCheck={false}
                className="min-h-12 rounded-xl border-control bg-white px-4 py-3 text-ink placeholder:text-muted disabled:bg-paper disabled:text-muted"
                placeholder="Nomor pada kartu akses"
                aria-describedby={error ? "join-error" : undefined}
              />
            </div>
            <div>
              <Label
                className="mb-2 block text-sm font-semibold"
                htmlFor="participant-pin"
              >
                PIN peserta
              </Label>
              <div className="relative">
                <Input
                  id="participant-pin"
                  name="pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                  autoComplete="current-password"
                  className="min-h-12 rounded-xl border-control bg-white px-4 py-3 text-ink placeholder:text-muted disabled:bg-paper disabled:text-muted pr-14"
                  placeholder="6 angka PIN"
                  aria-describedby={error ? "join-error" : undefined}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowPin(!showPin)}
                  className="absolute inset-y-0 right-1 my-auto flex h-11 w-11 items-center justify-center rounded-lg text-muted hover:bg-paper hover:text-ink"
                  aria-label={showPin ? "Sembunyikan PIN" : "Tampilkan PIN"}
                  aria-pressed={showPin}
                  aria-controls="participant-pin"
                >
                  <PasswordVisibilityIcon visible={showPin} />
                </Button>
              </div>
            </div>
          </fieldset>
          {error && (
            <p
              id="join-error"
              ref={errorRef}
              tabIndex={-1}
              role="alert"
              className="mt-4 rounded-lg border border-[#b23a2b] bg-[#fff5f2] px-3 py-3 text-sm leading-relaxed text-[#942e23]"
            >
              {error}
            </p>
          )}
          <Button
            type="submit"
            disabled={busy}
            className="mt-6 flex min-h-12 w-full items-center justify-center rounded-full bg-forest px-5 py-3 text-sm font-bold text-white hover:bg-leaf active:bg-forest disabled:bg-line disabled:text-muted disabled:opacity-100"
          >
            {busy ? "Memeriksa akses…" : "Masuk ujian"}
          </Button>
        </form>
        <p className="mt-4 text-center text-xs leading-relaxed text-[#56665e]">
          Belum punya kode atau PIN? Hubungi gurumu.
        </p>
        <div className="my-5 flex items-center gap-4" aria-hidden="true">
          <span className="h-px flex-1 bg-[#d8e1d9]" />
          <span className="text-xs text-[#56665e]">ruang guru</span>
          <span className="h-px flex-1 bg-[#d8e1d9]" />
        </div>
        <Link
          href="/guru"
          className="join-teacher flex min-h-11 w-full items-center justify-center rounded-full border border-[#788b7c] bg-white px-4 py-2.5 text-sm font-semibold text-[#19362c] hover:bg-[#f3f6ee] active:bg-[#e5eee4]"
        >
          Masuk sebagai guru
        </Link>
      </Card>
    </AuthShell>
  );
}
