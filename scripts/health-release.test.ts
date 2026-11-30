import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, type Env } from "../server/api.ts";
import type { Database } from "../server/database.ts";

const DB = {
  transaction<T>(fn: (db: Database) => Promise<T>) {
    return fn(this as unknown as Database);
  },
  prepare(sql: string) {
    assert.equal(sql, "SELECT 1 FROM ruang_ujian.exams LIMIT 1");
    return { first: async () => ({}) };
  },
} as unknown as Database;
const env: Env = {
  DB,
  APP_ORIGIN: "https://example.invalid",
  AUTH_SECRET: "synthetic-secret-for-unit-test-only",
  TEACHER_PASSWORD_HASH: "synthetic-hash",
};
test("health hanya menerbitkan metadata backend publik yang valid", async () => {
  const response = await handle(
    new Request("https://example.invalid/api/health"),
    {
      ...env,
      APP_VERSION: "0.1.0",
      APP_COMMIT_SHA: "b".repeat(40),
      APP_BUILD_ID: "fixture-123",
    },
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    ok: true,
    release: {
      apiVersion: "1",
      appVersion: "0.1.0",
      commit: "b".repeat(40),
      buildId: "fixture-123",
    },
  });
});
test("health tidak menebak identitas backend atau membocorkan nilai invalid", async () => {
  const response = await handle(
    new Request("https://example.invalid/api/health"),
    {
      ...env,
      APP_VERSION: "contoh rahasia tidak valid",
      APP_COMMIT_SHA: "bukan-sha",
      APP_BUILD_ID: "<invalid>",
    },
  );
  const payload = await response.json();
  assert.deepEqual(payload.release, {
    apiVersion: "1",
    appVersion: null,
    commit: null,
    buildId: null,
  });
  assert.equal(JSON.stringify(payload).includes(env.AUTH_SECRET), false);
});
