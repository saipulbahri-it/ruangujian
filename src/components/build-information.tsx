"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { buildInfo, deploymentEnvironment } from "@/lib/build-info";
import { usePathname } from "next/navigation";
import { requestAbort } from "@/lib/request-abort";

type BackendRelease = {
  apiVersion?: string;
  appVersion?: string | null;
  commit?: string | null;
  buildId?: string | null;
};

const subscribeToHostname = () => () => {};

export function BuildInformation() {
  const pathname = usePathname();
  const environment = useSyncExternalStore(
    subscribeToHostname,
    () => deploymentEnvironment(window.location.hostname, window.location.port),
    () => "Belum diperiksa",
  );
  const [backend, setBackend] = useState<BackendRelease | null>(null);
  const [backendStatus, setBackendStatus] = useState("Belum diperiksa");
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    return () => request.current?.abort();
  }, []);

  async function checkBackend() {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const pending = requestAbort([controller.signal], 8000);
    setBackendStatus("Memeriksa…");
    try {
      const response = await fetch("/api/health", {
        cache: "no-store",
        credentials: "omit",
        signal: pending.signal,
      });
      const data = await response.json();
      if (!response.ok || data.ok !== true) throw new Error();
      if (controller.signal.aborted) return;
      const release = data.release;
      setBackend(
        release && typeof release === "object"
          ? {
              apiVersion:
                typeof release.apiVersion === "string"
                  ? release.apiVersion.slice(0, 40)
                  : undefined,
              appVersion:
                typeof release.appVersion === "string"
                  ? release.appVersion.slice(0, 40)
                  : null,
              commit:
                typeof release.commit === "string" &&
                /^[0-9a-f]{40}$/i.test(release.commit)
                  ? release.commit
                  : null,
              buildId:
                typeof release.buildId === "string"
                  ? release.buildId.slice(0, 80)
                  : null,
            }
          : null,
      );
      setBackendStatus("Terhubung");
    } catch {
      if (!controller.signal.aborted) {
        setBackend(null);
        setBackendStatus("Tidak dapat diperiksa; coba lagi saat online.");
      }
    } finally {
      pending.dispose();
    }
  }

  if (buildInfo.mode !== "demo" && ["/", "/ujian"].includes(pathname)) return null;

  return (
    <footer className="border-t border-line bg-paper px-4 py-2 text-xs text-ink sm:px-6">
      <details
        className="mx-auto max-w-6xl"
        onToggle={(event) => {
          if (event.currentTarget.open) void checkBackend();
        }}
      >
        <summary className="min-h-11 cursor-pointer content-center break-words py-2">
          Informasi versi · v{buildInfo.appVersion} ·{" "}
          {buildInfo.commit?.slice(0, 7) ?? "commit tidak diketahui"}
          {buildInfo.dirty ? " · modifikasi lokal" : ""}
        </summary>
        <div className="min-w-0 space-y-4 pb-4 text-sm">
          <dl className="grid min-w-0 gap-x-6 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="font-semibold">Lingkungan</dt>
            <dd>
              {environment} · mode {buildInfo.mode}
            </dd>
            <dt className="font-semibold">Versi aplikasi</dt>
            <dd>{buildInfo.appVersion}</dd>
            <dt className="font-semibold">Commit frontend</dt>
            <dd className="break-all">
              <code>{buildInfo.commit ?? "Tidak tersedia"}</code>
              {buildInfo.dirty === true && " (sumber lokal dimodifikasi)"}
              {buildInfo.dirty === null && " (status sumber tidak diketahui)"}
            </dd>
            <dt className="font-semibold">Branch sumber</dt>
            <dd className="break-all">
              {buildInfo.branch ?? "Tidak tersedia"}
            </dd>
            <dt className="font-semibold">Build</dt>
            <dd className="break-all">
              {buildInfo.buildId ?? "Tidak tersedia"} ·{" "}
              {buildInfo.builtAt ?? "waktu tidak tersedia"}
            </dd>
            <dt className="font-semibold">Framework</dt>
            <dd>
              Next.js {buildInfo.frameworks.next ?? "tidak diketahui"} · React{" "}
              {buildInfo.frameworks.react ?? "tidak diketahui"}
            </dd>
            <dt className="font-semibold">Backend</dt>
            <dd>
              <p role="status">{backendStatus}</p>
              {backend?.apiVersion && <p>API v{backend.apiVersion}</p>}
              <p>Versi: {backend?.appVersion ?? "belum dilaporkan server"}</p>
              <p className="break-all">
                Commit:{" "}
                <code>{backend?.commit ?? "belum dilaporkan server"}</code>
              </p>
              {backend?.buildId && (
                <p className="break-all">Build: {backend.buildId}</p>
              )}
              <button
                type="button"
                className="mt-1 min-h-11 rounded-md border border-control px-3 font-semibold"
                onClick={() => void checkBackend()}
              >
                Periksa ulang backend
              </button>
            </dd>
          </dl>
          <p>
            Commit frontend tidak membuktikan versi Edge Function. Metadata
            backend yang belum diterbitkan tidak ditebak dari frontend.
          </p>
          <details>
            <summary className="min-h-11 cursor-pointer content-center py-2 font-semibold">
              Riwayat commit sumber ({buildInfo.history.length} terbaru)
            </summary>
            <ul className="space-y-3">
              {buildInfo.history.map((entry) => (
                <li key={entry.commit} className="break-words">
                  <code>{entry.commit.slice(0, 7)}</code> · {entry.subject}
                  <span className="block text-xs">{entry.date}</span>
                </li>
              ))}
            </ul>
            <a
              href="https://github.com/saipulbahri-it/ruangujian/commits"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
            >
              Lihat seluruh riwayat di GitHub (tab baru)
            </a>
          </details>
        </div>
      </details>
    </footer>
  );
}
