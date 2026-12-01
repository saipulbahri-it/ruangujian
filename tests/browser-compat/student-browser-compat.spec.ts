import { test, expect } from "@playwright/test";

for (const missing of ["any", "any-and-timeout", "none"] as const) {
  test(`student login reaches identity and survives reload (${missing})`, async ({ page }) => {
    await page.addInitScript((missing) => {
      if (missing !== "none")
        Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
      if (missing === "any-and-timeout")
        Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true });
    }, missing);
    let joins = 0;
    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === "/api/exam/join") {
        joins++;
        expect(route.request().postDataJSON()).toEqual({
          sessionCode: "SAFARI-TEST", participantCode: "01", pin: "012345",
        });
      }
      // Real loopback response sets HttpOnly cookie; the synthetic server rejects
      // /student/me without it. WebKit route.fulfill doesn't reliably set cookies.
      return route.continue();
    });
    await page.goto("/?sesi=SAFARI-TEST");
    await expect(page.locator("#session-code")).toHaveValue("SAFARI-TEST");
    await page.locator("#participant-code").fill("01");
    await page.locator("#participant-pin").fill("012345");
    await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Peserta Uji Safari" })).toBeVisible();
    const cookie = (await page.context().cookies()).find((c) => c.name === "ru_student");
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
    expect(await page.evaluate(() => document.cookie)).not.toContain("ru_student");
    await expect(page).toHaveURL(/\/ujian\/?$/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Peserta Uji Safari" })).toBeVisible();
    expect(joins).toBe(1);
  });
}

test("Safari compatibility does not bypass PIN or server schedule checks", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, "any", { value: undefined, configurable: true });
    Object.defineProperty(AbortSignal, "timeout", { value: undefined, configurable: true });
  });
  await page.goto("/?sesi=SAFARI-TEST");
  await page.locator("#participant-code").fill("01");
  await page.locator("#participant-pin").fill("000000");
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await expect(page.locator("#join-error")).toHaveText(
    "Kode, nomor, atau PIN belum cocok. Periksa kartu dari guru, ya.",
  );
  await page.locator("#session-code").fill("SCHEDULED");
  await page.locator("#participant-pin").fill("012345");
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await expect(page.locator("#join-error")).toHaveText(
    "Ujian belum dimulai. Tunggu arahan dari gurumu, ya.",
  );
  expect((await page.context().cookies()).some((c) => c.name === "ru_student")).toBe(false);
  await expect(page).not.toHaveURL(/\/ujian\/?$/);
});
