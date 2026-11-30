import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { Database } from "../../server/database";
import { handle, type Env } from "../../server/api";
import { resolveTestDatabaseUrl } from "../../scripts/test-database";
import { prepareLegacyAccessCards } from "../../server/access-card-pins";

let sql: postgres.Sql<{ bigint: number }>,
  env: Env,
  ownerCookie = "";
const origin = "http://127.0.0.1:8788";
async function call(
  path: string,
  data?: unknown,
  cookie = ownerCookie,
  method = data === undefined ? "GET" : "POST",
) {
  return handle(
    new Request(origin + "/api" + path, {
      method,
      headers: {
        Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(data === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    }),
    env,
  );
}
async function ok(path: string, data?: unknown, cookie = ownerCookie) {
  const r = await call(path, data, cookie);
  const result = await r.json();
  expect(r.status, JSON.stringify(result)).toBeLessThan(300);
  return result;
}
const questions = [
  {
    id: "mc",
    number: 1,
    type: "Pilihan ganda",
    prompt: "Pilih bilangan genap.",
    options: ["2", "3"],
    maxScore: 2,
    media: [],
  },
  {
    id: "essay",
    number: 2,
    type: "Uraian",
    prompt: "Jelaskan jawabanmu.",
    options: [],
    maxScore: 10,
    media: [],
  },
];
async function createBank(subject = "Matematika", classroom = "IV-A") {
  return ok("/teacher/banks", {
    title: "Uji modul " + crypto.randomUUID().slice(0, 8),
    subject,
    classroom,
    duration: 30,
    questions,
    answerKey: {
      mc: { correctIndex: 0 },
      essay: { rubric: "Penjelasan dengan contoh, maksimal 10 poin." },
    },
  });
}
test.beforeAll(async () => {
  const vars = Object.fromEntries(
    (await readFile(".private/qa.vars", "utf8"))
      .trim()
      .split("\n")
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i), l.slice(i + 1)];
      }),
  );
  sql = postgres(resolveTestDatabaseUrl(), {
    max: 5,
    prepare: false,
    types: {
      bigint: {
        to: 20,
        from: [20],
        serialize: (v: unknown) => String(v),
        parse: Number,
      },
    },
  });
  env = {
    DB: new Database(sql as never, sql as never),
    APP_ORIGIN: origin,
    AUTH_SECRET: vars.AUTH_SECRET,
    ACCESS_CARD_KEY: "11".repeat(32),
    TEACHER_PASSWORD_HASH: vars.TEACHER_PASSWORD_HASH,
  };
  const password = (await readFile(".private/teacher-qa.txt", "utf8")).match(
    /Kata sandi: (.+)/,
  )![1];
  const r = await call("/teacher/login", { password }, "");
  expect(r.status).toBe(200);
  ownerCookie = r.headers.get("set-cookie")!.split(";")[0];
});
test.afterAll(async () => {
  await sql?.end();
});

