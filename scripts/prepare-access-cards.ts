import { readFile, mkdir } from "node:fs/promises";
import { resolve, relative } from "node:path";
import postgres from "postgres";
import { Database } from "../server/database.ts";
import { prepareLegacyAccessCards } from "../server/access-card-pins.ts";
import { TeacherError } from "../server/teacher-access.ts";
import { parseAccessCardsText } from "../src/lib/access-cards.ts";
import { assertSafeDatabaseUrl } from "./test-database.ts";
import { atomicSecretWrite } from "./reseed-helpers.ts";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => {
  const [key, ...rest] = arg.replace(/^--/, "").split("=");
  return [key, rest.join("=")];
}));
if (!["local", "qa"].includes(args.profile) || !args.cards || args.apply !== "true")
  throw new Error("Gunakan --profile=local|qa --cards=.private/berkas.txt --apply=true. Tidak ada dukungan mutasi produksi melalui perintah ini.");
const privateRelative = relative(resolve(".private"), resolve(args.cards));
if (!privateRelative || privateRelative === ".." || privateRelative.startsWith("../"))
  throw new Error("Berkas kartu harus berada di .private agar PIN tidak masuk Git.");
const config = Object.fromEntries((await readFile(`.private/${args.profile}.vars`, "utf8")).trim().split("\n").map((line) => {
  const at = line.indexOf("=");
  return [line.slice(0, at), line.slice(at + 1)];
}));
const databaseUrl = assertSafeDatabaseUrl(config.DATABASE_URL, "ACCESS_CARD_DATABASE_URL");
if (new URL(databaseUrl).pathname !== `/ruang_ujian_${args.profile}`)
  throw new Error("Profil tidak cocok dengan database.");
const input = parseAccessCardsText(await readFile(args.cards, "utf8"));
const sql = postgres(databaseUrl, {
  max: 1, prepare: false, onnotice: () => {},
  types: {
    bigint: { to: 20, from: [20], serialize: (value: unknown) => String(value), parse: Number },
  },
});
try {
  await mkdir(".private/access-card-preparation", { recursive: true, mode: 0o700 });
  const db = new Database(sql, sql);
  const result = await db.transaction(async (DB) => {
    const session = await DB.prepare("SELECT id FROM ruang_ujian.exam_sessions WHERE code=? FOR UPDATE")
      .bind(input.cards.code).first<{ id: string }>();
    if (!session) throw new TeacherError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
    const before = (await DB.prepare("SELECT id,code,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=? ORDER BY code FOR UPDATE")
      .bind(session.id).all()).results;
    await atomicSecretWrite(`.private/access-card-preparation/${args.profile}-${input.cards.code}-${Date.now()}.json`, { sessionId: session.id, before });
    return prepareLegacyAccessCards({
      DB, AUTH_SECRET: config.AUTH_SECRET, ACCESS_CARD_KEY: config.ACCESS_CARD_KEY,
      teacher: { id: null, name: "Pengelola kartu", role: "admin" },
    }, input.cards.code, input.cards.credentials);
  });
  console.log(`Kartu siap: ${result.prepared} salinan terenkripsi ditambahkan untuk ${result.participants} peserta. PIN dan data ujian tidak diubah.`);
} catch (error) {
  console.error(error instanceof TeacherError ? error.message : "Penyiapan kartu gagal dan transaksi dibatalkan. Detail database dan PIN tidak dicetak.");
  process.exitCode = 1;
} finally { await sql.end(); }
