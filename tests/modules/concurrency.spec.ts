import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { handle, type Env } from "../../server/api";
import { Database, Statement } from "../../server/database";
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

// QA only, in process, with synthetic accounts/secrets and no credential files.
const origin = "http://concurrency-test.invalid";
const secret = randomHex();
const applicationName = `concurrency-test-${crypto.randomUUID()}`;
const throttleBucket = sha256(applicationName);
const globalTeacherBucket = sha256("teacher");
let sql: postgres.Sql<{ bigint: number }>;
let env: Env;
let accountIds: string[] = [];
let bankIds: string[] = [];
let classroomIds: string[] = [];
let sessionIds: string[] = [];

type Hook = (statement: Statement, phase: "before" | "after") => Promise<void>;

// Observe real statements without mocking PostgreSQL or altering production
// helpers. Namespace only the global teacher throttle to avoid sharing its
// failures/cleanup with other QA suites.
class ObservedStatement extends Statement {
  constructor(
    db: Database,
    query: string,
    values: Statement["values"],
    private hook: Hook,
    private teacherBucket: string,
    private scopedBucket: string,
  ) {
    super(db, query, values);
  }
  override bind(...values: Statement["values"]) {
    return new ObservedStatement(
      this.db,
      this.sql,
      values.map((v) => (v === this.teacherBucket ? this.scopedBucket : v)),
      this.hook,
      this.teacherBucket,
      this.scopedBucket,
    );
  }
  override async first<T = Record<string, unknown>>(): Promise<T | null> {
    await this.hook(this, "before");
    const row = await super.first<T>();
    await this.hook(this, "after");
    return row;
  }
  override async run() {
    await this.hook(this, "before");
    const result = await super.run();
    await this.hook(this, "after");
    return result;
  }
}

class ObservedDatabase extends Database {
  constructor(
    private base: Database,
    private hook: Hook,
    private teacherBucket: string,
    private scopedBucket: string,
  ) {
    super(base.connection);
  }
  override prepare(query: string) {
    return new ObservedStatement(
      this,
      query,
      [],
      this.hook,
      this.teacherBucket,
      this.scopedBucket,
    );
  }
  override transaction<T>(
    work: (database: Database) => Promise<T>,
  ): Promise<T> {
    return this.base.transaction((DB) =>
      work(
        new ObservedDatabase(
          DB,
          this.hook,
          this.teacherBucket,
          this.scopedBucket,
        ),
      ),
    );
  }
}

async function call(
  path: string,
  data?: unknown,
  cookie = "",
  hook: Hook = async () => {},
) {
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
    {
      ...env,
      DB: new ObservedDatabase(
        env.DB,
        hook,
        await globalTeacherBucket,
        await throttleBucket,
      ),
    },
  );
}

function gate(query: string, phase: "before" | "after" = "after") {
  let release!: () => void;
  let reached!: () => void;
  let used = false;
  const ready = new Promise<void>((resolve) => {
    reached = resolve;
  });
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const hook: Hook = async (statement, stage) => {
    if (!used && stage === phase && statement.sql.startsWith(query)) {
      used = true;
      reached();
      await hold;
    }
  };
  return { ready, release, hook };
}

async function reached(g: ReturnType<typeof gate>, request: Promise<Response>) {
  await Promise.race([
    g.ready,
    request.then((response) => {
      throw new Error(
        `Request ended before test barrier (${response.status}).`,
      );
    }),
  ]);
}

async function waiting(query: string) {
  // No sleeps or assumptions about PBKDF2/network timing: observe an actual
  // blocked transaction in this suite's own connection pool.
  await expect
    .poll(async () => {
      const rows = await sql`
        SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE application_name=${applicationName} AND wait_event_type='Lock'
          AND query LIKE ${`%${query}%`} AND cardinality(pg_blocking_pids(pid))>0
      `;
      return rows[0].n;
    })
    .toBeGreaterThan(0);
}

async function account(role: "admin" | "teacher" = "teacher") {
  const id = crypto.randomUUID();
  const username = `race-${randomHex(10)}`;
  const password = randomHex();
  accountIds.push(id);
  await sql`
    INSERT INTO ruang_ujian.teacher_accounts
      (id,username,name,password_hash,role,active,created_at)
    VALUES (${id},${username},'Concurrency fixture',${await passwordHash(password, secret)},
      ${role},1,${Date.now()})
  `;
  const token = randomHex();
  await sql`
    INSERT INTO ruang_ujian.auth_sessions (token_hash,role,teacher_id,expires_at)
    VALUES (${await sha256(token)},'teacher',${id},${Date.now() + 3600000})
  `;
  return { id, username, password, cookie: `ruang_teacher=${token}` };
}

