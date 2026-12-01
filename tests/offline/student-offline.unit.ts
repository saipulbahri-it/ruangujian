// Isolated synthetic browser units: ephemeral HTTP server + disposable IDB only.
// No Next process, API server, account, PostgreSQL, production URL, or shared port.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import ts from "typescript";
import { chromium, type Browser } from "@playwright/test";
import type * as Offline from "../../src/lib/student-offline";

type Module = typeof Offline;
let server: Server;
let browser: Browser;
let origin: string;
const requests: string[] = [];
before(async () => {
  const source = await readFile(new URL("../../src/lib/student-offline.ts", import.meta.url), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const abortSource = await readFile(new URL("../../src/lib/request-abort.ts", import.meta.url), "utf8");
  const abortCompiled = ts.transpileModule(abortSource, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  server = createServer((request, response) => {
    requests.push(request.url ?? "");
    if (request.url === "/module.js") {
      response.writeHead(200, { "Content-Type": "application/javascript" }).end(compiled);
    } else if (request.url === "/request-abort") {
      response.writeHead(200, { "Content-Type": "application/javascript" }).end(abortCompiled);
    } else if (/^\/api\/media\/synthetic-(one|two)$/.test(request.url ?? "")) {
      response.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" })
        .end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64"));
    } else if (request.url?.startsWith("/api/")) {
      response.writeHead(403).end("Synthetic test forbids all other API requests");
    } else response.writeHead(200, { "Content-Type": "text/html" }).end("<!doctype html><title>Synthetic offline unit</title>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string" && address.address === "127.0.0.1");
  origin = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({ channel: "chrome" });
});
after(async () => {
  await browser?.close();
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
  assert.equal(requests.some((path) => path.startsWith("/api/") && !path.startsWith("/api/media/synthetic-")), false);
});
async function isolated<T>(run: (path: string) => Promise<T>) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(origin);
    return await page.evaluate(run, "/module.js");
  } finally { await context.close(); }
}

test("PBKDF2/AES-GCM round trip, nonextractable key, allowlist, opaque IDB metadata", async () => {
  const result = await isolated(async (path) => {
    const m = await import(path) as Module;
    const attempt = {
      id: "synthetic-attempt", title: "Synthetic exam", classroom: "QA",
      name: "Synthetic student", code: "QA-000", sessionId: "synthetic-session",
      sessionStatus: "open", endsAt: Date.now() + 600_000, serverNow: Date.now(),
      questions: [{
        id: "q-one", number: 1, type: "Uraian" as const, prompt: "Synthetic only",
        options: [], maxScore: 1, media: [], rubric: "DO-NOT-STORE-RUBRIC",
      }],
      answers: { "not-a-question": "DO-NOT-STORE-ANSWER" }, flagged: [], revision: 0, receipt: null, result: null,
      token: "DO-NOT-STORE-TOKEN", answerKey: { "q-one": "DO-NOT-STORE-KEY" },
    };
    const draft = { answers: { "q-one": "synthetic private draft" }, flagged: ["q-one"], revision: 0, submissionKey: "stable-idempotency-key" };
    const snapshot = m.participantSnapshot("synthetic-participant", attempt, draft);
    const { code, vault } = await m.createStudentVault();
    await m.writeStudentSnapshot(vault, snapshot);
    const unlocked = await m.unlockStudentSnapshot(code);
    const encoded = JSON.stringify(unlocked.snapshot);
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("ruang-ujian-student-private-v1", 2);
      r.onsuccess = () => resolve(r.result);
    });
    const metadata = await new Promise<{ keys: IDBValidKey[]; values: unknown[] }>((resolve) => {
      const tx = db.transaction("encrypted-attempts", "readonly");
      const store = tx.objectStore("encrypted-attempts");
      const keys = store.getAllKeys(), values = store.getAll();
      tx.oncomplete = () => resolve({ keys: keys.result, values: values.result });
    });
    db.close();
    let exportDenied = false;
    try { await crypto.subtle.exportKey("raw", vault.key); } catch { exportDenied = true; }
    return {
      draft: unlocked.snapshot.draft, encoded, metadata: JSON.stringify(metadata),
      keys: metadata.keys, locator: vault.locator, exportDenied,
      extractable: vault.key.extractable, mediaComplete: m.hasAllStudentMedia(snapshot),
      matches: m.studentSnapshotMatches(snapshot, "synthetic-participant", "synthetic-attempt"),
      mismatch: m.studentSnapshotMatches(snapshot, "other-participant", "synthetic-attempt"),
    };
  });
  assert.equal(result.exportDenied, true);
  assert.equal(result.extractable, false);
  assert.equal(result.matches, true);
  assert.equal(result.mismatch, false);
  assert.equal(result.mediaComplete, true);
  assert.equal(result.draft.submissionKey, "stable-idempotency-key");
  assert.deepEqual(result.keys, [result.locator]);
  assert.doesNotMatch(result.encoded, /DO-NOT-STORE/);
  assert.doesNotMatch(result.metadata, /synthetic-participant|synthetic private draft|Synthetic student|stable-idempotency-key|CryptoKey/);
});

