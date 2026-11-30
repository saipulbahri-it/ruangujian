import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function mockTeacher(page: Page, archivedFirst = false) {
  const now = Date.now();
  const questions = Array.from({ length: 40 }, (_, i) => ({
    id: `q${i + 1}`,
    number: i + 1,
    type: i < 30 ? "Pilihan ganda" : "Uraian",
    prompt: `Pertanyaan contoh nomor ${i + 1}`,
    options: i < 30 ? ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D"] : [],
    maxScore: i < 30 ? 1 : 5,
    media: i === 30 ? [{ id: "test-image", alt: "Ilustrasi soal contoh" }] : [],
  }));
  let session = {
    id: "s1",
    exam_id: "e1",
    code: "CONTOH01",
    status: "closed",
    duration_minutes: 90,
    title: "Ujian contoh kelas IV-A",
    classroom: "IV-A",
    published: 0,
    participants: 32,
    submitted: 24,
    started: 30,
  };
  let sessions = archivedFirst
    ? [{ ...session, id: "archived", code: "ARSIP001", archived: 1 }, session]
    : [session];
  let authorized = true;
  const state = {
    manual: {} as Record<string, { score: number | null; note: string }>,
    gradeRevision: 0,
    gradeRequests: 0,
    conflict: false,
    rosterFailure: false,
    mutations: [] as string[],
  };
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const method = route.request().method();
    if (path === "/api/teacher/login") {
      authorized = true;
      return route.fulfill({ json: { ok: true } });
    }
    if (!authorized)
      return route.fulfill({
        status: 401,
        json: {
          error: { code: "UNAUTHENTICATED", message: "Silakan masuk kembali." },
        },
      });
    if (path === "/api/teacher/logout") {
      authorized = false;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/teacher/me")
      return route.fulfill({
        json: {
          id: null,
          name: "Ibu Nadia Karlina, S.Pd., Gr.",
          role: "admin",
          assignments: [],
        },
      });
    if (path.startsWith("/api/media/"))
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="green"/></svg>',
      });
    if (path === "/api/teacher/exams")
      return route.fulfill({
        json: [
          {
            id: "e1",
            title: session.title,
            subject: "Pancasila",
            classroom: "IV-A",
            duration: 90,
            questionCount: 40,
          },
        ],
      });
    if (path === "/api/teacher/exams/e1")
      return route.fulfill({
        json: {
          title: session.title,
          questions,
          answerKey: Object.fromEntries(
            questions.map((q) => [
              q.id,
              { correctIndex: 0, rubric: "Penjelasan sesuai materi." },
            ]),
          ),
        },
      });
    if (path === "/api/teacher/sessions" && method === "GET")
      return route.fulfill({ json: sessions });
    if (path === "/api/teacher/sessions" && method === "POST") {
      state.mutations.push("create");
      session = { ...session, status: "draft" };
      sessions = [session];
      return route.fulfill({
        status: 201,
        json: {
          id: "s1",
          code: session.code,
          credentials: [
            { id: "p1", code: "01", name: "Siswa Contoh 1", pin: "123456" },
          ],
        },
      });
    }
    if (path.endsWith("/participants")) {
      if (state.rosterFailure)
        return route.fulfill({
          status: 503,
          json: {
            error: { code: "UNAVAILABLE", message: "Server belum tersedia." },
          },
        });
      return route.fulfill({
        json: Array.from({ length: 32 }, (_, i) => ({
          id: `p${i + 1}`,
          code: String(i + 1).padStart(2, "0"),
          name: `Siswa Contoh ${i + 1}`,
          attemptId: i < 30 ? `a${i + 1}` : null,
          started_at: i < 30 ? now - 600000 : null,
          ends_at: now - 1000,
          submitted_at: i < 24 ? now - 5000 : null,
          revision: 3,
          answered: i < 24 ? 40 : 12,
        })),
      });
    }
    if (path.endsWith("/reset-pin")) {
      state.mutations.push("reset-pin");
      return route.fulfill({ json: { pin: "654321" } });
    }
    if (path === "/api/teacher/attempts/a1/grade") {
      state.gradeRequests++;
      if (state.conflict)
        return route.fulfill({
          status: 409,
          json: {
            error: {
              code: "GRADE_CONFLICT",
              message: "Nilai berubah. Muat ulang data.",
            },
          },
        });
      state.manual = route.request().postDataJSON().manual;
      state.gradeRevision++;
      return route.fulfill({ json: { ok: true } });
    }
    if (path === "/api/teacher/attempts/a1")
      return route.fulfill({
        json: {
          id: "a1",
          name: "Siswa Contoh 1",
          code: "01",
          revision: 3,
          ends_at: now - 1000,
          submitted_at: now - 5000,
          answers: Object.fromEntries(
            questions.map((q) => [
              q.id,
              q.type === "Pilihan ganda" ? "0" : "Jawaban contoh siswa.",
            ]),
          ),
          questions,
          manual: state.manual,
          gradeRevision: state.gradeRevision,
          automaticScore: 30,
          pending:
            10 -
            Object.values(state.manual).filter((v) => v.score != null).length,
          maxScore: 80,
          answerKey: Object.fromEntries(
            questions.map((q) => [
              q.id,
              { correctIndex: 0, rubric: "Penjelasan sesuai materi." },
            ]),
          ),
        },
      });
    if (path.endsWith("/publish"))
      return route.fulfill({
        status: 400,
        json: {
          error: {
            code: "NOT_READY",
            message: "Masih ada jawaban tertulis yang belum dinilai.",
          },
        },
      });
    if (path.endsWith("/delete") && method === "DELETE") {
      state.mutations.push("delete");
      sessions = [];
      return route.fulfill({ json: { ok: true } });
    }
    if (path.endsWith("/status")) {
      session = { ...session, status: route.request().postDataJSON().status };
      sessions = [session];
      state.mutations.push("status");
      return route.fulfill({ json: { ok: true } });
    }
    return route.fulfill({
      status: 404,
      json: {
        error: {
          code: "UNMOCKED",
          message: `Respons belum disiapkan: ${path}`,
        },
      },
    });
  });
  await page.goto("/guru");
  await expect(
    page.getByRole("searchbox", { name: "Cari peserta" }),
  ).toBeVisible();
  await expect(
    page.getByText("Menampilkan 32 dari 32 peserta", { exact: true }),
  ).toBeVisible();
  return state;
}

