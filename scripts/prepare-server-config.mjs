import { readFile, writeFile, mkdir } from "node:fs/promises";
const profile = process.argv.includes("--demo") ? "demo" : "production";
const settings = {
  demo: {
    vars: ".private/demo.vars",
    origin: "https://demo.ruang-ujian-sd.pages.dev",
    output: ".private/import/app-config-demo.sql",
    label: "demo",
  },
  production: {
    vars: ".private/production.vars",
    origin: "https://ruang-ujian-sd.pages.dev",
    output: ".private/import/app-config.sql",
    label: "produksi",
  },
}[profile];
const config = Object.fromEntries(
  (await readFile(settings.vars, "utf8"))
    .trim()
    .split("\n")
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)];
    }),
);
const q = (value) => "'" + String(value).replaceAll("'", "''") + "'";
if (
  !config.AUTH_SECRET ||
  !config.TEACHER_PASSWORD_HASH ||
  config.APP_ORIGIN !== settings.origin ||
  config.DATABASE_URL ||
  config.SUPABASE_DB_URL
)
  throw new Error(
    `Konfigurasi ${settings.label} belum lengkap, origin salah, atau mengandung URL database. URL database hanya boleh menjadi secret Supabase Edge.`,
  );
await mkdir(".private/import", { recursive: true });
await writeFile(
  settings.output,
  `INSERT INTO ruang_ujian.app_config (id,auth_secret,teacher_password_hash,app_origin) VALUES (true,${q(config.AUTH_SECRET)},${q(config.TEACHER_PASSWORD_HASH)},${q(config.APP_ORIGIN)}) ON CONFLICT(id) DO UPDATE SET auth_secret=EXCLUDED.auth_secret, teacher_password_hash=EXCLUDED.teacher_password_hash, app_origin=EXCLUDED.app_origin;\n`,
  { mode: 0o600 },
);
console.log(
  `SQL konfigurasi ${settings.label} siap di ${settings.output}. Nilai rahasia tidak ditampilkan.`,
);