test("database cards stay encrypted, require the assigned teacher, and follow PIN resets and duplicate sessions", async () => {
  const bank = await createBank();
  const session = await ok("/teacher/sessions", {
    examId: bank.id, duration: 30,
    participants: [{ code: "01", name: "Peserta kartu sintetis" }, { code: "02", name: "Peserta kedua sintetis" }],
  });
  const endpoint = `/teacher/sessions/${session.id}/access-cards`;
  const stored = await sql`SELECT id,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=${session.id} ORDER BY code`;
  expect(stored).toHaveLength(2);
  for (const row of stored) {
    expect(row.pin_ciphertext).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{44}$/);
    expect(row.pin_ciphertext).not.toBe(session.credentials.find((p: { id: string }) => p.id === row.id).pin);
  }
  const response = await call(endpoint);
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store, private");
  expect((await response.json()).credentials).toEqual(session.credentials.map(({ id, code, name, pin }: { id: string; code: string; name: string; pin: string }) => ({ id, code, name, pin })));
  expect((await call(endpoint, undefined, "")).status).toBe(401);

  const username = "card-teacher-" + crypto.randomUUID().slice(0, 8);
  const password = "Synthetic-card-password-123";
  const account = await ok("/teacher/accounts", {
    username, password, name: "Guru kartu sintetis", role: "teacher", active: 1,
    assignments: [{ classroom: "IV-A", subject: "Matematika" }],
  });
  const login = await call("/teacher/login", { username, password }, "");
  const teacherCookie = login.headers.get("set-cookie")!.split(";")[0];
  expect((await call(endpoint, undefined, teacherCookie)).status).toBe(200);
  const otherBank = await createBank("Pancasila");
  const otherSession = await ok("/teacher/sessions", { examId: otherBank.id, duration: 30, participants: [{ code: "01", name: "Di luar penugasan" }] });
  expect((await call(`/teacher/sessions/${otherSession.id}/access-cards`, undefined, teacherCookie)).status).toBe(403);

  await ok(`/teacher/sessions/${session.id}/status`, { status: "open" });
  const joined = await call("/exam/join", { sessionCode: session.code, participantCode: "01", pin: session.credentials[0].pin }, "");
  const studentCookie = joined.headers.get("set-cookie")!.split(";")[0];
  expect((await call(endpoint, undefined, studentCookie)).status).toBe(401);
  const me = await ok("/student/me", undefined, studentCookie);
  expect(JSON.stringify(me)).not.toMatch(/pin_ciphertext|pin_hash|"pin":/);
  const reset = await ok(`/teacher/participants/${session.credentials[0].id}/reset-pin`, {});
  const next = await ok(endpoint);
  expect(next.credentials[0].pin).toBe(reset.pin);
  expect((await call("/student/me", undefined, studentCookie)).status).toBe(401);
  const duplicate = await ok(`/teacher/sessions/${session.id}/duplicate`, { kind: "duplicate" });
  expect((await ok(`/teacher/sessions/${duplicate.id}/access-cards`)).credentials).toEqual(duplicate.credentials);
  const audits = await sql`SELECT action,details_json FROM ruang_ujian.audit_logs WHERE object_id=${session.id} AND action='session.access_cards_viewed'`;
  expect(audits.length).toBeGreaterThan(0);
  expect(audits.every((row) => Object.keys(JSON.parse(row.details_json)).join(",") === "participants")).toBe(true);
  expect(JSON.stringify(await ok(`/teacher/sessions/${session.id}/participants`))).not.toMatch(/pin_ciphertext|pin_hash|"pin":/);
  expect(account.id).toBeTruthy();
});

