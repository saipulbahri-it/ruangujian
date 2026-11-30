const sessionPattern = /^[A-Z0-9-]{1,40}$/;

export function normalizeSessionCode(value: string) {
  const code = value.trim().toUpperCase();
  if (!sessionPattern.test(code)) throw new Error("Kode ujian tidak valid.");
  return code;
}

export function sessionCodeFromSearch(params: Pick<URLSearchParams, "getAll">) {
  const values = params.getAll("sesi");
  if (values.length !== 1) return "";
  try {
    return normalizeSessionCode(values[0]);
  } catch {
    return "";
  }
}

export function normalizeAppUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Isi URL aplikasi lengkap, misalnya https://alamat-aplikasi.id.");
  }
  if (
    url.protocol !== "https:" || url.username || url.password ||
    url.search || url.hash || url.pathname !== "/" ||
    url.hostname === "localhost" || url.hostname.endsWith(".localhost") ||
    url.hostname === "127.0.0.1" || url.hostname === "[::1]"
  ) {
    throw new Error("Gunakan alamat HTTPS halaman masuk aplikasi, tanpa path, parameter, atau PIN. Jangan gunakan localhost.");
  }
  if (url.href.length > 180) throw new Error("URL terlalu panjang untuk kartu. Gunakan alamat utama aplikasi.");
  return url.href;
}

export function buildExamLink(appUrl: string, sessionCode: string) {
  const url = new URL(normalizeAppUrl(appUrl));
  url.searchParams.set("sesi", normalizeSessionCode(sessionCode));
  return url.href;
}
