"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  acknowledgeExamSafety, examSafetyChangeEvent, examSafetyRecord,
  isSafeForUpdate, isUpdateLocked, setUpdateLocked,
} from "./exam-update-safety";
import { lockApplicationInteractions } from "./update-interaction-lock";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
type Version = { version: string; buildInfo?: { appVersion?: string; commit?: string; builtAt?: string; buildId?: string } };

function request<T>(worker: ServiceWorker, message: object, timeout = 15000): Promise<T> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); reject(new Error("Tab lain belum merespons. Pembaruan ditunda.")); }, timeout);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data as T);
    };
    worker.postMessage(message, [channel.port2]);
  });
}

const enabled = process.env.NODE_ENV === "production";
function subscribeLock(callback: () => void) {
  window.addEventListener("ruang-ujian:pwa-update-lock", callback);
  return () => window.removeEventListener("ruang-ujian:pwa-update-lock", callback);
}

/** Root integration: render once; never registers a worker during next dev. */
export function PwaProvider() {
  const pathname = usePathname();
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [waiting, setWaiting] = useState<Version | null>(null);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [activated, setActivated] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const updateFocusRef = useRef<HTMLElement | null>(null);
  const updateLocked = useSyncExternalStore(subscribeLock, isUpdateLocked, () => false);

  useEffect(() => {
    if (!enabled || !window.isSecureContext || !("serviceWorker" in navigator)) return;
    let disposed = false;
    let reg: ServiceWorkerRegistration | undefined;
    let lockTransaction: string | undefined;
    let lockTimer: ReturnType<typeof setTimeout> | undefined;
    let releaseInteractions: (() => void) | undefined;
    const documentVersion = document.querySelector<HTMLMetaElement>('meta[name="ruang-ujian-build"]')?.content;
    const standalone = window.matchMedia("(display-mode: standalone)");
    const detectInstalled = () => setInstalled(standalone.matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    queueMicrotask(() => {
      if (disposed) return;
      detectInstalled();
      // iPadOS may identify as a Mac.
      setIos(/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
    });
    const beforeInstall = (event: Event) => { event.preventDefault(); setPrompt(event as InstallPrompt); };
    const appInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", appInstalled);
    standalone.addEventListener("change", detectInstalled);

    const unlock = () => {
      clearTimeout(lockTimer);
      lockTransaction = undefined;
      setUpdateLocked(false);
      releaseInteractions?.();
      releaseInteractions = undefined;
      updateFocusRef.current = null;
    };
    const message = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data.type !== "string") return;
      // Only a worker in this registration may negotiate locks.
      const sender = event.source;
      if (sender !== reg?.active && sender !== reg?.waiting && sender !== reg?.installing) return;
      if (data.type === "RU_PWA_PREPARE") {
        const safe = Boolean(documentVersion) && isSafeForUpdate() && !lockTransaction;
        if (safe) {
          lockTransaction = data.transaction;
          if (!rootRef.current) {
            lockTransaction = undefined;
            event.ports[0]?.postMessage({
              transaction: data.transaction,
              safe: false,
              documentVersion,
            });
            return;
          }
          releaseInteractions = lockApplicationInteractions(
            rootRef.current,
            updateFocusRef.current,
          );
          setUpdateLocked(true);
          // No response to the next phase after this timeout: worker fails closed.
          lockTimer = setTimeout(unlock, 20000);
        }
        event.ports[0]?.postMessage({ transaction: data.transaction, safe, documentVersion });
      } else if (data.type === "RU_PWA_CONFIRM") {
        event.ports[0]?.postMessage({
          transaction: data.transaction,
          safe: lockTransaction === data.transaction && isSafeForUpdate(),
          documentVersion,
        });
      } else if (data.type === "RU_PWA_INSPECT") {
        event.ports[0]?.postMessage({ transaction: data.transaction, safe: isSafeForUpdate(), documentVersion });
      } else if (data.type === "RU_PWA_RELEASE") {
        if (lockTransaction === data.transaction) unlock();
        if (data.approved) { setActivated(true); setWaiting(null); }
      } else if (data.type === "RU_PWA_ACTIVATED" && data.version !== documentVersion) {
        setActivated(true);
        setWaiting(null);
      }
    };
    navigator.serviceWorker.addEventListener("message", message);
    const publish = () => {
      const state = examSafetyRecord();
      const worker = reg?.active || navigator.serviceWorker.controller;
      if (!worker) return;
      void request<{ acknowledged?: string }>(worker, { type: "RU_PWA_SAFETY", revision: state?.revision }).then((reply) => {
        if (state && reply.acknowledged === state.revision) acknowledgeExamSafety(state.revision);
      }).catch(() => { /* Unacknowledged safety stays persisted and blocks updates. */ });
    };
    window.addEventListener(examSafetyChangeEvent, publish);
    const controllerChanged = () => {
      publish();
      // Never reload on controllerchange. Old documents keep their drafts/chunks.
      if (documentVersion && reg?.active) {
        void request<Version>(reg.active, { type: "RU_PWA_VERSION" }).then((version) => {
          if (!disposed && version.version !== documentVersion) setActivated(true);
        }).catch(() => {});
      }
    };
    navigator.serviceWorker.addEventListener("controllerchange", controllerChanged);
    // Offline client-side links must become full document navigations. RSC
    // remains strictly network-only and is never given HTML by the worker.
    const offlineLink = (event: MouseEvent) => {
      if (isUpdateLocked() || navigator.onLine || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a");
      if (!anchor || anchor.download || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/") ||
        (url.pathname === location.pathname && url.search === location.search && url.hash)) return;
      event.preventDefault();
      event.stopPropagation();
      location.assign(url.href);
    };
    document.addEventListener("click", offlineLink, true);
    const observeWaiting = () => {
      if (!reg?.waiting) return;
      void request<Version>(reg.waiting, { type: "RU_PWA_VERSION" }).then((version) => {
        if (!disposed) setWaiting(version);
      }).catch(() => {});
    };
    const updateFound = () => {
      const worker = reg?.installing;
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed") { observeWaiting(); publish(); }
        if (worker.state === "activated") publish();
      });
    };
    const checkUpdate = () => { if (navigator.onLine) void reg?.update().catch(() => {}); publish(); };
    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((value) => {
      if (disposed) return;
      reg = value;
      setRegistration(value);
      value.addEventListener("updatefound", updateFound);
      observeWaiting();
      publish();
    }).catch(() => {
      if (!disposed) setStatus("Kerangka offline belum siap. Gunakan koneksi internet dan coba buka ulang.");
    });
    window.addEventListener("online", checkUpdate);
    window.addEventListener("focus", checkUpdate);
    return () => {
      disposed = true;
      unlock();
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", appInstalled);
      standalone.removeEventListener("change", detectInstalled);
      navigator.serviceWorker.removeEventListener("message", message);
      navigator.serviceWorker.removeEventListener("controllerchange", controllerChanged);
      window.removeEventListener(examSafetyChangeEvent, publish);
      document.removeEventListener("click", offlineLink, true);
      window.removeEventListener("online", checkUpdate);
      window.removeEventListener("focus", checkUpdate);
      reg?.removeEventListener("updatefound", updateFound);
    };
  }, []);

  async function install() {
    if (!prompt) return;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") setInstalled(true);
    } finally { setPrompt(null); }
  }

  async function update() {
    if (!registration?.waiting) return;
    updateFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setBusy(true);
    setStatus("Memeriksa keamanan seluruh tab…");
    try {
      const result = await request<{ ok: boolean; reason?: string }>(registration.waiting, { type: "RU_PWA_UPDATE" });
      if (result.ok) {
        setActivated(true);
        setWaiting(null);
        setStatus("Versi baru aktif. Tidak ada tab yang dimuat ulang otomatis.");
      } else setStatus(result.reason || "Pembaruan ditunda.");
    } catch (error) { setStatus(error instanceof Error ? error.message : "Pembaruan ditunda."); }
    finally { setBusy(false); }
  }

  if (!enabled) return null;
  return (
    <div ref={rootRef} data-pwa-root="">
      {!["/", "/ujian"].includes(pathname) && (waiting || activated || status || (!installed && (prompt || ios))) && (
        <aside aria-label="Aplikasi dan pembaruan" aria-busy={updateLocked || undefined} className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 border-t bg-background px-4 py-3 text-sm">
          {!installed && prompt && <button className="btn btn-secondary min-w-11" onClick={() => void install()}>Pasang aplikasi</button>}
          {!installed && ios && !prompt && <p>Pasang di iPhone/iPad: buka di Safari, pilih Bagikan, lalu Tambahkan ke Layar Utama.</p>}
          {waiting && (
            <div className="flex flex-wrap items-center gap-3">
              <p>Versi baru tersedia: {waiting.buildInfo?.appVersion || waiting.version}
                <span className="ml-1 break-all font-mono text-xs">({waiting.buildInfo?.buildId || waiting.version})</span>
              </p>
              <button className="btn btn-secondary min-w-11" disabled={busy || updateLocked} onClick={() => void update()}>Terapkan saat semua tab aman</button>
            </div>
          )}
          {activated && <p>Versi baru siap. Buka ulang aplikasi setelah ujian selesai dan semua jawaban terkirim.</p>}
          {status && <p role="status">{status}</p>}
        </aside>
      )}
      {updateLocked && (
        <div data-pwa-lock-status="" className="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-6">
          <p role="status" aria-live="polite">Tunggu sebentar, ya. Aplikasi sedang bersiap.</p>
        </div>
      )}
    </div>
  );
}