test("legacy preparation validates all active PINs, is idempotent, and never changes hashes, logins, answers or schedule", async () => {
  const bank = await createBank();
  const session = await ok("/teacher/sessions", { examId: bank.id, duration: 30, participants: [
    { code: "01", name: "Lama sintetis 1" }, { code: "02", name: "Lama sintetis 2" },
  ] });
  await ok(`/teacher/sessions/${session.id}/status`, { status: "open" });
  const joined = await call("/exam/join", { sessionCode: session.code, participantCode: "01", pin: session.credentials[0].pin }, "");
  const studentCookie = joined.headers.get("set-cookie")!.split(";")[0];
  const attempt = await ok("/attempts/start", {}, studentCookie);
  await ok(`/attempts/${attempt.id}/answers`, { revision: 0, answers: { mc: "0" }, flagged: [] }, studentCookie);
  const answers = await sql`SELECT to_jsonb(a) AS data FROM ruang_ujian.attempts a WHERE session_id=${session.id}`;
  const logins = await sql`SELECT token_hash,expires_at FROM ruang_ujian.auth_sessions WHERE participant_id=${session.credentials[0].id}`;
  await sql`UPDATE ruang_ujian.participants SET pin_ciphertext=NULL WHERE session_id=${session.id}`;
  const endpoint = `/teacher/sessions/${session.id}/access-cards`;
  expect((await call(endpoint)).status).toBe(409);
  const [before] = await sql`SELECT to_jsonb(s)-'pin_ciphertext' AS data FROM ruang_ujian.exam_sessions s WHERE id=${session.id}`;
  const hashes = await sql`SELECT id,pin_hash FROM ruang_ujian.participants WHERE session_id=${session.id} ORDER BY code`;
  const operator = { ...env, teacher: { id: null, name: "Pengelola uji", role: "admin" as const } };
  const wrong = session.credentials.map((p: { code: string; pin: string }) => ({ code: p.code, pin: p.code === "02" ? (p.pin === "000000" ? "111111" : "000000") : p.pin }));
  await expect(env.DB.transaction((DB) => prepareLegacyAccessCards({ ...operator, DB }, session.code, wrong))).rejects.toThrow(/tidak cocok/);
  expect((await sql`SELECT id FROM ruang_ujian.participants WHERE session_id=${session.id} AND pin_ciphertext IS NOT NULL`)).toHaveLength(0);
  const result = await env.DB.transaction((DB) => prepareLegacyAccessCards({ ...operator, DB }, session.code, session.credentials));
  expect(result).toEqual({ prepared: 2, participants: 2 });
  expect(await env.DB.transaction((DB) => prepareLegacyAccessCards({ ...operator, DB }, session.code, session.credentials))).toEqual({ prepared: 0, participants: 2 });
  expect((await ok(endpoint)).credentials).toEqual(session.credentials);
  expect(await sql`SELECT id,pin_hash FROM ruang_ujian.participants WHERE session_id=${session.id} ORDER BY code`).toEqual(hashes);
  const [after] = await sql`SELECT to_jsonb(s)-'pin_ciphertext' AS data FROM ruang_ujian.exam_sessions s WHERE id=${session.id}`;
  expect(after).toEqual(before);
  expect(await sql`SELECT to_jsonb(a) AS data FROM ruang_ujian.attempts a WHERE session_id=${session.id}`).toEqual(answers);
  expect(await sql`SELECT token_hash,expires_at FROM ruang_ujian.auth_sessions WHERE participant_id=${session.credentials[0].id}`).toEqual(logins);
  expect((await call("/student/me", undefined, studentCookie)).status).toBe(200);
  await expect(prepareLegacyAccessCards({ ...env, teacher: { id: "other", name: "Bukan pengelola", role: "teacher" } }, session.code, session.credentials)).rejects.toThrow(/Hanya pengelola/);
});

test("missing keys, swapped ciphertext and changed hashes fail closed without exposing PINs or silently resetting them", async () => {
  const bank = await createBank();
  const session = await ok("/teacher/sessions", { examId: bank.id, duration: 30, participants: [
    { code: "01", name: "Kartu uji 1" }, { code: "02", name: "Kartu uji 2" },
  ] });
  const endpoint = `/teacher/sessions/${session.id}/access-cards`;
  const key = env.ACCESS_CARD_KEY;
  const before = await sql`SELECT id,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=${session.id} ORDER BY code`;
  try {
    env.ACCESS_CARD_KEY = undefined;
    expect((await call(endpoint)).status).toBe(503);
    expect((await call(`/teacher/participants/${before[0].id}/reset-pin`, {})).status).toBe(503);
    expect(await sql`SELECT id,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=${session.id} ORDER BY code`).toEqual(before);
    env.ACCESS_CARD_KEY = "22".repeat(32);
    const failed = await call(endpoint);
    expect(failed.status).toBe(503);
    expect(JSON.stringify(await failed.json())).not.toContain(session.credentials[0].pin);
  } finally { env.ACCESS_CARD_KEY = key; }
  await sql`UPDATE ruang_ujian.participants SET pin_ciphertext=${before[1].pin_ciphertext} WHERE id=${before[0].id}`;
  expect((await call(endpoint)).status).toBe(503);
  await sql`UPDATE ruang_ujian.participants SET pin_ciphertext=${before[0].pin_ciphertext},pin_hash='changed-current-hash' WHERE id=${before[0].id}`;
  expect((await call(endpoint)).status).toBe(503);
});