test("wrong code leaves encrypted draft intact; logout epoch prevents stale-tab resurrection", async () => {
  const result = await isolated(async (path) => {
    const m = await import(path) as Module;
    const attempt = {
      id: "attempt", title: "QA", classroom: "QA", name: "QA", code: "QA",
      sessionId: "session", sessionStatus: "open", endsAt: 200, serverNow: 100,
      questions: [], answers: {}, flagged: [], revision: 7, receipt: null, result: null,
    };
    const snapshot = m.participantSnapshot("participant", attempt, {
      answers: {}, flagged: [], revision: 7, submissionKey: "retry-key",
    });
    const created = await m.createStudentVault();
    await m.writeStudentSnapshot(created.vault, snapshot);
    let wrongRejected = false;
    const [id, secret] = created.code.split(".");
    try {
      await m.unlockStudentSnapshot(`${id}.${secret[0] === "A" ? "B" : "A"}${secret.slice(1)}`);
    } catch { wrongRejected = true; }
    const countAfterWrong = await m.countStudentSnapshots();
    const restored = await m.unlockStudentSnapshot(created.code);
    await m.discardAllStudentSnapshots();
    let staleRejected = false;
    try { await m.writeStudentSnapshot(created.vault, snapshot); } catch { staleRejected = true; }
    return {
      wrongRejected, countAfterWrong, revision: restored.snapshot.draft.revision,
      staleRejected, countAfterDiscard: await m.countStudentSnapshots(),
    };
  });
  assert.deepEqual(result, {
    wrongRejected: true, countAfterWrong: 1, revision: 7, staleRejected: true, countAfterDiscard: 0,
  });
});

test("media copied only from exact participant URLs; readiness requires complete media", async () => {
  const result = await isolated(async (path) => {
    Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true });
    Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
    const m = await import(path) as Module;
    const calls: { url: string; credentials?: string; cache?: string; redirect?: string }[] = [];
    const original = window.fetch;
    window.fetch = (input, init) => {
      calls.push({ url: String(input), credentials: init?.credentials, cache: init?.cache, redirect: init?.redirect });
      return original(input, init);
    };
    const attempt = {
      id: "attempt", title: "QA", classroom: "QA", name: "QA", code: "QA",
      sessionId: "session", sessionStatus: "open", endsAt: 200, serverNow: 100,
      questions: [{
        id: "q", number: 1, type: "Uraian" as const, prompt: "QA", options: [], maxScore: 1,
        media: [{ id: "synthetic-one", alt: "one" }, { id: "synthetic-two", alt: "two" }],
      }], answers: {}, flagged: [], revision: 0, receipt: null, result: null,
    };
    const snapshot = m.participantSnapshot("participant", attempt, {
      answers: {}, flagged: [], revision: 0, submissionKey: "stable",
    });
    const before = m.hasAllStudentMedia(snapshot);
    snapshot.media = await m.copyStudentMedia(attempt);
    const urls = m.studentMediaObjectUrls(snapshot);
    const objectMedia = await Promise.all(Object.values(urls).map(async (url) => (await original(url)).type));
    Object.values(urls).forEach((url) => URL.revokeObjectURL(url));
    let invalidRejected = false;
    try { m.studentMediaUrl("../teacher/key"); } catch { invalidRejected = true; }
    return { before, after: m.hasAllStudentMedia(snapshot), calls, objectMedia, invalidRejected };
  });
  assert.equal(result.before, false);
  assert.equal(result.after, true);
  assert.equal(result.invalidRejected, true);
  assert.deepEqual(result.objectMedia, ["basic", "basic"]);
  assert.deepEqual(result.calls, ["one", "two"].map((name) => ({
    url: `/api/media/synthetic-${name}`, credentials: "same-origin", cache: "no-store", redirect: "error",
  })));
});