function bankData(classroom: string) {
  return {
    title: "Concurrency fixture bank",
    subject: "Test",
    classroom,
    duration: 30,
    questions: [
      {
        id: "q1",
        number: 1,
        type: "Pilihan ganda",
        prompt: "Synthetic question",
        options: ["A", "B"],
        maxScore: 1,
        media: [],
      },
    ],
    answerKey: { q1: { correctIndex: 0 } },
  };
}

async function bankFixture() {
  const bankId = crypto.randomUUID();
  const classroom = `RACE-${randomHex(12)}`;
  bankIds.push(bankId);
  classroomIds.push(classroom);
  await sql`INSERT INTO ruang_ujian.classrooms (id,name) VALUES (${classroom},${classroom})`;
  const data = bankData(classroom);
  await sql`
    INSERT INTO ruang_ujian.exams
      (id,title,subject,classroom,duration_minutes,questions_json,answer_key_json,source_sha256,bank_id)
    VALUES (${bankId},${data.title},${data.subject},${classroom},30,
      ${JSON.stringify(data.questions)},${JSON.stringify(data.answerKey)},'concurrency-test',${bankId})
  `;
  return { id: bankId, data };
}

async function safeError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.headers.get("set-cookie")).toBeNull();
  const result = await response.json();
  expect(Object.keys(result)).toEqual(["error"]);
  expect(Object.keys(result.error).sort()).toEqual(["code", "message"]);
  expect(result.error.code).toBe(code);
  expect(result.error.message).not.toMatch(
    /ruang_ujian|INSERT|SELECT|UPDATE|DELETE|constraint|Key \(|pbkdf2/i,
  );
  return result;
}

