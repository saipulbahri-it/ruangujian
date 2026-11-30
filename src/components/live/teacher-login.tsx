"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEventHandler } from "react";
import { AuthShell, PasswordVisibilityIcon } from "./auth-shell";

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
      <section
        id="join-form"
        tabIndex={-1}
        aria-labelledby="teacher-login-title"
        className="join-card mx-auto w-full max-w-[460px] rounded-3xl bg-white px-6 py-7 text-[#19362c] sm:px-9 sm:py-9 lg:my-4"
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
            <label
              htmlFor="teacher-password"
              className="mb-2 block text-sm font-semibold"
            >
              Kata sandi guru
            </label>
            <div className="relative">
              <input
                id="teacher-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                required
                maxLength={200}
                className="join-field pr-14"
                placeholder="Masukkan kata sandi guru"
                aria-describedby={
                  error
                    ? "teacher-password-hint teacher-login-error"
                    : "teacher-password-hint"
                }
              />
              <button
                type="button"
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
              </button>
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
          <button
            type="submit"
            disabled={!ready || busy}
            className="join-submit mt-6 flex min-h-12 w-full items-center justify-center rounded-full px-5 py-3 text-sm font-bold"
          >
            {!ready ? (
              <span role="status">Memeriksa sesi guru…</span>
            ) : busy ? (
              "Memeriksa akses…"
            ) : (
              "Masuk sebagai guru"
            )}
          </button>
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
      </section>
    </AuthShell>
  );
}
