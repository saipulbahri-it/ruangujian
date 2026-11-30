import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { userInfo } from "node:os";
import postgres from "postgres";
import { Database } from "../server/database.ts";
import { handle } from "../server/api.ts";

const config = Object.fromEntries(
  (await readFile(".dev.vars", "utf8"))
    .trim()
    .split("\n")
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)];
    }),
);
const databaseUrl =
  process.env.SUPABASE_DB_URL ??
  config.SUPABASE_DB_URL ??
  `postgres://${encodeURIComponent(userInfo().username)}@127.0.0.1:55436/postgres`;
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
  },
);
const env = {
  DB: new Database(connection, connection),
  APP_ORIGIN: process.env.LOCAL_APP_ORIGIN ?? "http://localhost:3000",
  AUTH_SECRET: config.AUTH_SECRET,
  TEACHER_PASSWORD_HASH: config.TEACHER_PASSWORD_HASH,
};
createServer(async (req, res) => {
  try {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const request = new Request(`http://127.0.0.1:8790${req.url}`, {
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
}).listen(8790, "127.0.0.1", () =>
  console.log("API local PostgreSQL: http://127.0.0.1:8790"),
);
