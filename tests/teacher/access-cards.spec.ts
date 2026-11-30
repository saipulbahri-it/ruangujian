import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDocument } from "pdf-lib";

const credentials = Array.from({ length: 7 }, (_, i) => ({
  id: `synthetic-person-${i}`, code: String(i + 1).padStart(2, "0"),
  name: `Peserta Contoh ${i + 1}`, pin: String(123000 + i),
}));

async function mockSessions(page: Page) {
  const mutations: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== "GET") mutations.push(path);
    const session = {
      id: "synthetic-session", code: "CONTOH01", exam_id: "synthetic-exam",
      title: "Ujian contoh sintetis", classroom: "IV-A", duration_minutes: 90,
      status: "draft", archived: 0, kind: "normal", run_no: 1, published: 0,
      participants: 7, submitted: 0, started: 0,
    };
    if (path === "/api/teacher/me")
      return route.fulfill({ json: { id: "synthetic-teacher", name: "Guru Contoh", role: "admin", assignments: [] } });
    if (path === "/api/teacher/exams")
      return route.fulfill({ json: [{ id: "synthetic-exam", title: session.title, classroom: session.classroom, subject: "Pancasila", duration: 90, questionCount: 40 }] });
    if (path === "/api/teacher/sessions") return route.fulfill({ json: [
      session,
      { ...session, id: "synthetic-session-2", code: "CONTOH02", title: "Sesi contoh kedua" },
    ] });
    if (path.endsWith("/access-cards")) {
      const second = path.includes("/synthetic-session-2/");
      return route.fulfill({ json: {
        id: second ? "synthetic-session-2" : session.id,
        code: second ? "CONTOH02" : session.code,
        title: second ? "Sesi contoh kedua" : session.title,
        classroom: session.classroom, credentials,
      } });
    }
    if (path.endsWith("/participants")) return route.fulfill({ json: [] });
    if (path.endsWith("/readiness"))
      return route.fulfill({ json: { participants: 7, started: 0, canOpen: true, canPublish: false, openReasons: [], publishReasons: ["Belum selesai"] } });
    return route.fulfill({ status: 404, json: { error: { code: "TEST_ONLY", message: "Endpoint tidak disimulasikan." } } });
  });
  await page.goto("/guru/sesi");
  return mutations;
}

