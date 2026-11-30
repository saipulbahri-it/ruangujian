import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("anak masuk lalu langsung menjawab tanpa pengaturan teknis", async ({ page }) => {
  let started = false;
  const participant = {
    id: "mobile-student", name: "Siswa Contoh", code: "01", sessionId: "mobile-session",
    status: "open", title: "Ujian Pancasila", classroom: "IV-A", duration: 90, questionCount: 2,
  };
  const attempt = {
    id: "mobile-attempt", title: participant.title, name: participant.name, code: "01",
    classroom: "IV-A", sessionId: "mobile-session", sessionStatus: "open",
    endsAt: Date.now() + 5_400_000, serverNow: Date.now(), answers: {}, flagged: [],
    revision: 0, receipt: null, result: null,
    questions: [1, 2].map((n) => ({
      id: `q${n}`, number: n, type: "Pilihan ganda", prompt: `Contoh soal ${n}`,
      options: ["Jawaban A", "Jawaban B"], maxScore: 1, media: [],
    })),
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/exam/join") return route.fulfill({ json: { ok: true } });
    if (path === "/api/student/me")
      return route.fulfill({ json: { participant, attempt: started ? attempt : null } });
    if (path === "/api/attempts/start") {
      started = true;
      return route.fulfill({ json: attempt });
    }
    return route.fulfill({ status: 503, json: { error: { message: "Fixture menolak endpoint lain." } } });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ayo masuk ujian" })).toBeVisible();
  await page.getByLabel("Kode ujian", { exact: true }).fill("CONTOH01");
  await page.getByLabel("Nomor kamu", { exact: true }).fill("01");
  await page.getByLabel("PIN dari guru", { exact: true }).fill("123456");
  await expect(page.getByText(/^Informasi versi/)).toHaveCount(0);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-mobile-login.png", fullPage: true });
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Siswa Contoh", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Mulai ujian", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contoh soal 1", exact: true })).toBeVisible();
  await expect(page.getByRole("radio")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Bantuan", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Beranda/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /offline|snapshot|terenkripsi|salinan/i })).toHaveCount(0);
  await expect(page.getByText(/server|snapshot|terenkripsi|commit|revisi|tenggat/i)).toHaveCount(0);
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const targets = await page.getByRole("button").evaluateAll((buttons) =>
      buttons.filter((button) => button.getBoundingClientRect().height > 0)
        .map((button) => button.getBoundingClientRect().height),
    );
    expect(targets.every((height) => height >= 44)).toBe(true);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations).toEqual([]);
  await page.screenshot({ path: ".local/auth-pwa-verification/student-mobile-question.png", fullPage: true });
  await page.getByRole("button", { name: "Lanjut", exact: true }).tap();
  await expect(page.getByRole("heading", { name: "Contoh soal 2", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contoh soal 2", exact: true })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Contoh soal 2", exact: true })).toBeInViewport();
});
