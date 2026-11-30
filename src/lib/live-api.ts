"use client";
// A session boundary cancels all old teacher work, including mutations whose
// response arrives after a logout/login. No credentials or profile live here.
let teacherGeneration = 0;
let teacherAbort = new AbortController();
let teacherUnauthorized: (() => void) | undefined;
export function resetTeacherRequests() {
  teacherGeneration++;
  teacherAbort.abort();
  teacherAbort = new AbortController();
}
export function onTeacherUnauthorized(handler: () => void) {
  teacherUnauthorized = handler;
  return () => {
    if (teacherUnauthorized === handler) teacherUnauthorized = undefined;
  };
}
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
  const protectedTeacher =
    path.startsWith("/teacher/") &&
    !["/teacher/login", "/teacher/logout", "/teacher/me"].includes(
      path.split("?")[0],
    );
  const generation = teacherGeneration;
  const sessionSignal = protectedTeacher ? teacherAbort.signal : undefined;
  const requestSignal = AbortSignal.any(
    [signal, sessionSignal, AbortSignal.timeout(25000)].filter(
      (s): s is AbortSignal => !!s,
    ),
  );
  const assertCurrent = () => {
    if (
      signal?.aborted ||
      (protectedTeacher && generation !== teacherGeneration)
    )
      throw new DOMException("Permintaan sesi lama dibatalkan.", "AbortError");
  };
  const response = await fetch(`/api${path}`, {
    method: method ?? (data === undefined ? "GET" : "POST"),
    credentials: "same-origin",
    cache: "no-store",
    signal: requestSignal,
    headers: data === undefined ? {} : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  }).catch(() => {
    assertCurrent();
    throw new LiveApiError(
      503,
      "NETWORK_ERROR",
      "Koneksi ke server terputus atau melewati batas waktu. Jawaban lokal tetap dipertahankan; periksa koneksi lalu coba lagi.",
    );
  });
  assertCurrent();
  // Even an empty/HTML 401 is authoritative. 403 is a resource error only.
  if (protectedTeacher && response.status === 401) teacherUnauthorized?.();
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
  assertCurrent();
  if (!response.ok)
    throw new LiveApiError(
      response.status,
      result?.error?.code ?? "SERVER_ERROR",
      result?.error?.message ?? "Permintaan belum berhasil.",
      result?.error?.detail,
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
