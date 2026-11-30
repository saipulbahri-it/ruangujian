import { test, expect } from "@playwright/test";

test("informasi versi menampilkan build aktual dan identitas backend terpisah", async ({
  page,
}) => {
  const backendCommit = "b".repeat(40);
  await page.route("**/api/health", (route) =>
    route.fulfill({
      json: {
        ok: true,
        release: {
          apiVersion: "1",
          appVersion: "0.1.0",
          commit: backendCommit,
        },
      },
    }),
  );
  await page.goto("/");
  const metadata = await (await page.request.get("/build-info.json")).json();
  const summary = page.getByText(/^Informasi versi ·/);
  await expect(summary).toContainText(`v${metadata.appVersion}`);
  await expect(summary).toContainText(
    metadata.commit?.slice(0, 7) ?? "commit tidak diketahui",
  );
  await summary.focus();
  await page.keyboard.press("Enter");
  const footer = page.locator("footer").filter({ has: summary });
  if (metadata.commit)
    await expect(
      footer.getByText(metadata.commit, { exact: true }),
    ).toBeVisible();
  else
    await expect(footer.getByText("Tidak tersedia", { exact: true }).first()).toBeVisible();
  await expect(
    footer.getByText(metadata.buildId, { exact: false }),
  ).toBeVisible();
  await expect(footer.getByText(backendCommit, { exact: true })).toBeVisible();
  await expect(footer.getByText("Terhubung", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await page.screenshot({
    path: ".local/auth-pwa-verification/version-320-text200.png",
    fullPage: true,
  });
  const overflow = await footer.evaluate((element) =>
    [...element.querySelectorAll("*")]
      .filter((node) => node.getBoundingClientRect().right > innerWidth)
      .map((node) => ({
        tag: node.tagName,
        text: node.textContent?.slice(0, 80),
        width: node.getBoundingClientRect().width,
      })),
  );
  expect(overflow).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    JSON.stringify(await page.evaluate(() =>
      [...document.querySelectorAll("*")]
        .filter((node) => node.getBoundingClientRect().right > innerWidth)
        .map((node) => ({
          tag: node.tagName,
          className: String(node.className),
          text: node.textContent?.slice(0, 60),
          right: node.getBoundingClientRect().right,
        })),
    )),
  ).toBe(true);
});

test("backend lama atau offline tidak diberi versi frontend secara palsu", async ({
  page,
}) => {
  await page.route("**/api/health", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  await page.goto("/");
  await page.getByText(/^Informasi versi ·/).click();
  await expect(page.getByText("Commit: belum dilaporkan server")).toBeVisible();
  await page.unroute("**/api/health");
  await page.route("**/api/health", (route) => route.abort());
  await page.getByRole("button", { name: "Periksa ulang backend" }).click();
  await expect(
    page.getByText("Tidak dapat diperiksa; coba lagi saat online."),
  ).toBeVisible();
});
