import { teacherModules, readiness } from "./teacher-modules.ts";
import { accessCardKey, encryptAccessCardPin } from "./access-card-pins.ts";
import {
  TeacherError,
  requireExam,
  requireMedia,
  recordAudit,
  scopeSql,
  type TeacherIdentity,
} from "./teacher-access.ts";
import { Database, type Statement } from "./database.ts";
import { z } from "zod";
import type {
  LiveAttempt,
  LiveQuestion,
  ManualScore,
} from "../src/lib/live-types.ts";
import {
  dummyHash,
  passwordHash,
  randomHex,
  sha256,
  verifyPassword,
} from "./crypto.ts";

export interface Env {
  DB: Database;
  APP_ORIGIN: string;
  AUTH_SECRET: string;
  ACCESS_CARD_KEY?: string;
  TEACHER_PASSWORD_HASH: string;
  APP_VERSION?: string;
  APP_COMMIT_SHA?: string;
  APP_BUILD_ID?: string;
  teacher?: TeacherIdentity;
}

function allowedOrigin(origin: string | null, appOrigin: string) {
  if (!origin) return false;
  if (origin === appOrigin) return true;
  try {
    const canonical = new URL(appOrigin);
    const candidate = new URL(origin);
    return (
      candidate.protocol === canonical.protocol &&
      candidate.hostname.endsWith(`.${canonical.hostname}`)
    );
  } catch {
    return false;
  }
}

type Auth = {
  role: "teacher" | "student";
  participant_id: string | null;
  teacher_id: string | null;
};
type AttemptRow = {
  id: string;
  participant_id: string;
  session_id: string;
  started_at: number;
  ends_at: number;
  revision: number;
  answers_json: string;
  flagged_json: string;
  submitted_at: number | null;
  receipt: string | null;
  submission_key: string | null;
  submitted_hash: string | null;
  manual_scores_json: string;
  grade_revision: number;
};
type ExamRow = {
  id: string;
  title: string;
  classroom: string;
  subject: string;
  duration_minutes: number;
  questions_json: string;
  answer_key_json: string;
};
type ContextRow = AttemptRow & {
  name: string;
  participant_code: string;
  session_status: string;
  published: number;
  exam_id: string;
  questions_json: string;
  answer_key_json: string;
  title: string;
  classroom: string;
};
class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
  }
}
const bad = (message: string) => new ApiError(400, "INVALID_INPUT", message);
function checkSchedule(scheduledAt: number | null, now: number) {
  if (scheduledAt !== null && scheduledAt > now)
    throw new ApiError(
      409,
      "SESSION_NOT_STARTED",
      "Ujian belum dimulai sesuai jadwal.",
      { scheduledAt, serverNow: now },
    );
}
const json = (data: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      ...headers,
    },
  });
