import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import ExcelJS from "exceljs";
import AxeBuilder from "@axe-core/playwright";
const origin = "http://127.0.0.1:3122";
const suffix = () => crypto.randomUUID().slice(0, 8);
async function api(request: APIRequestContext, path: string, data?: unknown) {
  const response =
    data === undefined
      ? await request.get("/api" + path)
      : await request.post("/api" + path, {
          data,
          headers: { Origin: origin },
        });
  const result = await response.json();
  expect(response.status(), JSON.stringify(result)).toBeLessThan(300);
  return result;
}
async function login(
  page: Page,
  path = "/guru",
  username?: string,
  password?: string,
) {
  await page.goto(path);
  await expect(
    page.getByLabel("Kata sandi guru", { exact: true }),
  ).toBeEnabled();
  if (username)
    await page.getByLabel("Username", { exact: false }).fill(username);
  const secret =
    password ??
    (await readFile(".private/teacher-qa.txt", "utf8")).match(
      /Kata sandi: (.+)/,
    )![1];
  await page.getByLabel("Kata sandi guru", { exact: true }).fill(secret);
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await expect(
    page.getByRole("navigation", { name: "Modul guru" }),
  ).toBeVisible();
}
async function packageFixture(request: APIRequestContext, title: string) {
  return api(request, "/teacher/banks", {
    title,
    subject: "Matematika",
    classroom: "IV-A",
    duration: 30,
    questions: [
      {
        id: "pg",
        number: 1,
        type: "Pilihan ganda",
        prompt: "Pilih bilangan genap.",
        options: ["2", "3"],
        maxScore: 1,
        media: [],
      },
      {
        id: "essay1",
        number: 2,
        type: "Uraian",
        prompt: "Jelaskan jawaban pertama.",
        options: [],
        maxScore: 5,
        media: [],
      },
      {
        id: "essay2",
        number: 3,
        type: "Uraian",
        prompt: "Jelaskan jawaban kedua.",
        options: [],
        maxScore: 5,
        media: [],
      },
    ],
    answerKey: {
      pg: { correctIndex: 0 },
      essay1: { rubric: "Maksimal 5 poin." },
      essay2: { rubric: "Maksimal 5 poin." },
    },
  });
}

