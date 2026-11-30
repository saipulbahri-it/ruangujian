import { test, expect } from "@playwright/test";

for (const [path, title] of [
  ["/guru/bank-soal", "Bank soal"],
  ["/guru/kelas", "Peserta dan kelas"],
  ["/guru/sesi", "Sesi ujian"],
  ["/guru/hasil", "Hasil dan laporan"],
  ["/guru/akun", "Akun dan riwayat"],
]) {
  test(`${path}: skeleton data dan retry tidak mengulang autentikasi`, async ({ page }) => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    let failed = true;
    let identityRequests = 0;
    await page.route("**/api/**", async (route) => {
      if (new URL(route.request().url()).pathname === "/api/teacher/me") {
        identityRequests++;
        return route.fulfill({ json: {
          id: "synthetic-admin", name: "Guru Uji Modul",
          role: "admin", assignments: [],
        } });
      }
      await pending;
      return failed
        ? route.fulfill({ status: 503, json: { error: {
          code: "UNAVAILABLE", message: "Data sintetis belum tersedia.",
        } } })
        : route.fulfill({ json: [] });
    });
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.locator("[data-teacher-module-skeleton]").first()).toBeVisible();
    await expect(page.locator("#teacher-password")).toHaveCount(0);
    release();
    const retry = page.getByRole("button", { name: /Coba muat/ }).first();
    await expect(retry).toBeVisible();
    failed = false;
    await retry.click();
    await expect(page.locator("[data-teacher-module-skeleton]")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
    await expect(page.getByText("Guru Uji Modul", { exact: true })).toBeVisible();
    expect(identityRequests).toBe(1);
  });
}
