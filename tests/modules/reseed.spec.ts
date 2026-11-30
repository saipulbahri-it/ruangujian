import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { runTrackedMigrations } from "../../scripts/migration-history";
import {
  atomicSecretWrite,
  backupSnapshotSql,
  canonicalExamVersionSql,
  readBackupSnapshots,
  reseedTransactionStart,
  selectableCanonicalExamSql,
} from "../../scripts/reseed-helpers";

const digest = "a".repeat(64);
const backupRows = [
  "exam_sessions",
  "participants",
  "attempts",
  "auth_sessions",
].map((table_name) => ({
  table_name,
  snapshot_columns: ["id"],
  snapshot_sha256: digest,
  rows_json: "[]",
}));

test("reseed refuses checksum-only, incomplete, or malformed snapshots", () => {
  expect(() =>
    readBackupSnapshots([{ table_name: "attempts", rows: [] }]),
  ).toThrow();
  expect(() => readBackupSnapshots(backupRows.slice(1))).toThrow(
    /tidak lengkap/,
  );
  expect(() => readBackupSnapshots([...backupRows, backupRows[0]])).toThrow();
  expect(() =>
    readBackupSnapshots([
      ...backupRows.slice(0, 3),
      { ...backupRows[3], snapshot_sha256: "not-a-digest" },
    ]),
  ).toThrow();
  expect(readBackupSnapshots(backupRows)).toHaveLength(4);
});

test("backup hashes canonical row multisets server-side in one statement", () => {
  const sql = backupSnapshotSql(["attempts", "exam_sessions"]);
  expect(sql.match(/UNION ALL/g)).toHaveLength(1);
  expect(sql).toContain("sha256(convert_to(");
  expect(sql).toContain('ORDER BY row_data::text COLLATE "C"');
  expect(sql).toContain("AS rows_json"); // exact numeric recovery, not JS-rounded
  expect(sql).toContain("AS snapshot_columns");
  expect(sql).not.toContain("DISTINCT");
});

test("guard locks, then checks freshness, then consumes backup in same transaction", () => {
  const sql = reseedTransactionStart(readBackupSnapshots(backupRows), digest);
  expect(sql).toMatch(/^BEGIN ISOLATION LEVEL READ COMMITTED;/);
  expect(sql.indexOf("LOCK TABLE")).toBeLessThan(
    sql.indexOf("DO $reseed_guard$"),
  );
  expect(sql.indexOf("backup stale")).toBeLessThan(
    sql.indexOf('INSERT INTO ruang_ujian."operational_reseed_receipts"'),
  );
  for (const row of backupRows) expect(sql).toContain(`"${row.table_name}"`);
  expect(sql).toContain("backup already consumed");
  expect(sql).toContain("PRIMARY KEY");
  expect(sql).not.toMatch(/\bCOMMIT\s*;/); // caller's destructive work is still atomic
});

test("pre-migration fields are projected, and added fields must retain defaults", () => {
  const sql = reseedTransactionStart(readBackupSnapshots(backupRows), digest);
  expect(sql).toContain("jsonb_object_agg(key,value)");
  expect(sql).toContain('t."scheduled_at" IS DISTINCT FROM NULL::bigint');
  expect(sql).toContain("unbacked migration table changed");
  expect(sql).toContain("unbacked classrooms changed");
  const postMigration = backupRows.map((row) =>
    row.table_name === "exam_sessions"
      ? { ...row, snapshot_columns: ["id", "scheduled_at"] }
      : row,
  );
  expect(
    reseedTransactionStart(readBackupSnapshots(postMigration), digest),
  ).not.toContain('t."scheduled_at" IS DISTINCT FROM NULL::bigint');
});