test("worker confirmation must include ready AND buildId; no worker cannot claim readiness", async () => {
  const result = await isolated(async (path) => {
    const m = await import(path) as Module;
    const missing = await m.studentShellReady();
    const meta = document.createElement("meta");
    meta.name = "ruang-ujian-build";
    meta.content = "synthetic-build";
    document.head.append(meta);
    let reply: unknown = { ready: true };
    const calls: unknown[] = [];
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      controller: { postMessage(message: unknown, ports: MessagePort[]) {
        calls.push(message);
        ports[0].postMessage(reply);
      } },
    } });
    const noBuild = await m.studentShellReady();
    reply = { ready: true, buildId: "synthetic-build" };
    const confirmed = await m.studentShellReady();
    reply = { ready: true, buildId: "old-build" };
    const staleBuild = await m.studentShellReady();
    reply = { ready: true, buildId: "synthetic-build" };
    Object.defineProperty(navigator, "serviceWorker", { configurable: true, value: {
      controller: null,
      ready: Promise.resolve({ active: { postMessage(message: unknown, ports: MessagePort[]) {
        calls.push(message);
        ports[0].postMessage(reply);
      } } }),
    } });
    const firstInstall = await m.studentShellReady();
    return { missing, noBuild, confirmed, staleBuild, firstInstall, calls };
  });
  assert.equal(result.missing, false);
  assert.equal(result.noBuild, false);
  assert.equal(result.confirmed, true);
  assert.equal(result.staleBuild, false);
  assert.equal(result.firstInstall, true);
  assert.deepEqual(result.calls, [
    { type: "RU_PWA_CACHE_READY", path: "/" },
    { type: "RU_PWA_CACHE_READY", path: "/" },
    { type: "RU_PWA_CACHE_READY", path: "/" },
    { type: "RU_PWA_CACHE_READY", path: "/" },
  ]);
});

test("aborted durable write preserves prior snapshot and legacy draft; tamper is rejected without deletion", async () => {
  const result = await isolated(async (path) => {
    const m = await import(path) as Module;
    const attempt = {
      id: "attempt", title: "QA", classroom: "QA", name: "QA", code: "QA",
      sessionId: "session", sessionStatus: "open", endsAt: 200, serverNow: 100,
      questions: [{
        id: "q", number: 1, type: "Uraian" as const, prompt: "QA",
        options: [], maxScore: 1, media: [],
      }], answers: {}, flagged: [], revision: 0, receipt: null, result: null,
    };
    const snapshot = m.participantSnapshot("participant", attempt, {
      answers: { q: "original" }, flagged: [], revision: 0, submissionKey: "stable-key",
    });
    const { code, vault } = await m.createStudentVault();
    await m.writeStudentSnapshot(vault, snapshot);
    localStorage.setItem("ruang-ujian:live:attempt", JSON.stringify(snapshot.draft));
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore["put"]>) {
      const request = original.apply(this, args);
      if (this.name === "encrypted-attempts") this.transaction.abort();
      return request;
    };
    let writeRejected = false;
    try {
      await m.writeStudentSnapshot(vault, {
        ...snapshot, draft: { ...snapshot.draft, answers: { q: "new unsent draft" } },
      });
    } catch { writeRejected = true; }
    IDBObjectStore.prototype.put = original;
    const previous = await m.unlockStudentSnapshot(code);
    const legacy = JSON.parse(localStorage.getItem("ruang-ujian:live:attempt")!);
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = indexedDB.open("ruang-ujian-student-private-v1", 2);
      r.onsuccess = () => resolve(r.result);
    });
    await new Promise<void>((resolve) => {
      const tx = db.transaction("encrypted-attempts", "readwrite");
      const store = tx.objectStore("encrypted-attempts");
      const r = store.get(vault.locator);
      r.onsuccess = () => {
        const envelope = r.result;
        const bytes = new Uint8Array(envelope.ciphertext);
        bytes[0] ^= 1;
        envelope.ciphertext = bytes.buffer;
        store.put(envelope, vault.locator);
      };
      tx.oncomplete = () => resolve();
    });
    db.close();
    let tamperRejected = false;
    try { await m.unlockStudentSnapshot(code); } catch { tamperRejected = true; }
    return {
      writeRejected, previousAnswer: previous.snapshot.draft.answers.q,
      legacyAnswer: legacy.answers.q, tamperRejected, count: await m.countStudentSnapshots(),
    };
  });
  assert.deepEqual(result, {
    writeRejected: true, previousAnswer: "original", legacyAnswer: "original",
    tamperRejected: true, count: 1,
  });
});
