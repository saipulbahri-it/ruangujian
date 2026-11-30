import { test, expect, type Page } from "@playwright/test";
import type { LiveAttempt } from "../../src/lib/live-types";
import AxeBuilder from "@axe-core/playwright";

async function syntheticStudent(page: Page, mediaFails = false) {
  const participant = {
    id: "synthetic-participant", name: "Peserta Sintetis", code: "QA",
    sessionId: "synthetic-session", status: "open", title: "Ujian sintetis",
    classroom: "QA", duration: 60, questionCount: 1,
  };
  let attempt: LiveAttempt = {
    id: "synthetic-attempt", title: participant.title, name: participant.name,
    code: participant.code, classroom: "QA", sessionId: participant.sessionId,
    sessionStatus: "open", serverNow: Date.now(), endsAt: Date.now() + 3_600_000,
    questions: [{
      id: "q1", number: 1, type: "Uraian", prompt: "Jelaskan gambar sintetis.",
      options: [], maxScore: 5, media: [{ id: "synthetic-one", alt: "Ilustrasi sintetis" }],
    }],
    answers: {}, flagged: [], revision: 0, receipt: null, result: null,
  };
  const state = {
    switched: false, revoked: false, mutations: 0, submissionKeys: [] as string[],
    changeServer() {
      attempt = { ...attempt, answers: { q1: "Jawaban baru di server" }, revision: attempt.revision + 1 };
    },
    expire() { attempt = { ...attempt, endsAt: Date.now() - 1000 }; },
  };
  await page.context().addInitScript(() => {
    // Deterministic storage capability, not a claim of physical-device durability.
    Object.defineProperty(navigator.storage, "persist", { configurable: true, value: async () => true });
    Object.defineProperty(navigator.storage, "persisted", { configurable: true, value: async () => true });
  });
  await page.context().route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (state.revoked) return route.fulfill({
      status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Akses fixture dicabut." } },
    });
    if (path === "/api/student/me") return route.fulfill({
      json: {
        participant: { ...participant, id: state.switched ? "different-participant" : participant.id },
        attempt: { ...attempt, serverNow: Date.now() },
      },
    });
    if (path === "/api/media/synthetic-one") return route.fulfill({
      status: mediaFails ? 503 : 200,
      contentType: "image/png",
      body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64"),
    });
    if (path === "/api/attempts/synthetic-attempt/answers") {
      state.mutations++;
      const draft = route.request().postDataJSON();
      attempt = { ...attempt, answers: draft.answers, flagged: draft.flagged, revision: attempt.revision + 1, serverNow: Date.now() };
      return route.fulfill({ json: attempt });
    }
    if (path === "/api/attempts/synthetic-attempt/submit") {
      state.mutations++;
      const draft = route.request().postDataJSON();
      state.submissionKeys.push(draft.idempotencyKey);
      attempt = { ...attempt, answers: draft.answers, flagged: draft.flagged,
        receipt: { id: "synthetic-server-receipt", acceptedAt: Date.now(), answered: 1, revision: attempt.revision, hash: "synthetic" } };
      return route.fulfill({ json: attempt });
    }
    return route.fulfill({ status: 503, json: { error: { code: "SYNTHETIC_ONLY", message: "Fixture menolak endpoint lain." } } });
  });
  page.on("dialog", (dialog) => void dialog.accept());
  await page.goto("/offline");
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.goto("/ujian");
  await expect(page.getByLabel("Jawabanmu", { exact: true })).toBeEnabled();
  return state;
}

