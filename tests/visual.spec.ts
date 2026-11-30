import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";

test("bukti visual desktop, mobile, dialog dan pembesaran teks", async ({
  page,
}) => {
  await mkdir(".local/qa", { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto("/");
    const brand = page.getByRole("link", { name: "Ruang Ujian — Beranda" });
    await expect(brand).toBeVisible();
    const brandText = brand.locator(".font-brand");
    await expect(brandText).toHaveCSS("font-family", /outfit/i);
    await expect(brandText).toHaveCSS("font-weight", "800");
    await expect(page.locator("body")).toHaveCSS(
      "font-family",
      /Inter Variable/,
    );
    expect(
      await brandText.evaluate(async (element) => {
        const family = getComputedStyle(element).fontFamily.split(",")[0];
        const faces = await document.fonts.load(`800 20px ${family}`);
        return faces.some((face) => face.status === "loaded");
      }),
    ).toBe(true);
    await page.evaluate(() =>
      localStorage.removeItem("ruang-ujian:workspace:v1"),
    );
    for (const [name, path] of [
      ["dashboard", "/"],
      ["bank-soal", "/bank-soal"],
      ["buat-ujian", "/ujian/baru"],
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.screenshot({
        path: `.local/qa/${name}-${width}.png`,
        fullPage: true,
      });
    }
    await page.goto("/simulasi?ujian=pancasila-demo");
    await page
      .getByRole("button", { name: "Mulai simulasi", exact: true })
      .click();
    await expect(page.getByRole("radio").first()).toBeVisible();
    await page.screenshot({
      path: `.local/qa/siswa-${width}.png`,
      fullPage: true,
    });
    await page.goto("/bank-soal");
    await page
      .getByRole("button", { name: "Tambah soal", exact: true })
      .click();
    await page.screenshot({
      path: `.local/qa/dialog-${width}.png`,
      fullPage: true,
    });
    await page.keyboard.press("Escape");
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBeTruthy();
    expect(
      await page
        .locator("aside")
        .first()
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await page.screenshot({
      path: `.local/qa/teks-200-${width}.png`,
      fullPage: true,
    });
  }
});
