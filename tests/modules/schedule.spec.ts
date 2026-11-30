import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { handle, type Env } from "../../server/api";
import { Database } from "../../server/database";
import {
  dummyHash,
  passwordHash,
  randomHex,
  sha256,
} from "../../server/crypto";
import {
  assertSafeDatabaseUrl,
  resolveTestDatabaseUrl,
} from "../../scripts/test-database";

// Standalone, in-process QA tests: no running API or real credentials required.
const origin = "http://schedule-test.invalid";
const secret = randomHex();
const applicationName = `schedule-test-${crypto.randomUUID()}`;
let sql: postgres.Sql<{ bigint: number }>;
let env: Env;
type Fixture = {
  examId: string;
  sessionId: string;
  participantId: string;
  sessionCode: string;
  participantCode: string;
  pin: string;
};
let fixtures: Fixture[] = [];

async function call(path: string, data?: unknown, cookie = "") {
  return handle(
    new Request(`${origin}/api${path}`, {
      method: data === undefined ? "GET" : "POST",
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

async function fixture(
  scheduledAt: number | null,
  status: "open" | "draft" | "closed" = "open",
) {
  const f: Fixture = {
    examId: crypto.randomUUID(),
    sessionId: crypto.randomUUID(),
    participantId: crypto.randomUUID(),
    sessionCode: `SCHEDULE-${randomHex(8).toUpperCase()}`,
    participantCode: "01",
    pin: String(
      100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
    ),
  };
  fixtures.push(f);
  await sql`
    INSERT INTO ruang_ujian.exams
      (id,title,subject,classroom,duration_minutes,questions_json,answer_key_json,source_sha256,bank_id)
    VALUES (${f.examId},'Schedule guard regression','Test','IV-A',30,
      ${JSON.stringify([
        {
          id: "q1",
          number: 1,
          type: "Pilihan ganda",
          prompt: "Test",
          options: ["A", "B"],
          maxScore: 1,
          media: [],
        },
      ])},
      ${JSON.stringify({ q1: { correctIndex: 0 } })},'schedule-test',${f.examId})
  `;
  await sql`
    INSERT INTO ruang_ujian.exam_sessions
      (id,exam_id,code,status,duration_minutes,created_at,scheduled_at)
    VALUES (${f.sessionId},${f.examId},${f.sessionCode},${status},30,${Date.now()},${scheduledAt})
  `;
  await sql`
    INSERT INTO ruang_ujian.participants (id,session_id,code,name,pin_hash)
    VALUES (${f.participantId},${f.sessionId},${f.participantCode},'Schedule Test Student',
      ${await passwordHash(f.pin, secret)})
  `;
  return f;
}

function credentials(f: Fixture) {
  return {
    sessionCode: f.sessionCode,
    participantCode: f.participantCode,
    pin: f.pin,
  };
}

async function existingCookie(f: Fixture) {
  const token = randomHex();
  await sql`
    INSERT INTO ruang_ujian.auth_sessions (token_hash,role,participant_id,expires_at)
    VALUES (${await sha256(token)},'student',${f.participantId},${Date.now() + 3600000})
  `;
  return `ruang_student=${token}`;
}

async function expectNoAttempt(f: Fixture) {
  const rows = await sql`
    SELECT count(*)::int AS count FROM ruang_ujian.attempts WHERE participant_id=${f.participantId}
  `;
  expect(rows[0].count).toBe(0);
}

test.beforeAll(async () => {
  // Fail closed before opening a connection, including when a production URL
  // was accidentally provided in an otherwise unused environment variable.
  for (const name of ["DATABASE_URL", "TEST_DATABASE_URL"]) {
    const value = process.env[name];
    if (value) assertSafeDatabaseUrl(value, name);
  }
  const target = resolveTestDatabaseUrl();
  if (
    decodeURIComponent(new URL(target).pathname.slice(1)) !== "ruang_ujian_qa"
  )
    throw new Error(
      "Schedule regressions require ruang_ujian_qa; no changes made.",
    );
  sql = postgres(target, {
    max: 5,
    prepare: false,
    connection: { application_name: applicationName },
    types: {
      bigint: {
        to: 20,
        from: [20],
        serialize: (value: unknown) => String(value),
        parse: Number,
      },
    },
  });
  // Read-only preflight. Main must verify/apply migrations before this suite.
  const columns = await sql`
    SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='ruang_ujian'
      AND (table_name,column_name) IN
        (('exam_sessions','scheduled_at'),('auth_sessions','teacher_id'),('exams','bank_id'))
  `;
  expect(columns.length, "Apply all QA migrations before schedule tests.").toBe(
    3,
  );
  env = {
    DB: new Database(sql, sql),
    APP_ORIGIN: origin,
    AUTH_SECRET: secret,
    ACCESS_CARD_KEY: "11".repeat(32),
    TEACHER_PASSWORD_HASH: dummyHash,
  };
});

test.afterEach(async () => {
  for (const f of fixtures) {
    await sql`DELETE FROM ruang_ujian.auth_sessions WHERE participant_id=${f.participantId}`;
    await sql`DELETE FROM ruang_ujian.attempts WHERE session_id=${f.sessionId}`;
    await sql`DELETE FROM ruang_ujian.participants WHERE session_id=${f.sessionId}`;
    await sql`DELETE FROM ruang_ujian.exam_sessions WHERE id=${f.sessionId}`;
    await sql`DELETE FROM ruang_ujian.exams WHERE id=${f.examId}`;
    // Only remove throttle buckets created by this fixture.
    for (const code of [f.participantCode, "missing"]) {
      for (const sessionCode of [f.sessionCode, `MISSING-${f.sessionCode}`]) {
        const bucket = await sha256(`student:${sessionCode}:${code}`);
        await sql`DELETE FROM ruang_ujian.login_failures WHERE bucket=${bucket}`;
      }
    }
  }
  fixtures = [];
});

test.afterAll(async () => {
  await sql?.end();
});

test("future join checks credentials first and never creates authentication or an attempt", async () => {
  const scheduledAt = Date.now() + 3600000;
  const f = await fixture(scheduledAt);
  const before = Date.now();
  const response = await call("/exam/join", credentials(f));
  expect(response.status).toBe(409);
  expect(response.headers.get("set-cookie")).toBeNull();
  const result = await response.json();
  expect(result.error.code).toBe("SESSION_NOT_STARTED");
  expect(result.error.detail.scheduledAt).toBe(scheduledAt);
  expect(result.error.detail.serverNow).toBeGreaterThanOrEqual(before);
  expect(result.error.detail.serverNow).toBeLessThanOrEqual(Date.now());
  for (const data of [
    { ...credentials(f), pin: f.pin === "100000" ? "100001" : "100000" },
    { ...credentials(f), participantCode: "missing" },
    { ...credentials(f), sessionCode: `MISSING-${f.sessionCode}` },
  ]) {
    const denied = await call("/exam/join", data);
    expect(denied.status).toBe(401);
    expect(denied.headers.get("set-cookie")).toBeNull();
    expect(await denied.json()).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        message: "Kode sesi, nomor peserta, atau PIN tidak sesuai.",
      },
    });
  }
  await expectNoAttempt(f);
  const sessions = await sql`
    SELECT count(*)::int AS count FROM ruang_ujian.auth_sessions WHERE participant_id=${f.participantId}
  `;
  expect(sessions[0].count).toBe(0);
});

test("existing authentication cannot bypass schedule; student/me exposes safe schedule metadata", async () => {
  const scheduledAt = Date.now() + 3600000;
  const f = await fixture(scheduledAt);
  const cookie = await existingCookie(f);
  const me = await call("/student/me", undefined, cookie);
  expect(me.status).toBe(200);
  const profile = await me.json();
  expect(profile.participant.scheduledAt).toBe(scheduledAt);
  expect(profile.attempt).toBeNull();
  expect(profile.participant).not.toHaveProperty("pin_hash");
  expect(profile.participant).not.toHaveProperty("questions_json");
  expect(profile.participant).not.toHaveProperty("answer_key_json");
  const denied = await call(
    "/attempts/start",
    {
      scheduledAt: 0,
      serverNow: scheduledAt + 1,
    },
    cookie,
  );
  expect(denied.status).toBe(409);
  expect((await denied.json()).error.code).toBe("SESSION_NOT_STARTED");
  await expectNoAttempt(f);
});

test("server-time boundary is inclusive and concurrent starts remain idempotent", async () => {
  const scheduledAt = Date.now() + 1000;
  const f = await fixture(scheduledAt);
  const cookie = await existingCookie(f);
  const realNow = Date.now;
  try {
    Date.now = () => scheduledAt - 1;
    expect((await call("/exam/join", credentials(f))).status).toBe(409);
    expect((await call("/attempts/start", {}, cookie)).status).toBe(409);
    await expectNoAttempt(f);
    Date.now = () => scheduledAt;
    const join = await call("/exam/join", credentials(f));
    expect(join.status).toBe(200);
    expect(join.headers.get("set-cookie")).toContain("ruang_student=");
    const starts = await Promise.all([
      call("/attempts/start", {}, cookie),
      call("/attempts/start", {}, cookie),
    ]);
    expect(starts.map((r) => r.status)).toEqual([200, 200]);
    const attempts = await Promise.all(starts.map((r) => r.json()));
    expect(attempts[0].id).toBe(attempts[1].id);
    expect(attempts[0].endsAt).toBe(scheduledAt + 30 * 60000);
    const rows = await sql`
      SELECT started_at FROM ruang_ujian.attempts WHERE participant_id=${f.participantId}
    `;
    expect(rows).toHaveLength(1);
    expect(rows[0].started_at).toBe(scheduledAt);
  } finally {
    Date.now = realNow;
  }
});

for (const scheduledAt of [null, 0]) {
  test(`open session with ${scheduledAt === null ? "no schedule" : "a past schedule"} keeps join/start behavior`, async () => {
    const f = await fixture(scheduledAt);
    const joined = await call("/exam/join", credentials(f));
    expect(joined.status).toBe(200);
    const cookie = joined.headers.get("set-cookie")!.split(";")[0];
    const start = await call("/attempts/start", {}, cookie);
    expect(start.status).toBe(200);
    expect((await start.json()).receipt).toBeNull();
  });
}

test("draft and closed unscheduled sessions preserve existing access rules", async () => {
  const draft = await fixture(null, "draft");
  const denied = await call("/exam/join", credentials(draft));
  expect(denied.status).toBe(409);
  expect((await denied.json()).error.code).toBe("SESSION_NOT_OPEN");
  const draftCookie = await existingCookie(draft);
  expect((await call("/attempts/start", {}, draftCookie)).status).toBe(409);
  await expectNoAttempt(draft);
  const closed = await fixture(null, "closed");
  const joined = await call("/exam/join", credentials(closed));
  expect(joined.status).toBe(200);
  const cookie = joined.headers.get("set-cookie")!.split(";")[0];
  const start = await call("/attempts/start", {}, cookie);
  expect(start.status).toBe(409);
  expect((await start.json()).error.code).toBe("SESSION_NOT_OPEN");
  await expectNoAttempt(closed);
});

test("closed-session login and receipt retrieval are unaffected by schedule", async () => {
  const f = await fixture(Date.now() - 1000);
  const cookie = await existingCookie(f);
  const start = await call("/attempts/start", {}, cookie);
  expect(start.status).toBe(200);
  const attempt = await start.json();
  const submitted = await call(
    `/attempts/${attempt.id}/submit`,
    {
      revision: 0,
      answers: { q1: "0" },
      flagged: [],
      idempotencyKey: crypto.randomUUID(),
    },
    cookie,
  );
  expect(submitted.status).toBe(200);
  const receipt = (await submitted.json()).receipt;
  expect(receipt).not.toBeNull();
  await sql`
    UPDATE ruang_ujian.exam_sessions SET status='closed',scheduled_at=${Date.now() + 3600000}
    WHERE id=${f.sessionId}
  `;
  const joined = await call("/exam/join", credentials(f));
  expect(joined.status).toBe(200);
  const newCookie = joined.headers.get("set-cookie")!.split(";")[0];
  const me = await call("/student/me", undefined, newCookie);
  expect(me.status).toBe(200);
  expect((await me.json()).attempt.receipt).toEqual(receipt);
  const fetched = await call(`/attempts/${attempt.id}`, undefined, newCookie);
  expect(fetched.status).toBe(200);
  expect((await fetched.json()).receipt).toEqual(receipt);
});

test("start waits for a concurrent schedule update and checks the committed value", async () => {
  const f = await fixture(Date.now() - 1000);
  const cookie = await existingCookie(f);
  let release!: () => void;
  let locked!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    locked = resolve;
  });
  const scheduledAt = Date.now() + 3600000;
  const update = sql.begin(async (tx) => {
    await tx.unsafe(
      "UPDATE ruang_ujian.exam_sessions SET scheduled_at=$1 WHERE id=$2",
      [scheduledAt, f.sessionId],
    );
    locked();
    await hold;
  });
  let start: Promise<Response> | undefined;
  try {
    await Promise.race([
      ready,
      update.then(() => {
        throw new Error("Schedule update ended before taking the test lock.");
      }),
    ]);
    start = call("/attempts/start", {}, cookie);
    await expect
      .poll(async () => {
        const rows = await sql`
        SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE application_name=${applicationName} AND wait_event_type='Lock'
      `;
        return rows[0].waiting;
      })
      .toBeGreaterThan(0);
  } finally {
    release();
    await update;
    // Always drain the pending request before fixture cleanup.
    if (start) await start;
  }
  const denied = await start!;
  expect(denied.status).toBe(409);
  expect((await denied.json()).error.detail.scheduledAt).toBe(scheduledAt);
  await expectNoAttempt(f);
});
