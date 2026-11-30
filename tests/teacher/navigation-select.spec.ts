import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function fixture(page: Page) {
  const now = Date.now();
  const exams = [
    { id: "e1", title: "Paket contoh pertama", subject: "Pancasila", classroom: "IV-A", duration: 90, questionCount: 1 },
    { id: "e2", title: "Paket contoh kedua", subject: "Matematika", classroom: "IV-A", duration: 90, questionCount: 1 },
  ];
  const sessions = [
    { id: "s1", exam_id: "e1", code: "CONTOH01", title: exams[0].title, classroom: "IV-A", duration_minutes: 90, status: "open", published: 0, archived: 0, kind: "normal", run_no: 1, participants: 4, started: 3, submitted: 1 },
    { id: "s2", exam_id: "e2", code: "CONTOH02", title: exams[1].title, classroom: "IV-A", duration_minutes: 90, status: "draft", published: 0, archived: 0, kind: "normal", run_no: 1, participants: 0, started: 0, submitted: 0 },
  ];
  const people = [
    { id: "p1", code: "01", name: "Peserta Contoh Selesai", attemptId: "a1", submitted_at: now, ends_at: now - 1000, answered: 1 },
    { id: "p2", code: "02", name: "Peserta Contoh Mengerjakan", attemptId: "a2", submitted_at: null, ends_at: now + 3600000, answered: 1 },
    { id: "p3", code: "03", name: "Peserta Contoh Finalisasi", attemptId: "a3", submitted_at: null, ends_at: now - 1000, answered: 0 },
    { id: "p4", code: "04", name: "Peserta Contoh Belum Mulai", attemptId: null, submitted_at: null, ends_at: null, answered: 0 },
  ].map((person) => ({ ...person, started_at: person.attemptId ? now - 60000 : null, revision: 1 }));
  const questions = [{ id: "q1", number: 1, type: "Pilihan ganda", prompt: "Pertanyaan contoh", options: ["Pilihan A", "Pilihan B"], maxScore: 1, media: [] }];
  const bank = { id: "b1", bank_id: "b1", title: "Paket contoh", subject: "Pancasila", classroom: "IV-A", duration: 30, version: 1, archived: 0, questionCount: 1, questions, answerKey: { q1: { correctIndex: 0 } } };
  const mutations: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, "");
    if (route.request().method() !== "GET") {
      mutations.push({ path, body: route.request().postDataJSON() });
      if (path === "/teacher/sessions") return route.fulfill({ status: 201, json: { id: "s-new", code: "NEWTEST", credentials: [{ id: "p-new", name: "Peserta Contoh", code: "01", pin: "123456" }] } });
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/teacher/me") return route.fulfill({ json: { id: "test-admin", name: "Guru Contoh", role: "admin", assignments: [] } });
    if (path === "/teacher/exams") return route.fulfill({ json: exams });
    if (path === "/teacher/sessions") return route.fulfill({ json: sessions });
    if (path.endsWith("/participants")) return route.fulfill({ json: path.includes("/s1/") ? people : [] });
    if (path.endsWith("/readiness")) return route.fulfill({ json: { participants: 4, started: 3, incomplete: 2, canOpen: false, canPublish: false, openReasons: [], publishReasons: ["Belum selesai"] } });
    if (path.endsWith("/results")) return route.fulfill({ json: { session: { ...sessions[0], subject: "Pancasila" }, questions, answerKey: bank.answerKey, results: [] } });
    if (path === "/teacher/classrooms") return route.fulfill({ json: [{ id: "IV-A", name: "IV-A" }, { id: "IV-B", name: "IV-B" }] });
    if (path === "/teacher/banks") return route.fulfill({ json: [bank] });
    if (path === "/teacher/banks/b1") return route.fulfill({ json: bank });
    if (path === "/teacher/accounts") return route.fulfill({ json: [
      { id: "t1", name: "Guru Aktif Contoh", username: "contoh-aktif", role: "teacher", active: 1, assignments: [] },
      { id: "t2", name: "Guru Nonaktif Contoh", username: "contoh-nonaktif", role: "teacher", active: 0, assignments: [] },
    ] });
    return route.fulfill({ json: [] });
  });
  return mutations;
}

