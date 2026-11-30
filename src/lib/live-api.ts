"use client";
export class LiveApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}
export async function liveApi<T>(
  path: string,
  data?: unknown,
  signal?: AbortSignal,
  method?: "GET" | "POST" | "DELETE",
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method: method ?? (data === undefined ? "GET" : "POST"),
    credentials: "same-origin",
    cache: "no-store",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(25000)])
      : AbortSignal.timeout(25000),
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => {
    throw new LiveApiError(
      503,
      "NETWORK_ERROR",
      "Koneksi ke server terputus atau melewati batas waktu. Jawaban lokal tetap dipertahankan; periksa koneksi lalu coba lagi.",
    );
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new LiveApiError(
      response.status,
      "INVALID_RESPONSE",
      "Server belum mengirim data yang dapat dibaca. Coba lagi.",
    );
  }
  if (!response.ok)
    throw new LiveApiError(
      response.status,
      result.error?.code ?? "SERVER_ERROR",
      result.error?.message ?? "Permintaan belum berhasil.",
      result.error?.detail,
    );
  return result as T;
}
export function downloadFile(
  filename: string,
  content: string,
  type = "text/plain;charset=utf-8",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