async function prepare(page: Page) {
  await openSupport(page);
  await page.getByRole("button", { name: "Siapkan salinan offline" }).click();
  const confirmation = page.getByLabel("Saya sudah menyimpan kode pemulihan");
  await expect(confirmation).toBeVisible();
  const code = await page.locator("code.select-all").innerText();
  await confirmation.check();
  await expect(page.getByText("Siap dilanjutkan offline", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kembali ke ujian", exact: true }).click();
  return code;
}

async function openSupport(page: Page) {
  await page.getByRole("button", { name: "Bantuan", exact: true }).click();
  await page.getByText("Untuk guru atau pendamping", { exact: true }).click();
}

test("student skeleton is accessible, reduced-motion and responsive while identity is delayed", async ({ page }) => {
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/**", async (route) => {
    await pending;
    await route.fulfill({ status: 401, json: { error: { code: "UNAUTHENTICATED", message: "Fixture anonim." } } });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ujian");
  const skeleton = page.locator('section[aria-busy="true"]');
  await expect(skeleton).toBeVisible();
  await expect(skeleton.locator("input,button,a,select,textarea")).toHaveCount(0);
  await expect(skeleton.locator('[data-slot="skeleton"]').first()).toHaveCSS("animation-name", "none");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-skeleton-320-text200.png", fullPage: true });
  release();
  await expect(skeleton).toHaveCount(0);
});

test("prepared student recovery controls remain accessible at 320px and text 200%", async ({ page }) => {
  await syntheticStudent(page);
  await prepare(page);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await expect(page.getByRole("button", { name: "Siapkan salinan offline" })).toHaveCount(0);
  await expect(page.getByText(/snapshot|terenkripsi|commit|revisi|tenggat/i)).toHaveCount(0);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-prepared-320-text200.png", fullPage: true });
  const overflow = await page.evaluate(() =>
    [...document.querySelectorAll("*")]
      .filter((node) => node.getBoundingClientRect().right > innerWidth)
      .map((node) => ({ tag: node.tagName, className: String(node.className), text: node.textContent?.slice(0, 65) })),
  );
  expect(overflow).toEqual([]);
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-prepared-320-text200.png", fullPage: true });
});

test("encrypted recovery after offline reload keeps media/draft; only server gives a receipt", async ({ page, context }) => {
  const state = await syntheticStudent(page);
  const code = await prepare(page);
  await context.setOffline(true);
  await page.getByLabel("Jawabanmu", { exact: true }).fill("Draft saat offline");
  await openSupport(page);
  await expect(page.getByText("Siap dilanjutkan offline", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kembali ke ujian", exact: true }).click();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Belum bisa membuka ujian" })).toBeVisible();
  await expect(page.getByLabel("Jawabanmu", { exact: true })).toHaveCount(0);
  await openSupport(page);
  await page.getByLabel("Kode pemulihan lokal").fill(code + "x");
  await page.getByRole("button", { name: "Buka salinan", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Kode pemulihan tidak valid" })).toBeVisible();
  await page.getByLabel("Kode pemulihan lokal").fill(code);
  await page.getByRole("button", { name: "Buka salinan", exact: true }).click();
  await expect(page.getByLabel("Jawabanmu", { exact: true })).toHaveValue("Draft saat offline");
  const image = page.getByRole("img", { name: "Ilustrasi sintetis" });
  await expect(image).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Kirim jawaban", exact: true }).click();
  await page.getByRole("button", { name: "Kirim sekarang", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jawabanmu sudah dikirim" })).toHaveCount(0);
  expect(state.submissionKeys).toEqual([]);
  await page.getByRole("button", { name: "Periksa lagi", exact: true }).click();
  await context.setOffline(false);
  await expect.poll(() => state.mutations).toBeGreaterThan(0);
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toHaveText("Jawaban tersimpan");
  await page.getByRole("button", { name: "Kirim jawaban", exact: true }).click();
  await page.getByRole("button", { name: "Kirim sekarang", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Jawabanmu sudah dikirim" })).toBeVisible();
  expect(state.submissionKeys).toHaveLength(1);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-offline-receipt.png", fullPage: true });
});

test("changed participant hides old questions and never sends its draft to another account", async ({ page }) => {
  const state = await syntheticStudent(page);
  await prepare(page);
  state.switched = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "Minta bantuan gurumu" })).toBeVisible();
  await expect(page.getByText("Jelaskan gambar sintetis.", { exact: true })).toHaveCount(0);
  await openSupport(page);
  await expect(page.getByRole("button", { name: "Unduh draft belum terkumpul", exact: true })).toBeVisible();
  expect(state.mutations).toBe(0);
});

test("reconnect conflict retains offline draft and never silently overwrites server", async ({ page, context }) => {
  const state = await syntheticStudent(page);
  await prepare(page);
  await context.setOffline(true);
  await page.getByLabel("Jawabanmu", { exact: true }).fill("Draft konflik milik perangkat");
  state.changeServer();
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "Ada jawaban lain" })).toBeVisible();
  await expect(page.getByLabel("Jawabanmu", { exact: true })).toHaveValue("Draft konflik milik perangkat");
  expect(state.mutations).toBe(0);
  await page.getByText("Untuk guru atau pendamping", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Unduh salinan lokal", exact: true })).toBeVisible();
});

for (const gate of ["revoked", "expired"] as const) {
  test(`server ${gate} on reconnect cannot accept an offline draft or invent a receipt`, async ({ page, context }) => {
    const state = await syntheticStudent(page);
    await prepare(page);
    await context.setOffline(true);
    await page.getByLabel("Jawabanmu", { exact: true }).fill("Draft belum terkirim");
    if (gate === "revoked") state.revoked = true;
    else state.expire();
    await context.setOffline(false);
    if (gate === "revoked") {
      await expect(page.getByRole("heading", { name: "Minta bantuan gurumu" })).toBeVisible();
    } else {
      await expect(page.getByRole("alert").filter({ hasText: "Waktu ujian sudah habis" })).toBeVisible();
    }
    expect(state.mutations).toBe(0);
    await expect(page.getByRole("heading", { name: "Jawabanmu sudah dikirim" })).toHaveCount(0);
    await openSupport(page);
    await expect(page.getByRole("button", { name: "Unduh draft belum terkumpul", exact: true })).toBeVisible();
  });
}

test("denied persistent storage never claims readiness despite a successful encrypted write", async ({ page }) => {
  await syntheticStudent(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator.storage, "persist", { configurable: true, value: async () => false });
    Object.defineProperty(navigator.storage, "persisted", { configurable: true, value: async () => false });
  });
  await openSupport(page);
  await page.getByRole("button", { name: "Siapkan salinan offline" }).click();
  await expect(page.getByLabel("Saya sudah menyimpan kode pemulihan")).toBeVisible();
  await page.getByLabel("Saya sudah menyimpan kode pemulihan").check();
  await expect(page.getByRole("alert").filter({ hasText: "Browser belum mengizinkan penyimpanan persisten" })).toBeVisible();
  await expect(page.getByText("Siap dilanjutkan offline", { exact: true })).toHaveCount(0);
});

test("missing media never claims offline readiness and leaves a download path", async ({ page }) => {
  await syntheticStudent(page, true);
  await openSupport(page);
  await page.getByRole("button", { name: "Siapkan salinan offline" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Media belum lengkap" })).toBeVisible();
  await expect(page.getByText("Siap dilanjutkan offline", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unduh draft belum terkumpul", exact: true })).toBeVisible();
});
