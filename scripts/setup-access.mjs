import { randomBytes, webcrypto } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const production = process.argv.includes("--production");
const path = production ? ".private/production.vars" : ".dev.vars";
try {
  await readFile(path);
  console.log(`${path} sudah tersedia; tidak diganti.`);
  process.exit(0);
} catch {}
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
await mkdir(".private", { recursive: true });
await writeFile(
  path,
  `APP_ORIGIN=${production ? "https://ruang-ujian-git.pages.dev" : "http://127.0.0.1:8788"}\nAUTH_SECRET=${pepper}\nTEACHER_PASSWORD_HASH=${hash}\n`,
  { mode: 0o600 },
);
const accessPath = production
  ? ".private/teacher-production.txt"
  : ".private/teacher-local.txt";
await writeFile(
  accessPath,
  `Ruang Ujian — akses guru ${production ? "produksi" : "lokal"}\nKata sandi: ${password}\nHalaman: ${production ? "https://ruang-ujian-git.pages.dev" : "http://127.0.0.1:8788"}/guru\nJangan membagikan akses guru kepada peserta.\n`,
  { mode: 0o600 },
);
console.log(
  `Konfigurasi dibuat di ${path}. Akses guru tersimpan di ${accessPath}; rahasia tidak ditampilkan di log.`,
);
