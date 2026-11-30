"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import {
  liveApi,
  LiveApiError,
  onTeacherUnauthorized,
  resetTeacherRequests,
} from "@/lib/live-api";
import type { TeacherProfile } from "@/lib/teacher-types";
import { Button } from "@/components/ui/button";
import { TeacherLogin } from "./teacher-login";
import { TeacherAuthSkeleton } from "./teacher-skeleton";

type Status = "checking" | "authenticated" | "unauthenticated" | "error";
type Auth = {
  profile: TeacherProfile;
  generation: number;
  logout: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);
const LOGOUT_KEY = "ruang-ujian:teacher-logout";
const CHANNEL = "ruang-ujian:teacher-auth";
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Pemeriksaan sesi belum berhasil.";
function validProfile(p: unknown): p is TeacherProfile {
  if (!p || typeof p !== "object") return false;
  const value = p as TeacherProfile;
  return (
    (value.id === null || (typeof value.id === "string" && !!value.id)) &&
    typeof value.name === "string" &&
    !!value.name.trim() &&
    ["admin", "teacher"].includes(value.role) &&
    Array.isArray(value.assignments) &&
    value.assignments.every(
      (a) =>
        a && typeof a.classroom === "string" && typeof a.subject === "string",
    )
  );
}
export function useTeacherAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error("Identitas guru belum tersedia.");
  return auth;
}

