"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEventHandler } from "react";
import { AuthShell, PasswordVisibilityIcon } from "./auth-shell";
import { TeacherAuthSkeleton } from "./teacher-skeleton";

export function TeacherLogin({
  ready,
  busy,
  error,
  onSubmit,
  onClearError,
}: {
  ready: boolean;
  busy: boolean;
  error: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  onClearError: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (ready && error) errorRef.current?.focus();
  }, [ready, error]);

  if (!ready) return <TeacherAuthSkeleton />;

  return (
    <AuthShell
      helpTitle="Bantuan masuk ruang guru"
      helpContent={
        <div className="space-y-4 text-sm leading-relaxed text-muted">
          <p>
            Gunakan kata sandi pengelola ujian kelas. PIN pada kartu peserta
            digunakan untuk masuk sebagai siswa.
          </p>
          <p>
            Jika lupa kata sandi atau belum memiliki akses, hubungi pengelola
            Ruang Ujian sekolah.
          </p>
          <p>Jangan bagikan kata sandi guru kepada peserta ujian.</p>
        </div>
      }
    >
      <Card
        id="join-form"
        tabIndex={-1}
        aria-labelledby="teacher-login-title"
        className="join-card gap-0 mx-auto w-full max-w-[460px] rounded-3xl bg-white px-6 py-7 text-[#19362c] sm:px-9 sm:py-9 lg:my-4"
      >
        <div className="text-center">
          <h2
            id="teacher-login-title"
            className="text-[1.55rem] font-bold leading-snug tracking-tight sm:text-[1.65rem]"
          >
            Masuk ruang guru
          </h2>
          <p
            id="teacher-login-description"
            className="mx-auto mt-3 max-w-xs text-sm leading-relaxed text-[#56665e]"
          >
            Kelola sesi ujian, peserta, dan penilaian kelas.
          </p>
        </div>
        <form
          onSubmit={onSubmit}
          onChange={() => {
            if (error) onClearError();
          }}
          aria-describedby="teacher-login-description"
          aria-busy={!ready || busy}
          className="mt-7"
        >
          <fieldset disabled={!ready || busy}>
            <legend className="sr-only">Akses pengelolaan ujian</legend>
            <div className="mb-4 space-y-2">
              <Label htmlFor="teacher-username">
                Username{" "}
                <span className="font-normal text-muted">
                  (akun individual)
                </span>
              </Label>
              <Input
                id="teacher-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                minLength={3}
                maxLength={80}
                placeholder="Username guru"
                className="min-h-12 rounded-xl border-control bg-white px-4 text-ink"
              />
              <p className="text-xs leading-relaxed text-muted">
                Untuk akun utama, cukup isi kata sandi.
              </p>
            </div>
            <Label
              htmlFor="teacher-password"
              className="mb-2 block text-sm font-semibold"
            >
              Kata sandi guru
            </Label>
            <div className="relative">
              <Input
                id="teacher-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={200}
                className="min-h-12 rounded-xl border-control bg-white px-4 py-3 text-ink placeholder:text-muted disabled:bg-paper disabled:text-muted pr-14"
                placeholder="Masukkan kata sandi guru"
                aria-describedby={
                  error
                    ? "teacher-password-hint teacher-login-error"
                    : "teacher-password-hint"
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute inset-y-0 right-1 my-auto flex h-11 w-11 items-center justify-center rounded-lg text-[#56665e] hover:bg-[#edf5e8] hover:text-[#19362c] disabled:opacity-50"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
                aria-pressed={showPassword}
                aria-controls="teacher-password"
              >
                <PasswordVisibilityIcon visible={showPassword} />
              </Button>
            </div>
            <p
              id="teacher-password-hint"
              className="mt-2 text-xs leading-relaxed text-[#56665e]"
            >
              Kata sandi guru berbeda dari PIN peserta.
            </p>
          </fieldset>
          {error && (
            <p
              id="teacher-login-error"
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
            disabled={!ready || busy}
            className="mt-6 flex min-h-12 w-full items-center justify-center rounded-full bg-forest px-5 py-3 text-sm font-bold text-white hover:bg-leaf active:bg-forest disabled:bg-line disabled:text-muted disabled:opacity-100"
          >
            {!ready ? (
              <span role="status">Memeriksa sesi guru…</span>
            ) : busy ? (
              "Memeriksa akses…"
            ) : (
              "Masuk sebagai guru"
            )}
          </Button>
        </form>
        <div className="my-5 flex items-center gap-4" aria-hidden="true">
          <span className="h-px flex-1 bg-[#d8e1d9]" />
          <span className="text-xs text-[#56665e]">untuk siswa</span>
          <span className="h-px flex-1 bg-[#d8e1d9]" />
        </div>
        <Link
          href="/"
          className="join-teacher flex min-h-11 w-full items-center justify-center rounded-full border border-[#788b7c] bg-white px-4 py-2.5 text-sm font-semibold text-[#19362c] hover:bg-[#f3f6ee] active:bg-[#e5eee4]"
        >
          Masuk sebagai peserta
        </Link>
      </Card>
    </AuthShell>
  );
}
