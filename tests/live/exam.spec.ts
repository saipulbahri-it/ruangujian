import { test, expect, type APIRequestContext } from "@playwright/test";
import { readFile, mkdir } from "node:fs/promises";
import postgres from "postgres";
import { resolveTestDatabaseUrl } from "../../scripts/test-database";

const origin = `http://127.0.0.1:${process.env.LIVE_TEST_FRONTEND_PORT ?? 8788}`;
async function teacherLogin(request: APIRequestContext) {
  const password = (await readFile(".private/teacher-qa.txt", "utf8")).match(
    /Kata sandi: (.+)/,
  )![1];
  const response = await request.post("/api/teacher/login", {
    data: { password },
    headers: { Origin: origin },
  });
  expect(response.status(), await response.text()).toBe(200);
}
async function post(request: APIRequestContext, path: string, data: unknown) {
  return request.post(`/api${path}`, { data, headers: { Origin: origin } });
}
async function setup(request: APIRequestContext, count = 2) {
  await teacherLogin(request);
  const e = await request.get("/api/teacher/exams");
  expect(e.status()).toBe(200);
  const exam = (await e.json()).find(
    (item: { questionCount: number }) => item.questionCount === 40,
  );
  expect(exam, "Paket 40 soal asli tersedia di QA").toBeTruthy();
  const r = await post(request, "/teacher/sessions", {
    examId: exam.id,
    duration: 90,
    participants: Array.from({ length: count }, (_, i) => ({
      code: String(i + 1).padStart(2, "0"),
      name: `Peserta Uji ${i + 1}`,
    })),
  });
  expect(r.status(), await r.text()).toBe(201);
  const session = await r.json();
  return { exam, session };
}
test("isolasi database uji: target produksi ditolak", () => {
  const previous = process.env.TEST_DATABASE_URL;
  try {
    process.env.TEST_DATABASE_URL =
      "postgres://postgres.hyegkcsezfiawhudctor:contoh@aws-1-ap-southeast-1.pooler.supabase.com:6543/postgres";
    expect(() => resolveTestDatabaseUrl()).toThrow(/produksi/i);
    process.env.TEST_DATABASE_URL =
      "postgres://postgres:contoh@db.contoh.supabase.co:5432/postgres";
    expect(() => resolveTestDatabaseUrl()).toThrow(/Supabase produksi/i);
    process.env.TEST_DATABASE_URL = "postgres://dev@127.0.0.1:55436/postgres";
    expect(() => resolveTestDatabaseUrl()).toThrow(/ruang_ujian_qa/);
    delete process.env.TEST_DATABASE_URL;
    expect(new URL(resolveTestDatabaseUrl()).hostname).toBe("127.0.0.1");
  } finally {
    if (previous === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = previous;
  }
});
test("API nyata: auth, batas peserta, snapshot, revisi, retry submit, koreksi dan publikasi", async ({
  request,
  playwright,
}) => {
  const { exam, session } = await setup(request);
  const s1 = await playwright.request.newContext({ baseURL: origin });
  const s2 = await playwright.request.newContext({ baseURL: origin });
  expect((await s1.get("/api/teacher/exams")).status()).toBe(401);
  const join = async (
    client: APIRequestContext,
    pin: string,
    participantCode: string,
    code = session.code,
  ) =>
    post(client, "/exam/join", {
      sessionCode: code,
      participantCode,
      pin,
    });
  expect((await join(s1, "000000", "01")).status()).toBe(401);
  expect((await join(s1, session.credentials[0].pin, "01")).status()).toBe(409);
  expect(
    (
      await post(request, `/teacher/sessions/${session.id}/status`, {
        status: "open",
      })
    ).status(),
  ).toBe(200);
  expect((await join(s1, session.credentials[0].pin, "01")).status()).toBe(200);
  expect((await join(s2, session.credentials[1].pin, "02")).status()).toBe(200);
  const start = await post(s1, "/attempts/start", {});
  expect(start.status(), await start.text()).toBe(200);
  const attempt = await start.json();
  expect(attempt.questions).toHaveLength(40);
  expect(attempt.questions[3].media).toHaveLength(1);
  expect(attempt.questions[38].prompt).toContain("Beni ingin bermain");
  expect(attempt).not.toHaveProperty("answerKey");
  expect(JSON.stringify(attempt)).not.toContain("correctIndex");
  expect((await s2.get(`/api/attempts/${attempt.id}`)).status()).toBe(404);
  expect(
    (await s2.get(`/api/media/${attempt.questions[3].media[0].id}`)).status(),
  ).toBe(404);
  const media = await s1.get(`/api/media/${attempt.questions[3].media[0].id}`);
  expect(media.status()).toBe(200);
  expect(media.headers()["content-type"]).toBe("image/jpeg");
  expect(
    (
      await post(s1, `/attempts/${attempt.id}/answers`, {
        revision: 0,
        answers: { "not-a-question": "0" },
        flagged: [],
      })
    ).status(),
  ).toBe(400);
  const saved = await post(s1, `/attempts/${attempt.id}/answers`, {
    revision: 0,
    answers: { "pancasila-01": "1" },
    flagged: ["pancasila-02"],
  });
  expect(saved.status(), await saved.text()).toBe(200);
  expect((await saved.json()).revision).toBe(1);
  expect(
    (
      await post(s1, `/attempts/${attempt.id}/answers`, {
        revision: 0,
        answers: { "pancasila-01": "2" },
        flagged: [],
      })
    ).status(),
  ).toBe(409);
  const body = {
    revision: 1,
    answers: { "pancasila-01": "1", "pancasila-31": "Merapikan" },
    flagged: [],
    idempotencyKey: crypto.randomUUID(),
  };
  const final = await post(s1, `/attempts/${attempt.id}/submit`, body);
  expect(final.status(), await final.text()).toBe(200);
  const receipt = (await final.json()).receipt;
  expect(receipt.id).toBeTruthy();
  const retry = await post(s1, `/attempts/${attempt.id}/submit`, body);
  expect(retry.status()).toBe(200);
  expect((await retry.json()).receipt.id).toBe(receipt.id);
  expect(
    (
      await post(s1, `/attempts/${attempt.id}/submit`, {
        ...body,
        answers: { "pancasila-01": "2" },
      })
    ).status(),
  ).toBe(409);
  const a2 = await post(s2, "/attempts/start", {});
  const attempt2 = await a2.json();
  expect(a2.status()).toBe(200);
  expect(
    (
      await post(request, `/teacher/sessions/${session.id}/status`, {
        status: "closed",
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await post(s2, `/attempts/${attempt2.id}/submit`, {
        revision: 0,
        answers: {},
        flagged: [],
        idempotencyKey: crypto.randomUUID(),
      })
    ).status(),
  ).toBe(409);
  expect(
    (await post(s2, `/attempts/${attempt2.id}/finalize-expired`, {})).status(),
  ).toBe(200);
  expect(
    (
      await post(request, `/teacher/sessions/${session.id}/publish`, {})
    ).status(),
  ).toBe(400);
  for (const id of [attempt.id, attempt2.id]) {
    const data = await (
      await request.get(`/api/teacher/attempts/${id}`)
    ).json();
    expect(data.questions).toHaveLength(40);
    const manual = Object.fromEntries(
      data.questions
        .filter((q: { type: string }) => q.type !== "Pilihan ganda")
        .map((q: { id: string }) => [
          q.id,
          { score: 0, note: "Diperiksa saat uji" },
        ]),
    );
    const grade = await post(request, `/teacher/attempts/${id}/grade`, {
      gradeRevision: data.gradeRevision,
      manual,
    });
    expect(grade.status(), await grade.text()).toBe(200);
  }
  const publish = await post(
    request,
    `/teacher/sessions/${session.id}/publish`,
    {},
  );
  expect(publish.status(), await publish.text()).toBe(200);
  const publishedDelete = await request.delete(
    `/api/teacher/sessions/${session.id}/delete`,
    { headers: { Origin: origin } },
  );
  expect(publishedDelete.status(), await publishedDelete.text()).toBe(400);
  const result = await s1.get(`/api/attempts/${attempt.id}`);
  expect((await result.json()).result.score).toBe(1);
  const exported = await request.get(
    `/api/teacher/sessions/${session.id}/export`,
  );
  expect(exported.status()).toBe(200);
  expect((await exported.json()).attempts).toHaveLength(2);
  expect(
    (
      await post(request, `/teacher/sessions/${session.id}/status`, {
        status: "open",
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await post(request, `/teacher/sessions/${session.id}/unpublish`, {})
    ).status(),
  ).toBe(200);
  const deleted = await request.delete(
    `/api/teacher/sessions/${session.id}/delete`,
    { headers: { Origin: origin } },
  );
  expect(deleted.status(), await deleted.text()).toBe(200);
  expect(
    (await request.get("/api/teacher/sessions")).json(),
  ).resolves.not.toEqual(
    expect.arrayContaining([expect.objectContaining({ id: session.id })]),
  );
  expect(
    (await join(s1, session.credentials[0].pin, "01", "11111111")).status(),
  ).toBe(401);
  await s1.dispose();
  await s2.dispose();
  expect(exam.questionCount).toBe(40);
});

test("ujian siswa browser: 40 soal asli, gambar, offline, refresh dan bukti server", async ({
  page,
  request,
}) => {
  const { session } = await setup(request, 1);
  await post(request, `/teacher/sessions/${session.id}/status`, {
    status: "open",
  });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.goto("/");
  await page.getByLabel("Kode ujian", { exact: true }).fill(session.code);
  await page.getByLabel("Nomor kamu", { exact: true }).fill("01");
  await page
    .getByLabel("PIN dari guru", { exact: true })
    .fill(session.credentials[0].pin);
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await page.getByRole("button", { name: "Mulai ujian", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Setiap masyarakat/ }),
  ).toBeVisible();
  await page.getByRole("radio").nth(1).check();
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toContainText("Jawaban tersimpan", {
    timeout: 15000,
  });
  await page.reload();
  await expect(page.getByText("Soal 2 dari 40", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Nomor soal", exact: true }).click();
  await page.getByRole("button", { name: "Soal 1, dijawab", exact: true }).click();
  await expect(page.getByRole("radio").nth(1)).toBeChecked();
  await page.getByRole("button", { name: "Nomor soal", exact: true }).click();
  await page
    .getByRole("button", { name: "Soal 4, kosong", exact: true })
    .click();
  await expect(page.getByRole("img")).toBeVisible();
  await page.getByRole("radio").nth(1).check();
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toContainText("Jawaban tersimpan", {
    timeout: 15000,
  });
  await mkdir(".local/qa-live", { recursive: true });
  await page.screenshot({
    path: ".local/qa-live/soal-gambar-mobile.png",
    fullPage: true,
  });
  await page.context().setOffline(true);
  await page.getByLabel("Aku belum yakin").check();
  await expect(
    page.getByRole("main").getByRole("alert").filter({
      hasText: "Belum tersambung ke internet",
    }),
  ).toBeVisible({ timeout: 15000 });
  await page.context().setOffline(false);
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toContainText("Jawaban tersimpan", {
    timeout: 15000,
  });
  await page
    .getByRole("button", { name: "Periksa jawaban", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Kirim sekarang", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Jawabanmu sudah dikirim", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Jawabanmu sudah dikirim", exact: true }),
  ).toBeVisible();
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((item) =>
      item.startsWith("ruang-ujian:live:"),
    );
    if (!key) throw new Error("Salinan lokal tidak ditemukan");
    const draft = JSON.parse(localStorage.getItem(key)!);
    draft.answers["pancasila-31"] = "Jawaban lokal tambahan";
    localStorage.setItem(key, JSON.stringify(draft));
  });
  await page.reload();
  await page.getByText("Lihat bukti dan hasil", { exact: true }).click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Unduh salinan lokal" }).click();
  const download = await downloadPromise;
  const saved = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(saved.answers["pancasila-01"]).toBe("1");
  expect(saved.answers["pancasila-04"]).toBe("1");
  expect(saved.answers["pancasila-31"]).toBe("Jawaban lokal tambahan");
  expect(saved.flagged).toContain("pancasila-04");
  await page.screenshot({
    path: ".local/qa-live/bukti-pengumpulan-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});

test("autosave tidak mematikan textarea atau melepas fokus pengetikan", async ({
  page,
  request,
}) => {
  const { session } = await setup(request, 1);
  await post(request, `/teacher/sessions/${session.id}/status`, {
    status: "open",
  });
  await page.route("**/api/attempts/*/answers", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await route.continue();
  });
  await page.goto("/");
  await page.getByLabel("Kode ujian", { exact: true }).fill(session.code);
  await page.getByLabel("Nomor kamu", { exact: true }).fill("01");
  await page
    .getByLabel("PIN dari guru", { exact: true })
    .fill(session.credentials[0].pin);
  await page.getByRole("button", { name: "Masuk ujian", exact: true }).click();
  await page.getByRole("button", { name: "Mulai ujian", exact: true }).click();
  await page.getByRole("button", { name: "Nomor soal", exact: true }).click();
  await page.getByRole("button", { name: "Soal 31, kosong" }).click();
  const answer = page.getByLabel("Jawabanmu");
  await answer.click();
  await answer.fill("Jawaban awal");
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toContainText("Sedang menyimpan jawaban…", {
    timeout: 5000,
  });
  await expect(answer).toBeEnabled();
  await expect(answer).toBeFocused();
  await page.keyboard.type(" — masih bisa diketik");
  await expect(answer).toHaveValue("Jawaban awal — masih bisa diketik");
  await expect(page.getByRole("status", { name: "Penyimpanan jawaban" })).toContainText("Jawaban tersimpan", {
    timeout: 15000,
  });
  await expect(answer).toBeFocused();
});

test("CSRF, submit bersamaan, batas waktu dan pencabutan PIN", async ({
  request,
  playwright,
}) => {
  const { session } = await setup(request, 1);
  const csrf = await request.post(
    `/api/teacher/sessions/${session.id}/status`,
    { data: { status: "open" }, headers: { Origin: "https://example.org" } },
  );
  expect(csrf.status()).toBe(403);
  await post(request, `/teacher/sessions/${session.id}/status`, {
    status: "open",
  });
  const openDelete = await request.delete(
    `/api/teacher/sessions/${session.id}/delete`,
    { headers: { Origin: origin } },
  );
  expect(openDelete.status(), await openDelete.text()).toBe(400);
  const student = await playwright.request.newContext({ baseURL: origin });
  await post(student, "/exam/join", {
    sessionCode: session.code,
    participantCode: "01",
    pin: session.credentials[0].pin,
  });
  const attempt = await (await post(student, "/attempts/start", {})).json();
  const payload = {
    revision: 0,
    answers: { "pancasila-01": "1" },
    flagged: [],
    idempotencyKey: crypto.randomUUID(),
  };
  const submissions = await Promise.all([
    post(student, `/attempts/${attempt.id}/submit`, payload),
    post(student, `/attempts/${attempt.id}/submit`, payload),
  ]);
  expect(submissions.map((r) => r.status())).toEqual([200, 200]);
  const receipts = await Promise.all(
    submissions.map(async (r) => (await r.json()).receipt.id),
  );
  expect(receipts[0]).toBe(receipts[1]);
  const reset = await post(
    request,
    `/teacher/participants/${session.credentials[0].id}/reset-pin`,
    {},
  );
  expect(reset.status()).toBe(200);
  expect((await student.get(`/api/attempts/${attempt.id}`)).status()).toBe(401);
  const { session: timed } = await setup(request, 1);
  await post(request, `/teacher/sessions/${timed.id}/status`, {
    status: "open",
  });
  await post(student, "/exam/join", {
    sessionCode: timed.code,
    participantCode: "01",
    pin: timed.credentials[0].pin,
  });
  const timedAttempt = await (
    await post(student, "/attempts/start", {})
  ).json();
  const sql = postgres(resolveTestDatabaseUrl());
  try {
    await sql`UPDATE ruang_ujian.attempts SET ends_at=1 WHERE id=${timedAttempt.id}`;
  } finally {
    await sql.end();
  }
  const late = await post(student, `/attempts/${timedAttempt.id}/answers`, {
    revision: 0,
    answers: { "pancasila-01": "1" },
    flagged: [],
  });
  expect(late.status()).toBe(409);
  const finish = await post(
    student,
    `/attempts/${timedAttempt.id}/finalize-expired`,
    {},
  );
  expect(finish.status()).toBe(200);
  expect((await finish.json()).receipt.answered).toBe(0);
  await student.dispose();
});

test("guru browser: login, tinjau kunci terlindung, buat sesi, akses dan monitoring", async ({
  page,
}) => {
  const password = (await readFile(".private/teacher-qa.txt", "utf8")).match(
    /Kata sandi: (.+)/,
  )![1];
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/guru");
  await page.getByLabel("Kata sandi guru", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "Masuk sebagai guru", exact: true })
    .click();
  await page.getByRole("tab", { name: "Paket soal", exact: true }).click();
  await page
    .getByRole("listitem")
    .filter({
      has: page.getByRole("heading", {
        name: "SAS Ganjil Pendidikan Pancasila IV-A 2026/2027",
        exact: true,
      }),
    })
    .getByRole("button", { name: "Tinjau paket soal", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("40.");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Buat sesi ujian", exact: true })
    .click();
  await page
    .getByLabel("Daftar peserta", { exact: true })
    .fill("UAT01|Peserta uji antarmuka");
  await page
    .getByRole("button", { name: "Buat sesi dan kartu akses", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Simpan kartu akses peserta",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("tab", { name: "Pengaturan sesi", exact: true }).click();
  await page.getByRole("button", { name: "Buka sesi", exact: true }).click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await expect(page.getByText(/Sedang dibuka/)).toBeVisible();
  await page.screenshot({
    path: ".local/qa-live/guru-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Tutup sesi", exact: true }).click();
  await page.getByRole("button", { name: "Lanjutkan", exact: true }).click();
  await expect(page.getByText(/Ditutup/)).toBeVisible();
  await page.getByRole("button", { name: "Keluar guru", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Masuk ruang guru", exact: true }),
  ).toBeVisible();
});

test("database privat: anon tidak dapat membaca tabel, semua RLS aktif", async () => {
  const sql = postgres(resolveTestDatabaseUrl());
  try {
    const rows =
      await sql`SELECT relname,relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ruang_ujian' AND c.relkind='r'`;
    expect(rows.length).toBeGreaterThan(7);
    expect(rows.every((r) => r.relrowsecurity)).toBeTruthy();
    const [access] =
      await sql`SELECT has_schema_privilege('anon','ruang_ujian','USAGE') AS anon,has_schema_privilege('authenticated','ruang_ujian','USAGE') AS authenticated`;
    expect(access.anon).toBe(false);
    expect(access.authenticated).toBe(false);
  } finally {
    await sql.end();
  }
});
