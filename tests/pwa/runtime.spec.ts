import { expect, test, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const preview = resolve(".local/auth-pwa-verification/preview/out");
const safeKey = "ruang-ujian:pwa:exam-safety:v1";
async function prepared(page: Page) {
  await page.goto("/offline");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
}

test("manifest, icons, generated hashed assets and hosting headers", async ({ page, request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = await response.json();
  expect(manifest).toMatchObject({ id: "/", start_url: "/", scope: "/", display: "standalone", lang: "id" });
  for (const icon of manifest.icons) {
    const bytes = await (await request.get(icon.src)).body();
    expect(bytes.subarray(1, 4).toString()).toBe("PNG");
    const size = Number(icon.sizes.split("x")[0]);
    expect(bytes.readUInt32BE(16)).toBe(size);
    expect(bytes.readUInt32BE(20)).toBe(size);
  }
  const sw = await request.get("/sw.js");
  expect(sw.headers()["content-type"]).toContain("javascript");
  expect(sw.headers()["cache-control"]).toContain("no-store");
  await prepared(page);
  const keys = await page.evaluate(async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith("ruang-ujian:pwa:"));
    return Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map((key) => key.url)));
  });
  expect(keys.flat().some((key) => /_next\/static\/.*\.js$/.test(key))).toBe(true);
  expect(keys.flat().some((key) => /\.(?:woff2?|ttf)$/.test(key))).toBe(true);
  expect(keys.flat().some((key) => /\/api\/|_rsc=|\.txt$|\.map$/.test(key))).toBe(false);
});

test("installation action disappears after appinstalled (synthetic browser event)", async ({ page }) => {
  await prepared(page);
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt");
    Object.assign(event, {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "accepted" }),
    });
    window.dispatchEvent(event);
  });
  await expect(page.getByRole("button", { name: "Pasang aplikasi" })).toBeVisible();
  const target = await page.getByRole("button", { name: "Pasang aplikasi" }).boundingBox();
  expect(target?.height).toBeGreaterThanOrEqual(44);
  expect(target?.width).toBeGreaterThanOrEqual(44);
  await page.getByRole("button", { name: "Pasang aplikasi" }).click();
  await expect(page.getByRole("button", { name: "Pasang aplikasi" })).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  await expect(page.getByRole("button", { name: "Pasang aplikasi" })).toHaveCount(0);
});

test("iOS capability instructions are hidden in installed mode (emulation, not physical iOS)", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${process.env.PWA_TEST_PORT ?? 3180}`,
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    serviceWorkers: "allow",
  });
  try {
    const page = await context.newPage();
    await page.goto("/offline");
    await expect(page.getByText("Pasang di iPhone/iPad:", { exact: false })).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
    await expect(page.getByText("Pasang di iPhone/iPad:", { exact: false })).toHaveCount(0);
  } finally { await context.close(); }
});

test("offline known documents, unknown route fallback and RSC network-only", async ({ page, context }) => {
  await prepared(page);
  await context.setOffline(true);
  await page.goto("/ujian", { waitUntil: "domcontentloaded" });
  expect(new URL(page.url()).pathname).toBe("/ujian");
  const rscFails = await page.evaluate(async () => {
    try {
      await fetch("/ujian?_rsc=synthetic", { headers: { RSC: "1" } });
      return false;
    } catch { return true; }
  });
  expect(rscFails).toBe(true);
  const response = await page.goto("/route-tidak-dikenal", { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(503);
  await expect(page.getByRole("heading", { name: "Halaman belum tersedia offline" })).toBeVisible();
  // This uses a real document navigation instead of a cached RSC payload.
  await page.getByRole("link", { name: "Halaman awal" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("API/media/mutations stay out of cache and are never replayed", async ({ page, context }) => {
  await prepared(page);
  await context.route("**/api/pwa-synthetic**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"synthetic":true}' });
  });
  await page.evaluate(async () => {
    await fetch("/api/pwa-synthetic");
    await fetch("/api/pwa-synthetic/media.png");
    await fetch("/api/pwa-synthetic", { method: "POST", body: "synthetic" });
  });
  await context.setOffline(true);
  expect(await page.evaluate(async () => {
    try { await fetch("/api/mutation-offline", { method: "POST", body: "synthetic" }); return false; }
    catch { return true; }
  })).toBe(true);
  const cached = await page.evaluate(async () => {
    const all = await Promise.all((await caches.keys()).map(async (key) => (await (await caches.open(key)).keys()).map((request) => request.url)));
    return all.flat().filter((url) => url.includes("/api/"));
  });
  expect(cached).toEqual([]);
});

test("two builds wait for all tabs, reject active/draft/unknown tabs, retain old and foreign caches", async ({ page, context }) => {
  await prepared(page);
  const second = await context.newPage();
  await prepared(second);
  const unknown = await context.newPage();
  // A controlled static non-app page has no safety responder.
  await unknown.goto("/pwa-build.json");
  await page.evaluate(async () => {
    await (await caches.open("foreign-test-cache")).put("/foreign", new Response("synthetic"));
  });
  const original = await readFile(resolve(preview, "sw.js"), "utf8");
  const config = JSON.parse(await readFile(resolve(preview, "pwa-build.json"), "utf8"));
  const nextVersion = `${config.version}-synthetic-B`;
  const replacement = original.replace(`"version":"${config.version}"`, `"version":"${nextVersion}"`);
  expect(replacement).not.toBe(original);
  await writeFile(resolve(preview, "sw.js"), replacement);
  try {
    await page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration())?.update(); });
    const button = page.locator("[data-pwa-root] button").filter({
      hasText: "Terapkan saat semua tab aman",
    });
    await expect(button).toBeVisible();
    let navigations = 0;
    page.on("framenavigated", () => navigations++);
    await button.click();
    const lockStatus = page.locator("[data-pwa-lock-status]");
    await expect(lockStatus).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator("main")).toHaveAttribute("inert", "");
    // The containing subtree is inert, not every descendant's own attribute.
    await expect.poll(() =>
      button.evaluate((node) => Boolean(node.closest("[inert]"))),
    ).toBe(true);
    await expect(page.locator('aside[aria-label="Aplikasi dan pembaruan"] [role="status"]')).toContainText(/ditunda/);
    await expect(lockStatus).toHaveCount(0);
    await expect(page.locator("main")).not.toHaveAttribute("inert", "");
    await unknown.close();

    // A synthetic draft marker on the second tab must block the next attempt.
    await second.evaluate((key) => {
      sessionStorage.setItem(key, JSON.stringify({ activeExam: true, unsentDrafts: true, revision: "synthetic" }));
    }, safeKey);
    await second.reload();
    await button.click();
    await expect(page.locator('aside[aria-label="Aplikasi dan pembaruan"] [role="status"]')).toContainText(/ditunda/);
    await expect.poll(() => second.evaluate((key) => sessionStorage.getItem(key), safeKey)).toContain("synthetic");
    await second.close();
    await button.click();
    await expect(page.locator('aside[aria-label="Aplikasi dan pembaruan"] [role="status"]')).toContainText("Versi baru aktif");
    expect(navigations).toBe(0);
    const cachesAfter = await page.evaluate(() => caches.keys());
    expect(cachesAfter).toContain("foreign-test-cache");
    expect(cachesAfter).toContain(`ruang-ujian:pwa:${config.version}`);
    expect(cachesAfter).toContain(`ruang-ujian:pwa:${nextVersion}`);
  } finally {
    await writeFile(resolve(preview, "sw.js"), original);
  }
});