test("bank head and verification include archived higher versions", () => {
  const version = canonicalExamVersionSql("canonical");
  expect(version).toContain("MAX(version)");
  expect(version).toContain("id<>'canonical'");
  expect(version).not.toContain("archived");
  const selector = selectableCanonicalExamSql("canonical");
  expect(selector).toContain("e.archived=0");
  expect(selector).toContain("MAX(v.version)");
  expect(selector).not.toContain("v.archived");
});

test("operational migration uses the shared tracked runner", async () => {
  const source = await readFile("scripts/reseed-real-exam.ts", "utf8");
  expect(source).toContain("await runTrackedMigrations(query)");
  expect(source).not.toContain('f.includes("schedule")');
});

test("atomic config replacement is private, complete, and leaves no temp files", async () => {
  const directory = await mkdtemp(join(tmpdir(), "reseed-unit-"));
  try {
    const path = join(directory, "synthetic.vars");
    await atomicSecretWrite(path, "SYNTHETIC=before\n");
    await atomicSecretWrite(path, "SYNTHETIC=after\n");
    expect(await readFile(path, "utf8")).toBe("SYNTHETIC=after\n");
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect(await readdir(directory)).toEqual(["synthetic.vars"]);
    // A failed rename must clean its temporary sibling too.
    await expect(atomicSecretWrite(directory, "synthetic")).rejects.toThrow();
    expect(await readdir(directory)).toEqual(["synthetic.vars"]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

// Opt-in integration is ONLY for the main agent's disposable QA instance.
// No default URL, credentials files, real schema, migration CLI, or reseed
// CLI is used. Every test owns a randomly named schema with synthetic rows.
const qaUrl = process.env.RESEED_TEST_DATABASE_URL;
type Fixture = {
  db: postgres.Sql;
  schema: string;
  rewrite: (sql: string) => string;
  migrate: () => Promise<void>;
  snapshot: () => Promise<ReturnType<typeof readBackupSnapshots>>;
  apply: (
    snapshots: ReturnType<typeof readBackupSnapshots>,
    tail?: string,
  ) => Promise<void>;
};
async function withQaFixture(run: (fixture: Fixture) => Promise<void>) {
  const target = new URL(qaUrl!);
  if (
    !["postgres:", "postgresql:"].includes(target.protocol) ||
    !["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) ||
    target.port !== "55437" ||
    target.pathname !== "/ruang_ujian_qa"
  )
    throw Error(
      "Reseed integration requires disposable loopback QA on port 55437.",
    );
  const db = postgres(qaUrl!, { max: 1, prepare: false, onnotice: () => {} });
  const schema = `reseed_test_${randomUUID().replaceAll("-", "")}`;
  const rewrite = (sql: string) =>
    sql
      .replaceAll("ruang_ujian", schema)
      .replace(/,\s*anon\s*,\s*authenticated/g, "");
  const execute = async (sql: string) => {
    await db.unsafe(rewrite(sql));
  };
  const migrate = async () => {
    await runTrackedMigrations(async (sql) => [
      ...(await db.unsafe(rewrite(sql))),
    ]);
  };
  const snapshot = async () => {
    const names = await db.unsafe(
      `SELECT tablename FROM pg_tables WHERE schemaname='${schema}' ORDER BY tablename`,
    );
    return readBackupSnapshots(
      await db.unsafe(
        rewrite(backupSnapshotSql(names.map((row) => String(row.tablename)))),
      ),
    );
  };
  const apply: Fixture["apply"] = async (snapshots, tail = "") => {
    try {
      await execute(
        `${reseedTransactionStart(snapshots, digest)}\n${tail}\nCOMMIT;`,
      );
    } catch (error) {
      await db.unsafe("ROLLBACK;");
      throw error;
    }
  };
  try {
    await execute(
      await readFile(
        "supabase/migrations/20261130105201_live_exam_postgresql.sql",
        "utf8",
      ),
    );
    await execute(`
      INSERT INTO ruang_ujian.exams VALUES ('canonical','Synthetic','Synthetic','IV-A',90,'[]','{}','synthetic');
      INSERT INTO ruang_ujian.exam_sessions(id,exam_id,code,duration_minutes,created_at)
        VALUES ('session','canonical','SYNTHETIC',90,1);
      INSERT INTO ruang_ujian.participants VALUES ('participant','session','01','Synthetic','synthetic');
      INSERT INTO ruang_ujian.attempts(id,participant_id,session_id,started_at,ends_at)
        VALUES ('attempt','participant','session',1,2);
    `);
    await run({ db, schema, rewrite, migrate, snapshot, apply });
  } finally {
    await db.unsafe("ROLLBACK;");
    await db.unsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE;`);
    await db.end({ timeout: 5 });
  }
}

test.describe("disposable QA reseed regression", () => {
  test.skip(
    !qaUrl,
    "Set RESEED_TEST_DATABASE_URL for the isolated port-55437 QA only.",
  );

  test("pre-migration backup survives additive migrations; receipt rejects unchanged replay", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      const saved = await snapshot();
      await migrate();
      await apply(saved); // no data change: replay protection must not rely on it
      await expect(apply(saved)).rejects.toThrow(/already consumed/);
      const rows = await db.unsafe(
        rewrite("SELECT count(*) AS n FROM ruang_ujian.attempts"),
      );
      expect(Number(rows[0].n)).toBe(1);
    });
  });

  test("migration bookkeeping changes are not application-data freshness failures", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      await migrate();
      const saved = await snapshot();
      await db.unsafe(
        rewrite(
          "UPDATE ruang_ujian.schema_migrations SET applied_at=applied_at+interval '1 second'",
        ),
      );
      await apply(saved);
    });
  });

  for (const [name, mutation] of [
    [
      "answer save",
      `UPDATE ruang_ujian.attempts SET answers_json='{"q1":"late"}',revision=revision+1`,
    ],
    [
      "new auth session",
      `INSERT INTO ruang_ujian.auth_sessions(token_hash,role,expires_at) VALUES ('synthetic','teacher',2)`,
    ],
    ["session update", `UPDATE ruang_ujian.exam_sessions SET status='closed'`],
    [
      "participant update",
      `UPDATE ruang_ujian.participants SET name='Changed synthetic'`,
    ],
  ])
    test(`rejects stale backup after ${name}, without deleting any attempts`, async () => {
      await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
        await migrate();
        const saved = await snapshot();
        await db.unsafe(rewrite(mutation));
        await expect(
          apply(saved, "DELETE FROM ruang_ujian.attempts;"),
        ).rejects.toThrow(/backup stale/);
        expect(
          Number(
            (
              await db.unsafe(
                rewrite("SELECT count(*) AS n FROM ruang_ujian.attempts"),
              )
            )[0].n,
          ),
        ).toBe(1);
        expect(
          (
            await db.unsafe(
              rewrite(
                "SELECT to_regclass('ruang_ujian.operational_reseed_receipts') AS receipt",
              ),
            )
          )[0].receipt,
        ).toBeNull(); // failed transaction did not consume anything
      });
    });

  test("rejects data written into a newly added migration field", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      const saved = await snapshot();
      await migrate();
      await db.unsafe(
        rewrite("UPDATE ruang_ujian.exam_sessions SET scheduled_at=10"),
      );
      await expect(apply(saved)).rejects.toThrow(
        /unbacked migration field changed/,
      );
    });
  });

  test("failure after the guard rolls back deletion and backup consumption together", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      await migrate();
      const saved = await snapshot();
      await expect(
        apply(
          saved,
          `DELETE FROM ruang_ujian.attempts;
        DO $$ BEGIN RAISE EXCEPTION 'synthetic failure'; END $$;`,
        ),
      ).rejects.toThrow(/synthetic failure/);
      expect(
        Number(
          (
            await db.unsafe(
              rewrite("SELECT count(*) AS n FROM ruang_ujian.attempts"),
            )
          )[0].n,
        ),
      ).toBe(1);
      await apply(saved); // the failed transaction did not consume this backup
    });
  });

  test("unknown new snapshot fields require a fresh backup", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      await migrate();
      const saved = await snapshot();
      await db.unsafe(
        rewrite(
          "ALTER TABLE ruang_ujian.attempts ADD COLUMN synthetic_extra text",
        ),
      );
      await expect(apply(saved)).rejects.toThrow(/backup schema changed/);
    });
  });

  test("new migration tables containing user data require a fresh backup", async () => {
    await withQaFixture(async ({ db, rewrite, snapshot, migrate, apply }) => {
      const saved = await snapshot();
      await migrate();
      await db.unsafe(
        rewrite(
          "INSERT INTO ruang_ujian.students VALUES ('synthetic','IV-A','01','Synthetic',1,0)",
        ),
      );
      await expect(apply(saved)).rejects.toThrow(
        /unbacked migration table changed/,
      );
    });
  });

  test("after waiting for an in-flight answer writer, checks the newly committed state", async () => {
    await withQaFixture(
      async ({ db, rewrite, snapshot, migrate, apply, schema }) => {
        await migrate();
        const saved = await snapshot();
        const writer = postgres(qaUrl!, {
          max: 1,
          prepare: false,
          onnotice: () => {},
        });
        try {
          await writer.unsafe(
            rewrite(
              `BEGIN; UPDATE ruang_ujian.attempts SET answers_json='{"q1":"in-flight"}';`,
            ),
          );
          // Catch immediately so a test failure cannot leave an unhandled rejection.
          const outcome = apply(
            saved,
            "DELETE FROM ruang_ujian.attempts;",
          ).then(
            () => "unexpected success",
            (error: Error) => error.message,
          );
          try {
            await expect
              .poll(async () => {
                const rows = await writer.unsafe(
                  `SELECT count(*) AS n FROM pg_locks l JOIN pg_class c ON c.oid=l.relation JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='${schema}' AND NOT l.granted`,
                );
                return Number(rows[0].n);
              })
              .toBeGreaterThan(0);
          } finally {
            await writer.unsafe("COMMIT;");
          }
          expect(await outcome).toContain("backup stale");
          expect(
            (
              await db.unsafe(
                rewrite("SELECT answers_json FROM ruang_ujian.attempts"),
              )
            )[0].answers_json,
          ).toBe('{"q1":"in-flight"}');
        } finally {
          await writer.unsafe("ROLLBACK;");
          await writer.end({ timeout: 5 });
        }
      },
    );
  });

  test("canonical source remains selectable above archived versions without deleting them", async () => {
    await withQaFixture(async ({ db, rewrite, migrate }) => {
      await migrate();
      await db.unsafe(
        rewrite(`INSERT INTO ruang_ujian.exams
        SELECT 'higher',title,subject,classroom,duration_minutes,questions_json,answer_key_json,source_sha256,bank_id,5,1
        FROM ruang_ujian.exams WHERE id='canonical';`),
      );
      const promote = rewrite(
        `UPDATE ruang_ujian.exams SET version=${canonicalExamVersionSql("canonical")},archived=0 WHERE id='canonical'`,
      );
      await db.unsafe(promote);
      await db.unsafe(promote); // no artificial version growth if already head
      const selectable = await db.unsafe(
        rewrite(
          `SELECT id,version FROM ruang_ujian.exams e WHERE ${selectableCanonicalExamSql("canonical")}`,
        ),
      );
      expect(selectable.map((row) => ({ ...row }))).toEqual([
        { id: "canonical", version: 6 },
      ]);
      const preserved = await db.unsafe(
        rewrite(
          "SELECT version,archived FROM ruang_ujian.exams WHERE id='higher'",
        ),
      );
      expect(preserved.map((row) => ({ ...row }))).toEqual([
        { version: 5, archived: 1 },
      ]);
    });
  });
});
