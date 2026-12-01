import { test, expect, type Page, type Route } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const profile = {
  id: "teacher-a",
  name: "Guru Sintetis A",
  role: "teacher",
  assignments: [],
};
const unauthorized = {
  error: { code: "UNAUTHENTICATED", message: "Silakan masuk kembali." },
};
const failure = {
  error: { code: "UNAVAILABLE", message: "Data modul tidak tersedia." },
};
type Handler = (route: Route) => Promise<unknown>;

async function api(page: Page, handlers: Record<string, Handler> = {}) {
  const requests: string[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api", "");
    requests.push(path);
    if (handlers[path]) return void (await handlers[path](route));
    if (path === "/teacher/me") return route.fulfill({ json: profile });
    if (path === "/teacher/logout" || path === "/teacher/login")
      return route.fulfill({ json: { ok: true } });
    // Every API request is synthetic; no request ever reaches a database.
    return route.fulfill({ json: [] });
  });
  return requests;
}
function latch() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}
async function watchLogin(page: Page) {
  await page.addInitScript(() => {
    const state = window as typeof window & { loginEnteredDOM: boolean };
    state.loginEnteredDOM = false;
    new MutationObserver((records) => {
      if (
        document.querySelector("#teacher-password") ||
        records.some((record) =>
          Array.from(record.addedNodes).some(
            (node) =>
              node instanceof Element &&
              (node.matches("#teacher-password") ||
                node.querySelector("#teacher-password")),
          ),
        )
      )
        state.loginEnteredDOM = true;
    }).observe(document, { subtree: true, childList: true });
  });
}

