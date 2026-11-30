import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const blockBrandFont of [false, true]) {
  test(`font merek login ${blockBrandFont ? "gagal dimuat: fallback tetap terbaca" : "lokal: Outfit 800, isi tetap Inter"}`, async ({
    page,
  }) => {
    // Seluruh API dimock; tidak ada akses akun/database nyata.
    await page.route("**/api/**", (route) =>
      route.fulfill({
        status: 401,
        json: {
          error: { code: "UNAUTHENTICATED", message: "Silakan masuk." },
        },
      }),
    );
    if (blockBrandFont) await page.route("**/*.ttf", (route) => route.abort());

    await page.goto("/guru");
    const title = page.getByRole("heading", {
      name: "Ruang Ujian",
      exact: true,
    });
    await expect(title).toBeVisible();
    await expect(
      page.getByLabel("Kata sandi guru", { exact: true }),
    ).toBeEnabled();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await expect(title).toHaveCSS("font-family", /outfit/i);
    await expect(title).toHaveCSS("font-weight", "800");
    await expect(page.locator("body")).toHaveCSS(
      "font-family",
      /Inter Variable/,
    );
    const brandLoaded = await title.evaluate((element) => {
      const family = getComputedStyle(element)
        .fontFamily.split(",")[0]
        .trim()
        .replace(/["']/g, "");
      return Array.from(document.fonts).some(
        (face) =>
          face.family.replace(/["']/g, "") === family &&
          face.status === "loaded",
      );
    });
    expect(brandLoaded).toBe(!blockBrandFont);

    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(title).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `.local/qa/brand-login-${blockBrandFont ? "fallback" : "outfit"}-${width}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 320, height: 900 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(title).toBeVisible();
    const a11y = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(a11y.violations).toEqual([]);
  });
}