test("Excel master, reuse roster, duplikasi dan arsip memakai API PostgreSQL nyata", async ({
  page,
}) => {
  await login(page, "/guru/kelas");
  const token = suffix(),
    prefix = "UI-" + token;
  const workbook = new ExcelJS.Workbook(),
    sheet = workbook.addWorksheet("Kelas");
  sheet.addRows([
    ["Nomor", "Nama", "Kelas"],
    [prefix + "1", "Siswa UI Pertama", "IV-A"],
    [prefix + "2", "Siswa UI Kedua", "IV-A"],
  ]);
  const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
  await page.getByLabel("Berkas Excel siswa", { exact: true }).setInputFiles({
    name: "siswa-contoh.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: bytes,
  });
  await expect(page.getByText(/Pratinjau 2 siswa; 0 baris/)).toBeVisible();
  await page
    .getByRole("button", { name: "Simpan 2 siswa ke kelas IV-A", exact: true })
    .click();
  await expect(
    page.getByText("Impor siswa diterima server.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("textbox", { name: "Cari siswa master" }).fill(prefix);
  await expect(
    page.getByRole("cell", { name: "Siswa UI Pertama", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Berkas Excel siswa", { exact: true }).setInputFiles({
    name: "duplikat-contoh.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: bytes,
  });
  await expect(page.getByText(/Pratinjau 2 siswa; 2 baris/)).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Simpan 2 siswa ke kelas IV-A",
      exact: true,
    }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Batalkan pratinjau", exact: true })
    .click();
  await page.getByRole("link", { name: "Monitoring", exact: true }).click();
  await page
    .getByRole("button", { name: "Buat sesi ujian", exact: true })
    .click();
  await page
    .getByRole("checkbox", {
      name: "Gunakan roster master kelas paket ini",
      exact: true,
    })
    .check();
  await expect(page.getByText(/siswa aktif siap digunakan/)).toBeVisible();
  await page
    .getByRole("button", { name: "Buat sesi dan kartu akses", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Simpan kartu akses peserta" }),
  ).toContainText("Siswa UI Pertama");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Sesi ujian", exact: true }).click();
  await page
    .getByRole("button", { name: "Duplikasi sesi", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Buat sesi baru dan PIN", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Simpan kartu akses peserta" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Arsipkan sesi", exact: true })
    .click();
  await page.getByRole("button", { name: "Konfirmasi", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Status arsip sesi", exact: true })
    .click();
  await page.getByRole("option", { name: "Arsip", exact: true }).click();
  await expect(
    page.locator('[data-slot="badge"]').filter({ hasText: /^Arsip$/ }),
  ).toBeVisible();
});

test("bank soal UI membuat paket, mengunggah gambar dan menjaga versi sesi lama", async ({
  page,
}) => {
  await login(page, "/guru/bank-soal");
  const title = "Uji UI Bank " + suffix();
  await page
    .getByRole("button", { name: "Buat paket soal", exact: true })
    .click();
  await page.getByLabel("Nama paket", { exact: true }).fill(title);
  await page
    .getByLabel("Pertanyaan soal 1", { exact: true })
    .fill("Pertanyaan versi pertama");
  for (const [i, name] of ["A", "B", "C", "D"].entries())
    await page
      .getByLabel("Pilihan " + name, { exact: true })
      .fill("Pilihan " + (i + 1));
  await page.getByRole("button", { name: "Tambah soal", exact: true }).click();
  await page.getByRole("combobox", { name: "Jenis soal", exact: true }).click();
  await page.getByRole("option", { name: "Uraian", exact: true }).click();
  await page
    .getByLabel("Pertanyaan soal 2", { exact: true })
    .fill("Jelaskan alasanmu");
  await page
    .getByLabel("Rubrik penilaian", { exact: true })
    .fill("Jawaban jelas dengan contoh.");
  await page.getByLabel("Bobot maksimum", { exact: true }).fill("10");
  await page
    .getByRole("button", { name: "Simpan paket pertama", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: title, exact: true }),
  ).toBeVisible();
  const bank = (await api(page.request, "/teacher/banks")).find(
    (b: { title: string }) => b.title === title,
  );
  const source = await api(page.request, "/teacher/sessions", {
    examId: bank.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Snapshot UI" }],
  });
  const card = page
    .locator("[data-slot=card]")
    .filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await card
    .getByRole("button", { name: "Edit / pratinjau", exact: true })
    .click();
  await page.getByRole("button", { name: "1", exact: true }).click();
  await page
    .getByLabel("Pertanyaan soal 1", { exact: true })
    .fill("Pertanyaan versi kedua");
  await page.getByLabel("Gambar soal", { exact: true }).setInputFiles({
    name: "contoh.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(
    page.getByAltText("Gambar soal 1", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Simpan versi baru", exact: true })
    .click();
  await expect(card.getByText("Versi 2", { exact: true })).toBeVisible();
  const old = await api(page.request, "/teacher/banks/" + bank.id);
  expect(old.questions[0].prompt).toBe("Pertanyaan versi pertama");
  expect(
    (await api(page.request, "/teacher/sessions")).find(
      (s: { id: string }) => s.id === source.id,
    ).exam_id,
  ).toBe(bank.id);
});

test("halaman koreksi memulihkan konflik, melindungi draft, mengekspor hasil dan membuat remedial", async ({
  page,
  browser,
}) => {
  await login(page);
  const bank = await packageFixture(page.request, "Uji UI Koreksi " + suffix());
  const session = await api(page.request, "/teacher/sessions", {
    examId: bank.id,
    duration: 30,
    participants: [
      { code: "01", name: "Siswa Koreksi Satu" },
      { code: "02", name: "Siswa Koreksi Dua" },
    ],
  });
  await api(page.request, `/teacher/sessions/${session.id}/status`, {
    status: "open",
  });
  const ids = [];
  for (const p of session.credentials) {
    const context = await browser.newContext({ baseURL: origin });
    await api(context.request, "/exam/join", {
      sessionCode: session.code,
      participantCode: p.code,
      pin: p.pin,
    });
    const attempt = await api(context.request, "/attempts/start", {});
    const saved = await api(
      context.request,
      `/attempts/${attempt.id}/answers`,
      {
        revision: 0,
        answers: {
          pg: "1",
          essay1: "Jawaban contoh pertama",
          essay2: "Jawaban contoh kedua",
        },
        flagged: [],
      },
    );
    await api(context.request, `/attempts/${attempt.id}/submit`, {
      revision: saved.revision,
      answers: saved.answers,
      flagged: [],
      idempotencyKey: crypto.randomUUID(),
    });
    ids.push(attempt.id);
    await context.close();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/guru/koreksi?session=${session.id}&attempt=${ids[0]}`);
  const score = page.getByLabel("Skor soal 2 (0–5)", { exact: true });
  await expect(score).toBeInViewport();
  await page.screenshot({
    path: ".local/module-verification/koreksi-desktop.png",
    fullPage: true,
  });
  await score.fill("4");
  await api(page.request, `/teacher/attempts/${ids[0]}/grade`, {
    gradeRevision: 0,
    manual: {
      essay1: { score: 3, note: "Guru lain" },
      essay2: { score: 5, note: "Nilai terbaru" },
    },
  });
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Muat versi server untuk rekonsiliasi",
      exact: true,
    })
    .click();
  await page.getByRole("radio", { name: /Perubahan saya: 4/ }).check();
  await page
    .getByRole("button", { name: "Terapkan pilihan rekonsiliasi", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await expect(
    page.getByText("Koreksi diterima server.", { exact: true }),
  ).toBeVisible();
  expect(
    (await api(page.request, "/teacher/attempts/" + ids[0])).manual.essay2
      .score,
  ).toBe(5);
  await score.fill("2");
  await page
    .getByRole("link", { name: "Siswa berikutnya", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Tutup tanpa menyimpan koreksi?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Kembali ke koreksi", exact: true })
    .click();
  await expect(score).toHaveValue("2");
  await page
    .getByRole("link", { name: "Siswa berikutnya", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Buang perubahan", exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(ids[1]));
  await expect(score).toHaveValue("");
  await score.fill("0");
  await page
    .getByRole("button", { name: "Soal berikutnya", exact: true })
    .click();
  await page.getByLabel("Skor soal 3 (0–5)", { exact: true }).fill("0");
  await page
    .getByRole("button", { name: "Simpan koreksi ke server", exact: true })
    .click();
  await expect(
    page.getByText("Koreksi diterima server.", { exact: true }),
  ).toBeVisible();
  await api(page.request, `/teacher/sessions/${session.id}/status`, {
    status: "closed",
  });
  await page.goto("/guru/hasil?session=" + session.id);
  await expect(
    page.getByRole("heading", { name: "Hasil dan laporan", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pratinjau rekap lengkap", exact: true })
    .click();
  const recapPreview = page.getByRole("dialog");
  await expect(recapPreview).toBeVisible();
  await expect(recapPreview.getByText("Soal 01", { exact: true })).toBeVisible();
  await expect(
    recapPreview.getByRole("heading", { name: "Pilih bilangan genap." }),
  ).toBeVisible();
  await expect(
    recapPreview.getByText("Jawaban contoh pertama", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(recapPreview).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Unduh Excel kelas", exact: true })
    .click();
  const excel = await download;
  await mkdir(".local/module-verification", { recursive: true });
  await excel.saveAs(".local/module-verification/rekap-ui.xlsx");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(".local/module-verification/rekap-ui.xlsx");
  expect(wb.getWorksheet("Rekap nilai")!.getCell("G3").value).toBe(0);
  const detailedDownload = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Unduh Excel lengkap", exact: true })
    .click();
  const detailedExcel = await detailedDownload;
  await detailedExcel.saveAs(".local/module-verification/rekap-lengkap-ui.xlsx");
  const detailedWb = new ExcelJS.Workbook();
  await detailedWb.xlsx.readFile(
    ".local/module-verification/rekap-lengkap-ui.xlsx",
  );
  const summarySheet = detailedWb.getWorksheet("Rekap nilai")!;
  expect(summarySheet.getCell("J1").value).toBe("01");
  expect(summarySheet.getCell("J2").value).toBe("B. 3");
  expect(summarySheet.getCell("L1").value).toBe("03");
  expect(summarySheet.getCell("L2").value).toBe("Jawaban contoh kedua");
  const answerSheet = detailedWb.getWorksheet("Jawaban per soal")!;
  expect(answerSheet.getCell("D2").value).toBe(1);
  expect(answerSheet.getCell("G2").value).toBe("B. 3");
  expect(answerSheet.getCell("D3").value).toBe(2);
  expect(answerSheet.getCell("G3").value).toBe("Jawaban contoh pertama");
  const pdfDownload = page.waitForEvent("download");
  await page
    .getByRole("button", {
      name: "PDF individual Siswa Koreksi Dua",
      exact: true,
    })
    .click();
  await (await pdfDownload).saveAs(".local/module-verification/hasil-ui.pdf");
  await page.goto("/guru/sesi");
  await page
    .getByRole("textbox", { name: "Cari sesi", exact: true })
    .fill(session.code);
  await page
    .getByRole("button", { name: "Buat remedial", exact: true })
    .click();
  await page
    .getByRole("checkbox", { name: "02 · Siswa Koreksi Dua", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Buat sesi baru dan PIN", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Simpan kartu akses peserta" }),
  ).toBeVisible();
  const report = await api(
    page.request,
    `/teacher/sessions/${session.id}/results`,
  );
  expect(report.results[1].value).toBe(0);
  const all = await api(page.request, "/teacher/sessions");
  const remedial = all.find(
    (s: { parent_id: string; kind: string }) =>
      s.parent_id === session.id && s.kind === "remedial",
  );
  const history = await api(
    page.request,
    `/teacher/sessions/${remedial.id}/results`,
  );
  expect(history.results[0].history[0].value).toBe(0);
});

test("halaman modul responsif dan pemeriksaan aksesibilitas otomatis", async ({
  page,
}) => {
  await login(page, "/guru/kelas");
  for (const path of [
    "/guru/kelas",
    "/guru/bank-soal",
    "/guru/sesi",
    "/guru/hasil",
    "/guru/akun",
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("navigation", { name: "Modul guru" }),
    ).toBeVisible();
    await page.waitForFunction(
      () =>
        !Array.from(document.querySelectorAll("[role=status]")).some((e) =>
          e.textContent?.startsWith("Memuat"),
        ),
    );
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const accessibility = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(accessibility.violations).toEqual([]);
      await page.screenshot({
        path: `.local/module-verification/${path.split("/").pop()}-${width}.png`,
        fullPage: true,
        animations: "disabled",
      });
    }
  }
});

test("akun guru individual dapat dibuat, login, dan hanya melihat penugasan sendiri", async ({
  page,
  browser,
}) => {
  await login(page, "/guru/akun");
  const username = "ui-guru-" + suffix();
  const password = "Uji-akun-individual-12345";
  const name = "Guru UI " + suffix();
  await page
    .getByRole("button", { name: "Tambah akun guru", exact: true })
    .click();
  await page.getByLabel("Nama guru", { exact: true }).fill(name);
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Kata sandi awal", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Simpan akun dan penugasan", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("cell", { name: new RegExp(username) }),
  ).toBeVisible();
  const context = await browser.newContext({ baseURL: origin });
  try {
    const teacher = await context.newPage();
    await login(teacher, "/guru/akun", username, password);
    await expect(
      teacher.getByRole("heading", { name: "Penugasan saya", exact: true }),
    ).toBeVisible();
    await expect(
      teacher.getByText("IV-A · Matematika", { exact: true }),
    ).toBeVisible();
    await expect(
      teacher.getByRole("button", { name: "Tambah akun guru", exact: true }),
    ).toHaveCount(0);
    const denial = await teacher.request.get("/api/teacher/accounts");
    expect(denial.status()).toBe(403);
    const current = await api(teacher.request, "/teacher/me");
    expect(current.name).toBe(name);
  } finally {
    await context.close();
  }
});
