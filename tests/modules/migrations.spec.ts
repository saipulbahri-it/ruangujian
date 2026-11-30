import { expect, test } from "@playwright/test";
import { readFile, readdir } from "node:fs/promises";
import { runTrackedMigrations } from "../../scripts/migration-history.ts";

const baseline = "20261130105201";
const modules = "20261130151245";
const schedule = "20261130170000";
const accessCards = "20261201040000";
const versions = [baseline, modules, schedule, accessCards];

/**
 * Pure catalog/query double: never opens a database. Invariant names come from
 * the real generated catalog queries, not a duplicate migration manifest.
 */
function catalog(installed: string[] = [], recorded: string[] = []) {
  const schema = new Set(installed);
  const history = new Set(recorded);
  const missing = new Set<string>();
  const calls: string[] = [];
  const inventories = new Map<string, string>();
  const writes: string[] = [];
  let failVersion = "";
  return {
    schema,
    history,
    missing,
    calls,
    inventories,
    writes,
    failOn(version: string) {
      failVersion = version;
    },
    async query(sql: string): Promise<Record<string, unknown>[]> {
      calls.push(sql);
      if (sql.startsWith("SELECT 'history'")) {
        const version = sql.match(/WHERE version='(\d+)'/)![1];
        inventories.set(version, sql);
        return [...sql.matchAll(/SELECT '([^']+)' AS name/g)].map(
          ([, name]) => ({
            name,
            present:
              name === "history"
                ? history.has(version)
                : schema.has(version) && !missing.has(name),
            complete:
              name === "history" || (schema.has(version) && !missing.has(name)),
          }),
        );
      }
      if (sql.includes("DO $migration_runner$")) {
        const version = sql.match(
          /INSERT INTO ruang_ujian.schema_migrations\(version\) VALUES \('(\d+)'\)/,
        )![1];
        writes.push(sql);
        // Model atomic failure: nothing is marked installed/recorded.
        if (failVersion === version)
          throw Error("simulated transactional failure");
        schema.add(version);
        history.add(version);
      }
      return [];
    },
  };
}

test("fresh schema: apply every migration and record it in the same locked transaction", async () => {
  const db = catalog();
  await runTrackedMigrations(db.query);
  expect([...db.history]).toEqual(versions);
  expect(db.writes).toHaveLength(versions.length);
  for (const sql of db.writes) {
    expect(sql.trim()).toMatch(/^BEGIN;/);
    expect(sql).toContain("pg_advisory_xact_lock(20261130,105201)");
    expect(sql).toContain("EXECUTE '");
    expect(sql.indexOf("EXECUTE '")).toBeLessThan(
      sql.indexOf("INSERT INTO ruang_ujian.schema_migrations"),
    );
    expect(sql).toContain("schema verification failed");
    expect(sql.trim()).toMatch(/COMMIT;$/);
  }
  expect(db.calls[0]).toContain("schema_migrations ENABLE ROW LEVEL SECURITY");
  expect(db.calls[0]).toContain("FROM PUBLIC,anon,authenticated");

  const previousWrites = db.writes.length;
  await runTrackedMigrations(db.query);
  expect(db.writes).toHaveLength(previousWrites);
});

test("complete legacy schema is adopted without replaying CREATE or data backfills", async () => {
  const db = catalog(versions);
  await runTrackedMigrations(db.query);
  expect([...db.history]).toEqual(versions);
  for (const sql of db.writes) {
    expect(sql).not.toContain("EXECUTE '");
    expect(sql).toContain("schema changed; refusing adoption");
    expect(sql.indexOf("schema changed")).toBeLessThan(
      sql.indexOf("INSERT INTO ruang_ujian.schema_migrations"),
    );
  }
});

test("baseline-only legacy schema is adopted before applying modules and schedule", async () => {
  const db = catalog([baseline]);
  await runTrackedMigrations(db.query);
  expect(db.writes[0]).not.toContain("EXECUTE '");
  expect(db.writes[1]).toContain("CREATE TABLE ruang_ujian.teacher_accounts");
  expect(db.writes[2]).toContain(
    "ADD COLUMN IF NOT EXISTS scheduled_at bigint",
  );
});

for (const missing of [
  "table:students",
  "column:exams.bank_id",
  "column:audit_logs.details_json",
  "column:teacher_accounts.password_hash",
  "index:exams_bank_version",
  "index:assignments_class_subject",
  "foreign-key:participants.student_id",
]) {
  test(`partial module schema fails closed: ${missing}`, async () => {
    const db = catalog(versions, [baseline]);
    db.missing.add(missing);
    await expect(runTrackedMigrations(db.query)).rejects.toThrow(
      /partial schema/,
    );
    expect(db.history.has(modules)).toBe(false);
    expect(db.writes).toHaveLength(0);
  });
}

