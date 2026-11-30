import { verifyPassword } from "./crypto.ts";
import { TeacherError, recordAudit, requireExam, type TeacherEnv } from "./teacher-access.ts";

type Binding = { id: string; sessionId: string; pinHash: string };
const encode = (bytes: Uint8Array) => [...bytes].map((n) => n.toString(16).padStart(2, "0")).join("");
const decode = (hex: string) => Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
const aad = (binding: Binding) => new TextEncoder().encode(JSON.stringify([
  "ruang-ujian:access-card:v1", binding.sessionId, binding.id, binding.pinHash,
]));

export async function accessCardKey(env: Pick<TeacherEnv, "ACCESS_CARD_KEY">) {
  if (!env.ACCESS_CARD_KEY || !/^[0-9a-f]{64}$/i.test(env.ACCESS_CARD_KEY))
    throw new TeacherError(503, "ACCESS_CARD_KEY_UNAVAILABLE", "Kunci penyimpanan kartu belum dikonfigurasi. Hubungi pengelola.");
  return crypto.subtle.importKey("raw", decode(env.ACCESS_CARD_KEY), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptAccessCardPin(pin: string, binding: Binding, key: CryptoKey) {
  if (!/^\d{6}$/.test(pin)) throw new Error("Invalid access-card PIN format.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad(binding) },
    key, new TextEncoder().encode(pin),
  );
  return `v1:${encode(iv)}:${encode(new Uint8Array(encrypted))}`;
}

export async function decryptAccessCardPin(value: string, binding: Binding, key: CryptoKey) {
  try {
    const match = /^v1:([0-9a-f]{24}):([0-9a-f]{44})$/.exec(value);
    if (!match) throw new Error("Invalid ciphertext.");
    const bytes = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decode(match[1]), additionalData: aad(binding) },
      key, decode(match[2]),
    );
    const pin = new TextDecoder().decode(bytes);
    if (!/^\d{6}$/.test(pin)) throw new Error("Invalid decrypted PIN.");
    return pin;
  } catch {
    throw new TeacherError(503, "ACCESS_CARD_DECRYPT_FAILED", "Kartu akses belum dapat dibuka. Hubungi pengelola; jangan mengganti PIN hanya untuk mencetak.");
  }
}

export async function readSessionAccessCards(env: TeacherEnv, sessionId: string) {
  const session = await env.DB.prepare("SELECT id,code,exam_id FROM ruang_ujian.exam_sessions WHERE id=? FOR UPDATE")
    .bind(sessionId).first<{ id: string; code: string; exam_id: string }>();
  if (!session) throw new TeacherError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
  const exam = await requireExam(env, session.exam_id);
  const key = await accessCardKey(env);
  const rows = (await env.DB.prepare(
    "SELECT id,code,name,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=? ORDER BY code FOR SHARE",
  ).bind(sessionId).all<{ id: string; code: string; name: string; pin_hash: string; pin_ciphertext: string | null }>()).results;
  if (!rows.length || rows.some((row) => !row.pin_ciphertext))
    throw new TeacherError(409, "ACCESS_CARDS_NOT_PREPARED", "Kartu sesi lama belum disiapkan untuk cetak langsung. Hubungi pengelola. PIN peserta tidak diubah.");
  const credentials = [];
  for (const row of rows)
    credentials.push({
      id: row.id, code: row.code, name: row.name,
      pin: await decryptAccessCardPin(row.pin_ciphertext!, { id: row.id, sessionId, pinHash: row.pin_hash }, key),
    });
  await recordAudit(env, "session.access_cards_viewed", sessionId, { participants: rows.length });
  return { id: sessionId, code: session.code, title: exam.title, classroom: exam.classroom, credentials };
}

/** Operator-only, transactional backfill: validate every current hash before writing any ciphertext. */
export async function prepareLegacyAccessCards(
  env: TeacherEnv,
  sessionCode: string,
  cards: { code: string; pin: string }[],
) {
  if (env.teacher?.role !== "admin")
    throw new TeacherError(403, "FORBIDDEN", "Hanya pengelola yang dapat menyiapkan kartu sesi lama.");
  const key = await accessCardKey(env);
  const session = await env.DB.prepare("SELECT id,exam_id FROM ruang_ujian.exam_sessions WHERE code=? FOR UPDATE")
    .bind(sessionCode).first<{ id: string; exam_id: string }>();
  if (!session) throw new TeacherError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
  await requireExam(env, session.exam_id);
  const rows = (await env.DB.prepare("SELECT id,code,pin_hash,pin_ciphertext FROM ruang_ujian.participants WHERE session_id=? ORDER BY code FOR UPDATE")
    .bind(session.id).all<{ id: string; code: string; pin_hash: string; pin_ciphertext: string | null }>()).results;
  if (!rows.length || rows.length !== cards.length || new Set(cards.map((card) => card.code)).size !== cards.length)
    throw new TeacherError(400, "ACCESS_CARDS_MISMATCH", "Daftar kartu tidak sesuai dengan peserta sesi.");
  const prepared = [];
  for (const row of rows) {
    const card = cards.find((item) => item.code === row.code);
    if (!card || !/^\d{6}$/.test(card.pin) || !await verifyPassword(card.pin, env.AUTH_SECRET, row.pin_hash))
      throw new TeacherError(409, "ACCESS_CARDS_MISMATCH", "Ada kartu yang tidak cocok dengan PIN aktif. Tidak ada PIN atau kartu tersimpan yang diubah.");
    if (row.pin_ciphertext) {
      if (await decryptAccessCardPin(row.pin_ciphertext, { id: row.id, sessionId: session.id, pinHash: row.pin_hash }, key) !== card.pin)
        throw new TeacherError(409, "ACCESS_CARDS_MISMATCH", "Kartu tersimpan tidak cocok.");
    } else prepared.push({
      id: row.id,
      ciphertext: await encryptAccessCardPin(card.pin, { id: row.id, sessionId: session.id, pinHash: row.pin_hash }, key),
    });
  }
  for (const row of prepared)
    await env.DB.prepare("UPDATE ruang_ujian.participants SET pin_ciphertext=? WHERE id=?")
      .bind(row.ciphertext, row.id).run();
  await recordAudit(env, "session.access_cards_prepared", session.id, { participants: rows.length, prepared: prepared.length });
  return { prepared: prepared.length, participants: rows.length };
}
