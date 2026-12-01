import type { LiveAttempt } from "./live-types";
import { requestAbort } from "./request-abort";

export type StudentDraft = {
  answers: Record<string, string>;
  flagged: string[];
  revision: number;
  submissionKey: string;
};
export type StudentSnapshot = {
  version: 1;
  participantId: string;
  attempt: LiveAttempt;
  draft: StudentDraft;
  savedAt: number;
  serverAnchor: number;
  media: Record<string, { mime: string; base64: string }>;
};
type Envelope = {
  version: 1;
  epoch: string;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  ciphertext: ArrayBuffer;
};
export type StudentVault = {
  locator: string;
  epoch: string;
  key: CryptoKey;
  salt: Uint8Array<ArrayBuffer>;
};
const DATABASE = "ruang-ujian-student-private-v1";
const STORE = "encrypted-attempts";
const CONTROL = "nonidentifying-control";
const ITERATIONS = 310_000;
const encode = (bytes: Uint8Array) => {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text);
};
const decode = (text: string) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

// Neither an identity nor an encryption key is used as a plaintext IDB index.
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
      if (!request.result.objectStoreNames.contains(CONTROL)) request.result.createObjectStore(CONTROL);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Penyimpanan sedang digunakan tab lain."));
  });
}
async function record<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error ?? new Error("Penyimpanan perangkat gagal."));
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
async function derive(secret: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), "PBKDF2", false, ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}
async function currentEpoch() {
  const db = await database();
  try {
    return await new Promise<string>((resolve, reject) => {
      const transaction = db.transaction(CONTROL, "readwrite");
      const store = transaction.objectStore(CONTROL);
      const request = store.get("epoch");
      let epoch: string;
      request.onsuccess = () => {
        epoch = request.result ?? crypto.randomUUID();
        if (!request.result) store.put(epoch, "epoch");
      };
      transaction.oncomplete = () => resolve(epoch);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}
export async function createStudentVault() {
  const locator = crypto.randomUUID();
  const secret = encode(crypto.getRandomValues(new Uint8Array(24)))
    .replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return {
    code: `${locator}.${secret}`,
    vault: { locator, salt, epoch: await currentEpoch(), key: await derive(secret, salt) } satisfies StudentVault,
  };
}
export const countStudentSnapshots = () => record("readonly", (store) => store.count());
export const deleteStudentSnapshot = (vault: StudentVault) =>
  record("readwrite", (store) => store.delete(vault.locator));
// Only used after an explicit "discard all" decision on a shared device.
export async function discardAllStudentSnapshots() {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE, CONTROL], "readwrite");
      transaction.objectStore(STORE).clear();
      transaction.objectStore(CONTROL).put(crypto.randomUUID(), "epoch");
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export function validateStudentDraft(value: unknown, attempt: LiveAttempt): StudentDraft {
  const draft = value as StudentDraft;
  const ids = new Set(attempt.questions.map((q) => q.id));
  if (!draft || !draft.answers || typeof draft.answers !== "object" ||
    Array.isArray(draft.answers) || !Array.isArray(draft.flagged) ||
    !Number.isInteger(draft.revision) || draft.revision < 0 ||
    typeof draft.submissionKey !== "string" || !draft.submissionKey ||
    Object.entries(draft.answers).some(([id, answer]) =>
      !ids.has(id) || typeof answer !== "string" || answer.length > 5000) ||
    draft.flagged.some((id) => typeof id !== "string" || !ids.has(id))) {
    throw new Error("Salinan jawaban tidak valid.");
  }
  return {
    answers: { ...draft.answers }, flagged: [...draft.flagged],
    revision: draft.revision, submissionKey: draft.submissionKey,
  };
}
export function studentSnapshotMatches(
  snapshot: StudentSnapshot, participantId: string, attemptId: string,
) {
  return snapshot.participantId === participantId && snapshot.attempt.id === attemptId;
}

// Allowlist, never object-spread a server payload: teacher keys/rubrics/tokens
// added accidentally to an API response must not reach durable storage.
export function participantSnapshot(
  participantId: string, attempt: LiveAttempt, draft: StudentDraft,
  media: StudentSnapshot["media"] = {},
): StudentSnapshot {
  const ids = new Set(attempt.questions.map((q) => q.id));
  const clean: LiveAttempt = {
    id: attempt.id, title: attempt.title, classroom: attempt.classroom,
    name: attempt.name, code: attempt.code, sessionId: attempt.sessionId,
    sessionStatus: attempt.sessionStatus, endsAt: attempt.endsAt,
    serverNow: attempt.serverNow, revision: attempt.revision,
    answers: Object.fromEntries(Object.entries(attempt.answers).filter(
      ([id, answer]) => ids.has(id) && typeof answer === "string" && answer.length <= 5000,
    )),
    flagged: attempt.flagged.filter((id) => ids.has(id)),
    // Cached state never manufactures an offline collection receipt/result.
    receipt: null, result: null,
    questions: attempt.questions.map((q) => ({
      id: q.id, number: q.number, type: q.type, prompt: q.prompt,
      options: [...q.options], maxScore: q.maxScore,
      media: q.media.map((m) => ({ id: m.id, alt: m.alt })),
    })),
  };
  return {
    version: 1, participantId, attempt: clean,
    draft: validateStudentDraft(draft, clean),
    savedAt: Date.now(), serverAnchor: attempt.serverNow, media,
  };
}
export function studentMediaUrl(id: string) {
  if (!/^[A-Za-z0-9-]{1,100}$/.test(id)) throw new Error("ID media tidak valid.");
  return `/api/media/${id}`;
}
export async function copyStudentMedia(attempt: LiveAttempt) {
  const media: StudentSnapshot["media"] = {};
  const ids = new Set(attempt.questions.flatMap((q) => q.media.map((m) => m.id)));
  let total = 0;
  for (const id of ids) {
    // Exact authorized URL only; no generic API/SW cache or replay queue.
    const url = studentMediaUrl(id);
    const request = requestAbort([], 25_000);
    try {
      const response = await fetch(url, {
        credentials: "same-origin", cache: "no-store", redirect: "error",
        signal: request.signal,
      });
      const mime = response.headers.get("Content-Type")?.split(";")[0] ?? "";
      if (!response.ok || !/^image\/(png|jpeg|webp|gif|avif)$/.test(mime))
        throw new Error("Media belum lengkap atau akses media ditolak.");
      const bytes = new Uint8Array(await response.arrayBuffer());
      total += bytes.length;
      if (!bytes.length || total > 30 * 1024 * 1024)
        throw new Error("Media terlalu besar untuk salinan offline (maksimal 30 MB).");
      media[url] = { mime, base64: encode(bytes) };
    } finally {
      request.dispose();
    }
  }
  return media;
}
export function hasAllStudentMedia(snapshot: StudentSnapshot) {
  return snapshot.attempt.questions.every((q) => q.media.every((m) => {
    const media = snapshot.media[studentMediaUrl(m.id)];
    return !!media?.base64 && /^image\/(png|jpeg|webp|gif|avif)$/.test(media.mime);
  }));
}
export async function writeStudentSnapshot(vault: StudentVault, snapshot: StudentSnapshot) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = JSON.stringify(snapshot);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(vault.locator) },
    vault.key, new TextEncoder().encode(plaintext),
  );
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([STORE, CONTROL], "readwrite");
      const epoch = transaction.objectStore(CONTROL).get("epoch");
      epoch.onsuccess = () => {
        // Atomic epoch check prevents an old tab's in-flight encryption from
        // resurrecting private snapshots after another tab discarded/logged out.
        if (epoch.result !== vault.epoch) { transaction.abort(); return; }
        transaction.objectStore(STORE).put(
          { version: 1, epoch: vault.epoch, salt: vault.salt, iv, ciphertext } satisfies Envelope,
          vault.locator,
        );
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () =>
        reject(new Error("Salinan telah dibuang/akun keluar, atau penulisan gagal."));
    });
  } finally { db.close(); }
  // A completed write plus authenticated read-back is required before readiness
  // or deleting a legacy draft. Quota/eviction errors leave the legacy copy intact.
  const saved = await readStudentSnapshot(vault);
  if (JSON.stringify(saved) !== plaintext) throw new Error("Verifikasi penyimpanan gagal.");
}
async function readStudentSnapshot(vault: StudentVault): Promise<StudentSnapshot> {
  const envelope = await record<Envelope | undefined>("readonly", (store) => store.get(vault.locator));
  if (!envelope || envelope.version !== 1) throw new Error("Salinan perangkat tidak ditemukan.");
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: envelope.iv, additionalData: new TextEncoder().encode(vault.locator) },
    vault.key, envelope.ciphertext,
  );
  const snapshot = JSON.parse(new TextDecoder().decode(plaintext)) as StudentSnapshot;
  if (snapshot.version !== 1 || typeof snapshot.participantId !== "string" ||
    !snapshot.attempt?.id || !Array.isArray(snapshot.attempt.questions) ||
    !Number.isFinite(snapshot.attempt.endsAt) || !Number.isFinite(snapshot.serverAnchor) ||
    !Number.isFinite(snapshot.savedAt) || !snapshot.media)
    throw new Error("Versi salinan perangkat tidak didukung.");
  snapshot.draft = validateStudentDraft(snapshot.draft, snapshot.attempt);
  return snapshot;
}
export async function unlockStudentSnapshot(code: string) {
  const [locator, secret, extra] = code.trim().split(".");
  if (!/^[a-f0-9-]{36}$/.test(locator ?? "") ||
    !/^[A-Za-z0-9_-]{32}$/.test(secret ?? "") || extra)
    throw new Error("Kode pemulihan tidak valid.");
  const envelope = await record<Envelope | undefined>("readonly", (store) => store.get(locator));
  if (!envelope || envelope.version !== 1) throw new Error("Salinan perangkat tidak ditemukan.");
  const vault: StudentVault = {
    locator, epoch: envelope.epoch, salt: envelope.salt, key: await derive(secret, envelope.salt),
  };
  try {
    return { vault, snapshot: await readStudentSnapshot(vault) };
  } catch {
    throw new Error("Kode salah atau salinan rusak. Salinan tidak dihapus; tunggu online atau coba lagi.");
  }
}
export function studentMediaObjectUrls(snapshot: StudentSnapshot) {
  return Object.fromEntries(Object.entries(snapshot.media).map(([url, media]) => [
    url, URL.createObjectURL(new Blob([decode(media.base64)], { type: media.mime })),
  ]));
}

// Contract with public/sw.js: only the active, build-generated worker may
// assert that the current student's static document and all precache assets exist.
export async function studentShellReady(): Promise<boolean> {
  const documentBuild = document.querySelector<HTMLMetaElement>(
    'meta[name="ruang-ujian-build"]',
  )?.content;
  if (!documentBuild) return false;
  let controller: ServiceWorker | null;
  try {
    if (!("serviceWorker" in navigator)) return false;
    controller = navigator.serviceWorker.controller;
    if (!controller) {
      controller = await new Promise<ServiceWorker | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), 3000);
        navigator.serviceWorker.ready.then((registration) => {
          clearTimeout(timer);
          resolve(registration.active);
        }).catch(() => { clearTimeout(timer); resolve(null); });
      });
    }
  } catch { return false; }
  if (!controller) return false;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => { channel.port1.close(); resolve(false); }, 3000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data?.ready === true && event.data?.buildId === documentBuild);
    };
    try {
      controller.postMessage(
        { type: "RU_PWA_CACHE_READY", path: location.pathname }, [channel.port2],
      );
    } catch {
      clearTimeout(timer);
      channel.port1.close();
      resolve(false);
    }
  });
}
