import { z } from "zod";
import { passwordHash, sha256, verifyPassword } from "./crypto.ts";
import { accessCardKey, encryptAccessCardPin, readSessionAccessCards } from "./access-card-pins.ts";
import {
  TeacherError,
  teacherBad as bad,
  requireClass,
  requireExam,
  requireMedia,
  recordAudit,
  scopeSql,
  type TeacherEnv,
} from "./teacher-access.ts";

const id = z.string().min(1).max(100);
const classroom = z.string().trim().min(1).max(80);
const person = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{1,20}$/),
  name: z.string().trim().min(1).max(100),
  classroom,
  active: z.number().int().min(0).max(1).default(1),
  revision: z.number().int().nonnegative().optional(),
});
const question = z.object({
  id: z.string().min(1).max(80),
  number: z.number().int().min(1).max(100),
  type: z.enum(["Pilihan ganda", "Isian singkat", "Uraian"]),
  prompt: z.string().trim().min(1).max(5000),
  options: z.array(z.string().trim().min(1).max(1000)).max(8),
  maxScore: z.number().positive().max(100),
  media: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        alt: z.string().min(1).max(300),
      }),
    )
    .max(5),
});
const bank = z.object({
  title: z.string().trim().min(3).max(160),
  subject: z.string().trim().min(1).max(80),
  classroom,
  duration: z.number().int().min(5).max(180),
  version: z.number().int().positive().optional(),
  questions: z.array(question).min(1).max(100),
  answerKey: z.record(
    z.string(),
    z.object({
      correctIndex: z.number().int().nonnegative().optional(),
      rubric: z.string().max(5000).optional(),
    }),
  ),
});
export function validateBank(
  questions: z.infer<typeof question>[],
  key: z.infer<typeof bank>["answerKey"],
) {
  if (
    new Set(questions.map((q) => q.id)).size !== questions.length ||
    new Set(questions.map((q) => q.number)).size !== questions.length
  )
    throw bad("ID dan nomor soal harus unik.");
  for (const q of questions) {
    const k = key[q.id];
    if (
      q.type === "Pilihan ganda" &&
      (q.options.length < 2 ||
        k?.correctIndex === undefined ||
        k.correctIndex >= q.options.length)
    )
      throw bad(`Kunci/pilihan soal ${q.number} belum valid.`);
    if (q.type !== "Pilihan ganda" && !k?.rubric?.trim())
      throw bad(`Rubrik soal ${q.number} wajib diisi.`);
  }
}
function admin(env: TeacherEnv) {
  if (env.teacher?.role !== "admin")
    throw new TeacherError(
      403,
      "FORBIDDEN",
      "Hanya pengelola utama yang dapat mengelola akun.",
    );
}
export async function readiness(env: TeacherEnv, sessionId: string) {
  const s = await env.DB.prepare(
    "SELECT * FROM ruang_ujian.exam_sessions WHERE id=?",
  )
    .bind(sessionId)
    .first<{
      exam_id: string;
      status: string;
      duration_minutes: number;
      published: number;
      archived: number;
    }>();
  if (!s) throw new TeacherError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
  const exam = await requireExam(env, s.exam_id);
  const participants = await env.DB.prepare(
    "SELECT COUNT(*)::int AS n FROM ruang_ujian.participants WHERE session_id=?",
  )
    .bind(sessionId)
    .first<{ n: number }>();
  const rows = (
    await env.DB.prepare(
      "SELECT id,submitted_at,manual_scores_json FROM ruang_ujian.attempts WHERE session_id=?",
    )
      .bind(sessionId)
      .all<{
        id: string;
        submitted_at: number | null;
        manual_scores_json: string;
      }>()
  ).results;
  const questions = JSON.parse(exam.questions_json) as z.infer<
    typeof question
  >[];
  const incomplete = rows.filter((a) => a.submitted_at === null).length;
  const pending = rows.reduce(
    (n, a) =>
      n +
      questions.filter(
        (q) =>
          q.type !== "Pilihan ganda" &&
          JSON.parse(a.manual_scores_json)[q.id]?.score == null,
      ).length,
    0,
  );
  const openReasons: string[] = [];
  try {
    validateBank(questions, JSON.parse(exam.answer_key_json));
  } catch (e) {
    openReasons.push((e as Error).message);
  }
  if (!participants?.n) openReasons.push("Belum ada peserta.");
  if (s.archived) openReasons.push("Sesi masih diarsipkan.");
  if (s.status !== "draft") openReasons.push("Hanya draft yang dapat dibuka.");
  const publishReasons: string[] = [];
  if (s.status !== "closed") publishReasons.push("Tutup sesi terlebih dahulu.");
  if (!rows.length) publishReasons.push("Belum ada percobaan ujian.");
  if (incomplete)
    publishReasons.push(`${incomplete} percobaan belum difinalisasi.`);
  if (pending)
    publishReasons.push(`${pending} jawaban tertulis belum dinilai.`);
  return {
    participants: participants?.n ?? 0,
    started: rows.length,
    incomplete,
    pending,
    canOpen: openReasons.length === 0,
    canPublish: publishReasons.length === 0,
    openReasons,
    publishReasons,
  };
}
export async function teacherModules(
  request: Request,
  env: TeacherEnv,
  parse: (request: Request, limit?: number) => Promise<unknown>,
  json: (data: unknown, status?: number) => Response,
): Promise<Response | null> {
  const url = new URL(request.url),
    p = url.pathname.replace(/\/$/, ""),
    m = request.method;
  if (p === "/api/teacher/me" && m === "GET")
    return json({
      ...env.teacher,
      assignments: env.teacher?.id
        ? (
            await env.DB.prepare(
              "SELECT classroom,subject FROM ruang_ujian.teaching_assignments WHERE teacher_id=? ORDER BY classroom,subject",
            )
              .bind(env.teacher.id)
              .all()
          ).results
        : [],
    });
  if (p === "/api/teacher/me/password" && m === "POST") {
    if (!env.teacher?.id)
      throw bad("Gunakan akun individual untuk mengubah kata sandi di sini.");
    const data = z
      .object({
        currentPassword: z.string().min(1).max(200),
        password: z.string().min(12).max(200),
      })
      .parse(await parse(request));
    const bucket = "password:" + env.teacher.id;
    const failures = await env.DB.prepare(
      "SELECT COUNT(*)::int AS n FROM ruang_ujian.login_failures WHERE bucket=? AND created_at>?",
    )
      .bind(bucket, Date.now() - 900000)
      .first<{ n: number }>();
    if ((failures?.n ?? 0) >= 10)
      throw new TeacherError(
        429,
        "RATE_LIMIT",
        "Terlalu banyak percobaan. Coba lagi dalam 15 menit.",
      );
    const account = await env.DB.prepare(
      "SELECT password_hash FROM ruang_ujian.teacher_accounts WHERE id=?",
    )
      .bind(env.teacher.id)
      .first<{ password_hash: string }>();
    if (
      !account ||
      !(await verifyPassword(
        data.currentPassword,
        env.AUTH_SECRET,
        account.password_hash,
      ))
    ) {
      await env.DB.prepare(
        "INSERT INTO ruang_ujian.login_failures VALUES (?,?)",
      )
        .bind(bucket, Date.now())
        .run();
      throw bad("Kata sandi saat ini tidak sesuai.");
    }
    await env.DB.prepare(
      "UPDATE ruang_ujian.teacher_accounts SET password_hash=? WHERE id=?",
    )
      .bind(await passwordHash(data.password, env.AUTH_SECRET), env.teacher.id)
      .run();
    await env.DB.prepare(
      "DELETE FROM ruang_ujian.auth_sessions WHERE teacher_id=?",
    )
      .bind(env.teacher.id)
      .run();
    await env.DB.prepare(
      "DELETE FROM ruang_ujian.login_failures WHERE bucket=?",
    )
      .bind(bucket)
      .run();
    await recordAudit(env, "teacher.password_changed", env.teacher.id);
    return json({ ok: true });
  }
  if (p === "/api/teacher/classrooms") {
    if (m === "GET")
      return json(
        (
          await env.DB.prepare(
            `SELECT c.* FROM ruang_ujian.classrooms c ${env.teacher?.role === "admin" ? "" : "WHERE EXISTS(SELECT 1 FROM ruang_ujian.teaching_assignments ta WHERE ta.teacher_id=? AND ta.classroom=c.id)"} ORDER BY name`,
          )
            .bind(...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]))
            .all()
        ).results,
      );
    if (m === "POST") {
      admin(env);
      const data = z.object({ name: classroom }).parse(await parse(request));
      await env.DB.prepare(
        "INSERT INTO ruang_ujian.classrooms (id,name) VALUES (?,?) ON CONFLICT(id) DO NOTHING",
      )
        .bind(data.name, data.name)
        .run();
      await recordAudit(env, "classroom.created", data.name);
      return json({ ok: true }, 201);
    }
  }
  if (p === "/api/teacher/students") {
    if (m === "GET") {
      const c = classroom.parse(url.searchParams.get("classroom") ?? "IV-A");
      await requireClass(env, c);
      return json(
        (
          await env.DB.prepare(
            "SELECT * FROM ruang_ujian.students WHERE classroom=? ORDER BY code",
          )
            .bind(c)
            .all()
        ).results,
      );
    }
    if (m === "POST") {
      const data = z
        .object({
          students: z.array(person).min(1).max(500),
          updateExisting: z.boolean().default(false),
        })
        .parse(await parse(request));
      if (
        new Set(data.students.map((s) => s.classroom + ":" + s.code)).size !==
        data.students.length
      )
        throw bad("Nomor siswa duplikat di dalam daftar impor.");
      for (const c of [
        ...new Set(data.students.map((s) => s.classroom)),
      ].sort()) {
        await requireClass(env, c);
        const found = await env.DB.prepare(
          "SELECT id FROM ruang_ujian.classrooms WHERE id=? AND active=1 FOR UPDATE",
        )
          .bind(c)
          .first();
        if (!found) throw bad("Kelas tidak ditemukan atau tidak aktif.");
      }
      for (const student of data.students) {
        const existing = await env.DB.prepare(
          "SELECT id,revision FROM ruang_ujian.students WHERE classroom=? AND code=?",
        )
          .bind(student.classroom, student.code)
          .first<{ id: string; revision: number }>();
        if (existing && !data.updateExisting && !student.id)
          throw bad(
            `Nomor ${student.code} sudah ada di kelas ${student.classroom}.`,
          );
        if (student.id && (!existing || existing.id !== student.id))
          throw bad("Identitas siswa tidak sesuai.");
        if (
          student.revision !== undefined &&
          existing &&
          student.revision !== existing.revision
        )
          throw new TeacherError(
            409,
            "STUDENT_CONFLICT",
            "Data siswa berubah. Muat ulang sebelum menyimpan.",
          );
      }
      for (const student of data.students) {
        await env.DB.prepare(
          "INSERT INTO ruang_ujian.students (id,classroom,code,name,active) VALUES (?,?,?,?,?) ON CONFLICT(classroom,code) DO UPDATE SET name=EXCLUDED.name,active=EXCLUDED.active,revision=ruang_ujian.students.revision+1",
        )
          .bind(
            student.id ?? crypto.randomUUID(),
            student.classroom,
            student.code,
            student.name,
            student.active,
          )
          .run();
      }
      await recordAudit(env, "students.imported", data.students[0].classroom, {
        count: data.students.length,
      });
      return json({ ok: true, count: data.students.length });
    }
  }
  if (p === "/api/teacher/accounts") {
    admin(env);
    if (m === "GET")
      return json(
        (
          await env.DB.prepare(
            "SELECT id,username,name,role,active,created_at,(SELECT COALESCE(json_agg(json_build_object('classroom',a.classroom,'subject',a.subject)),'[]'::json) FROM ruang_ujian.teaching_assignments a WHERE a.teacher_id=t.id) AS assignments FROM ruang_ujian.teacher_accounts t ORDER BY name",
          ).all()
        ).results,
      );
    if (m === "POST") {
      const data = z
        .object({
          id: z.string().uuid().optional(),
          username: z
            .string()
            .trim()
            .toLowerCase()
            .regex(/^[a-z0-9._-]{3,80}$/),
          name: z.string().trim().min(1).max(100),
          password: z.string().min(12).max(200).optional(),
          role: z.enum(["admin", "teacher"]),
          active: z.number().int().min(0).max(1),
          assignments: z
            .array(
              z.object({
                classroom,
                subject: z.string().trim().min(1).max(80),
              }),
            )
            .max(100),
        })
        .parse(await parse(request));
      if (!data.id && !data.password)
        throw bad("Kata sandi awal minimal 12 karakter wajib diisi.");
      if (
        data.id === env.teacher?.id &&
        (!data.active || data.role !== "admin")
      )
        throw bad("Jangan mencabut akun administrator yang sedang digunakan.");
      if (data.role === "teacher" && !data.assignments.length)
        throw bad("Guru memerlukan setidaknya satu penugasan.");
      for (const assignment of data.assignments)
        if (
          !(await env.DB.prepare(
            "SELECT id FROM ruang_ujian.classrooms WHERE id=? AND active=1",
          )
            .bind(assignment.classroom)
            .first())
        )
          throw bad("Kelas penugasan tidak ditemukan.");
      const duplicateUsername = await env.DB.prepare(
        "SELECT id FROM ruang_ujian.teacher_accounts WHERE username=?",
      )
        .bind(data.username)
        .first<{ id: string }>();
      if (duplicateUsername && duplicateUsername.id !== data.id)
        throw new TeacherError(
          409,
          "DUPLICATE_USERNAME",
          "Username sudah dipakai akun lain.",
        );
      const accountId = data.id ?? crypto.randomUUID();
      if (data.id) {
        const existing = await env.DB.prepare(
          "SELECT id FROM ruang_ujian.teacher_accounts WHERE id=? FOR UPDATE",
        )
          .bind(data.id)
          .first();
        if (!existing)
          throw new TeacherError(404, "NOT_FOUND", "Akun tidak ditemukan.");
        await env.DB.prepare(
          "UPDATE ruang_ujian.teacher_accounts SET username=?,name=?,role=?,active=? WHERE id=?",
        )
          .bind(data.username, data.name, data.role, data.active, accountId)
          .run();
        if (data.password)
          await env.DB.prepare(
            "UPDATE ruang_ujian.teacher_accounts SET password_hash=? WHERE id=?",
          )
            .bind(await passwordHash(data.password, env.AUTH_SECRET), accountId)
            .run();
        await env.DB.prepare(
          "DELETE FROM ruang_ujian.auth_sessions WHERE teacher_id=?",
        )
          .bind(accountId)
          .run();
      } else
        await env.DB.prepare(
          "INSERT INTO ruang_ujian.teacher_accounts (id,username,name,password_hash,role,active,created_at) VALUES (?,?,?,?,?,?,?)",
        )
          .bind(
            accountId,
            data.username,
            data.name,
            await passwordHash(data.password!, env.AUTH_SECRET),
            data.role,
            data.active,
            Date.now(),
          )
          .run();
      await env.DB.prepare(
        "DELETE FROM ruang_ujian.teaching_assignments WHERE teacher_id=?",
      )
        .bind(accountId)
        .run();
      for (const a of data.assignments) {
        await env.DB.prepare(
          "INSERT INTO ruang_ujian.teaching_assignments VALUES (?,?,?) ON CONFLICT DO NOTHING",
        )
          .bind(accountId, a.classroom, a.subject)
          .run();
      }
      await recordAudit(env, "teacher.updated", accountId, {
        username: data.username,
        role: data.role,
        active: data.active,
        assignments: data.assignments,
      });
      return json({ id: accountId });
    }
  }
  if (p === "/api/teacher/audit" && m === "GET") {
    const rows = (
      await env.DB.prepare(
        `SELECT id,action,object_id,created_at,actor_name,details_json FROM ruang_ujian.audit_logs ${env.teacher?.role === "admin" ? "" : "WHERE actor_id=?"} ORDER BY created_at DESC LIMIT 200`,
      )
        .bind(...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]))
        .all<{ details_json: string }>()
    ).results;
    return json(
      rows.map(({ details_json, ...r }) => ({
        ...r,
        details: JSON.parse(details_json),
      })),
    );
  }
  const bankMatch = p.match(
    /^\/api\/teacher\/banks(?:\/([A-Za-z0-9-]+))?(?:\/(archive|versions))?$/,
  );
  if (bankMatch) {
    const target = bankMatch[1],
      action = bankMatch[2];
    if (m === "GET" && !target) {
      const rows = (
        await env.DB.prepare(
          `SELECT id,bank_id,version,archived,title,subject,classroom,duration_minutes AS duration,json_array_length(questions_json::json) AS "questionCount" FROM ruang_ujian.exams e WHERE version=(SELECT MAX(version) FROM ruang_ujian.exams v WHERE v.bank_id=e.bank_id) ${env.teacher?.role === "admin" ? "" : `AND ${scopeSql()}`} ORDER BY title`,
        )
          .bind(...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]))
          .all()
      ).results;
      return json(rows);
    }
    if (target && m === "GET") {
      const e = await requireExam(env, target);
      if (action === "versions")
        return json(
          (
            await env.DB.prepare(
              `SELECT id,version,title,archived FROM ruang_ujian.exams e WHERE bank_id=? ${env.teacher?.role === "admin" ? "" : `AND ${scopeSql()}`} ORDER BY version DESC`,
            )
              .bind(
                e.bank_id,
                ...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]),
              )
              .all()
          ).results,
        );
      return json({
        ...e,
        duration: e.duration_minutes,
        questions: JSON.parse(e.questions_json),
        answerKey: JSON.parse(e.answer_key_json),
        questions_json: undefined,
        answer_key_json: undefined,
      });
    }
    if (target && action === "archive" && m === "POST") {
      const e = await requireExam(env, target);
      const head = await env.DB.prepare(
        "SELECT id FROM ruang_ujian.exams WHERE bank_id=? ORDER BY version DESC LIMIT 1",
      )
        .bind(e.bank_id)
        .first<{ id: string }>();
      if (head) await requireExam(env, head.id);
      const data = z
        .object({ archived: z.number().int().min(0).max(1) })
        .parse(await parse(request));
      await env.DB.prepare(
        "UPDATE ruang_ujian.exams SET archived=? WHERE bank_id=?",
      )
        .bind(data.archived, e.bank_id)
        .run();
      await recordAudit(env, "bank.archived", target, {
        archived: data.archived,
      });
      return json({ ok: true });
    }
    if (m === "POST" && !action) {
      const data = bank.parse(await parse(request));
      await requireClass(env, data.classroom, data.subject);
      validateBank(data.questions, data.answerKey);
      let bankId = crypto.randomUUID(),
        version = 1;
      if (target) {
        const old = await requireExam(env, target);
        const head = await env.DB.prepare(
          "SELECT id,version FROM ruang_ujian.exams WHERE bank_id=? ORDER BY version DESC LIMIT 1 FOR UPDATE",
        )
          .bind(old.bank_id)
          .first<{ id: string; version: number }>();
        if (!head || data.version !== head.version)
          throw new TeacherError(
            409,
            "BANK_CONFLICT",
            "Versi paket berubah. Muat ulang sebelum menyimpan.",
          );
        await requireExam(env, head.id);
        bankId = old.bank_id;
        version = head.version + 1;
      }
      for (const mediaId of new Set(
        data.questions.flatMap((q) => q.media.map((x) => x.id)),
      ))
        await requireMedia(env, mediaId);
      const newId = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO ruang_ujian.exams (id,title,subject,classroom,duration_minutes,questions_json,answer_key_json,source_sha256,bank_id,version) VALUES (?,?,?,?,?,?,?,?,?,?)",
      )
        .bind(
          newId,
          data.title,
          data.subject,
          data.classroom,
          data.duration,
          JSON.stringify(data.questions),
          JSON.stringify(data.answerKey),
          await sha256(JSON.stringify(data)),
          bankId,
          version,
        )
        .run();
      await recordAudit(env, "bank.version_created", newId, {
        bankId,
        version,
      });
      return json({ id: newId, bankId, version }, 201);
    }
  }
  if (p === "/api/teacher/media" && m === "POST") {
    const data = z
      .object({
        examId: id,
        mime: z.enum(["image/png", "image/jpeg", "image/webp"]),
        base64: z.string().min(1).max(2800000),
      })
      .parse(await parse(request, 3000000));
    await requireExam(env, data.examId);
    let bytes: Uint8Array;
    try {
      bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    } catch {
      throw bad("Isi gambar tidak valid.");
    }
    const png =
        bytes[0] === 137 &&
        bytes[1] === 80 &&
        bytes[2] === 78 &&
        bytes[3] === 71,
      jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
      webp =
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
    if (
      bytes.length > 2000000 ||
      !(data.mime === "image/png"
        ? png
        : data.mime === "image/jpeg"
          ? jpeg
          : webp)
    )
      throw bad("Gambar harus PNG/JPEG/WebP yang valid, maksimal 2 MB.");
    const mediaId = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO ruang_ujian.media (id,exam_id,mime,base64) VALUES (?,?,?,?)",
    )
      .bind(mediaId, data.examId, data.mime, data.base64)
      .run();
    await recordAudit(env, "media.created", mediaId);
    return json({ id: mediaId }, 201);
  }
  const sessionMatch = p.match(
    /^\/api\/teacher\/sessions\/([a-f0-9-]+)\/(readiness|archive|duplicate|results|access-cards)$/,
  );
  if (sessionMatch) {
    const sessionId = sessionMatch[1],
      action = sessionMatch[2];
    const s = await env.DB.prepare(
      "SELECT * FROM ruang_ujian.exam_sessions WHERE id=? FOR UPDATE",
    )
      .bind(sessionId)
      .first<{
        id: string;
        exam_id: string;
        duration_minutes: number;
        run_no: number;
        status: string;
        published: number;
        parent_id: string | null;
      }>();
    if (!s) throw new TeacherError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
    const exam = await requireExam(env, s.exam_id);
    if (action === "access-cards" && m === "GET")
      return json(await readSessionAccessCards(env, sessionId));
    if (action === "readiness" && m === "GET")
      return json(await readiness(env, sessionId));
    if (action === "archive" && m === "POST") {
      const data = z
        .object({ archived: z.number().int().min(0).max(1) })
        .parse(await parse(request));
      if (s.status === "open") throw bad("Tutup sesi sebelum mengarsipkannya.");
      await env.DB.prepare(
        "UPDATE ruang_ujian.exam_sessions SET archived=? WHERE id=?",
      )
        .bind(data.archived, sessionId)
        .run();
      await recordAudit(env, "session.archived", sessionId, data);
      return json({ ok: true });
    }
    if (action === "duplicate" && m === "POST") {
      const data = z
        .object({
          kind: z.enum(["duplicate", "remedial"]),
          participantIds: z.array(z.string().uuid()).min(1).max(100).optional(),
          duration: z.number().int().min(5).max(180).optional(),
        })
        .parse(await parse(request));
      const all = (
        await env.DB.prepare(
          "SELECT p.*,a.submitted_at,a.manual_scores_json FROM ruang_ujian.participants p LEFT JOIN ruang_ujian.attempts a ON a.participant_id=p.id WHERE p.session_id=? ORDER BY p.code",
        )
          .bind(sessionId)
          .all<{
            id: string;
            code: string;
            name: string;
            student_id: string | null;
            submitted_at: number | null;
            manual_scores_json: string | null;
          }>()
      ).results;
      const selected = data.participantIds
        ? all.filter((p) => data.participantIds!.includes(p.id))
        : all;
      if (
        !selected.length ||
        (data.participantIds &&
          selected.length !== new Set(data.participantIds).size)
      )
        throw bad("Peserta sumber tidak valid.");
      if (
        data.kind === "remedial" &&
        (s.status !== "closed" || selected.some((p) => !p.submitted_at))
      )
        throw bad(
          "Remedial memerlukan sesi tertutup dan peserta yang sudah mengumpulkan.",
        );
      if (data.kind === "remedial") {
        const writtenQuestions = (
          JSON.parse(exam.questions_json) as z.infer<typeof question>[]
        ).filter((q) => q.type !== "Pilihan ganda");
        if (
          selected.some((p) =>
            writtenQuestions.some(
              (q) =>
                JSON.parse(p.manual_scores_json ?? "{}")[q.id]?.score == null,
            ),
          )
        )
          throw bad("Lengkapi koreksi sumber sebelum membuat remedial.");
      }
      const newId = crypto.randomUUID(),
        code = crypto
          .randomUUID()
          .replaceAll("-", "")
          .slice(0, 8)
          .toUpperCase();
      const cardKey = await accessCardKey(env);
      await env.DB.prepare(
        "INSERT INTO ruang_ujian.exam_sessions (id,exam_id,code,duration_minutes,created_at,parent_id,kind,run_no) VALUES (?,?,?,?,?,?,?,?)",
      )
        .bind(
          newId,
          s.exam_id,
          code,
          data.duration ?? s.duration_minutes,
          Date.now(),
          sessionId,
          data.kind,
          data.kind === "remedial" ? s.run_no + 1 : 1,
        )
        .run();
      const credentials = [];
      for (const p of selected) {
        const n = crypto.getRandomValues(new Uint32Array(1))[0],
          pin = String(100000 + (n % 900000)),
          pid = crypto.randomUUID();
        const pinHash = await passwordHash(pin, env.AUTH_SECRET);
        const ciphertext = await encryptAccessCardPin(pin, { id: pid, sessionId: newId, pinHash }, cardKey);
        await env.DB.prepare(
          "INSERT INTO ruang_ujian.participants (id,session_id,code,name,pin_hash,student_id,source_participant_id,pin_ciphertext) VALUES (?,?,?,?,?,?,?,?)",
        )
          .bind(
            pid,
            newId,
            p.code,
            p.name,
            pinHash,
            p.student_id,
            p.id,
            ciphertext,
          )
          .run();
        credentials.push({ id: pid, code: p.code, name: p.name, pin });
      }
      await recordAudit(env, `session.${data.kind}`, newId, {
        sourceSessionId: sessionId,
        participants: credentials.length,
      });
      return json({ id: newId, code, credentials }, 201);
    }
    if (action === "results" && m === "GET") {
      const qs = JSON.parse(exam.questions_json) as z.infer<typeof question>[],
        key = JSON.parse(exam.answer_key_json);
      const rows = (
        await env.DB.prepare(
          "SELECT p.id,p.code,p.name,p.source_participant_id,a.id AS attempt_id,a.submitted_at,a.answers_json,a.manual_scores_json,a.grade_revision FROM ruang_ujian.participants p LEFT JOIN ruang_ujian.attempts a ON a.participant_id=p.id WHERE p.session_id=? ORDER BY p.code",
        )
          .bind(sessionId)
          .all<{
            id: string;
            code: string;
            name: string;
            attempt_id: string | null;
            submitted_at: number | null;
            answers_json: string | null;
            manual_scores_json: string | null;
            source_participant_id: string | null;
          }>()
      ).results;
      const results = [];
      for (const p of rows) {
        const answers = JSON.parse(p.answers_json ?? "{}"),
          manual = JSON.parse(p.manual_scores_json ?? "{}");
        let automatic = 0,
          written = 0,
          pending = 0;
        for (const q of qs) {
          if (q.type === "Pilihan ganda") {
            if (answers[q.id] === String(key[q.id]?.correctIndex))
              automatic += q.maxScore;
          } else if (manual[q.id]?.score == null) pending++;
          else written += manual[q.id].score;
        }
        const maxScore = qs.reduce((a, q) => a + q.maxScore, 0);
        const history = [];
        let parent = p.source_participant_id;
        for (let i = 0; parent && i < 100; i++) {
          const previous = await env.DB.prepare(
            "SELECT p.id,p.source_participant_id,p.session_id,s.code,s.run_no,a.submitted_at,a.answers_json,a.manual_scores_json,e.questions_json,e.answer_key_json FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON s.id=p.session_id JOIN ruang_ujian.exams e ON e.id=s.exam_id LEFT JOIN ruang_ujian.attempts a ON a.participant_id=p.id WHERE p.id=?",
          )
            .bind(parent)
            .first<{
              id: string;
              source_participant_id: string | null;
              session_id: string;
              code: string;
              run_no: number;
              submitted_at: number | null;
              answers_json: string | null;
              manual_scores_json: string | null;
              questions_json: string;
              answer_key_json: string;
            }>();
          if (!previous) break;
          const previousQuestions = JSON.parse(
              previous.questions_json,
            ) as z.infer<typeof question>[],
            previousKey = JSON.parse(previous.answer_key_json),
            previousAnswers = JSON.parse(previous.answers_json ?? "{}"),
            previousManual = JSON.parse(previous.manual_scores_json ?? "{}");
          let previousTotal = 0,
            previousPending = 0,
            previousMax = 0;
          for (const q of previousQuestions) {
            previousMax += q.maxScore;
            if (q.type === "Pilihan ganda") {
              if (
                previousAnswers[q.id] ===
                String(previousKey[q.id]?.correctIndex)
              )
                previousTotal += q.maxScore;
            } else if (previousManual[q.id]?.score == null) previousPending++;
            else previousTotal += previousManual[q.id].score;
          }
          history.push({
            id: previous.id,
            session_id: previous.session_id,
            code: previous.code,
            run_no: previous.run_no,
            value:
              previous.submitted_at && !previousPending
                ? Math.round((previousTotal / previousMax) * 100)
                : null,
          });
          parent = previous.source_participant_id;
        }
        results.push({
          ...p,
          answers_json: undefined,
          manual_scores_json: undefined,
          answers,
          manual,
          automaticScore: automatic,
          manualScore: written,
          pending,
          maxScore,
          value:
            p.submitted_at && pending === 0
              ? Math.round(((automatic + written) / maxScore) * 100)
              : null,
          history,
        });
      }
      return json({
        session: {
          ...s,
          title: exam.title,
          classroom: exam.classroom,
          subject: exam.subject,
        },
        questions: qs,
        answerKey: key,
        results,
      });
    }
  }
  return null;
}