test.beforeAll(async () => {
  // Reject unsafe URLs, even unused ones, before constructing any DB client.
  for (const name of ["DATABASE_URL", "TEST_DATABASE_URL"]) {
    const value = process.env[name];
    if (value) assertSafeDatabaseUrl(value, name);
  }
  const target = resolveTestDatabaseUrl();
  const url = new URL(target);
  if (
    decodeURIComponent(url.pathname.slice(1)) !== "ruang_ujian_qa" ||
    !["localhost", "127.0.0.1", "::1"].includes(
      url.hostname.replace(/^\[|\]$/g, ""),
    )
  )
    throw new Error(
      "Concurrency regressions require loopback ruang_ujian_qa; no changes made.",
    );
  sql = postgres(target, {
    max: 6,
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
  // Read-only migration preflight; this suite never migrates or reseeds.
  const columns = await sql`
    SELECT table_name,column_name FROM information_schema.columns
    WHERE table_schema='ruang_ujian' AND (table_name,column_name) IN
      (('teacher_accounts','password_hash'),('auth_sessions','teacher_id'),
       ('exams','bank_id'),('participants','student_id'))
  `;
  expect(columns).toHaveLength(4);
  env = {
    DB: new Database(sql, sql),
    APP_ORIGIN: origin,
    AUTH_SECRET: secret,
    ACCESS_CARD_KEY: "11".repeat(32),
    TEACHER_PASSWORD_HASH: dummyHash,
  };
});

test.afterEach(async () => {
  if (!env) return; // A rejected URL/migration preflight must never write.
  for (const id of sessionIds) {
    await sql`DELETE FROM ruang_ujian.auth_sessions WHERE participant_id IN
      (SELECT id FROM ruang_ujian.participants WHERE session_id=${id})`;
    await sql`DELETE FROM ruang_ujian.attempts WHERE session_id=${id}`;
    await sql`DELETE FROM ruang_ujian.participants WHERE session_id=${id}`;
    await sql`DELETE FROM ruang_ujian.exam_sessions WHERE id=${id}`;
    await sql`DELETE FROM ruang_ujian.audit_logs WHERE object_id=${id}`;
  }
  for (const id of bankIds) {
    await sql`DELETE FROM ruang_ujian.audit_logs WHERE object_id IN
      (SELECT id FROM ruang_ujian.exams WHERE bank_id=${id})`;
    await sql`DELETE FROM ruang_ujian.exams WHERE bank_id=${id}`;
  }
  for (const id of classroomIds) {
    await sql`DELETE FROM ruang_ujian.students WHERE classroom=${id}`;
    await sql`DELETE FROM ruang_ujian.classrooms WHERE id=${id}`;
  }
  for (const id of accountIds) {
    await sql`DELETE FROM ruang_ujian.audit_logs WHERE actor_id=${id} OR object_id=${id}`;
    await sql`DELETE FROM ruang_ujian.auth_sessions WHERE teacher_id=${id}`;
    await sql`DELETE FROM ruang_ujian.teaching_assignments WHERE teacher_id=${id}`;
    await sql`DELETE FROM ruang_ujian.login_failures WHERE bucket=${`password:${id}`}`;
    await sql`DELETE FROM ruang_ujian.teacher_accounts WHERE id=${id}`;
  }
  await sql`DELETE FROM ruang_ujian.login_failures WHERE bucket=${await throttleBucket}`;
  accountIds = [];
  bankIds = [];
  classroomIds = [];
  sessionIds = [];
});

test.afterAll(async () => {
  await sql?.end();
});

test("password change waits for an old-password login, then revokes its newly issued session", async () => {
  const teacher = await account();
  const newPassword = randomHex();
  const g = gate("SELECT id,password_hash FROM ruang_ujian.teacher_accounts");
  const login = call("/teacher/login", teacher, "", g.hook);
  let change: Promise<Response> | undefined;
  try {
    await reached(g, login); // Old hash read; session not yet inserted.
    change = call(
      "/teacher/me/password",
      { currentPassword: teacher.password, password: newPassword },
      teacher.cookie,
    );
    await waiting("UPDATE ruang_ujian.teacher_accounts SET password_hash");
  } finally {
    g.release();
    await Promise.all([login, ...(change ? [change] : [])]);
  }
  const loggedIn = await login;
  expect(loggedIn.status).toBe(200);
  expect((await change!).status).toBe(200);
  const oldCookie = loggedIn.headers.get("set-cookie")!.split(";")[0];
  await safeError(
    await call("/teacher/me", undefined, oldCookie),
    401,
    "UNAUTHENTICATED",
  );
  const oldPasswordError = await safeError(
    await call("/teacher/login", teacher),
    401,
    "INVALID_CREDENTIALS",
  );
  const invalid = await call("/teacher/login", {
    username: `missing-${randomHex(8)}`,
    password: teacher.password,
  });
  expect(await safeError(invalid, 401, "INVALID_CREDENTIALS")).toEqual(
    oldPasswordError,
  );
  const failures = await sql`
    SELECT count(*)::int AS n FROM ruang_ujian.login_failures
    WHERE bucket=${await throttleBucket}
  `;
  // Validation errors still commit their throttle writes, unlike SQL failures.
  expect(failures[0].n).toBe(2);
  const fresh = await call("/teacher/login", {
    username: teacher.username,
    password: newPassword,
  });
  expect(fresh.status).toBe(200);
  const cookie = fresh.headers.get("set-cookie")!.split(";")[0];
  expect((await call("/teacher/me", undefined, cookie)).status).toBe(200);
});

for (const mutation of ["password", "deactivate"] as const) {
  test(`login waits for an administrator's ${mutation} mutation and rejects stale credentials`, async () => {
    const admin = await account("admin");
    const teacher = await account();
    const g = gate("UPDATE ruang_ujian.teacher_accounts SET username=");
    const update = call(
      "/teacher/accounts",
      {
        id: teacher.id,
        username: teacher.username,
        name: "Concurrency fixture",
        role: "admin",
        active: mutation === "deactivate" ? 0 : 1,
        assignments: [],
        ...(mutation === "password" ? { password: randomHex() } : {}),
      },
      admin.cookie,
      g.hook,
    );
    let login: Promise<Response> | undefined;
    try {
      await reached(g, update); // Target row exclusively locked, uncommitted.
      login = call("/teacher/login", teacher);
      await waiting(
        "SELECT id,password_hash FROM ruang_ujian.teacher_accounts",
      );
    } finally {
      g.release();
      await Promise.all([update, ...(login ? [login] : [])]);
    }
    expect((await update).status).toBe(200);
    await safeError(await login!, 401, "INVALID_CREDENTIALS");
    const sessions = await sql`
      SELECT count(*)::int AS n FROM ruang_ujian.auth_sessions WHERE teacher_id=${teacher.id}
    `;
    expect(sessions[0].n).toBe(0);
  });
}

test("simultaneous self password changes serialize before authentication, without lock upgrades deadlocking", async () => {
  const teacher = await account();
  const g = gate("SELECT password_hash FROM ruang_ujian.teacher_accounts");
  const data = { currentPassword: teacher.password, password: randomHex() };
  const first = call("/teacher/me/password", data, teacher.cookie, g.hook);
  let second: Promise<Response> | undefined;
  try {
    await reached(g, first);
    second = call("/teacher/me/password", data, teacher.cookie);
    await waiting("pg_advisory_xact_lock");
  } finally {
    g.release();
    await Promise.all([first, ...(second ? [second] : [])]);
  }
  expect((await first).status).toBe(200);
  await safeError(await second!, 401, "UNAUTHENTICATED");
});

test("administrators editing each other serialize before taking either account's authentication lock", async () => {
  const a = await account("admin");
  const b = await account("admin");
  const g = gate("SELECT id,name,role FROM ruang_ujian.teacher_accounts");
  const data = (target: typeof a) => ({
    id: target.id,
    username: target.username,
    name: "Concurrency fixture",
    role: "admin",
    active: 1,
    assignments: [],
  });
  const first = call("/teacher/accounts", data(b), a.cookie, g.hook);
  let second: Promise<Response> | undefined;
  try {
    await reached(g, first);
    second = call("/teacher/accounts", data(a), b.cookie);
    await waiting("pg_advisory_xact_lock");
  } finally {
    g.release();
    await Promise.all([first, ...(second ? [second] : [])]);
  }
  expect((await first).status).toBe(200);
  await safeError(await second!, 401, "UNAUTHENTICATED");
});

test("concurrent bank saves map the real unique violation after rollback, leaving exactly one new version", async () => {
  const admin = await account("admin");
  const bank = await bankFixture();
  const g = gate("SELECT id,version FROM ruang_ujian.exams WHERE bank_id=");
  const data = { ...bank.data, version: 1 };
  const first = call(`/teacher/banks/${bank.id}`, data, admin.cookie, g.hook);
  let second: Promise<Response> | undefined;
  try {
    await reached(g, first);
    second = call(`/teacher/banks/${bank.id}`, data, admin.cookie);
    await waiting("SELECT id,version FROM ruang_ujian.exams WHERE bank_id=");
  } finally {
    g.release();
    await Promise.all([first, ...(second ? [second] : [])]);
  }
  expect((await first).status).toBe(201);
  const result = await safeError(await second!, 409, "DUPLICATE");
  expect(JSON.stringify(result)).not.toContain(bank.id);
  const versions = await sql`
    SELECT version FROM ruang_ujian.exams WHERE bank_id=${bank.id} ORDER BY version
  `;
  expect(versions.map((v) => v.version)).toEqual([1, 2]);
  const audit = await sql`
    SELECT count(*)::int AS n FROM ruang_ujian.audit_logs
    WHERE actor_id=${admin.id} AND action='bank.version_created'
  `;
  expect(audit[0].n).toBe(1);
  // A usable next transaction proves the failed transaction was fully drained.
  const fetched = await call(
    `/teacher/banks/${bank.id}`,
    undefined,
    admin.cookie,
  );
  expect(fetched.status).toBe(200);
});

test("a student reference deleted after validation maps FK failure and rolls back the session and earlier participants", async () => {
  const admin = await account("admin");
  const bank = await bankFixture();
  const studentId = crypto.randomUUID();
  const studentName = `Private synthetic ${randomHex(8)}`;
  await sql`
    INSERT INTO ruang_ujian.students (id,classroom,code,name)
    VALUES (${studentId},${bank.data.classroom},'02',${studentName})
  `;
  let removed = false;
  let attemptedSession: string | undefined;
  const response = await call(
    "/teacher/sessions",
    {
      examId: bank.id,
      duration: 30,
      participants: [
        { code: "01", name: "Earlier synthetic participant" },
        { code: "02", name: studentName, studentId },
      ],
    },
    admin.cookie,
    async (statement, phase) => {
      if (
        phase !== "before" ||
        !statement.sql.startsWith("INSERT INTO ruang_ujian.participants")
      )
        return;
      attemptedSession = String(statement.values[1]);
      if (!sessionIds.includes(attemptedSession))
        sessionIds.push(attemptedSession);
      if (statement.values[5] === studentId) {
        const earlier = await statement.db
          .prepare(
            "SELECT count(*)::int AS n FROM ruang_ujian.participants WHERE session_id=?",
          )
          .bind(attemptedSession)
          .first<{ n: number }>();
        expect(earlier?.n).toBe(1);
        // Independent connection reproduces the validation-to-insert race.
        await sql`DELETE FROM ruang_ujian.students WHERE id=${studentId}`;
        removed = true;
      }
    },
  );
  expect(removed).toBe(true);
  const result = await safeError(response, 400, "INVALID_REFERENCE");
  expect(JSON.stringify(result)).not.toContain(studentName);
  expect(JSON.stringify(result)).not.toContain(studentId);
  expect(attemptedSession).toBeTruthy();
  const sessions =
    await sql`SELECT id FROM ruang_ujian.exam_sessions WHERE exam_id=${bank.id}`;
  const participants =
    await sql`SELECT id FROM ruang_ujian.participants WHERE session_id=${attemptedSession!}`;
  const audit =
    await sql`SELECT id FROM ruang_ujian.audit_logs WHERE object_id=${attemptedSession!}`;
  expect(sessions).toHaveLength(0);
  expect(participants).toHaveLength(0);
  expect(audit).toHaveLength(0);
  expect((await call("/teacher/me", undefined, admin.cookie)).status).toBe(200);
});