const uid = z.string().uuid();
const code = z.string().trim().min(1).max(40);
const submitSchema = z.object({
  revision: z.number().int().nonnegative(),
  answers: z.record(z.string().max(80), z.string().max(5000)),
  flagged: z.array(z.string().max(80)).max(100),
  idempotencyKey: uid.optional(),
});
async function body(request: Request, limit = 300000) {
  if (!request.headers.get("Content-Type")?.startsWith("application/json"))
    throw bad("Gunakan permintaan JSON.");
  const reader = request.body?.getReader();
  let length = 0;
  const parts: Uint8Array[] = [];
  if (!reader) throw bad("Permintaan kosong.");
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new ApiError(413, "PAYLOAD_TOO_LARGE", "Data terlalu besar.");
    }
    parts.push(value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.length;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw bad("JSON tidak valid.");
  }
}
function stmt(env: Env, sql: string, ...values: (string | number | null)[]) {
  return env.DB.prepare(sql).bind(...values);
}
async function audit(
  env: Env,
  action: string,
  id: string,
  details: Record<string, unknown> = {},
) {
  await recordAudit(env, action, id, details);
}
async function authenticate(
  env: Env,
  request: Request,
  role: Auth["role"],
): Promise<Auth> {
  const cookie = request.headers
    .get("Cookie")
    ?.split(";")
    .map((p) => p.trim())
    .find((p) => p.startsWith(`ruang_${role}=`))
    ?.split("=")[1];
  if (!cookie || !/^[a-f0-9]{64}$/.test(cookie))
    throw new ApiError(401, "UNAUTHENTICATED", "Silakan masuk kembali.");
  const auth = await stmt(
    env,
    "SELECT role,participant_id,teacher_id FROM ruang_ujian.auth_sessions WHERE token_hash=? AND role=? AND expires_at>?",
    await sha256(cookie),
    role,
    Date.now(),
  ).first<Auth>();
  if (!auth)
    throw new ApiError(
      401,
      "UNAUTHENTICATED",
      "Sesi masuk berakhir. Silakan masuk kembali.",
    );
  if (role === "teacher") {
    if (auth.teacher_id) {
      const teacher = await env.DB.prepare(
        "SELECT id,name,role FROM ruang_ujian.teacher_accounts WHERE id=? AND active=1 FOR SHARE",
      )
        .bind(auth.teacher_id)
        .first<TeacherIdentity>();
      if (!teacher)
        throw new ApiError(
          401,
          "UNAUTHENTICATED",
          "Akun guru tidak aktif. Masuk kembali.",
        );
      env.teacher = teacher;
    } else
      env.teacher = {
        id: null,
        name: "Ibu Nadia Karlina, S.Pd., Gr.",
        role: "admin",
      };
  }
  return auth;
}
async function issueCookie(
  env: Env,
  role: Auth["role"],
  participant: string | null,
  request: Request,
  teacherId: string | null = null,
) {
  const token = randomHex();
  const maxAge = role === "teacher" ? 28800 : 21600;
  await stmt(
    env,
    "INSERT INTO ruang_ujian.auth_sessions (token_hash,role,participant_id,expires_at,teacher_id) VALUES (?,?,?,?,?)",
    await sha256(token),
    role,
    participant,
    Date.now() + maxAge * 1000,
    teacherId,
  ).run();
  return `ruang_${role}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`;
}
async function throttle(env: Env, bucket: string) {
  const hash = await sha256(bucket);
  const now = Date.now();
  await stmt(env, "SELECT pg_advisory_xact_lock(hashtext(?))", hash).first();
  const result = await stmt(
    env,
    "INSERT INTO ruang_ujian.login_failures (bucket,created_at) SELECT ?,? WHERE (SELECT COUNT(*) FROM ruang_ujian.login_failures WHERE bucket=? AND created_at>?)<10",
    hash,
    now,
    hash,
    now - 900000,
  ).run();
  if (!result.meta.changes)
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "Terlalu banyak percobaan. Tunggu 15 menit sebelum mencoba kembali.",
    );
  await stmt(
    env,
    "DELETE FROM ruang_ujian.login_failures WHERE created_at<?",
    now - 900000,
  ).run();
  return hash;
}
function parsedAnswers(qs: LiveQuestion[], data: z.infer<typeof submitSchema>) {
  if (
    Object.keys(data.answers).length > qs.length ||
    new Set(data.flagged).size !== data.flagged.length
  )
    throw bad("Jawaban atau penanda tidak valid.");
  const valid = new Map(qs.map((q) => [q.id, q]));
  for (const [id, value] of Object.entries(data.answers)) {
    const q = valid.get(id);
    if (
      !q ||
      (q.type === "Pilihan ganda" &&
        value !== "" &&
        (!/^[0-7]$/.test(value) || Number(value) >= q.options.length))
    )
      throw bad("Jawaban tidak sesuai soal.");
  }
  if (data.flagged.some((id) => !valid.has(id)))
    throw bad("Nomor soal tidak valid.");
  const answers = Object.fromEntries(
    Object.entries(data.answers).sort(([a], [b]) => a.localeCompare(b)),
  );
  return {
    answers: JSON.stringify(answers),
    flagged: JSON.stringify([...data.flagged].sort()),
  };
}
async function context(env: Env, id: string): Promise<ContextRow> {
  const row = await stmt(
    env,
    `SELECT a.*,p.name,p.code AS participant_code,s.status AS session_status,s.published,s.exam_id,e.questions_json,e.answer_key_json,e.title,e.classroom
    FROM ruang_ujian.attempts a JOIN ruang_ujian.participants p ON p.id=a.participant_id JOIN ruang_ujian.exam_sessions s ON s.id=a.session_id JOIN ruang_ujian.exams e ON e.id=s.exam_id WHERE a.id=? FOR UPDATE OF s,a`,
    id,
  ).first<ContextRow>();
  if (!row) throw new ApiError(404, "NOT_FOUND", "Percobaan tidak ditemukan.");
  return row;
}
function grading(row: ContextRow) {
  const questions: LiveQuestion[] = JSON.parse(row.questions_json);
  const answers: Record<string, string> = JSON.parse(row.answers_json);
  const key: Record<string, { correctIndex?: number; rubric?: string }> =
    JSON.parse(row.answer_key_json);
  const manual: Record<string, ManualScore> = JSON.parse(
    row.manual_scores_json,
  );
  let automaticScore = 0,
    pending = 0,
    total = 0;
  for (const q of questions) {
    if (q.type === "Pilihan ganda") {
      if (answers[q.id] === String(key[q.id]?.correctIndex))
        automaticScore += q.maxScore;
    } else {
      const score = manual[q.id]?.score;
      if (score === null || score === undefined) pending++;
      else total += score;
    }
  }
  return {
    automaticScore,
    pending,
    total: automaticScore + total,
    maxScore: questions.reduce((n, q) => n + q.maxScore, 0),
    manual,
    questions,
    answers,
    key,
  };
}
function publicAttempt(row: ContextRow): LiveAttempt {
  const grade = grading(row);
  return {
    id: row.id,
    title: row.title,
    classroom: row.classroom,
    name: row.name,
    code: row.participant_code,
    sessionId: row.session_id,
    sessionStatus: row.session_status,
    questions: grade.questions,
    answers: grade.answers,
    flagged: JSON.parse(row.flagged_json),
    revision: row.revision,
    endsAt: row.ends_at,
    serverNow: Date.now(),
    receipt: row.receipt
      ? {
          id: row.receipt,
          acceptedAt: row.submitted_at!,
          answered: Object.values(grade.answers).filter((a) => a.trim()).length,
          revision: row.revision,
          hash: row.submitted_hash!,
        }
      : null,
    result:
      row.published && row.receipt && !grade.pending
        ? {
            score: grade.total,
            maxScore: grade.maxScore,
            value: Math.round((grade.total / grade.maxScore) * 100),
          }
        : null,
  };
}
async function owned(env: Env, request: Request, id: string) {
  const auth = await authenticate(env, request, "student");
  const row = await context(env, id);
  if (row.participant_id !== auth.participant_id)
    throw new ApiError(404, "NOT_FOUND", "Percobaan tidak ditemukan.");
  return row;
}