test("all six teacher destinations stay visible at mobile widths and correction marks Results active", async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await fixture(page);
  await page.goto("/guru");
  const nav = page.getByRole("navigation", { name: "Modul guru", exact: true });
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(nav.getByRole("link")).toHaveCount(6);
    for (const link of await nav.getByRole("link").all()) {
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  for (const [label, path] of [
    ["Sesi ujian", "/guru/sesi"], ["Peserta & kelas", "/guru/kelas"],
    ["Bank soal", "/guru/bank-soal"], ["Hasil & laporan", "/guru/hasil"],
    ["Akun & riwayat", "/guru/akun"], ["Monitoring", "/guru"],
  ]) {
    await nav.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === path);
    await expect(nav.locator('[aria-current="page"]')).toHaveText(label);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  }
  await page.goto("/guru/koreksi");
  await expect(nav.getByRole("link", { name: "Hasil & laporan", exact: true })).toHaveAttribute("aria-current", "page");
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.screenshot({ path: testInfo.outputPath("nav-mobile.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("status badges use distinct semantic colors and computed text contrast", async ({ page }, testInfo) => {
  await fixture(page);
  await page.goto("/guru");
  for (const [text, variant] of [
    ["Terkumpul", "success"], ["Mengerjakan", "info"],
    ["Perlu finalisasi", "warning"], ["Belum mulai", "neutral"],
  ]) {
    const badge = page.locator('[data-slot="badge"]').filter({ hasText: new RegExp(`^${text}$`) }).first();
    await expect(badge).toHaveAttribute("data-variant", variant);
  }
  const colors = await page.locator('[data-slot="badge"]').evaluateAll((elements) =>
    elements.filter((element) => ["success", "info", "warning", "neutral"].includes(element.getAttribute("data-variant") ?? ""))
      .map((element) => ({ variant: element.getAttribute("data-variant"), text: getComputedStyle(element).color, background: getComputedStyle(element).backgroundColor })),
  );
  const luminance = (rgb: string) => {
    const channels = rgb.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((c) => c / 255).map((c) => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  };
  for (const color of colors) {
    const values = [luminance(color.text), luminance(color.background)].sort((a, b) => b - a);
    expect((values[0] + 0.05) / (values[1] + 0.05), JSON.stringify(color)).toBeGreaterThanOrEqual(4.5);
  }
  expect(new Set(colors.map((color) => color.background)).size).toBe(4);
  await page.screenshot({ path: testInfo.outputPath("badges-monitoring.png"), fullPage: true });
});

test("shadcn Select supports pointer, keyboard, long labels and actual form values", async ({ page }) => {
  const mutations = await fixture(page);
  await page.goto("/guru");
  await expect(page.locator("main select")).toHaveCount(0);
  const filter = page.getByRole("combobox", { name: "Filter status peserta", exact: true });
  await filter.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByRole("option", { name: "Mengerjakan", exact: true }).click();
  await expect(filter).toContainText("Mengerjakan");
  await expect(page.getByText("Menampilkan 1 dari 4 peserta", { exact: true })).toBeVisible();
  await filter.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "Terkumpul", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(filter).toContainText("Terkumpul");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Buat sesi ujian", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Buat sesi ujian", exact: true });
  const packages = dialog.getByRole("combobox", { name: "Paket soal", exact: true });
  await packages.click();
  await page.getByRole("option", { name: "Paket contoh kedua", exact: true }).click();
  await expect(packages).toContainText("Paket contoh kedua");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  expect(await dialog.locator("form").evaluate((form: HTMLFormElement) => new FormData(form).get("exam"))).toBe("e2");
  await packages.click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(packages).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Daftar peserta", { exact: true }).fill("01|Peserta Contoh");
  await dialog.getByRole("button", { name: "Buat sesi dan kartu akses", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Simpan kartu akses peserta", exact: true })).toBeVisible();
  expect(mutations.find((mutation) => mutation.path === "/teacher/sessions")?.body.examId).toBe("e2");
});

test("select in editor preserves answer A/zero and Escape closes only its popup", async ({ page }) => {
  await fixture(page);
  await page.goto("/guru/bank-soal");
  await page.getByRole("button", { name: "Edit / pratinjau", exact: true }).click();
  const dialog = page.getByRole("dialog");
  const key = dialog.getByRole("combobox", { name: "Kunci jawaban", exact: true });
  await expect(key).toHaveText("A");
  await key.click();
  await page.getByRole("option", { name: "B", exact: true }).click();
  await expect(key).toHaveText("B");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await key.click();
  await page.getByRole("option", { name: "A", exact: true }).click();
  await expect(key).toHaveText("A");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "Jenis soal", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Jenis soal", exact: true })).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeVisible();
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await dialog.getByRole("combobox", { name: "Jenis soal", exact: true }).click();
  await page.getByRole("option", { name: "Uraian", exact: true }).click();
  await expect(dialog.getByLabel("Rubrik penilaian", { exact: true })).toBeVisible();
});

test("open Select stays within narrow viewport and passes the exercised axe rules", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 320, height: 1000 });
  await page.goto("/guru");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  const trigger = page.getByRole("combobox", { name: "Sesi ujian", exact: true });
  await trigger.click();
  await expect(page.getByRole("option", { name: /CONTOH02/ })).toBeVisible();
  const box = await page.getByRole("listbox").boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // Base UI 1.9 injects aria-hidden, tabbable focus-loop sentinels. Exclude only
  // those library internals, never application controls or the open options.
  const audit = await new AxeBuilder({ page }).exclude("[data-base-ui-focus-guard]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(audit.violations).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
});

test("session URL survives menu navigation, reload, selection clicks and Back/Forward", async ({ page }) => {
  await fixture(page);
  await page.goto("/guru?session=s2");
  const nav = page.getByRole("navigation", { name: "Modul guru", exact: true });
  await expect(page.getByRole("combobox", { name: "Sesi ujian", exact: true })).toContainText("CONTOH02");
  await nav.getByRole("link", { name: "Sesi ujian", exact: true }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/guru/sesi" && url.searchParams.get("session") === "s2");
  const sessionOne = page.getByRole("button", { name: /^Paket contoh pertama CONTOH01/ });
  const sessionTwo = page.getByRole("button", { name: /^Paket contoh kedua CONTOH02/ });
  await expect(sessionTwo).toHaveAttribute("aria-pressed", "true");
  await sessionOne.click();
  await expect(page).toHaveURL((url) => url.searchParams.get("session") === "s1");
  await sessionTwo.click();
  await page.goBack();
  await expect(sessionOne).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(sessionTwo).toHaveAttribute("aria-pressed", "true");
  await nav.getByRole("link", { name: "Bank soal", exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("session") === "s2");
  await nav.getByRole("link", { name: "Hasil & laporan", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Sesi hasil", exact: true })).toContainText("CONTOH02");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Sesi hasil", exact: true })).toContainText("CONTOH02");
  await page.getByRole("combobox", { name: "Sesi hasil", exact: true }).click();
  await page.getByRole("option", { name: /CONTOH01/ }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("session") === "s1");
  await nav.getByRole("link", { name: "Monitoring", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "Sesi ujian", exact: true })).toContainText("CONTOH01");
  await page.getByRole("combobox", { name: "Sesi ujian", exact: true }).click();
  await page.getByRole("option", { name: /CONTOH02/ }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get("session") === "s2");
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Sesi ujian", exact: true })).toContainText("CONTOH02");
});

test("missing session falls back after load and canonical URL preserves unrelated query/hash", async ({ page }) => {
  await fixture(page);
  await page.goto("/guru?session=deleted&view=contoh#konten");
  await expect(page.getByRole("combobox", { name: "Sesi ujian", exact: true })).toContainText("CONTOH01");
  await expect(page).toHaveURL((url) => url.searchParams.get("session") === "s1" &&
    url.searchParams.get("view") === "contoh" && url.hash === "#konten");
});

test("header and all menu cells retain the same geometry between teacher routes", async ({ page }) => {
  await fixture(page);
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    let baseline: { x: number; y: number; width: number; height: number }[] | null = null;
    for (const path of ["/guru", "/guru/sesi", "/guru/kelas", "/guru/bank-soal", "/guru/hasil", "/guru/akun", "/guru/koreksi"]) {
      await page.goto(path + "?session=s1");
      const nav = page.getByRole("navigation", { name: "Modul guru", exact: true });
      await expect(nav.getByRole("link")).toHaveCount(6);
      const cells = await nav.getByRole("link").evaluateAll((elements) => elements.map((el) => {
        const rect = el.getBoundingClientRect();
        return { x: rect.x, y: rect.y + scrollY, width: rect.width, height: rect.height };
      }));
      if (!baseline) baseline = cells;
      else expect(cells, `${path} at ${width}px`).toEqual(baseline);
    }
  }
});

