import { test } from "node:test";
import assert from "node:assert/strict";
import {
  liveApi, LiveApiError, onTeacherUnauthorized, resetTeacherRequests,
} from "../../src/lib/live-api.ts";

test("login retains same-origin credentials and current PIN payload", async (t) => {
  const payload = { sessionCode: "SAFARI", participantCode: "01", pin: "012345" };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "/api/exam/join");
    assert.equal(init.credentials, "same-origin");
    assert.equal(init.cache, "no-store");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(String(init.body)), payload);
    assert.ok(init.signal instanceof AbortSignal);
    return Response.json({ ok: true });
  });
  assert.deepEqual(await liveApi("/exam/join", payload), { ok: true });
});

test("teacher session changes still cancel protected work", async (t) => {
  t.mock.method(globalThis, "fetch", (_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
    }));
  const pending = liveApi("/teacher/exams");
  resetTeacherRequests();
  await assert.rejects(pending, { name: "AbortError" });
});

test("slow login still fails with NETWORK_ERROR at the deadline", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  t.mock.method(globalThis, "fetch", (_url: string, init: RequestInit) =>
    new Promise((_resolve, reject) => {
      init.signal!.addEventListener("abort", () => reject(init.signal!.reason), { once: true });
    }));
  const pending = liveApi("/exam/join", {});
  t.mock.timers.tick(25000);
  await assert.rejects(pending, (e: unknown) =>
    e instanceof LiveApiError && e.code === "NETWORK_ERROR");
});

test("caller cancellation and teacher 401 handling are preserved", async (t) => {
  const caller = new AbortController();
  t.mock.method(globalThis, "fetch", async () => {
    caller.abort();
    return Response.json({ ok: true });
  });
  await assert.rejects(liveApi("/student/me", undefined, caller.signal), { name: "AbortError" });
  let unauthorized = 0;
  const dispose = onTeacherUnauthorized(() => { unauthorized++; });
  try {
    t.mock.method(globalThis, "fetch", async () =>
      Response.json({ error: { code: "UNAUTHENTICATED" } }, { status: 401 }));
    await assert.rejects(liveApi("/teacher/exams"), (e: unknown) =>
      e instanceof LiveApiError && e.status === 401);
    assert.equal(unauthorized, 1);
  } finally { dispose(); }
});
