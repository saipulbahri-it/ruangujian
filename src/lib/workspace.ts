"use client";

import { useMemo, useSyncExternalStore } from "react";
import { initialWorkspace, workspaceSchema, type Workspace } from "./model";

export const STORAGE_KEY = "ruang-ujian:workspace:v1";
const initial = JSON.stringify(initialWorkspace);
const changed = "ruang-ujian:changed";
const unavailable = "__unavailable__";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changed, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(changed, callback);
  };
}
function read() {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? initial;
  } catch {
    return unavailable;
  }
}
function parse(raw: string) {
  return workspaceSchema.parse(JSON.parse(raw)) as Workspace;
}
export function useWorkspace() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const state = useMemo(() => {
    if (raw === null) return { data: null, error: "", loading: true };
    try {
      return { data: parse(raw), error: "", loading: false };
    } catch {
      return {
        data: null,
        error:
          "Data demo tidak dapat dibaca. Izinkan penyimpanan browser atau pulihkan data contoh. Pemulihan mengganti data demo di perangkat ini.",
        loading: false,
      };
    }
  }, [raw]);
  function update(mutate: (data: Workspace) => Workspace): string | null {
    try {
      const next = workspaceSchema.parse(mutate(parse(read())));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(changed));
      return null;
    } catch {
      return "Perubahan belum tersimpan. Periksa izin/ruang penyimpanan browser, lalu coba lagi.";
    }
  }
  function reset(): string | null {
    try {
      localStorage.setItem(STORAGE_KEY, initial);
      window.dispatchEvent(new Event(changed));
      return null;
    } catch {
      return "Penyimpanan browser tidak tersedia. Aktifkan penyimpanan untuk menggunakan demo.";
    }
  }
  return { ...state, update, reset };
}