test("class, archive, results and account-role selects keep their original state changes", async ({ page }) => {
  await fixture(page);
  await page.goto("/guru/kelas?session=s1");
  const classroom = page.getByRole("combobox", { name: "Kelas", exact: true });
  await classroom.click();
  await page.getByRole("option", { name: "IV-B", exact: true }).click();
  await expect(classroom).toContainText("IV-B");
  await page.goto("/guru/sesi?session=s1");
  const archive = page.getByRole("combobox", { name: "Status arsip sesi", exact: true });
  await archive.click();
  await page.getByRole("option", { name: "Semua sesi", exact: true }).click();
  await expect(archive).toContainText("Semua sesi");
  await page.goto("/guru/hasil?session=s1");
  const completeness = page.getByRole("combobox", { name: "Filter kelengkapan nilai", exact: true });
  await completeness.click();
  await page.getByRole("option", { name: "Nilai belum lengkap", exact: true }).click();
  await expect(completeness).toContainText("Nilai belum lengkap");
  await page.goto("/guru/akun?session=s1");
  await page.getByRole("button", { name: "Edit akun Guru Aktif Contoh", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit akun guru", exact: true });
  const role = dialog.getByRole("combobox", { name: "Peran", exact: true });
  await role.click();
  await page.getByRole("option", { name: "Administrator seluruh kelas", exact: true }).click();
  await expect(role).toContainText("Administrator seluruh kelas");
  await expect(dialog.getByText("Penugasan kelas dan mapel", { exact: true })).toHaveCount(0);
  await expect(page.locator("main select")).toHaveCount(0);
});

test("long editor dialog scrolls its body while title and close button stay reachable", async ({ page }) => {
  await fixture(page);
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto("/guru/bank-soal");
  await page.getByRole("button", { name: "Edit / pratinjau", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /Edit paket/ });
  const body = dialog.locator('[data-slot="dialog-body"]');
  const title = dialog.getByRole("heading", { name: /Edit paket/ });
  const close = dialog.getByRole("button", { name: "Tutup", exact: true });
  await expect(body).toBeVisible();
  // Finish the 100 ms enter transition so geometry is stable before measuring.
  await page.evaluate(() => document.getAnimations().forEach((animation) => {
    try { animation.finish(); } catch { /* infinite or already idle */ }
  }));
  expect(await body.evaluate((element) => getComputedStyle(element).overflowY)).toBe("auto");
  const metrics = await body.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  const titleBefore = await title.boundingBox();
  const dialogBefore = await dialog.boundingBox();
  await body.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const titleAfter = await title.boundingBox();
  const dialogAfter = await dialog.boundingBox();
  expect(Math.abs((titleAfter!.y - dialogAfter!.y) - (titleBefore!.y - dialogBefore!.y))).toBeLessThanOrEqual(1);
  await expect(close).toBeVisible();
  for (const box of [await close.boundingBox(), await dialog.boundingBox()]) {
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(640);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