async function openCards(page: Page, code = "CONTOH01") {
  await page.getByRole("button", { name: `Cetak kartu akses sesi ${code}`, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Simpan kartu akses peserta", exact: true });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("URL aplikasi untuk QR", { exact: true }).fill("https://ujian.example/");
  return dialog;
}

test("load cards from the selected session and download A4 PDF and text without resetting a PIN", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const mutations = await mockSessions(page);
  const dialog = await openCards(page);
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(dialog).toContainText("7 kartu");
  await expect(dialog).toContainText("https://ujian.example/?sesi=CONTOH01");
  const downloadPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Unduh PDF siap cetak", exact: true }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("kartu-akses-CONTOH01.pdf");
  const pdf = await PDFDocument.load(await readFile((await download.path())!));
  expect(pdf.getPageCount()).toBe(2);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo(595.28, 1);
  await expect(dialog.getByRole("status")).toContainText("PDF siap");
  const backupPromise = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Simpan berkas teks", exact: true }).click();
  const backup = await backupPromise;
  const content = await readFile((await backup.path())!, "utf8");
  expect(content).toContain("Nomor peserta: 01");
  expect(content).toContain("PIN: 123000");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(mutations).toEqual([]);
  expect(errors).toEqual([]);
});

test("URL validation, font error and mobile layout keep the plaintext backup available", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await mockSessions(page);
  const dialog = await openCards(page);
  const url = dialog.getByLabel("URL aplikasi untuk QR", { exact: true });
  await url.fill("https://ujian.example/?pin=123000");
  await expect(dialog.getByRole("button", { name: "Cetak kartu", exact: true })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Unduh PDF siap cetak" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Simpan berkas teks" })).toBeEnabled();
  await url.fill("https://ujian.example/");
  await page.route("**/fonts/NotoSans-Regular.ttf", (route) => route.fulfill({ status: 503, body: "unavailable" }));
  await dialog.getByRole("button", { name: "Unduh PDF siap cetak" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Font kartu belum dapat dimuat");
  await expect(dialog.getByRole("button", { name: "Simpan berkas teks" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("visible print entry, PDF preview and print button invoke the preview, not the application page", async ({ page }, testInfo) => {
  const mutations = await mockSessions(page);
  await page.goto("/guru");
  const dialog = await openCards(page);
  await expect(page).toHaveURL((url) => url.pathname === "/guru");
  await expect(dialog.getByRole("button", { name: "Cetak kartu", exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: "Pratinjau kartu", exact: true }).click();
  const preview = dialog.locator('iframe[title="Pratinjau PDF kartu akses"]');
  await expect(preview).toBeVisible();
  await expect.poll(() => preview.evaluate((element: HTMLIFrameElement) => element.contentDocument?.readyState)).toBe("complete");
  expect(await preview.getAttribute("src")).toMatch(/^blob:/);
  await preview.evaluate((element: HTMLIFrameElement) => {
    const parentBody = element.ownerDocument.body;
    parentBody.dataset.printCalls = "0";
    element.contentWindow!.print = () => {
      parentBody.dataset.printCalls = String(Number(parentBody.dataset.printCalls) + 1);
    };
  });
  await dialog.getByRole("button", { name: "Cetak kartu", exact: true }).click();
  await expect(page.locator("body")).toHaveAttribute("data-print-calls", "1");
  await expect(dialog.getByRole("status")).toContainText("belum memastikan kertas sudah tercetak");
  await page.screenshot({ path: testInfo.outputPath("kartu-cetak-preview.png"), fullPage: true });
  const blobUrl = await preview.getAttribute("src");
  await dialog.getByLabel("URL aplikasi untuk QR", { exact: true }).fill("https://ujian-lain.example/");
  await expect(preview).toHaveCount(0);
  expect(await page.evaluate(async (url) => {
    try { await fetch(url!); return false; } catch { return true; }
  }, blobUrl)).toBe(true);
  expect(mutations).toEqual([]);
});

test("direct print prepares a PDF preview without requiring a download first", async ({ page }) => {
  await page.addInitScript(() => {
    // Intercept the print primitive before React's iframe onLoad runs.
    // Native printing is not exercised in a headless regression test.
    document.addEventListener("load", (event) => {
      const element = event.target;
      if (!(element instanceof HTMLIFrameElement) || element.title !== "Pratinjau PDF kartu akses") return;
      element.contentWindow!.print = () => { document.body.dataset.directPrintCalls = "1"; };
    }, true);
  });
  await mockSessions(page);
  const dialog = await openCards(page);
  await dialog.getByRole("button", { name: "Cetak kartu", exact: true }).click();
  await expect(dialog.locator('iframe[title="Pratinjau PDF kartu akses"]')).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-direct-print-calls", "1");
  await expect(dialog.getByRole("status")).toContainText("Perintah cetak sudah diminta");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("legacy cards not yet prepared show an actionable error without offering upload or PIN reset", async ({ page }) => {
  const mutations = await mockSessions(page);
  await page.route("**/api/teacher/sessions/*/access-cards", (route) => route.fulfill({
    status: 409, json: { error: { code: "ACCESS_CARDS_NOT_PREPARED", message: "Kartu sesi lama belum disiapkan. Hubungi pengelola. PIN peserta tidak diubah." } },
  }));
  await page.getByRole("button", { name: "Cetak kartu akses sesi CONTOH01", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Cetak kartu sesi CONTOH01", exact: true });
  await expect(dialog.getByRole("alert")).toContainText("Hubungi pengelola");
  await expect(dialog.getByRole("button", { name: "Coba ambil kartu lagi" })).toBeVisible();
  await expect(dialog.locator('input[type="file"]')).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: /Ganti PIN/ })).toHaveCount(0);
  await page.unroute("**/api/teacher/sessions/*/access-cards");
  await dialog.getByRole("button", { name: "Coba ambil kartu lagi" }).click();
  await expect(page.getByRole("dialog", { name: "Simpan kartu akses peserta", exact: true })).toBeVisible();
  expect(mutations).toEqual([]);
});

test("only the selected session panel has a print button and receives the matching database cards", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const mutations = await mockSessions(page);
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/access-cards")) requests.push(new URL(request.url()).pathname);
  });
  await expect(page.getByRole("button", { name: /^Cetak kartu akses sesi/ })).toHaveCount(1);
  const print = page.getByRole("button", { name: "Cetak kartu akses sesi CONTOH01", exact: true });
  await expect(print).toBeVisible();
  expect(await print.evaluate((el) => el.closest('[data-slot="card-header"]')?.textContent)).toContain("CONTOH01");
  expect(requests).toEqual([]);
  await page.getByRole("button", { name: /^Sesi contoh kedua/ }).click();
  await expect(page.getByRole("button", { name: "Cetak kartu akses sesi CONTOH01", exact: true })).toHaveCount(0);
  const dialog = await openCards(page, "CONTOH02");
  await expect(dialog).toContainText("Kode ujian CONTOH02");
  await expect(dialog).toContainText("?sesi=CONTOH02");
  expect(requests).toEqual(["/api/teacher/sessions/synthetic-session-2/access-cards"]);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cetak kartu akses sesi CONTOH02", exact: true })).toBeFocused();
  expect(mutations).toEqual([]);
});

test("a mismatched server response never displays another session's PINs", async ({ page }) => {
  const mutations = await mockSessions(page);
  await page.route("**/api/teacher/sessions/*/access-cards", (route) => route.fulfill({
    json: { id: "synthetic-session-2", code: "CONTOH02", credentials },
  }));
  await page.getByRole("button", { name: "Cetak kartu akses sesi CONTOH01", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("tidak sesuai");
  await expect(page.getByRole("dialog", { name: "Simpan kartu akses peserta", exact: true })).toHaveCount(0);
  await expect(page.getByText("PIN 123000", { exact: true })).toHaveCount(0);
  expect(mutations).toEqual([]);
});

test("QR session prefill stays editable and login still requires participant number and PIN", async ({ page }) => {
  const requests: Record<string, unknown>[] = [];
  await page.route("**/api/**", async (route) => {
    if (new URL(route.request().url()).pathname === "/api/exam/join") {
      requests.push(route.request().postDataJSON());
      return route.fulfill({ status: 401, json: { error: { code: "TEST_ONLY", message: "Kredensial contoh ditolak." } } });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/?sesi=contoh01&pin=999999&participant=22");
  const code = page.getByLabel("Kode ujian", { exact: true });
  await expect(code).toHaveValue("CONTOH01");
  await expect(page.getByLabel("Nomor kamu", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("PIN dari guru", { exact: true })).toHaveValue("");
  expect(requests).toEqual([]);
  await code.fill("MANUAL01");
  await page.getByLabel("Nomor kamu", { exact: true }).fill("01");
  await page.getByLabel("PIN dari guru", { exact: true }).fill("123456");
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await expect(page.locator("#join-error")).toContainText("Kode, nomor, atau PIN belum cocok");
  expect(requests).toEqual([{ sessionCode: "MANUAL01", participantCode: "01", pin: "123456" }]);
  for (const query of ["", "?sesi=A&sesi=B", "?sesi=%3Cscript%3E"]) {
    await page.goto("/" + query);
    await expect(page.getByLabel("Kode ujian", { exact: true })).toHaveValue("");
  }
});
