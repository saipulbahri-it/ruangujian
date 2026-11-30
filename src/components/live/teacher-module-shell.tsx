"use client";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Logo } from "../shell";
import { TeacherNav } from "./teacher-nav";
import { TeacherLogin } from "./teacher-login";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { liveApi } from "@/lib/live-api";
import type { TeacherProfile } from "@/lib/teacher-types";
const Identity = createContext<TeacherProfile | null>(null);
export function useTeacherIdentity() {
  const identity = useContext(Identity);
  if (!identity) throw new Error("Identitas guru belum tersedia.");
  return identity;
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
  const [profile, setProfile] = useState<TeacherProfile | null>(null),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const router = useRouter();
  useEffect(() => {
    let done = false;
    liveApi<TeacherProfile>("/teacher/me")
      .then((p) => {
        if (!done) setProfile(p);
      })
      .catch((e) => {
        if (!done && e.status !== 401) setError(e.message);
      })
      .finally(() => {
        if (!done) setReady(true);
      });
    return () => {
      done = true;
    };
  }, []);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await liveApi("/teacher/login", {
        username: String(form.get("username") ?? "").trim() || undefined,
        password: form.get("password"),
      });
      setProfile(await liveApi("/teacher/me"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Belum dapat masuk.");
    } finally {
      setBusy(false);
    }
  }
  if (!profile)
    return (
      <TeacherLogin
        ready={ready}
        busy={busy}
        error={error}
        onSubmit={login}
        onClearError={() => setError("")}
      />
    );
  return (
    <Identity.Provider value={profile}>
      <div className="min-h-dvh bg-paper text-ink">
        <a
          href="#module-content"
          className="sr-only fixed left-4 top-4 z-50 bg-white p-3 focus:not-sr-only"
        >
          Lewati navigasi
        </a>
        <header className="bg-white">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
            <Logo />
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm">{profile.name}</p>
              <Button
                variant="outline"
                data-teacher-logout
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await liveApi("/teacher/logout", {});
                    setProfile(null);
                    router.refresh();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Keluar guru
              </Button>
            </div>
          </div>
          <div className="mx-auto max-w-7xl">
            <TeacherNav />
          </div>
        </header>
        <main
          id="module-content"
          tabIndex={-1}
          className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8"
        >
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              {description}
            </p>
          </div>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {children}
        </main>
      </div>
    </Identity.Provider>
  );
}
