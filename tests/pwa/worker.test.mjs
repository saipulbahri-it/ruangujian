import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = await readFile(new URL("../../public/sw.js", import.meta.url), "utf8");
function worker(version = "synthetic-B") {
  const handlers = {};
  const config = { version, buildInfo: {}, documents: { "/": "/index.html", "/ujian": "/ujian.html", "/offline": "/offline.html" }, assets: ["/_next/static/chunks/b.js"] };
  const cacheStore = new Map();
  let skips = 0;
  let windows = [];
  const self = {
    location: { origin: "https://pwa.test" },
    registration: { scope: "https://pwa.test/" },
    addEventListener: (type, handler) => { handlers[type] = handler; },
    clients: { matchAll: async () => windows },
    skipWaiting: async () => { skips++; },
  };
  const context = {
    self, URL, Request, Response, AbortController, MessageChannel, crypto: webcrypto,
    // Short deterministic timeouts for unresponsive-tab unit tests.
    setTimeout: (callback) => setTimeout(callback, 20), clearTimeout,
    fetch: async () => { throw new Error("synthetic offline"); },
    caches: {
      keys: async () => [...cacheStore.keys()],
      delete: async (name) => cacheStore.delete(name),
      open: async (name) => {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        const cache = cacheStore.get(name);
        return {
          match: async (url) => cache.get(url)?.clone(),
          put: async (url, response) => cache.set(url, response.clone()),
        };
      },
    },
  };
  vm.runInNewContext(source.replace("const PWA = null; // PWA_BUILD_CONFIG", `const PWA = ${JSON.stringify(config)};`), context);
  function tab(id, safe = true, responsive = true, version = "synthetic-A") {
    return {
      id, url: "https://pwa.test/ujian",
      postMessage(message, ports) {
        if (responsive && ports?.[0]) {
          ports[0].postMessage({ transaction: message.transaction, safe, documentVersion: version });
          ports[0].close();
        }
      },
    };
  }
  async function message(type, source = windows[0]) {
    let done;
    let result;
    handlers.message({
      data: { type, revision: "synthetic" },
      source,
      ports: [{ postMessage: (value) => { result = value; } }],
      waitUntil: (promise) => { done = promise; },
    });
    await done;
    return result;
  }
  function fetchEvent(url, options = {}) {
    let response;
    handlers.fetch({
      request: {
        url: "https://pwa.test" + url, method: options.method || "GET",
        mode: options.navigate ? "navigate" : "cors",
        headers: new Headers(options.headers),
      },
      respondWith: (promise) => { response = promise; },
    });
    return response;
  }
  return { handlers, context, tab, message, fetchEvent, cacheStore, setWindows: (value) => { windows = value; }, skips: () => skips };
}

test("private API, media, mutation and RSC requests are not intercepted", () => {
  const sw = worker();
  for (const url of ["/api/student/me", "/api/media/a.png", "/media/a.png", "/exports/grades.csv", "/ujian?_rsc=synthetic", "/ujian.txt"]) {
    assert.equal(sw.fetchEvent(url), undefined, url);
  }
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) assert.equal(sw.fetchEvent("/ujian", { method }), undefined);
  assert.equal(sw.fetchEvent("/ujian", { headers: { RSC: "1" } }), undefined);
  assert.equal(sw.fetchEvent("/ujian", { headers: { "Next-Router-State-Tree": "synthetic" } }), undefined);
});

test("offline fallback is the correct known document or generic offline with 503", async () => {
  const sw = worker();
  sw.cacheStore.set("ruang-ujian:pwa:synthetic-B", new Map([
    ["/ujian.html", new Response("synthetic student")],
    ["/offline.html", new Response("synthetic generic offline")],
  ]));
  const known = await sw.fetchEvent("/ujian", { navigate: true });
  assert.equal(await known.text(), "synthetic student");
  const unknown = await sw.fetchEvent("/unknown", { navigate: true });
  assert.equal(unknown.status, 503);
  assert.equal(await unknown.text(), "synthetic generic offline");
});

