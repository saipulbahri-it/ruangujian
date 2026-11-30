import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { runTrackedMigrations } from "./migration-history.ts";
import {
  assertSafeDatabaseUrl,
  resolveTestDatabaseUrl,
} from "./test-database.ts";

const configured = process.argv.includes("--local")
  ? Object.fromEntries(
      (await readFile(".private/local.vars", "utf8"))
        .trim()
        .split("\n")
        .map((line) => {
          const at = line.indexOf("=");
          return [line.slice(0, at), line.slice(at + 1)];
        }),
    ).DATABASE_URL
  : (process.env.DATABASE_URL ?? resolveTestDatabaseUrl());
const target = assertSafeDatabaseUrl(configured, "MIGRATION_DATABASE_URL");
const sql = postgres(target, { max: 1, prepare: false });
try {
  await runTrackedMigrations(async (source) => [...(await sql.unsafe(source))]);
  console.log("Migrasi selesai pada database lokal/QA yang diizinkan.");
} finally {
  await sql.end();
}