async function route(request: Request, env: Env): Promise<Response> {
  try {
    if (
      !env.DB ||
      !env.AUTH_SECRET ||
      env.AUTH_SECRET.length < 32 ||
      !env.TEACHER_PASSWORD_HASH ||
      !env.APP_ORIGIN
    )
      throw new ApiError(
        503,
        "NOT_CONFIGURED",
        "Layanan belum dikonfigurasi. Hubungi guru.",
      );
    const path = new URL(request.url).pathname.replace(/\/$/, "");
    const method = request.method;
    if (
      method !== "GET" &&
      !allowedOrigin(request.headers.get("Origin"), env.APP_ORIGIN)
    )
      throw new ApiError(
        403,
        "INVALID_ORIGIN",
        "Asal permintaan tidak diizinkan.",
      );
    if (method === "GET" && path === "/api/health") {
      await env.DB.prepare("SELECT 1 FROM ruang_ujian.exams LIMIT 1").first();
      return json({
        ok: true,
        release: {
          apiVersion: "1",
          appVersion:
            env.APP_VERSION && /^[0-9A-Za-z.+-]{1,40}$/.test(env.APP_VERSION)
              ? env.APP_VERSION
              : null,
          commit:
            env.APP_COMMIT_SHA && /^[0-9a-f]{40}$/i.test(env.APP_COMMIT_SHA)
              ? env.APP_COMMIT_SHA
              : null,
          buildId:
            env.APP_BUILD_ID && /^[0-9A-Za-z._-]{1,80}$/.test(env.APP_BUILD_ID)
              ? env.APP_BUILD_ID
              : null,
        },
      });
    }
    if (method === "POST" && path === "/api/teacher/login") {
      const data = z
        .object({
          username: z.string().trim().toLowerCase().min(3).max(80).optional(),
          password: z.string().min(1).max(200),
        })
        .parse(await body(request));
      const bucket = await throttle(env, "teacher");
      const account = data.username
        ? await env.DB.prepare(
            // Hold through session insertion/commit. FOR SHARE conflicts with
            // password/active/username updates, but permits the session FK check.
            "SELECT id,password_hash FROM ruang_ujian.teacher_accounts WHERE username=? AND active=1 FOR SHARE",
          )
            .bind(data.username)
            .first<{ id: string; password_hash: string }>()
        : null;
      if (
        !(await verifyPassword(
          data.password,
          env.AUTH_SECRET,
          data.username
            ? (account?.password_hash ?? dummyHash)
            : env.TEACHER_PASSWORD_HASH,
        ))
      )
        throw new ApiError(
          401,
          "INVALID_CREDENTIALS",
          "Kata sandi guru tidak sesuai.",
        );
      await stmt(
        env,
        "DELETE FROM ruang_ujian.login_failures WHERE bucket=?",
        bucket,
      ).run();
      return json({ ok: true }, 200, {
        "Set-Cookie": await issueCookie(
          env,
          "teacher",
          null,
          request,
          account?.id ?? null,
        ),
      });
    }
    if (method === "POST" && path === "/api/exam/join") {
      const data = z
        .object({
          sessionCode: code,
          participantCode: code,
          pin: z.string().regex(/^\d{6}$/),
        })
        .parse(await body(request));
      const sessionCode = data.sessionCode.toUpperCase();
      const bucket = await throttle(
        env,
        `student:${sessionCode}:${data.participantCode}`,
      );
      const p = await stmt(
        env,
        "SELECT p.id,p.pin_hash,s.status,s.scheduled_at FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON p.session_id=s.id WHERE s.code=? AND p.code=? FOR SHARE OF s",
        sessionCode,
        data.participantCode,
      ).first<{
        id: string;
        pin_hash: string;
        status: string;
        scheduled_at: number | null;
      }>();
      const valid = await verifyPassword(
        data.pin,
        env.AUTH_SECRET,
        p?.pin_hash ?? dummyHash,
      );
      if (!p || !valid)
        throw new ApiError(
          401,
          "INVALID_CREDENTIALS",
          "Kode sesi, nomor peserta, atau PIN tidak sesuai.",
        );
      if (p.status === "draft")
        throw new ApiError(
          409,
          "SESSION_NOT_OPEN",
          "Ujian belum dibuka oleh guru.",
        );
      // Closed sessions still permit login to retrieve submission receipts.
      if (p.status === "open") checkSchedule(p.scheduled_at, Date.now());
      await stmt(
        env,
        "DELETE FROM ruang_ujian.login_failures WHERE bucket=?",
        bucket,
      ).run();
      return json({ ok: true }, 200, {
        "Set-Cookie": await issueCookie(env, "student", p.id, request),
      });
    }
    if (
      method === "POST" &&
      (path === "/api/teacher/logout" || path === "/api/student/logout")
    ) {
      const role = path.includes("/teacher/") ? "teacher" : "student";
      const token = request.headers
        .get("Cookie")
        ?.split(";")
        .map((s) => s.trim())
        .find((s) => s.startsWith(`ruang_${role}=`))
        ?.split("=")[1];
      if (token)
        await stmt(
          env,
          "DELETE FROM ruang_ujian.auth_sessions WHERE token_hash=?",
          await sha256(token),
        ).run();
      return json({ ok: true }, 200, {
        "Set-Cookie": `ruang_${role}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${new URL(request.url).protocol === "https:" ? "; Secure" : ""}`,
      });
    }
    if (method === "GET" && path === "/api/student/me") {
      const auth = await authenticate(env, request, "student");
      const p = await stmt(
        env,
        'SELECT p.id,p.name,p.code,s.id AS "sessionId",s.status,s.scheduled_at AS "scheduledAt",e.title,e.classroom,s.duration_minutes AS duration,json_array_length(e.questions_json::json) AS "questionCount" FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON s.id=p.session_id JOIN ruang_ujian.exams e ON e.id=s.exam_id WHERE p.id=?',
        auth.participant_id,
      ).first();
      const attempt = await stmt(
        env,
        "SELECT id FROM ruang_ujian.attempts WHERE participant_id=?",
        auth.participant_id,
      ).first<{ id: string }>();
      return json({
        participant: p,
        attempt: attempt ? publicAttempt(await context(env, attempt.id)) : null,
      });
    }
    if (method === "POST" && path === "/api/attempts/start") {
      const auth = await authenticate(env, request, "student");
      await body(request);
      const session = await stmt(
        env,
        "SELECT s.id,s.scheduled_at FROM ruang_ujian.exam_sessions s JOIN ruang_ujian.participants p ON p.session_id=s.id WHERE p.id=? FOR UPDATE OF s",
        auth.participant_id,
      ).first<{ id: string; scheduled_at: number | null }>();
      const now = Date.now();
      if (session) checkSchedule(session.scheduled_at, now);
      await stmt(
        env,
        `INSERT INTO ruang_ujian.attempts (id,participant_id,session_id,started_at,ends_at) SELECT ?,p.id,s.id,?::bigint,?::bigint+s.duration_minutes::bigint*60000 FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON s.id=p.session_id WHERE p.id=? AND s.status='open' AND (s.scheduled_at IS NULL OR s.scheduled_at<=?::bigint) ON CONFLICT(participant_id) DO NOTHING`,
        crypto.randomUUID(),
        now,
        now,
        auth.participant_id,
        now,
      ).run();
      const a = await stmt(
        env,
        "SELECT id FROM ruang_ujian.attempts WHERE participant_id=?",
        auth.participant_id,
      ).first<{ id: string }>();
      if (!a)
        throw new ApiError(
          409,
          "SESSION_NOT_OPEN",
          "Sesi belum dibuka atau sudah ditutup.",
        );
      return json(publicAttempt(await context(env, a.id)));
    }
    const attemptMatch = path.match(
      /^\/api\/attempts\/([a-f0-9-]+)(?:\/(answers|submit|finalize-expired))?$/,
    );
    if (attemptMatch) {
      const id = uid.parse(attemptMatch[1]);
      const action = attemptMatch[2];
      let row = await owned(env, request, id);
      if (method === "GET" && !action) return json(publicAttempt(row));
      if (method === "POST" && (action === "answers" || action === "submit")) {
        const data = submitSchema.parse(await body(request));
        const qs: LiveQuestion[] = JSON.parse(row.questions_json);
        const canonical = parsedAnswers(qs, data);
        const hash = await sha256(canonical.answers);
        if (action === "submit" && !data.idempotencyKey)
          throw bad("Kunci pengumpulan diperlukan.");
        if (row.receipt) {
          if (
            action === "submit" &&
            row.submission_key === data.idempotencyKey &&
            row.submitted_hash === hash &&
            row.flagged_json === canonical.flagged
          )
            return json(publicAttempt(row));
          throw new ApiError(
            409,
            "ALREADY_SUBMITTED",
            "Jawaban sudah dikumpulkan.",
            { attempt: publicAttempt(row) },
          );
        }
        const now = Date.now();
        if (row.session_status !== "open" || row.ends_at <= now)
          throw new ApiError(
            409,
            "ATTEMPT_CLOSED",
            "Waktu habis atau sesi ditutup. Jawaban baru belum diterima.",
            { attempt: publicAttempt(row) },
          );
        if (
          row.answers_json === canonical.answers &&
          row.flagged_json === canonical.flagged &&
          action === "answers"
        )
          return json(publicAttempt(row));
        if (row.revision !== data.revision)
          throw new ApiError(
            409,
            "REVISION_CONFLICT",
            "Jawaban server berubah. Pilih data yang akan digunakan.",
            { attempt: publicAttempt(row) },
          );
        let result;
        if (action === "answers")
          result = await stmt(
            env,
            "UPDATE ruang_ujian.attempts SET answers_json=?,flagged_json=?,revision=revision+1 WHERE id=? AND revision=? AND submitted_at IS NULL AND ends_at>? AND EXISTS(SELECT 1 FROM ruang_ujian.exam_sessions WHERE id=ruang_ujian.attempts.session_id AND status='open')",
            canonical.answers,
            canonical.flagged,
            id,
            data.revision,
            now,
          ).run();
        else
          result = await stmt(
            env,
            "UPDATE ruang_ujian.attempts SET answers_json=?,flagged_json=?,revision=revision+1,submitted_at=?,receipt=?,submission_key=?,submitted_hash=? WHERE id=? AND revision=? AND submitted_at IS NULL AND ends_at>? AND EXISTS(SELECT 1 FROM ruang_ujian.exam_sessions WHERE id=ruang_ujian.attempts.session_id AND status='open')",
            canonical.answers,
            canonical.flagged,
            now,
            crypto.randomUUID(),
            data.idempotencyKey!,
            hash,
            id,
            data.revision,
            now,
          ).run();
        row = await context(env, id);
        if (!result.meta.changes) {
          if (
            action === "submit" &&
            row.submission_key === data.idempotencyKey &&
            row.submitted_hash === hash &&
            row.flagged_json === canonical.flagged
          )
            return json(publicAttempt(row));
          throw new ApiError(
            409,
            "REVISION_CONFLICT",
            "Status atau jawaban berubah. Periksa kembali.",
            { attempt: publicAttempt(row) },
          );
        }
        return json(publicAttempt(row));
      }
      if (method === "POST" && action === "finalize-expired") {
        await body(request);
        if (row.receipt) return json(publicAttempt(row));
        if (row.session_status === "open" && row.ends_at > Date.now())
          throw bad("Ujian masih berlangsung. Gunakan pengumpulan biasa.");
        await stmt(
          env,
          "UPDATE ruang_ujian.attempts SET submitted_at=?,receipt=?,submission_key=?,submitted_hash=? WHERE id=? AND revision=? AND submitted_at IS NULL",
          Date.now(),
          crypto.randomUUID(),
          "server-finalize",
          await sha256(row.answers_json),
          id,
          row.revision,
        ).run();
        return json(publicAttempt(await context(env, id)));
      }
    }
    const assetMatch = path.match(/^\/api\/media\/([A-Za-z0-9-]{1,100})$/);
    if (method === "GET" && assetMatch) {
      let teacher = false;
      try {
        await authenticate(env, request, "teacher");
        teacher = true;
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
      }
      if (teacher) await requireMedia(env, assetMatch[1]);
      const auth = teacher ? null : await authenticate(env, request, "student");
      const media = teacher
        ? await stmt(
            env,
            "SELECT mime,base64 FROM ruang_ujian.media WHERE id=?",
            assetMatch[1],
          ).first<{ mime: string; base64: string }>()
        : await stmt(
            env,
            "SELECT m.mime,m.base64 FROM ruang_ujian.media m JOIN ruang_ujian.exam_sessions s ON true JOIN ruang_ujian.exams e ON e.id=s.exam_id JOIN ruang_ujian.attempts a ON a.session_id=s.id WHERE m.id=? AND a.participant_id=? AND EXISTS(SELECT 1 FROM json_array_elements(e.questions_json::json) q,json_array_elements(q.value->'media') ref WHERE ref.value->>'id'=m.id) LIMIT 1",
            assetMatch[1],
            auth!.participant_id,
          ).first<{ mime: string; base64: string }>();
      if (!media)
        throw new ApiError(404, "NOT_FOUND", "Gambar tidak ditemukan.");
      return new Response(
        Uint8Array.from(atob(media.base64), (c) => c.charCodeAt(0)),
        {
          headers: {
            "Content-Type": media.mime,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        },
      );
    }
    if (path.startsWith("/api/teacher/")) {
      if (
        method === "POST" &&
        (path === "/api/teacher/accounts" ||
          path === "/api/teacher/me/password")
      ) {
        // Take the writer gate BEFORE authenticate's account FOR SHARE lock.
        // Otherwise concurrent self-resets can deadlock upgrading that lock,
        // as can two administrators editing each other's accounts. Login only
        // takes a row SHARE lock; it must never wait for this writer gate.
        await stmt(
          env,
          "SELECT pg_advisory_xact_lock(hashtext(?))",
          "ruang_ujian.teacher_account_mutations",
        ).first();
      }
      await authenticate(env, request, "teacher");
      const moduleResponse = await teacherModules(request, env, body, json);
      if (moduleResponse) return moduleResponse;
      if (method === "GET" && path === "/api/teacher/exams")
        return json(
          (
            await env.DB.prepare(
              `SELECT id,title,subject,classroom,version,bank_id,duration_minutes AS duration,json_array_length(questions_json::json) AS "questionCount" FROM ruang_ujian.exams e WHERE archived=0 AND version=(SELECT MAX(version) FROM ruang_ujian.exams v WHERE v.bank_id=e.bank_id) ${env.teacher?.role === "admin" ? "" : `AND ${scopeSql()}`} ORDER BY title`,
            )
              .bind(...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]))
              .all()
          ).results,
        );
      const examMatch = path.match(/^\/api\/teacher\/exams\/([A-Za-z0-9-]+)$/);
      if (method === "GET" && examMatch) {
        await requireExam(env, examMatch[1]);
        const exam = await stmt(
          env,
          "SELECT * FROM ruang_ujian.exams WHERE id=?",
          examMatch[1],
        ).first<ExamRow>();
        if (!exam)
          throw new ApiError(404, "NOT_FOUND", "Paket soal tidak ditemukan.");
        return json({
          title: exam.title,
          questions: JSON.parse(exam.questions_json),
          answerKey: JSON.parse(exam.answer_key_json),
        });
      }
      const resetMatch = path.match(
        /^\/api\/teacher\/participants\/([a-f0-9-]+)\/reset-pin$/,
      );
      if (method === "POST" && resetMatch) {
        await body(request);
        const id = uid.parse(resetMatch[1]);
        const participantExam = await env.DB.prepare(
          "SELECT s.exam_id,s.id AS session_id FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON s.id=p.session_id WHERE p.id=? FOR UPDATE OF p",
        )
          .bind(id)
          .first<{ exam_id: string; session_id: string }>();
        if (participantExam) await requireExam(env, participantExam.exam_id);
        if (
          !(await stmt(
            env,
            "SELECT id FROM ruang_ujian.participants WHERE id=?",
            id,
          ).first())
        )
          throw new ApiError(404, "NOT_FOUND", "Peserta tidak ditemukan.");
        const n = new Uint32Array(1);
        crypto.getRandomValues(n);
        const pin = String(100000 + (n[0] % 900000));
        const pinHash = await passwordHash(pin, env.AUTH_SECRET);
        const ciphertext = await encryptAccessCardPin(pin, {
          id, sessionId: participantExam!.session_id, pinHash,
        }, await accessCardKey(env));
        await stmt(
          env,
          "UPDATE ruang_ujian.participants SET pin_hash=?,pin_ciphertext=? WHERE id=?",
          pinHash,
          ciphertext,
          id,
        ).run();
        await stmt(
          env,
          "DELETE FROM ruang_ujian.auth_sessions WHERE participant_id=?",
          id,
        ).run();
        await audit(env, "participant.pin_reset", id);
        return json({ pin });
      }
      if (method === "GET" && path === "/api/teacher/sessions")
        return json(
          (
            await env.DB.prepare(
              `SELECT s.*,e.title,e.classroom,(SELECT COUNT(*) FROM ruang_ujian.participants p WHERE p.session_id=s.id) AS participants,(SELECT COUNT(*) FROM ruang_ujian.attempts a WHERE a.session_id=s.id) AS started,(SELECT COUNT(*) FROM ruang_ujian.attempts a WHERE a.session_id=s.id AND a.submitted_at IS NOT NULL) AS submitted FROM ruang_ujian.exam_sessions s JOIN ruang_ujian.exams e ON e.id=s.exam_id ${env.teacher?.role === "admin" ? "" : `WHERE ${scopeSql()}`} ORDER BY s.created_at DESC`,
            )
              .bind(...(env.teacher?.role === "admin" ? [] : [env.teacher!.id]))
              .all()
          ).results,
        );
      if (method === "POST" && path === "/api/teacher/sessions") {
        const data = z
          .object({
            examId: z.string().max(100),
            duration: z.number().int().min(5).max(180),
            participants: z
              .array(
                z.object({
                  code: z
                    .string()
                    .trim()
                    .regex(/^[A-Za-z0-9-]{1,20}$/),
                  name: z.string().trim().min(1).max(100),
                  studentId: uid.optional(),
                }),
              )
              .min(1)
              .max(100),
          })
          .parse(await body(request));
        if (
          new Set(data.participants.map((p) => p.code)).size !==
          data.participants.length
        )
          throw bad("Nomor peserta harus unik.");
        if (
          !(await stmt(
            env,
            "SELECT id FROM ruang_ujian.exams WHERE id=?",
            data.examId,
          ).first())
        )
          throw bad("Paket soal tidak ditemukan.");
        const sourceExam = await requireExam(env, data.examId);
        for (const p of data.participants)
          if (p.studentId) {
            const student = await env.DB.prepare(
              "SELECT code,name,classroom FROM ruang_ujian.students WHERE id=? AND active=1",
            )
              .bind(p.studentId)
              .first<{ code: string; name: string; classroom: string }>();
            if (
              !student ||
              student.classroom !== sourceExam.classroom ||
              student.code !== p.code ||
              student.name !== p.name
            )
              throw bad(
                "Siswa master tidak sesuai dengan peserta atau kelas paket.",
              );
          }
        const sessionId = crypto.randomUUID(),
          sessionCode = randomHex(4).toUpperCase();
        const cardKey = await accessCardKey(env);
        const credentials = [];
        const batch: Statement[] = [
          stmt(
            env,
            "INSERT INTO ruang_ujian.exam_sessions (id,exam_id,code,duration_minutes,created_at) VALUES (?,?,?,?,?)",
            sessionId,
            data.examId,
            sessionCode,
            data.duration,
            Date.now(),
          ),
        ];
        for (const p of data.participants) {
          const number = new Uint32Array(1);
          crypto.getRandomValues(number);
          const pin = (100000 + (number[0] % 900000)).toString();
          const id = crypto.randomUUID();
          const pinHash = await passwordHash(pin, env.AUTH_SECRET);
          const ciphertext = await encryptAccessCardPin(pin, { id, sessionId, pinHash }, cardKey);
          credentials.push({ ...p, id, pin });
          batch.push(
            stmt(
              env,
              "INSERT INTO ruang_ujian.participants (id,session_id,code,name,pin_hash,student_id,pin_ciphertext) VALUES (?,?,?,?,?,?,?)",
              id,
              sessionId,
              p.code,
              p.name,
              pinHash,
              p.studentId ?? null,
              ciphertext,
            ),
          );
        }
        for (const statement of batch) await statement.run();
        await audit(env, "session.created", sessionId);
        return json({ id: sessionId, code: sessionCode, credentials }, 201);
      }
      const sessionMatch = path.match(
        /^\/api\/teacher\/sessions\/([a-f0-9-]+)(?:\/(status|participants|publish|unpublish|export|delete))?$/,
      );
      if (sessionMatch) {
        const id = uid.parse(sessionMatch[1]);
        const action = sessionMatch[2];
        const s = await stmt(
          env,
          "SELECT * FROM ruang_ujian.exam_sessions WHERE id=? FOR UPDATE",
          id,
        ).first<{
          id: string;
          exam_id: string;
          status: string;
          published: number;
        }>();
        if (!s) throw new ApiError(404, "NOT_FOUND", "Sesi tidak ditemukan.");
        await requireExam(env, s.exam_id);
        if (method === "DELETE" && action === "delete") {
          if (
            await env.DB.prepare(
              "SELECT id FROM ruang_ujian.exam_sessions WHERE parent_id=? LIMIT 1",
            )
              .bind(id)
              .first()
          )
            throw bad(
              "Sesi sumber memiliki duplikasi/remedial. Arsipkan untuk mempertahankan riwayat.",
            );
          if (s.status === "open") throw bad("Tutup sesi sebelum menghapus.");
          if (s.published)
            throw bad("Tarik publikasi hasil sebelum menghapus sesi.");
          await stmt(
            env,
            "DELETE FROM ruang_ujian.auth_sessions WHERE participant_id IN (SELECT id FROM ruang_ujian.participants WHERE session_id=?)",
            id,
          ).run();
          await stmt(
            env,
            "DELETE FROM ruang_ujian.attempts WHERE session_id=?",
            id,
          ).run();
          await stmt(
            env,
            "DELETE FROM ruang_ujian.participants WHERE session_id=?",
            id,
          ).run();
          await stmt(
            env,
            "DELETE FROM ruang_ujian.exam_sessions WHERE id=?",
            id,
          ).run();
          await audit(env, "session.deleted", id);
          return json({ ok: true });
        }
        if (method === "POST" && action === "status") {
          const data = z
            .object({ status: z.enum(["open", "closed"]) })
            .parse(await body(request));
          if (data.status === "open" && s.status === "draft") {
            const checks = await readiness(env, id);
            if (!checks.canOpen) throw bad(checks.openReasons.join(" "));
          }
          if (s.status === "closed" && data.status === "open")
            throw bad(
              "Sesi tertutup tidak dibuka ulang. Buat sesi baru agar riwayat terjaga.",
            );
          await stmt(
            env,
            "UPDATE ruang_ujian.exam_sessions SET status=?,opened_at=CASE WHEN ?::text='open' THEN COALESCE(opened_at,?) ELSE opened_at END,closed_at=CASE WHEN ?::text='closed' THEN ? ELSE closed_at END WHERE id=?",
            data.status,
            data.status,
            Date.now(),
            data.status,
            Date.now(),
            id,
          ).run();
          await audit(env, `session.${data.status}`, id);
          return json({ ok: true });
        }
        if (method === "GET" && action === "participants")
          return json(
            (
              await stmt(
                env,
                `SELECT p.id,p.code,p.name,a.id AS "attemptId",a.started_at,a.ends_at,a.submitted_at,a.revision,CASE WHEN a.id IS NULL THEN 0 ELSE (SELECT COUNT(*) FROM json_each_text(a.answers_json::json) WHERE trim(CAST(value AS TEXT))!='') END AS answered,CASE WHEN a.id IS NULL THEN NULL ELSE (SELECT COUNT(*)::int FROM json_array_elements(e.questions_json::json) q WHERE q.value->>'type'!='Pilihan ganda' AND (a.manual_scores_json::jsonb -> (q.value->>'id') ->> 'score') IS NULL) END AS pending FROM ruang_ujian.participants p JOIN ruang_ujian.exam_sessions s ON s.id=p.session_id JOIN ruang_ujian.exams e ON e.id=s.exam_id LEFT JOIN ruang_ujian.attempts a ON a.participant_id=p.id WHERE p.session_id=? ORDER BY p.code`,
                id,
              ).all()
            ).results,
          );
        if (
          method === "POST" &&
          (action === "publish" || action === "unpublish")
        ) {
          await body(request);
          if (action === "unpublish") {
            await stmt(
              env,
              "UPDATE ruang_ujian.exam_sessions SET published=0 WHERE id=?",
              id,
            ).run();
            await audit(env, "results.unpublished", id);
            return json({ ok: true });
          }
          if (s.status !== "closed")
            throw bad("Tutup sesi sebelum menerbitkan hasil.");
          const rows = (
            await stmt(
              env,
              "SELECT id,submitted_at FROM ruang_ujian.attempts WHERE session_id=?",
              id,
            ).all<{ id: string; submitted_at: number | null }>()
          ).results;
          if (!rows.length || rows.some((a) => a.submitted_at === null))
            throw bad(
              "Selesaikan semua percobaan yang sudah dimulai sebelum publikasi.",
            );
          for (const a of rows)
            if (grading(await context(env, a.id)).pending)
              throw bad("Masih ada jawaban tertulis yang belum dinilai.");
          const result = await stmt(
            env,
            `UPDATE ruang_ujian.exam_sessions SET published=1 WHERE id=? AND NOT EXISTS(SELECT 1 FROM ruang_ujian.attempts a WHERE a.session_id=ruang_ujian.exam_sessions.id AND a.submitted_at IS NULL) AND NOT EXISTS(SELECT 1 FROM ruang_ujian.attempts a JOIN ruang_ujian.exam_sessions s ON s.id=a.session_id JOIN ruang_ujian.exams e ON e.id=s.exam_id,json_array_elements(e.questions_json::json) q WHERE a.session_id=ruang_ujian.exam_sessions.id AND q.value->>'type'!='Pilihan ganda' AND (a.manual_scores_json::jsonb -> (q.value->>'id') ->> 'score') IS NULL)`,
            id,
          ).run();
          if (!result.meta.changes)
            throw new ApiError(
              409,
              "GRADE_CHANGED",
              "Koreksi berubah. Periksa ulang sebelum publikasi.",
            );
          await audit(env, "results.published", id);
          return json({ ok: true });
        }
        if (method === "GET" && action === "export") {
          const rows = (
            await stmt(
              env,
              "SELECT id FROM ruang_ujian.attempts WHERE session_id=?",
              id,
            ).all<{ id: string }>()
          ).results;
          const attempts = [];
          for (const a of rows) {
            const r = await context(env, a.id);
            const g = grading(r);
            attempts.push({
              id: r.id,
              name: r.name,
              code: r.participant_code,
              answers: g.answers,
              manual: g.manual,
              automaticScore: g.automaticScore,
              pending: g.pending,
              total: g.total,
              maxScore: g.maxScore,
              submittedAt: r.submitted_at,
              receipt: r.receipt,
            });
          }
          await audit(env, "results.exported", id);
          return json(
            { sessionId: id, exportedAt: new Date().toISOString(), attempts },
            200,
            {
              "Content-Disposition": `attachment; filename="jawaban-${id}.json"`,
            },
          );
        }
      }
      const gradeMatch = path.match(
        /^\/api\/teacher\/attempts\/([a-f0-9-]+)(?:\/(grade|finalize))?$/,
      );
      if (gradeMatch) {
        const id = uid.parse(gradeMatch[1]);
        const row = await context(env, id);
        await requireExam(env, row.exam_id);
        const g = grading(row);
        if (method === "GET" && !gradeMatch[2])
          return json({
            id: row.id,
            sessionId: row.session_id,
            published: row.published,
            title: row.title,
            name: row.name,
            code: row.participant_code,
            revision: row.revision,
            ends_at: row.ends_at,
            submitted_at: row.submitted_at,
            answers: g.answers,
            questions: g.questions,
            manual: g.manual,
            gradeRevision: row.grade_revision,
            automaticScore: g.automaticScore,
            pending: g.pending,
            maxScore: g.maxScore,
            answerKey: g.key,
          });
        if (method === "POST" && gradeMatch[2] === "grade") {
          const data = z
            .object({
              gradeRevision: z.number().int().nonnegative(),
              manual: z.record(
                z.string().max(80),
                z.object({
                  score: z.number().min(0).max(100).nullable(),
                  note: z.string().max(1000),
                }),
              ),
            })
            .parse(await body(request));
          const valid = new Map(
            g.questions
              .filter((q) => q.type !== "Pilihan ganda")
              .map((q) => [q.id, q]),
          );
          if (
            Object.entries(data.manual).some(
              ([id, v]) =>
                !valid.has(id) ||
                (v.score !== null && v.score > valid.get(id)!.maxScore),
            )
          )
            throw bad("Skor tidak sesuai soal.");
          const result = await stmt(
            env,
            "UPDATE ruang_ujian.attempts SET manual_scores_json=?,grade_revision=grade_revision+1 WHERE id=? AND grade_revision=? AND submitted_at IS NOT NULL AND EXISTS(SELECT 1 FROM ruang_ujian.exam_sessions WHERE id=ruang_ujian.attempts.session_id AND published=0)",
            JSON.stringify(data.manual),
            id,
            data.gradeRevision,
          ).run();
          if (!result.meta.changes)
            throw new ApiError(
              409,
              "GRADE_CONFLICT",
              "Nilai berubah, hasil sudah terbit, atau peserta belum mengumpulkan. Muat ulang data.",
            );
          await audit(env, "attempt.graded", id, {
            before: g.manual,
            after: data.manual,
            gradeRevision: data.gradeRevision + 1,
          });
          return json({ ok: true });
        }
        if (method === "POST" && gradeMatch[2] === "finalize") {
          await body(request);
          if (row.session_status === "open" && row.ends_at > Date.now())
            throw bad("Percobaan masih aktif.");
          await stmt(
            env,
            "UPDATE ruang_ujian.attempts SET submitted_at=?,receipt=?,submission_key=?,submitted_hash=? WHERE id=? AND revision=? AND submitted_at IS NULL",
            Date.now(),
            crypto.randomUUID(),
            "teacher-finalize",
            await sha256(row.answers_json),
            id,
            row.revision,
          ).run();
          await audit(env, "attempt.finalized", id);
          return json({ ok: true });
        }
      }
    }
    throw new ApiError(404, "NOT_FOUND", "Endpoint tidak ditemukan.");
  } catch (error) {
    if (error instanceof TeacherError)
      return json(
        { error: { code: error.code, message: error.message } },
        error.status,
      );
    if (error instanceof ApiError)
      return json(
        {
          error: {
            code: error.code,
            message: error.message,
            detail: error.detail,
          },
        },
        error.status,
      );
    if (error instanceof z.ZodError)
      return json(
        {
          error: {
            code: "INVALID_INPUT",
            message: "Periksa kelengkapan dan format data.",
          },
        },
        400,
      );
    // SQL failures must reject the transaction, not turn into a response while
    // PostgreSQL is still in an aborted transaction. Keep validation responses
    // above inside the transaction so failed-login throttling still commits.
    throw error;
  }
}

export async function handle(request: Request, env: Env): Promise<Response> {
  try {
    return await env.DB.transaction((DB) => route(request, { ...env, DB }));
  } catch (error) {
    // Only map SQL errors after the transaction has rolled back. Never return
    // PostgreSQL messages/details: they may contain SQL or private input.
    const databaseCode =
      error && typeof error === "object" && "code" in error
        ? String(error.code)
        : "";
    if (databaseCode === "23505")
      return json(
        {
          error: {
            code: "DUPLICATE",
            message:
              "Data dengan identitas yang sama sudah ada. Periksa nomor, username, atau versi data.",
          },
        },
        409,
      );
    if (databaseCode === "23503")
      return json(
        {
          error: {
            code: "INVALID_REFERENCE",
            message:
              "Data yang dipilih tidak tersedia atau masih dipakai oleh riwayat lain.",
          },
        },
        400,
      );
    console.error(JSON.stringify({ event: "database.transaction.failed" }));
    return json(
      {
        error: {
          code: "SERVER_ERROR",
          message:
            "Server belum menerima perubahan. Jawaban lokal tetap dipertahankan; coba lagi.",
        },
      },
      500,
    );
  }
}
