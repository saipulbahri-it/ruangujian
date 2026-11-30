import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { Database } from "../server/database.ts";
import { handle } from "../server/api.ts";
import {
  assertSafeDatabaseUrl,
  resolveTestDatabaseUrl,
} from "./test-database.ts";

const profile = process.env.RUANG_UJIAN_ENV ?? "local";
if (profile !== "local" && profile !== "qa")
  throw new Error("RUANG_UJIAN_ENV harus local atau qa untuk API lokal.");
const varsPath = profile === "qa" ? ".private/qa.vars" : ".private/local.vars";
const config = Object.fromEntries(
  (await readFile(varsPath, "utf8"))
    .trim()
    .split("\n")
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)];
    }),
);
// Test suites may use an isolated PostgreSQL instance without changing .vars
// or touching the persistent local/QA roster.
const databaseUrl =
  profile === "qa" && process.env.TEST_DATABASE_URL
    ? resolveTestDatabaseUrl()
    : assertSafeDatabaseUrl(config.DATABASE_URL, `${profile}.DATABASE_URL`);
if (
  decodeURIComponent(new URL(databaseUrl).pathname.slice(1)) !==
  `ruang_ujian_${profile}`
)
  throw new Error("Profil API tidak cocok dengan nama database.");
const connection = postgres(databaseUrl, {
  prepare: false,
  max: 5,
  connection: { search_path: "ruang_ujian" },
  types: {
    bigint: {
      to: 20,
      from: [20],
      serialize: (value: unknown) => String(value),
      parse: Number,
    },
  },
});
const env = {
  DB: new Database(connection, connection),
  APP_ORIGIN: process.env.LOCAL_APP_ORIGIN ?? config.APP_ORIGIN,
  AUTH_SECRET: config.AUTH_SECRET,
  ACCESS_CARD_KEY: process.env.ACCESS_CARD_KEY ?? config.ACCESS_CARD_KEY,
  TEACHER_PASSWORD_HASH: config.TEACHER_PASSWORD_HASH,
  APP_VERSION: process.env.APP_VERSION,
  APP_COMMIT_SHA: process.env.APP_COMMIT_SHA,
  APP_BUILD_ID: process.env.APP_BUILD_ID,
};
const port = Number(process.env.LOCAL_API_PORT ?? 8790);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("LOCAL_API_PORT bukan port yang valid.");
createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const request = new Request(`http://127.0.0.1:${port}${req.url}`, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: body.length ? body : undefined,
    });
    const response = await handle(request, env);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.writeHead(500);
    res.end("Local backend failed");
  }
}).listen(port, "127.0.0.1", () =>
  console.log(`API ${profile} PostgreSQL: http://127.0.0.1:${port}`),
);