async function inspectFirst(page: Page) {
  await page
    .getByRole("button", {
      name: "Periksa jawaban Siswa Contoh 1",
      exact: true,
    })
    .filter({ visible: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Koreksi 01 · Siswa Contoh 1" }),
  ).toBeVisible();
}

test("draft koreksi memblokir pembaruan PWA sampai server menerima simpan", async ({ page }) => {
  await mockTeacher(page);
  await inspectFirst(page);
  await page.getByLabel("Skor soal 31 (0–5)", { exact: true }).fill("4");
  const safety = () => page.evaluate(() => JSON.parse(
    sessionStorage.getItem("ruang-ujian:pwa:exam-safety:v1") ?? "null",
  ));
  await expect.poll(async () => (await safety())?.unsentDrafts).toBe(true);
  await page.getByRole("button", { name: "Simpan koreksi ke server", exact: true }).click();
  await expect.poll(async () => (await safety())?.unsentDrafts).toBe(false);
});

test("monitoring: pencarian, filter dan refresh mempertahankan konteks", async ({
  page,
}) => {
  await mockTeacher(page);
  await page
    .getByRole("combobox", { name: "Filter status peserta" })
    .click();
  await page.getByRole("option", { name: "Belum mengumpulkan", exact: true }).click();
  await expect(
    page.getByText("Menampilkan 8 dari 32 peserta", { exact: true }),
  ).toBeVisible();
  await page.getByRole("searchbox", { name: "Cari peserta" }).fill("32");
  await expect(
    page.getByText("Menampilkan 1 dari 32 peserta", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Muat ulang status", exact: true })
    .click();
  await expect(page.getByRole("searchbox")).toHaveValue("32");
  await expect(
    page.getByRole("combobox", { name: "Filter status peserta" }),
  ).toContainText("Belum mengumpulkan");
  await page.getByRole("searchbox").fill("tidak-ada");
  await expect(
    page.getByText("Peserta tidak ditemukan", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reset pencarian", exact: true })
    .click();
  await expect(
    page.getByText("Menampilkan 32 dari 32 peserta", { exact: true }),
  ).toBeVisible();
});

test("koreksi: soal tertulis dan gambar tampil langsung, draft terlindungi, simpan terkonfirmasi", async ({
  page,
}) => {
  const state = await mockTeacher(page);
  await inspectFirst(page);
  const score = page.getByLabel("Skor soal 31 (0–5)", { exact: true });
  await expect(score).toBeInViewport();
  await expect(page.getByAltText("Ilustrasi soal contoh")).toBeVisible();
  await score.fill("4");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "Tutup tanpa menyimpan koreksi?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Kembali ke koreksi", exact: true })
    .click();
  await expect(score).toHaveValue("4");
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await expect(
    page.getByText("Koreksi diterima server.", { exact: true }),
  ).toBeVisible();
  expect(state.manual.q31.score).toBe(4);
  await score.fill("3");
  await expect(
    page.getByText("Ada perubahan koreksi yang belum tersimpan.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Koreksi diterima server.", { exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Soal berikutnya", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Soal sebelumnya", exact: true })
    .click();
  await expect(score).toHaveValue("3");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Buang perubahan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await inspectFirst(page);
  await page
    .getByRole("button", { name: "Soal 31, sudah dinilai", exact: true })
    .click();
  await expect(score).toHaveValue("4");
});

test("koreksi: konflik server mempertahankan input dan status belum tersimpan", async ({
  page,
}) => {
  const state = await mockTeacher(page);
  state.conflict = true;
  await inspectFirst(page);
  const score = page.getByLabel("Skor soal 31 (0–5)", { exact: true });
  await score.fill("0");
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await expect(
    page.getByText("Nilai berubah. Muat ulang data.", { exact: true }),
  ).toBeVisible();
  await expect(score).toHaveValue("0");
  await expect(
    page.getByText("Ada perubahan koreksi yang belum tersimpan.", {
      exact: true,
    }),
  ).toBeVisible();
  expect(state.gradeRequests).toBe(1);
});

test("paket soal, buat sesi, kartu akses dan reset PIN tetap berfungsi", async ({
  page,
}) => {
  const state = await mockTeacher(page);
  await page.getByRole("tab", { name: "Paket soal", exact: true }).click();
  await page
    .getByRole("button", { name: "Tinjau paket soal", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Pertanyaan contoh nomor 40",
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Buat sesi ujian", exact: true })
    .click();
  await page
    .getByLabel("Daftar peserta", { exact: true })
    .fill("01|Siswa Contoh 1");
  await page
    .getByRole("button", { name: "Buat sesi dan kartu akses", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Simpan kartu akses peserta" }),
  ).toContainText("123456");
  await page.keyboard.press("Escape");
  expect(state.mutations).toContain("create");
  await page.getByRole("tab", { name: "Peserta", exact: true }).click();
  await page
    .getByRole("button", { name: "Tindakan Siswa Contoh 1", exact: true })
    .filter({ visible: true })
    .click();
  await page.getByRole("menuitem", { name: /Ganti PIN/ }).click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Simpan kartu akses peserta" }),
  ).toContainText("654321");
  expect(state.mutations).toContain("reset-pin");
});

test("pengaturan: publikasi tidak lengkap tetap ditolak dan hapus memakai konfirmasi", async ({
  page,
}) => {
  const state = await mockTeacher(page);
  await page.getByRole("tab", { name: "Pengaturan sesi", exact: true }).click();
  await page
    .getByRole("button", { name: "Terbitkan hasil", exact: true })
    .click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Masih ada jawaban tertulis",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Hapus sesi", exact: true }).click();
  await page.getByRole("button", { name: "Batal", exact: true }).click();
  expect(state.mutations).not.toContain("delete");
  await page.getByRole("button", { name: "Hapus sesi", exact: true }).click();
  await page
    .getByRole("button", { name: "Hapus permanen", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Belum ada sesi ujian", exact: true }),
  ).toBeVisible();
  expect(state.mutations).toContain("delete");
  await expect(
    page.getByRole("tab", { name: "Paket soal", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
});

test("responsif 320–1440 dan pembesaran teks tetap dapat diakses", async ({
  page,
}) => {
  await mockTeacher(page);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const a11y = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(a11y.violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `.local/shadcn/monitor-${width}.png`,
      fullPage: true,
      animations: "disabled",
    });
  }
  await inspectFirst(page);
  await page.screenshot({
    path: ".local/shadcn/grade-desktop.png",
    animations: "disabled",
  });
  const a11y = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(a11y.violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.screenshot({ path: ".local/shadcn/grade-mobile.png" });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const saveButton = page.getByRole("button", {
    name: "Simpan koreksi ke server",
    exact: true,
  });
  await saveButton.scrollIntoViewIfNeeded();
  await expect(saveButton).toBeInViewport();
  const bounds = await saveButton.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: ".local/shadcn/grade-zoom200.png",
    animations: "disabled",
  });
});

test("pagination dan skor tidak sah tidak mengubah nilai server", async ({
  page,
}) => {
  const state = await mockTeacher(page);
  await page.getByRole("button", { name: "Berikutnya", exact: true }).click();
  await expect(
    page
      .getByRole("button", {
        name: "Periksa jawaban Siswa Contoh 11",
        exact: true,
      })
      .filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill("Siswa Contoh 1");
  await expect(
    page.getByText("Halaman 1 dari 2", { exact: true }),
  ).toBeVisible();
  await inspectFirst(page);
  await page.getByLabel("Skor soal 31 (0–5)", { exact: true }).fill("6");
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await expect(
    page.getByText("Skor soal 31 harus antara 0 dan 5.", { exact: true }),
  ).toBeVisible();
  expect(state.gradeRequests).toBe(0);
});

test("monitoring mempertahankan data lama saat pembaruan gagal", async ({
  page,
}) => {
  await page.clock.install();
  const state = await mockTeacher(page);
  await page.getByRole("searchbox").fill("32");
  state.rosterFailure = true;
  await page.clock.fastForward(10000);
  await expect(
    page.getByText(
      /Gagal memperbarui status\. Data terakhir tetap ditampilkan/,
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Menampilkan 1 dari 32 peserta", { exact: true }),
  ).toBeVisible();
  state.rosterFailure = false;
  await page.clock.fastForward(10000);
  await expect(
    page.getByText(
      /Gagal memperbarui status\. Data terakhir tetap ditampilkan/,
    ),
  ).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toHaveValue("32");
});

test("dialog dapat ditutup dengan Escape dan mengembalikan fokus", async ({
  page,
}) => {
  await mockTeacher(page);
  await page.getByRole("tab", { name: "Paket soal", exact: true }).click();
  const trigger = page.getByRole("button", {
    name: "Tinjau paket soal",
    exact: true,
  });
  await trigger.click();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    await expect
      .poll(() =>
        page.evaluate(
          () => !!document.activeElement?.closest('[role="dialog"]'),
        ),
      )
      .toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("monitoring memilih sesi aktif ketika sesi terbaru diarsipkan", async ({
  page,
}) => {
  await mockTeacher(page, true);
  await expect(
    page.getByRole("combobox", { name: "Sesi ujian", exact: true }),
  ).toContainText("CONTOH01");
  await page.getByRole("combobox", { name: "Sesi ujian", exact: true }).click();
  await expect(page.getByRole("option", { name: /ARSIP001/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(
    page
      .getByRole("button", { name: "Tindakan Siswa Contoh 1", exact: true })
      .filter({ visible: true }),
  ).toBeVisible();
});