test("delayed auth never inserts login DOM; shared layout probes once across navigation", async ({
  page,
}) => {
  const gate = latch();
  const requests = await api(page, {
    "/teacher/me": async (route) => {
      await gate.promise;
      await route.fulfill({ json: profile });
    },
  });
  await watchLogin(page);
  await page.goto("/guru");
  await expect(page.locator("[data-teacher-auth-skeleton]")).toBeVisible();
  await expect(page.locator("#teacher-password")).toHaveCount(0);
  await expect
    .poll(() => requests.filter((p) => p === "/teacher/me").length)
    .toBe(1);
  expect(requests).not.toContain("/teacher/exams");
  await page.waitForTimeout(3000);
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { loginEnteredDOM: boolean })
          .loginEnteredDOM,
    ),
  ).toBe(false);
  gate.release();
  await expect(
    page.getByRole("heading", { name: "Ruang guru", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Hasil & laporan" }).click();
  await expect(page).toHaveURL(/\/guru\/hasil/);
  await expect(
    page.getByRole("heading", { name: "Hasil dan laporan" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Bank soal", exact: true }).click();
  await expect(page).toHaveURL(/\/guru\/bank-soal/);
  expect(requests.filter((p) => p === "/teacher/me")).toHaveLength(1);
  expect(
    await page.evaluate(
      () =>
        (window as typeof window & { loginEnteredDOM: boolean })
          .loginEnteredDOM,
    ),
  ).toBe(false);
});

test("deep URL is retained through anonymous state, rejected login and successful login", async ({
  page,
}) => {
  let authenticated = false;
  let loginCount = 0;
  const requests = await api(page, {
    "/teacher/me": (route) =>
      route.fulfill(
        authenticated ? { json: profile } : { status: 401, json: unauthorized },
      ),
    "/teacher/login": async (route) => {
      loginCount++;
      if (loginCount === 1)
        return route.fulfill({
          status: 401,
          json: { error: { code: "BAD_LOGIN", message: "Kata sandi salah." } },
        });
      authenticated = true;
      await route.fulfill({ json: { ok: true } });
    },
  });
  await page.goto("/guru/hasil?session=target");
  await expect(page.locator("#teacher-password")).toBeVisible();
  await page.locator("#teacher-password").fill("not-a-real-secret");
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect(page.locator("#teacher-login-error")).toContainText(
    "Kata sandi salah.",
  );
  expect(requests.filter((p) => p === "/teacher/me")).toHaveLength(1);
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Hasil dan laporan" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/guru\/hasil\?session=target$/);
  expect(requests.filter((p) => p === "/teacher/me")).toHaveLength(2);
});

for (const mode of [
  "server",
  "malformed",
  "invalid-json",
  "network",
  "timeout",
] as const) {
  test(`auth ${mode} is retryable verification error, never anonymous`, async ({
    page,
  }) => {
    let failed = true;
    const timeoutGate = latch();
    if (mode === "timeout")
      await page.clock.install();
    const requests = await api(page, {
      "/teacher/me": async (route) => {
        if (!failed) return route.fulfill({ json: profile });
        if (mode === "server")
          return route.fulfill({ status: 503, json: failure });
        if (mode === "malformed")
          return route.fulfill({ json: { name: "Incomplete" } });
        if (mode === "invalid-json")
          return route.fulfill({
            contentType: "text/html",
            body: "<html>not json</html>",
          });
        if (mode === "network") return route.abort("failed");
        await timeoutGate.promise;
        await route.fulfill({ json: profile }).catch(() => {});
      },
    });
    await watchLogin(page);
    await page.goto("/guru/hasil");
    if (mode === "timeout") {
      await expect.poll(() => requests.includes("/teacher/me")).toBe(true);
      await page.clock.fastForward(25001);
    }
    await expect(
      page.getByRole("heading", { name: "Tidak dapat memeriksa sesi guru" }),
    ).toBeVisible();
    await expect(page.locator("#teacher-password")).toHaveCount(0);
    expect(
      await page.evaluate(
        () =>
          (window as typeof window & { loginEnteredDOM: boolean })
            .loginEnteredDOM,
      ),
    ).toBe(false);
    timeoutGate.release();
    failed = false;
    await page.getByRole("button", { name: "Coba lagi", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Hasil dan laporan" }),
    ).toBeVisible();
  });
}

test("data loading is a separate skeleton; data failure keeps identity and has independent retry", async ({
  page,
}) => {
  const gate = latch();
  let failed = true;
  const requests = await api(page, {
    "/teacher/exams": async (route) => {
      await gate.promise;
      await route.fulfill(
        failed ? { status: 503, json: failure } : { json: [] },
      );
    },
  });
  await page.goto("/guru");
  await expect(page.locator("[data-teacher-module-skeleton]")).toBeVisible();
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await expect(page.locator("#teacher-password")).toHaveCount(0);
  gate.release();
  await expect(
    page.getByRole("alert").filter({ hasText: "Data modul tidak tersedia." }),
  ).toBeVisible();
  failed = false;
  await page.getByRole("button", { name: "Coba muat data lagi" }).click();
  await expect(
    page.getByRole("heading", { name: "Ruang guru", exact: true }),
  ).toBeVisible();
  expect(requests.filter((p) => p === "/teacher/me")).toHaveLength(1);
});

test("403 resource denial preserves authentication; protected 401 invalidates even with invalid JSON", async ({
  page,
}) => {
  let status = 403;
  await api(page, {
    "/teacher/banks": (route) =>
      status === 403
        ? route.fulfill({
            status,
            json: {
              error: { code: "FORBIDDEN", message: "Akses modul ditolak." },
            },
          })
        : route.fulfill({
            status: 401,
            contentType: "text/plain",
            body: "Expired",
          }),
  });
  await page.goto("/guru/bank-soal");
  await expect(
    page.getByRole("alert").filter({ hasText: "Akses modul ditolak." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await expect(page.locator("#teacher-password")).toHaveCount(0);
  status = 401;
  await page.getByRole("button", { name: "Coba muat bank soal lagi" }).click();
  await expect(page.locator("#teacher-password")).toBeVisible();
  await expect(page.getByText(profile.name, { exact: true })).toHaveCount(0);
});

test("logout aborts old account data; failed logout explicitly retries without claiming success", async ({
  page,
}) => {
  const gate = latch();
  let logoutAttempts = 0;
  let account = profile;
  let examRequests = 0;
  await api(page, {
    "/teacher/me": (route) => route.fulfill({ json: account }),
    "/teacher/logout": (route) => {
      logoutAttempts++;
      return logoutAttempts === 1
        ? route.abort("failed")
        : route.fulfill({ json: { ok: true } });
    },
    "/teacher/exams": async (route) => {
      if (++examRequests === 1) {
        await gate.promise;
        return route
          .fulfill({
            json: [
              {
                id: "old",
                title: "Privat akun sebelumnya",
                classroom: "A",
                subject: "A",
                duration: 30,
              },
            ],
          })
          .catch(() => {});
      }
      await route.fulfill({ json: [] });
    },
  });
  await page.goto("/guru");
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await page.getByRole("button", { name: "Keluar guru" }).click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "sesi server mungkin masih aktif" }),
  ).toBeVisible();
  await expect(page.locator("#teacher-password")).toHaveCount(0);
  await page.getByRole("button", { name: "Coba keluar lagi" }).click();
  await expect(page.locator("#teacher-password")).toBeVisible();
  account = { ...profile, id: "teacher-b", name: "Guru Sintetis B" };
  await page.locator("#teacher-password").fill("synthetic-password");
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect(
    page.getByText(account.name, { exact: true }).first(),
  ).toBeVisible();
  gate.release();
  await expect(page.getByText("Privat akun sebelumnya")).toHaveCount(0);
  await expect(page.getByText(profile.name, { exact: true })).toHaveCount(0);
  expect(logoutAttempts).toBe(2);
});

test("logout synchronizes tabs with BroadcastChannel", async ({
  page,
  context,
}) => {
  await api(page);
  const other = await context.newPage();
  await api(other);
  await page.goto("/guru/hasil");
  await other.goto("/guru/bank-soal");
  await expect(
    other.getByRole("button", { name: "Keluar guru" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keluar guru" }).click();
  await expect(page.locator("#teacher-password")).toBeVisible();
  await expect(other.locator("#teacher-password")).toBeVisible();
  await expect(other.getByText(profile.name, { exact: true })).toHaveCount(0);
});

test("storage-only logout fallback invalidates another tab without persisting identity", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", { value: undefined });
  });
  await api(page);
  const other = await context.newPage();
  await api(other);
  await page.goto("/guru/hasil");
  await other.goto("/guru/bank-soal");
  await expect(
    other.getByRole("button", { name: "Keluar guru" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keluar guru" }).click();
  await expect(other.locator("#teacher-password")).toBeVisible();
  expect(
    await page.evaluate(() =>
      localStorage.getItem("ruang-ujian:teacher-logout"),
    ),
  ).toBeNull();
});

test("duplicate logout transports cannot cancel a subsequent login", async ({
  page,
  context,
}) => {
  const gate = latch();
  let loggingIn = false;
  await api(page, {
    "/teacher/login": async (route) => {
      loggingIn = true;
      await gate.promise;
      await route.fulfill({ json: { ok: true } });
    },
  });
  const other = await context.newPage();
  await api(other);
  await page.goto("/guru/hasil");
  await other.goto("/guru/hasil");
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await other.evaluate(() => {
    const channel = new BroadcastChannel("ruang-ujian:teacher-auth");
    channel.postMessage({ type: "logout", id: "synthetic-deduplication" });
    channel.close();
  });
  await expect(page.locator("#teacher-password")).toBeVisible();
  await page.locator("#teacher-password").fill("synthetic-password");
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect.poll(() => loggingIn).toBe(true);
  await other.evaluate(() =>
    localStorage.setItem(
      "ruang-ujian:teacher-logout",
      "synthetic-deduplication",
    ),
  );
  gate.release();
  await expect(
    page.getByRole("heading", { name: "Hasil dan laporan" }),
  ).toBeVisible();
});

test("resume rechecks are throttled and deduplicated; changed account remounts private data", async ({
  page,
}) => {
  const gate = latch();
  let me = 0;
  const requests = await api(page, {
    "/teacher/me": async (route) => {
      if (++me === 1) return route.fulfill({ json: profile });
      await gate.promise;
      await route.fulfill({
        json: { ...profile, id: "teacher-b", name: "Guru Sintetis B" },
      });
    },
  });
  await page.goto("/guru/hasil");
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(requests.filter((p) => p === "/teacher/me")).toHaveLength(1);
  await page.clock.install();
  await page.clock.fastForward(31000);
  await page.evaluate(() => {
    for (let i = 0; i < 4; i++) {
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    }
  });
  await expect.poll(() => me).toBe(2);
  gate.release();
  await expect(
    page.getByText("Guru Sintetis B", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(profile.name, { exact: true })).toHaveCount(0);
  expect(me).toBe(2);
});

test("a late identity response cannot restore the account after logout and another login", async ({
  page,
}) => {
  const gate = latch();
  let probes = 0;
  await api(page, {
    "/teacher/me": async (route) => {
      const call = ++probes;
      if (call === 2) {
        await gate.promise;
        return route.fulfill({ json: profile }).catch(() => {});
      }
      await route.fulfill({
        json:
          call === 1
            ? profile
            : { ...profile, id: "teacher-b", name: "Guru Sintetis B" },
      });
    },
  });
  await page.goto("/guru/hasil");
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await page.clock.install();
  await page.clock.fastForward(31000);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(() => probes).toBe(2);
  await page.getByRole("button", { name: "Keluar guru" }).click();
  await expect(page.locator("#teacher-password")).toBeVisible();
  await page.locator("#teacher-password").fill("synthetic-password");
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect(
    page.getByText("Guru Sintetis B", { exact: true }),
  ).toBeVisible();
  gate.release();
  await expect(page.getByText(profile.name, { exact: true })).toHaveCount(0);
  expect(probes).toBe(3);
});

test("failed background recheck retains only in-memory data and exposes retry, not login", async ({
  page,
}) => {
  let probes = 0;
  await api(page, {
    "/teacher/me": (route) =>
      route.fulfill(
        ++probes === 2 ? { status: 503, json: failure } : { json: profile },
      ),
  });
  await page.goto("/guru/hasil");
  await expect(page.getByRole("button", { name: "Keluar guru" })).toBeVisible();
  await page.clock.install();
  await page.clock.fastForward(31000);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByRole("alert").filter({ hasText: "Data belum diperbarui" }),
  ).toBeVisible();
  await expect(page.getByText(profile.name, { exact: true })).toBeVisible();
  await expect(page.locator("#teacher-password")).toHaveCount(0);
  await page.getByRole("button", { name: "Coba lagi", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Data belum diperbarui" }),
  ).toHaveCount(0);
  expect(probes).toBe(3);
});

test("skeleton is accessible, non-focusable, reduced-motion and responsive", async ({
  page,
}) => {
  const gate = latch();
  await api(page, {
    "/teacher/me": async (route) => {
      await gate.promise;
      await route.fulfill({ json: profile });
    },
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/guru");
  const skeleton = page.locator("[data-teacher-auth-skeleton]");
  await expect(skeleton).toBeVisible();
  await expect(skeleton.getByRole("status")).toHaveText("Memeriksa sesi guru…");
  await expect(
    skeleton.locator("button,a,input,select,[tabindex]"),
  ).toHaveCount(0);
  expect(
    await skeleton
      .locator('[data-slot="skeleton"]')
      .first()
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `.local/auth-pwa-verification/teacher-auth-${width}.png`,
      fullPage: true,
    });
  }
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
  gate.release();
});
