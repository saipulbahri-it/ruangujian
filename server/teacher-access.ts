import type { Database } from "./database.ts";

export type TeacherIdentity = {
  id: string | null;
  name: string;
  role: "admin" | "teacher";
};
export type TeacherEnv = {
  DB: Database;
  AUTH_SECRET: string;
  ACCESS_CARD_KEY?: string;
  teacher?: TeacherIdentity;
};
export class TeacherError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const teacherBad = (message: string) =>
  new TeacherError(400, "INVALID_INPUT", message);
export function scopeSql(alias = "e") {
  return `EXISTS(SELECT 1 FROM ruang_ujian.teaching_assignments ta WHERE ta.teacher_id=? AND ta.classroom=${alias}.classroom AND (ta.subject=${alias}.subject OR ta.subject='*'))`;
}
export async function requireClass(
  env: TeacherEnv,
  classroom: string,
  subject?: string,
) {
  if (env.teacher?.role === "admin") return;
  if (!env.teacher?.id)
    throw new TeacherError(403, "FORBIDDEN", "Akses kelas tidak tersedia.");
  const query = env.DB.prepare(
    `SELECT 1 FROM ruang_ujian.teaching_assignments WHERE teacher_id=? AND classroom=? ${subject ? "AND (subject=? OR subject='*')" : ""} LIMIT 1`,
  );
  const row = await query
    .bind(env.teacher.id, classroom, ...(subject ? [subject] : []))
    .first();
  if (!row)
    throw new TeacherError(
      403,
      "FORBIDDEN",
      "Kelas atau mata pelajaran di luar penugasan Anda.",
    );
}
export async function requireExam(env: TeacherEnv, id: string) {
  const row = await env.DB.prepare("SELECT * FROM ruang_ujian.exams WHERE id=?")
    .bind(id)
    .first<{
      id: string;
      classroom: string;
      subject: string;
      questions_json: string;
      answer_key_json: string;
      title: string;
      bank_id: string;
      version: number;
      duration_minutes: number;
      archived: number;
    }>();
  if (!row)
    throw new TeacherError(404, "NOT_FOUND", "Paket soal tidak ditemukan.");
  await requireClass(env, row.classroom, row.subject);
  return row;
}
export async function recordAudit(
  env: TeacherEnv,
  action: string,
  objectId: string,
  details: Record<string, unknown> = {},
) {
  await env.DB.prepare(
    "INSERT INTO ruang_ujian.audit_logs (id,action,object_id,created_at,actor_id,actor_name,details_json) VALUES (?,?,?,?,?,?,?)",
  )
    .bind(
      crypto.randomUUID(),
      action,
      objectId,
      Date.now(),
      env.teacher?.id ?? null,
      env.teacher?.name ?? "Pengelola utama",
      JSON.stringify(details),
    )
    .run();
}

export async function requireMedia(env: TeacherEnv, id: string) {
  const clause =
    env.teacher?.role === "admin"
      ? ""
      : `AND EXISTS(SELECT 1 FROM ruang_ujian.exams e WHERE (e.id=m.exam_id OR EXISTS(SELECT 1 FROM json_array_elements(e.questions_json::json) q,json_array_elements(q.value->'media') ref WHERE ref.value->>'id'=m.id)) AND ${scopeSql()})`;
  const media = await env.DB.prepare(
    `SELECT m.exam_id FROM ruang_ujian.media m WHERE m.id=? ${clause}`,
  )
    .bind(id, ...(env.teacher?.role === "admin" ? [] : [env.teacher?.id ?? ""]))
    .first<{ exam_id: string }>();
  if (!media)
    throw new TeacherError(
      404,
      "NOT_FOUND",
      "Gambar tidak ditemukan atau di luar penugasan.",
    );
  return media;
}