test("update waits, rejects unsafe and unknown tabs, and activates only on unanimous two-phase approval", async () => {
  const sw = worker();
  assert.equal(sw.skips(), 0);
  const requester = sw.tab("teacher");
  sw.setWindows([requester, sw.tab("exam", false)]);
  assert.equal((await sw.message("RU_PWA_UPDATE")).ok, false);
  assert.equal(sw.skips(), 0);
  sw.setWindows([requester, sw.tab("unresponsive", true, false)]);
  assert.equal((await sw.message("RU_PWA_UPDATE")).ok, false);
  assert.equal(sw.skips(), 0);
  sw.setWindows([requester, sw.tab("safe")]);
  assert.equal((await sw.message("RU_PWA_UPDATE")).ok, true);
  assert.equal(sw.skips(), 1);
});

test("a newly opened tab or an unknown requesting client cancels activation", async () => {
  const sw = worker();
  const requester = sw.tab("requester");
  const newcomer = sw.tab("newcomer");
  const original = requester.postMessage;
  requester.postMessage = (message, ports) => {
    if (message.type === "RU_PWA_PREPARE") sw.setWindows([requester, newcomer]);
    original(message, ports);
  };
  sw.setWindows([requester]);
  assert.equal((await sw.message("RU_PWA_UPDATE")).ok, false);
  assert.equal(sw.skips(), 0);
  assert.equal((await sw.message("RU_PWA_UPDATE", sw.tab("not-in-client-list"))).ok, false);
  assert.equal(sw.skips(), 0);
});

test("old builds, unsafe tabs and unresponsive tabs retain old caches; cleanup only own namespace", async () => {
  const sw = worker();
  for (const name of ["foreign-cache", "ruang-ujian:pwa:synthetic-A", "ruang-ujian:pwa:synthetic-B"]) sw.cacheStore.set(name, new Map());
  sw.setWindows([sw.tab("old", true, true, "synthetic-A")]);
  await sw.message("RU_PWA_SAFETY");
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-A"));
  sw.setWindows([sw.tab("unsafe", false, true, "synthetic-B")]);
  await sw.message("RU_PWA_SAFETY");
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-A"));
  sw.setWindows([sw.tab("unresponsive", true, false, "synthetic-B")]);
  await sw.message("RU_PWA_SAFETY");
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-A"));
  sw.setWindows([sw.tab("safe", true, true, "synthetic-B")]);
  await sw.message("RU_PWA_SAFETY");
  assert(!sw.cacheStore.has("ruang-ujian:pwa:synthetic-A"));
  assert(sw.cacheStore.has("foreign-cache"));
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-B"));
});

test("cleanup by active A cannot delete newer B, including while B installs or waits", async () => {
  const sw = worker("synthetic-A");
  for (const name of ["ruang-ujian:pwa:older", "ruang-ujian:pwa:synthetic-A", "ruang-ujian:pwa:synthetic-B"]) {
    sw.cacheStore.set(name, new Map());
  }
  sw.setWindows([sw.tab("current", true, true, "synthetic-A")]);
  sw.context.self.registration.waiting = { state: "installed" };
  await sw.message("RU_PWA_SAFETY");
  assert(sw.cacheStore.has("ruang-ujian:pwa:older"));
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-B"));
  sw.context.self.registration.waiting = null;
  sw.context.self.registration.installing = { state: "installing" };
  await sw.message("RU_PWA_SAFETY");
  assert(sw.cacheStore.has("ruang-ujian:pwa:older"));
  sw.context.self.registration.installing = null;
  await sw.message("RU_PWA_SAFETY");
  assert(!sw.cacheStore.has("ruang-ujian:pwa:older"));
  assert(sw.cacheStore.has("ruang-ujian:pwa:synthetic-B"));
});

test("cache readiness acknowledges the build only after every shell/asset is present", async () => {
  const sw = worker();
  sw.setWindows([sw.tab("student")]);
  const cache = new Map([["/ujian.html", new Response("synthetic student")]]);
  sw.cacheStore.set("ruang-ujian:pwa:synthetic-B", cache);
  let response = await sw.message("RU_PWA_CACHE_READY");
  assert.equal(response.ready, false);
  for (const key of ["/index.html", "/offline.html", "/_next/static/chunks/b.js"]) {
    cache.set(key, new Response("synthetic shell or asset"));
  }
  response = await sw.message("RU_PWA_CACHE_READY");
  assert.equal(response.ready, true);
  assert.equal(response.buildId, "synthetic-B");
});
