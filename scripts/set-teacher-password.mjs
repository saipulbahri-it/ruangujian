import { randomBytes, webcrypto } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const password = process.env.TEACHER_PASSWORD;
if (!password || password.length < 8)
  throw new Error(
    "TEACHER_PASSWORD harus diisi melalui environment dengan panjang minimal 8 karakter.",
  );

const profiles = [
  {
    vars: ".private/local.vars",
    access: ".private/teacher-local.txt",
    label: "lokal",
  },
  {
    vars: ".private/qa.vars",
    access: ".private/teacher-qa.txt",
    label: "QA",
  },
  {
    vars: ".private/demo.vars",
    access: ".private/teacher-demo.txt",
    label: "demo",
    optional: true,
  },
  {
    vars: ".private/production.vars",
    access: ".private/teacher-production.txt",
    label: "produksi",
  },
];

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
const serialize = (config) =>
  Object.entries(config)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n") + "\n";
const hashPassword = async (value, pepper) => {
  const salt = randomBytes(16).toString("hex");
  const key = await webcrypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${value}:${pepper}`),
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
  return `pbkdf2:100000:${salt}:${Buffer.from(bits).toString("hex")}`;
};

const updated = [];
for (const profile of profiles) {
  let text;
  try {
    text = await readFile(profile.vars, "utf8");
  } catch {
    if (profile.optional) continue;
    throw new Error(`Konfigurasi ${profile.label} tidak ditemukan.`);
  }
  const config = parse(text);
  if (!config.AUTH_SECRET || !config.APP_ORIGIN)
    throw new Error(`Konfigurasi ${profile.label} tidak lengkap.`);
  config.TEACHER_PASSWORD_HASH = await hashPassword(password, config.AUTH_SECRET);
  await writeFile(profile.vars, serialize(config), { mode: 0o600 });
  const access = await readFile(profile.access, "utf8");
  await writeFile(
    profile.access,
    access.replace(/^Kata sandi:.*$/m, "Kata sandi: " + password),
    { mode: 0o600 },
  );
  updated.push(profile.label);
}

try {
  const legacy = parse(await readFile(".dev.vars", "utf8"));
  if (legacy.AUTH_SECRET) {
    legacy.TEACHER_PASSWORD_HASH = await hashPassword(
      password,
      legacy.AUTH_SECRET,
    );
    await writeFile(".dev.vars", serialize(legacy), { mode: 0o600 });
  }
} catch {
  // .dev.vars bersifat opsional dan hanya kompatibilitas Wrangler.
}

console.log(
  `Kata sandi guru diperbarui untuk: ${updated.join(", ")}. Jalankan prepare-server-config untuk SQL produksi/demo.`,
);
