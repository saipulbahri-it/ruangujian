import { userInfo } from "node:os";

const productionReference = "hyegkcsezfiawhudctor";
const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1"]);
const testDatabases = new Set(["ruang_ujian_local", "ruang_ujian_qa"]);

function hostnameOf(url: URL) {
  return url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
}

export function assertSafeDatabaseUrl(value: string, label = "Database") {
  let target: URL;
  try {
    target = new URL(value);
  } catch {
    throw new Error(`${label} bukan URL PostgreSQL yang valid.`);
  }

  const host = hostnameOf(target);
  const database = decodeURIComponent(target.pathname.slice(1));
  if (value.toLowerCase().includes(productionReference)) {
    throw new Error(
      `Target database produksi terdeteksi pada ${label}; pengujian dihentikan.`,
    );
  }
  if (
    host === "supabase.com" ||
    host.endsWith(".supabase.com") ||
    host.endsWith(".supabase.co")
  ) {
    throw new Error(
      `Host Supabase produksi terdeteksi pada ${label}; pengujian dihentikan.`,
    );
  }
  if (!loopbackHosts.has(host) && process.env.ALLOW_REMOTE_TEST_DB !== "1") {
    throw new Error(
      `${label} harus berada di loopback. Tetapkan host uji jarak jauh hanya dengan ALLOW_REMOTE_TEST_DB=1.`,
    );
  }
  if (!testDatabases.has(database)) {
    throw new Error(
      `${label} harus memakai database ruang_ujian_local atau ruang_ujian_qa, bukan ${database}.`,
    );
  }
  return value;
}

export function resolveTestDatabaseUrl() {
  const value =
    process.env.TEST_DATABASE_URL ??
    `postgres://${encodeURIComponent(userInfo().username)}@127.0.0.1:55436/ruang_ujian_qa`;
  return assertSafeDatabaseUrl(value, "TEST_DATABASE_URL");
}
