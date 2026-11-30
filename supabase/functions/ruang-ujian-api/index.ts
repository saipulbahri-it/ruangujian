import postgres from "postgres";
import { Database } from "../../../server/database.ts";
import { handle } from "../../../server/api.ts";

declare const Deno: {
  env: { get: (name: string) => string | undefined };
  serve: (handler: (request: Request) => Promise<Response>) => void;
};

const connection = postgres(
  Deno.env.get("SUPABASE_DB_URL") ?? Deno.env.get("RUANG_UJIAN_DB_URL")!,
  {
  prepare: false,
  max: 1,
  idle_timeout: 20,
  connect_timeout: 10,
  types: {
    bigint: {
      to: 20,
      from: [20],
      serialize: (value: unknown) => String(value),
      parse: (value: string) => Number(value),
    },
  },
});
Deno.serve(async (request) => {
  try {
    const [config] = await connection<
      {
        auth_secret: string;
        teacher_password_hash: string;
        app_origin: string;
      }[]
    >`SELECT auth_secret,teacher_password_hash,app_origin FROM ruang_ujian.app_config WHERE id=true`;
    if (!config)
      return Response.json(
        {
          error: {
            code: "NOT_CONFIGURED",
            message: "Layanan belum dikonfigurasi.",
          },
        },
        { status: 503 },
      );
    const url = new URL(request.url);
    const marker = "/ruang-ujian-api";
    const index = url.pathname.indexOf(marker);
    if (index !== -1)
      url.pathname = url.pathname.slice(index + marker.length) || "/";
    return await handle(new Request(url, request), {
      DB: new Database(connection,connection),
      APP_ORIGIN: config.app_origin,
      AUTH_SECRET: config.auth_secret,
      ACCESS_CARD_KEY: Deno.env.get("ACCESS_CARD_KEY"),
      TEACHER_PASSWORD_HASH: config.teacher_password_hash,
      APP_VERSION: Deno.env.get("APP_VERSION"),
      APP_COMMIT_SHA: Deno.env.get("APP_COMMIT_SHA"),
      APP_BUILD_ID: Deno.env.get("APP_BUILD_ID"),
    });
  } catch {
    console.error(JSON.stringify({ event: "backend.unavailable" }));
    return Response.json(
      {
        error: {
          code: "BACKEND_UNAVAILABLE",
          message:
            "Server belum dapat dihubungi. Jawaban lokal tetap dipertahankan; coba lagi.",
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
});