test("akun individual membatasi paket, sesi, peserta dan pencabutan akses", async () => {
  const math = await createBank();
  const civics = await createBank("Pancasila");
  const suffix = crypto.randomUUID().slice(0, 8),
    username = "guru-" + suffix,
    password = "Kata-sandi-uji-12345";
  const account = await ok("/teacher/accounts", {
    username,
    name: "Guru Uji Modul",
    password,
    role: "teacher",
    active: 1,
    assignments: [{ classroom: "IV-A", subject: "Matematika" }],
  });
  const login = await call("/teacher/login", { username, password }, "");
  expect(login.status).toBe(200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const banks = await ok("/teacher/banks", undefined, cookie);
  expect(banks.some((b: { id: string }) => b.id === math.id)).toBe(true);
  expect(banks.some((b: { id: string }) => b.id === civics.id)).toBe(false);
  expect(
    (await call("/teacher/banks/" + civics.id, undefined, cookie)).status,
  ).toBe(403);
  expect((await call("/teacher/accounts", undefined, cookie)).status).toBe(403);
  expect(
    (await call("/teacher/students?classroom=IV-B", undefined, cookie)).status,
  ).toBe(403);
  const mine = await ok(
    "/teacher/sessions",
    {
      examId: math.id,
      duration: 30,
      participants: [{ code: "01", name: "Siswa Uji" }],
    },
    cookie,
  );
  const other = await ok("/teacher/sessions", {
    examId: civics.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Uji Lain" }],
  });
  expect(
    (
      await call(
        `/teacher/sessions/${other.id}/participants`,
        undefined,
        cookie,
      )
    ).status,
  ).toBe(403);
  expect(
    (await ok("/teacher/sessions", undefined, cookie)).some(
      (s: { id: string }) => s.id === mine.id,
    ),
  ).toBe(true);
  const oldBank = await ok("/teacher/banks/" + math.id);
  await ok("/teacher/banks/" + math.id, { ...oldBank, subject: "Pancasila" });
  expect(
    (
      await call(
        "/teacher/banks/" + math.id,
        { ...oldBank, version: 2 },
        cookie,
      )
    ).status,
  ).toBe(403);
  expect(
    (
      await call(
        "/teacher/banks/" + math.id + "/archive",
        { archived: 1 },
        cookie,
      )
    ).status,
  ).toBe(403);
  await ok("/teacher/accounts", {
    id: account.id,
    username,
    name: "Guru Uji Modul",
    role: "teacher",
    active: 0,
    assignments: [{ classroom: "IV-A", subject: "Matematika" }],
  });
  expect((await call("/teacher/exams", undefined, cookie)).status).toBe(401);
});

test("impor master menolak duplikat tanpa perubahan parsial dan memakai revisi", async () => {
  const code = "MOD-" + crypto.randomUUID().slice(0, 6),
    student = { code, name: "Siswa Contoh Modul", classroom: "IV-A" };
  expect(
    (await call("/teacher/students", { students: [student, student] })).status,
  ).toBe(400);
  await ok("/teacher/students", { students: [student] });
  expect(
    (
      await call("/teacher/students", {
        students: [{ ...student, name: "Duplikat" }],
      })
    ).status,
  ).toBe(400);
  const [saved] = (await ok("/teacher/students?classroom=IV-A")).filter(
    (s: { code: string }) => s.code === code,
  );
  await ok("/teacher/students", {
    students: [{ ...saved, name: "Nama diperbaiki" }],
  });
  expect(
    (
      await call("/teacher/students", {
        students: [{ ...saved, name: "Revisi usang" }],
      })
    ).status,
  ).toBe(409);
  const bank = await createBank();
  const session = await ok("/teacher/sessions", {
    examId: bank.id,
    duration: 30,
    participants: [{ code, name: "Nama diperbaiki", studentId: saved.id }],
  });
  expect(session.credentials[0].name).toBe("Nama diperbaiki");
});

test("versi bank tidak mengubah sesi lama dan revisi usang ditolak", async () => {
  const first = await createBank();
  const session = await ok("/teacher/sessions", {
    examId: first.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Snapshot" }],
  });
  const old = await ok("/teacher/banks/" + first.id);
  const next = await ok("/teacher/banks/" + first.id, {
    ...old,
    questions: old.questions.map((q: { id: string }) =>
      q.id === "mc" ? { ...q, prompt: "Pertanyaan versi kedua" } : q,
    ),
  });
  expect(next.version).toBe(2);
  expect((await call("/teacher/banks/" + first.id, { ...old })).status).toBe(
    409,
  );
  const sessions = await ok("/teacher/sessions");
  expect(
    sessions.find((s: { id: string }) => s.id === session.id).exam_id,
  ).toBe(first.id);
  expect((await ok("/teacher/banks/" + first.id)).questions[0].prompt).toBe(
    "Pilih bilangan genap.",
  );
});

test("checklist, nilai 0–100, koreksi lebih dari 5 dan remedial menjaga hasil sumber", async () => {
  const bank = await createBank();
  const session = await ok("/teacher/sessions", {
    examId: bank.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Remedial" }],
  });
  expect((await ok(`/teacher/sessions/${session.id}/readiness`)).canOpen).toBe(
    true,
  );
  await ok(`/teacher/sessions/${session.id}/status`, { status: "open" });
  const credential = session.credentials[0];
  const login = await call(
    "/exam/join",
    {
      sessionCode: session.code,
      participantCode: credential.code,
      pin: credential.pin,
    },
    "",
  );
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  const attempt = await ok("/attempts/start", {}, cookie);
  const saved = await ok(
    `/attempts/${attempt.id}/answers`,
    {
      revision: 0,
      answers: { mc: "0", essay: "Penjelasan contoh" },
      flagged: [],
    },
    cookie,
  );
  await ok(
    `/attempts/${attempt.id}/submit`,
    {
      revision: saved.revision,
      answers: saved.answers,
      flagged: [],
      idempotencyKey: crypto.randomUUID(),
    },
    cookie,
  );
  const grade = await ok("/teacher/attempts/" + attempt.id);
  await ok(`/teacher/attempts/${attempt.id}/grade`, {
    gradeRevision: grade.gradeRevision,
    manual: { essay: { score: 10, note: "Lengkap" } },
  });
  const report = await ok(`/teacher/sessions/${session.id}/results`);
  expect(report.results[0].value).toBe(100);
  expect(report.results[0].manualScore).toBe(10);
  await ok(`/teacher/sessions/${session.id}/status`, { status: "closed" });
  expect(
    (await ok(`/teacher/sessions/${session.id}/readiness`)).canPublish,
  ).toBe(true);
  const remedial = await ok(`/teacher/sessions/${session.id}/duplicate`, {
    kind: "remedial",
    participantIds: [credential.id],
  });
  expect(remedial.id).not.toBe(session.id);
  expect(
    (await ok(`/teacher/sessions/${session.id}/results`)).results[0].value,
  ).toBe(100);
  expect(
    (await ok(`/teacher/sessions/${remedial.id}/results`)).results[0].history[0]
      .session_id,
  ).toBe(session.id);
  expect(
    (
      await call(
        `/teacher/sessions/${session.id}/delete`,
        undefined,
        ownerCookie,
        "DELETE",
      )
    ).status,
  ).toBe(400);
  const logs = await ok("/teacher/audit");
  expect(
    logs.some(
      (l: { action: string; details: { after?: unknown } }) =>
        l.action === "attempt.graded" && l.details.after,
    ),
  ).toBe(true);
});

test("gambar mengikuti snapshot paket dan tidak dapat dibaca di luar sesi atau penugasan", async () => {
  const base = await createBank();
  const image = await ok("/teacher/media", {
    examId: base.id,
    mime: "image/png",
    base64:
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
  });
  const source = await ok("/teacher/banks/" + base.id);
  const changed = await ok("/teacher/banks/" + base.id, {
    ...source,
    questions: source.questions.map((q: { id: string; media: unknown[] }) =>
      q.id === "mc"
        ? { ...q, media: [{ id: image.id, alt: "Gambar contoh" }] }
        : q,
    ),
  });
  const session = await ok("/teacher/sessions", {
    examId: changed.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Gambar" }],
  });
  await ok(`/teacher/sessions/${session.id}/status`, { status: "open" });
  const credential = session.credentials[0];
  const login = await call(
    "/exam/join",
    { sessionCode: session.code, participantCode: "01", pin: credential.pin },
    "",
  );
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  await ok("/attempts/start", {}, cookie);
  expect((await call("/media/" + image.id, undefined, cookie)).status).toBe(
    200,
  );
  const privateBank = await createBank("Pancasila");
  const hidden = await ok("/teacher/media", {
    examId: privateBank.id,
    mime: "image/png",
    base64:
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
  });
  expect((await call("/media/" + hidden.id, undefined, cookie)).status).toBe(
    404,
  );
  expect((await call("/teacher/banks", undefined, cookie)).status).toBe(401);
  expect(
    (
      await call("/teacher/media", {
        examId: base.id,
        mime: "image/png",
        base64: btoa("<script>tidak valid</script>"),
      })
    ).status,
  ).toBe(400);
});

test("akun individual dapat mengganti kata sandi dan semua sesi lama dicabut", async () => {
  const username = "pw-" + crypto.randomUUID().slice(0, 8),
    password = "Password-contoh-pertama",
    replacement = "Password-contoh-kedua";
  await ok("/teacher/accounts", {
    username,
    name: "Guru Kata Sandi",
    password,
    role: "teacher",
    active: 1,
    assignments: [{ classroom: "IV-A", subject: "Matematika" }],
  });
  const login = await call("/teacher/login", { username, password }, "");
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  expect(
    (
      await call(
        "/teacher/me/password",
        { currentPassword: "salah", password: replacement },
        cookie,
      )
    ).status,
  ).toBe(400);
  await ok(
    "/teacher/me/password",
    { currentPassword: password, password: replacement },
    cookie,
  );
  expect((await call("/teacher/me", undefined, cookie)).status).toBe(401);
  expect(
    (await call("/teacher/login", { username, password }, "")).status,
  ).toBe(401);
  expect(
    (await call("/teacher/login", { username, password: replacement }, ""))
      .status,
  ).toBe(200);
});

test("semua tabel modul privat memakai RLS tanpa hak baca anon/authenticated", async () => {
  const tables = await sql.unsafe(
    "SELECT c.relname,c.relrowsecurity,has_table_privilege('anon',c.oid,'SELECT') AS anon_read,has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_read FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ruang_ujian' AND c.relkind='r'",
  );
  for (const row of tables) {
    expect(row.relrowsecurity, row.relname).toBe(true);
    expect(row.anon_read, row.relname).toBe(false);
    expect(row.authenticated_read, row.relname).toBe(false);
  }
  expect(tables.map((r) => r.relname)).toEqual(
    expect.arrayContaining([
      "students",
      "teacher_accounts",
      "teaching_assignments",
    ]),
  );
});

test("jawaban PG mengikuti jumlah pilihan pada versi bank, termasuk pilihan kedelapan", async () => {
  const bank = await ok("/teacher/banks", {
    title: "Uji delapan pilihan " + crypto.randomUUID().slice(0, 8),
    subject: "Matematika",
    classroom: "IV-A",
    duration: 30,
    questions: [
      {
        ...questions[0],
        options: Array.from({ length: 8 }, (_, i) => String(i + 1)),
        maxScore: 1,
      },
    ],
    answerKey: { mc: { correctIndex: 7 } },
  });
  const session = await ok("/teacher/sessions", {
    examId: bank.id,
    duration: 30,
    participants: [{ code: "01", name: "Siswa Delapan Pilihan" }],
  });
  await ok(`/teacher/sessions/${session.id}/status`, { status: "open" });
  const response = await call(
    "/exam/join",
    {
      sessionCode: session.code,
      participantCode: "01",
      pin: session.credentials[0].pin,
    },
    "",
  );
  const cookie = response.headers.get("set-cookie")!.split(";")[0];
  const attempt = await ok("/attempts/start", {}, cookie);
  expect(
    (
      await call(
        `/attempts/${attempt.id}/answers`,
        { revision: 0, answers: { mc: "8" }, flagged: [] },
        cookie,
      )
    ).status,
  ).toBe(400);
  await ok(
    `/attempts/${attempt.id}/submit`,
    {
      revision: 0,
      answers: { mc: "7" },
      flagged: [],
      idempotencyKey: crypto.randomUUID(),
    },
    cookie,
  );
  expect(
    (await ok(`/teacher/sessions/${session.id}/results`)).results[0].value,
  ).toBe(100);
});