test("one existing teacher table cannot authorize module adoption", async () => {
  const db = catalog([baseline], [baseline]);
  const query = async (sql: string) => {
    const rows = await db.query(sql);
    return rows.map((row) =>
      row.name === "table:teacher_accounts"
        ? { ...row, present: true, complete: true }
        : row,
    );
  };
  await expect(runTrackedMigrations(query)).rejects.toThrow(/partial schema/);
  expect(db.writes).toHaveLength(0);
});

test("tracked schema drift and incomplete baseline also fail closed", async () => {
  for (const missing of ["column:media.base64", "index:auth_expiry"]) {
    const db = catalog(versions, versions);
    db.missing.add(missing);
    await expect(runTrackedMigrations(db.query)).rejects.toThrow(
      /partial schema/,
    );
    expect(db.writes).toHaveLength(0);
  }
});

test("failed migration never records its version or proceeds to later migrations", async () => {
  const db = catalog();
  db.failOn(modules);
  await expect(runTrackedMigrations(db.query)).rejects.toThrow(/simulated/);
  expect([...db.history]).toEqual([baseline]);
  expect(db.inventories.has(schedule)).toBe(false);
});

test("malformed or missing catalog rows cannot authorize adoption", async () => {
  const db = catalog(versions);
  await expect(
    runTrackedMigrations(async (sql) => {
      const rows = await db.query(sql);
      return rows.slice(1);
    }),
  ).rejects.toThrow(/invalid schema inspection/);
  expect(db.writes).toHaveLength(0);
});

// Split CREATE TABLE definitions only at top-level commas, not CHECK/UNIQUE.
function definitions(source: string, start: number) {
  let depth = 1;
  let quoted = false;
  let part = "";
  const result: string[] = [];
  for (let i = start; i < source.length; i++) {
    const c = source[i];
    if (c === "'") {
      if (quoted && source[i + 1] === "'") {
        part += "''";
        i++;
        continue;
      }
      quoted = !quoted;
    }
    if (!quoted) {
      if (c === "(") depth++;
      if (c === ")") depth--;
      if (depth === 0) {
        result.push(part);
        break;
      }
      if (c === "," && depth === 1) {
        result.push(part);
        part = "";
        continue;
      }
    }
    part += c;
  }
  return result;
}

test("adoption inventory covers every introduced table, column and explicit index", async () => {
  const db = catalog(versions);
  await runTrackedMigrations(db.query);
  for (const file of (await readdir("supabase/migrations")).filter((f) =>
    f.endsWith(".sql"),
  )) {
    const version = file.split("_")[0];
    const inventory = db.inventories.get(version)!;
    const source = await readFile(`supabase/migrations/${file}`, "utf8");
    const expectedColumns: string[] = [];
    for (const match of source.matchAll(
      /CREATE TABLE ruang_ujian\.(\w+) \(/g,
    )) {
      const table = match[1];
      expect(inventory).toContain(`'table:${table}'`);
      for (const entry of definitions(source, match.index! + match[0].length)) {
        const column = entry
          .trim()
          .match(/^(\w+)\s+(text|integer|bigint|boolean)\b/i)?.[1];
        if (column) expectedColumns.push(`column:${table}.${column}`);
      }
    }
    for (const match of source.matchAll(
      /ALTER TABLE ruang_ujian\.(\w+) ADD COLUMN (?:IF NOT EXISTS )?(\w+)/g,
    ))
      expectedColumns.push(`column:${match[1]}.${match[2]}`);
    const actualColumns = [
      ...inventory.matchAll(/SELECT '(column:[^']+)' AS name/g),
    ].map((m) => m[1]);
    expect(actualColumns.sort()).toEqual(expectedColumns.sort());
    for (const match of source.matchAll(/CREATE (?:UNIQUE )?INDEX (\w+)/g))
      expect(inventory).toContain(`'index:${match[1]}'`);
  }
  const moduleInventory = db.inventories.get(modules)!;
  expect(moduleInventory).toContain("format_type(a.atttypid,a.atttypmod)");
  expect(moduleInventory).toContain("a.attnotnull=");
  expect(moduleInventory).toContain("pg_get_expr(d.adbin,d.adrelid)");
  expect(moduleInventory).toContain("i.indisvalid AND i.indisready");
  expect(moduleInventory).toContain("i.indisunique=true");
  expect(moduleInventory).toContain("i.indpred IS NULL AND i.indexprs IS NULL");
  expect(moduleInventory).toContain("unnest(i.indoption)");
  expect(moduleInventory).toContain("c.relrowsecurity");
  expect(moduleInventory).toContain("aclexplode");
});