export function TeacherAuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("checking");
  const [profile, setProfile] = useState<TeacherProfile | null>(null);
  const [generation, setGeneration] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [stale, setStale] = useState("");
  const current = useRef<TeacherProfile | null>(null);
  const epoch = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const pending = useRef<Promise<void> | null>(null);
  const lastCheck = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  const seenLogouts = useRef(new Set<string>());
  const operation = useRef<"login" | "logout" | null>(null);
  const logoutUnresolved = useRef(false);

  const cancelWork = useCallback(() => {
    epoch.current++;
    controller.current?.abort();
    pending.current = null;
    resetTeacherRequests();
  }, []);

  const clear = useCallback(() => {
    cancelWork();
    current.current = null;
    setProfile(null);
    setGeneration((n) => n + 1);
  }, [cancelWork]);
  const invalidate = useCallback(() => {
    clear();
    operation.current = null;
    logoutUnresolved.current = false;
    setBusy(false);
    setLogoutFailed(false);
    setStale("");
    setError("Sesi guru berakhir. Silakan masuk kembali.");
    setStatus("unauthenticated");
  }, [clear]);

  const check = useCallback(
    (force = false): Promise<void> => {
      if (pending.current) return pending.current;
      if (operation.current || logoutUnresolved.current)
        return Promise.resolve();
      if (!force && Date.now() - lastCheck.current < 30000)
        return Promise.resolve();
      lastCheck.current = Date.now();
      const id = epoch.current;
      const abort = new AbortController();
      controller.current = abort;
      if (!current.current) {
        setStatus("checking");
        setError("");
      }
      const task = (async () => {
        try {
          const p = await liveApi<unknown>(
            "/teacher/me",
            undefined,
            abort.signal,
          );
          if (id !== epoch.current || abort.signal.aborted) return;
          if (!validProfile(p))
            throw new Error("Respons identitas guru tidak valid. Coba lagi.");
          if (
            current.current &&
            JSON.stringify(current.current) !== JSON.stringify(p)
          ) {
            resetTeacherRequests();
            setGeneration((n) => n + 1);
          }
          current.current = p;
          setProfile(p);
          setStale("");
          setStatus("authenticated");
        } catch (e) {
          if (id !== epoch.current || abort.signal.aborted) return;
          if (e instanceof LiveApiError && e.status === 401) invalidate();
          else if (current.current)
            setStale(
              "Sesi belum dapat diverifikasi ulang. Data belum diperbarui. " +
                message(e),
            );
          else {
            setError(message(e));
            setStatus("error");
          }
        } finally {
          if (id === epoch.current) pending.current = null;
        }
      })();
      pending.current = task;
      return task;
    },
    [invalidate],
  );

  useEffect(() => {
    let mounted = true;
    const unsubscribe = onTeacherUnauthorized(invalidate);
    // Defer one microtask so Strict Mode's setup/cleanup replay does not issue
    // two probes. No artificial visual delay: the first render is skeleton.
    queueMicrotask(() => {
      if (mounted) void check(true);
    });
    const applyLogout = (id: unknown) => {
      if (typeof id !== "string" || !id || seenLogouts.current.has(id)) return;
      seenLogouts.current.add(id);
      if (seenLogouts.current.size > 64)
        seenLogouts.current.delete(seenLogouts.current.values().next().value!);
      invalidate();
    };
    const receive = (event: MessageEvent) => {
      if (event.data?.type === "logout") applyLogout(event.data.id);
    };
    try {
      channel.current = new BroadcastChannel(CHANNEL);
      channel.current.addEventListener("message", receive);
    } catch {
      /* storage events remain available */
    }
    const storage = (event: StorageEvent) => {
      if (event.key === LOGOUT_KEY && event.newValue)
        applyLogout(event.newValue);
    };
    const resume = () => {
      if (document.visibilityState === "visible") void check();
    };
    window.addEventListener("storage", storage);
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      mounted = false;
      cancelWork();
      unsubscribe();
      channel.current?.close();
      channel.current = null;
      window.removeEventListener("storage", storage);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [check, invalidate, cancelWork]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current) return;
    const form = new FormData(event.currentTarget);
    clear();
    logoutUnresolved.current = false;
    operation.current = "login";
    const id = epoch.current;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    try {
      await liveApi(
        "/teacher/login",
        {
          username: String(form.get("username") ?? "").trim() || undefined,
          password: form.get("password"),
        },
        abort.signal,
      );
      if (id !== epoch.current) return;
      operation.current = null;
      setStatus("checking");
      await check(true);
    } catch (e) {
      if (id !== epoch.current) return;
      setError(message(e));
      setStatus("unauthenticated");
    } finally {
      if (id === epoch.current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }
  async function logout() {
    if (operation.current) return;
    clear();
    logoutUnresolved.current = true;
    operation.current = "logout";
    const id = epoch.current;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setStatus("checking");
    setStale("");
    try {
      try {
        await liveApi("/teacher/logout", {}, abort.signal);
      } catch (e) {
        if (!(e instanceof LiveApiError && e.status === 401)) throw e;
      }
      if (id !== epoch.current) return;
      setError("");
      logoutUnresolved.current = false;
      setLogoutFailed(false);
      setStatus("unauthenticated");
      const notification = { type: "logout", id: crypto.randomUUID() };
      channel.current?.postMessage(notification);
      try {
        // Notification only: no profile, token or authorization cache.
        localStorage.setItem(LOGOUT_KEY, notification.id);
        localStorage.removeItem(LOGOUT_KEY);
      } catch {
        /* BroadcastChannel may still deliver */
      }
    } catch (e) {
      if (id !== epoch.current) return;
      setError(
        "Keluar belum berhasil; sesi server mungkin masih aktif. " + message(e),
      );
      setLogoutFailed(true);
      setStatus("error");
    } finally {
      if (id === epoch.current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }
  if (status === "checking") return <TeacherAuthSkeleton />;
  if (status === "unauthenticated")
    return (
      <TeacherLogin
        ready
        busy={busy}
        error={error}
        onSubmit={login}
        onClearError={() => setError("")}
      />
    );
  if (status === "error" || !profile)
    return (
      <main className="min-h-dvh bg-paper px-4 py-16 text-ink">
        <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border bg-white p-6">
          <h1 className="text-xl font-bold">
            {logoutFailed
              ? "Belum dapat keluar"
              : "Tidak dapat memeriksa sesi guru"}
          </h1>
          <p role="alert">{error}</p>
          <Button
            disabled={busy}
            onClick={() => void (logoutFailed ? logout() : check(true))}
          >
            {logoutFailed ? "Coba keluar lagi" : "Coba lagi"}
          </Button>
        </div>
      </main>
    );
  return (
    <Context.Provider value={{ profile, generation, logout }}>
      {stale && (
        <div role="alert" className="bg-paper p-4 text-ink">
          {stale}{" "}
          <Button variant="outline" onClick={() => void check(true)}>
            Coba lagi
          </Button>
        </div>
      )}
      <div key={generation}>{children}</div>
    </Context.Provider>
  );
}
