import { randomBytes, webcrypto } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { userInfo } from "node:os";

const profile = process.argv.includes("--production")
  ? "production"
  : process.argv.includes("--demo")
    ? "demo"
    : process.argv.includes("--qa")
      ? "qa"
      : "local";
const databaseName = {
  local: "ruang_ujian_local",
  qa: "ruang_ujian_qa",
  demo: null,
  production: null,
}[profile];
const settings = {
  local: {
    vars: ".private/local.vars",
    access: ".private/teacher-local.txt",
    origin: "http://localhost:3000",
    label: "lokal",
  },
  qa: {
    vars: ".private/qa.vars",
    access: ".private/teacher-qa.txt",
    origin: "http://127.0.0.1:8788",
    label: "QA",
  },
  demo: {
    vars: ".private/demo.vars",
    access: ".private/teacher-demo.txt",
    origin: "https://demo.ruang-ujian-sd.pages.dev",
    label: "demo",
  },
  production: {
    vars: ".private/production.vars",
    access: ".private/teacher-production.txt",
    origin: "https://ruang-ujian-sd.pages.dev",
    label: "produksi",
  },
}[profile];

const exists = async (path) => {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
};
const parse = (text) =>
  Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
const writeSecret = async (path, content) => {
  await mkdir(".private", { recursive: true });
  await writeFile(path, content, { mode: 0o600 });
};
const databaseUrl = databaseName
  ? `postgres://${encodeURIComponent(userInfo().username)}@127.0.0.1:55436/${databaseName}`
  : null;
const varsContent = (values) =>
  Object.entries(values)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n") + "\n";

if (await exists(settings.vars)) {
  console.log(`${settings.vars} sudah tersedia; tidak diganti.`);
  process.exit(0);
}
if (profile === "local" && (await exists(".dev.vars"))) {
  const legacy = parse(await readFile(".dev.vars", "utf8"));
  if (
    !legacy.AUTH_SECRET ||
    !legacy.TEACHER_PASSWORD_HASH ||
    !(await exists(settings.access))
  )
    throw new Error(
      "Migrasi lokal gagal: .dev.vars atau kata sandi guru lokal tidak lengkap.",
    );
  await writeSecret(
    settings.vars,
    varsContent({
      APP_ORIGIN: settings.origin,
      AUTH_SECRET: legacy.AUTH_SECRET,
      TEACHER_PASSWORD_HASH: legacy.TEACHER_PASSWORD_HASH,
      DATABASE_URL: databaseUrl,
    }),
  );
  console.log(
    `Konfigurasi ${settings.label} dimigrasi ke ${settings.vars}. Nilai rahasia tidak ditampilkan.`,
  );
  process.exit(0);
}

const pepper = randomBytes(32).toString("hex"),
  password = randomBytes(18).toString("base64url"),
  salt = randomBytes(16).toString("hex");
const key = await webcrypto.subtle.importKey(
  "raw",
  new TextEncoder().encode(`${password}:${pepper}`),
  "PBKDF2",
  false,
  ["deriveBits"],
);
const bits = await webcrypto.subtle.deriveBits(
  {
    name: "PBKDF2",
    hash: "SHA-256",
    salt: new TextEncoder().encode(salt),
    iterations: 100000,
  },
  key,
  256,
);
const hash = `pbkdf2:100000:${salt}:${Buffer.from(bits).toString("hex")}`;
await writeSecret(
  settings.vars,
  varsContent({
    APP_ORIGIN: settings.origin,
    AUTH_SECRET: pepper,
    TEACHER_PASSWORD_HASH: hash,
    DATABASE_URL: databaseUrl,
  }),
);
await writeSecret(
  settings.access,
  `Ruang Ujian — akses guru ${settings.label}\nKata sandi: ${password}\nHalaman: ${settings.origin}/guru\nJangan membagikan akses guru kepada peserta.\n`,
);
console.log(
  `Konfigurasi ${settings.label} dibuat di ${settings.vars}. Akses guru tersimpan di ${settings.access}; rahasia tidak ditampilkan di log.`,
);
