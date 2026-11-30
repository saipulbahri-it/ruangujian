/**
 * Explicit operational reseed, never a test runner. Secrets and backups stay
 * in .private; production requires its exact project reference as confirmation.
 */
import { createHash, randomUUID, randomBytes } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import postgres from "postgres";
import { passwordHash, verifyPassword } from "../server/crypto.ts";
import { assertSafeDatabaseUrl } from "./test-database.ts";
import { runTrackedMigrations } from "./migration-history.ts";
import {
  atomicSecretWrite,
  backupSnapshotSql,
  canonicalExamVersionSql,
  readBackupSnapshots,
  reseedTransactionStart,
  selectableCanonicalExamSql,
  type BackupSnapshot,
} from "./reseed-helpers.ts";

const args = Object.fromEntries(
  process.argv.slice(2).map((arg) => {
    const [key, ...rest] = arg.replace(/^--/, "").split("=");
    return [key, rest.length ? rest.join("=") : "true"];
  }),
);
const profile = args.profile;
const refs: Record<string, string> = {
  production: "hyegkcsezfiawhudctor",
  demo: "whdknkbhbffrbkmpgsuz",
};
if (!["local", "qa", "production", "demo"].includes(profile))
  throw Error("--profile=local|qa|production|demo wajib");
if (!["backup", "migrate", "apply", "verify"].includes(args.phase))
  throw Error("--phase=backup|migrate|apply|verify wajib");
if (profile === "production" && args["confirm-production"] !== refs.production)
  throw Error(
    "STOP: konfirmasi project produksi wajib, bukan target pengujian.",
  );
if (["migrate", "apply"].includes(args.phase) && args.apply !== "true")
  throw Error("Mutasi memerlukan --apply.");
if (args.phase === "apply" && args["confirm-delete-sessions"] !== "true")
  throw Error("Penghapusan sesi memerlukan --confirm-delete-sessions.");

const root = ".private/reseed-dec01";
await mkdir(root, { recursive: true, mode: 0o700 });
await mkdir(`${root}/backups`, { recursive: true, mode: 0o700 });
const secretWrite = atomicSecretWrite;
const parseVars = (text: string): Record<string, string> =>
  Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => {
        const at = line.indexOf("=");
        return [line.slice(0, at), line.slice(at + 1)];
      }),
  );
const config = parseVars(await readFile(`.private/${profile}.vars`, "utf8"));
const quote = (v: unknown): string =>
  v === null || v === undefined
    ? "NULL"
    : typeof v === "number"
      ? String(v)
      : `'${String(v).replaceAll("'", "''")}'`;

let local: postgres.Sql | undefined;
if (!refs[profile]) {
  const url = assertSafeDatabaseUrl(config.DATABASE_URL, "RESEED_DATABASE_URL");
  if (new URL(url).pathname !== `/ruang_ujian_${profile}`)
    throw Error("STOP: profil database tidak sesuai.");
  local = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
}
const query = async (sql: string): Promise<Record<string, unknown>[]> => {
  if (local) return [...(await local.unsafe(sql))];
  const token = (
    await readFile(".private/reseed-dec01-token.txt", "utf8")
  ).trim();
  const response = await fetch(
    `https://api.supabase.com/v1/projects/${refs[profile]}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query: sql }),
    },
  );
  const result = await response.json();
  if (!response.ok) {
    // SQL errors may include password hashes or roster; retain details privately.
    await secretWrite(`${root}/error-${profile}.json`, result);
    throw Error(
      `Operasi ${profile} ditolak (HTTP ${response.status}); detail tersimpan privat.`,
    );
  }
  if (!Array.isArray(result)) throw Error("Respons database tidak sesuai.");
  return result;
};
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

try {
  if (args.phase === "backup") {
    const tables = await query(
      "SELECT tablename FROM pg_tables WHERE schemaname='ruang_ujian' ORDER BY tablename",
    );
    // One UNION statement gives all table rows the same MVCC snapshot.
    const data = await query(
      backupSnapshotSql(tables.map(({ tablename }) => String(tablename))),
    );
    const columns = await query(
      "SELECT * FROM information_schema.columns WHERE table_schema='ruang_ujian' ORDER BY table_name,ordinal_position",
    );
    const constraints = await query(
      "SELECT c.relname AS table_name,con.conname,pg_get_constraintdef(con.oid) AS definition FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='ruang_ujian'",
    );
    const indexes = await query(
      "SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='ruang_ujian'",
    );
    const backup = {
      profile,
      target: refs[profile] ?? `ruang_ujian_${profile}`,
      createdAt: new Date().toISOString(),
      data,
      columns,
      constraints,
      indexes,
    };
    const file = `${root}/backups/${profile}-${Date.now()}-${randomUUID()}.json`;
    await secretWrite(file, backup);
    const saved = await readFile(file, "utf8");
    if (readBackupSnapshots(JSON.parse(saved).data).length !== tables.length)
      throw Error("Backup tidak lengkap.");
    await secretWrite(`${root}/backup-${profile}.json`, {
      file,
      sha256: digest(saved),
    });
    console.log(`${profile}: backup ${tables.length} tabel tersimpan privat.`);
  }

  let acceptedBackup:
    | {
        meta: { file: string; sha256: string; consumedAt?: string };
        snapshots: BackupSnapshot[];
      }
    | undefined;
  if (["migrate", "apply"].includes(args.phase)) {
    const meta = JSON.parse(
      await readFile(`${root}/backup-${profile}.json`, "utf8"),
    );
    const backupText = await readFile(meta.file, "utf8");
    const backup = JSON.parse(backupText);
    if (
      digest(backupText) !== meta.sha256 ||
      backup.profile !== profile ||
      backup.target !== (refs[profile] ?? `ruang_ujian_${profile}`)
    )
      throw Error("STOP: backup tidak cocok dengan target.");
    if (meta.consumedAt)
      throw Error("STOP: backup sudah digunakan; buat backup baru.");
    acceptedBackup = { meta, snapshots: readBackupSnapshots(backup.data) };
  }

  if (args.phase === "migrate") {
    await runTrackedMigrations(query);
    const columns = await query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema='ruang_ujian' AND table_name='exam_sessions' AND column_name='scheduled_at'",
    );
    if (!columns.length)
      throw Error("Migrasi scheduled_at belum tersedia; jangan reseed.");
    console.log(`${profile}: skema akun/siswa/jadwal siap.`);
  }

  if (args.phase === "apply") {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile("Nama Siswa Kelas 4a.xlsx");
    const students: { code: string; name: string }[] = [];
    workbook.worksheets[0].eachRow((row) => {
      if (/^\d+$/.test(row.getCell(1).text) && row.getCell(3).text.trim())
        students.push({
          code: row.getCell(1).text.padStart(2, "0"),
          name: row.getCell(3).text.trim(),
        });
    });
    if (
      students.length !== 31 ||
      new Set(students.map((s) => s.code)).size !== 31
    )
      throw Error("STOP: roster harus tepat 31 kode unik.");
    const catalog = JSON.parse(
      await readFile(".private/import/catalog.json", "utf8"),
    );
    if (
      catalog.questions.length !== 40 ||
      catalog.classroom !== "IV-A" ||
      catalog.sourceSha256 !==
        "78f4f473a01927184a4fd0a69b9c84fa1667c9aa27f748735ba6c81112be341c"
    )
      throw Error("STOP: soal nyata tidak cocok manifest.");
    const password = (
      await readFile(".private/teacher-production.txt", "utf8")
    ).match(/^Kata sandi: (.+)$/m)?.[1];
    const previousCards = JSON.parse(
      await readFile(".private/sessions/BB6C8185.json", "utf8"),
    );
    const pin: string = previousCards.credentials[0].pin;
    if (
      !password ||
      !/^\d{6}$/.test(pin) ||
      !previousCards.credentials.every((c: { pin: string }) => c.pin === pin)
    )
      throw Error("Sumber kredensial yang disetujui tidak tersedia.");
    const remoteConfig = refs[profile]
      ? (
          await query(
            "SELECT auth_secret FROM ruang_ujian.app_config WHERE id=true",
          )
        )[0]
      : null;
    const pepper = remoteConfig
      ? String(remoteConfig.auth_secret)
      : config.AUTH_SECRET;
    if (!pepper || pepper !== config.AUTH_SECRET)
      throw Error("STOP: auth secret lokal tidak cocok database tujuan.");
    const teacherHash = await passwordHash(password, pepper);
    const scheduledAt = Date.parse("2026-12-01T08:00:00+07:00");
    const now = Date.now();
    let plan: {
      id: string;
      code: string;
      rosterHash: string;
      scheduledAt: number;
    };
    const rosterHash = digest(JSON.stringify(students));
    try {
      plan = JSON.parse(await readFile(`${root}/plan.json`, "utf8"));
    } catch {
      plan = {
        id: randomUUID(),
        code: randomBytes(4).toString("hex").toUpperCase(),
        rosterHash,
        scheduledAt,
      };
      await secretWrite(`${root}/plan.json`, plan);
    }
    if (plan.rosterHash !== rosterHash || plan.scheduledAt !== scheduledAt)
      throw Error("STOP: plan berbeda dari sumber/jadwal.");
    const examColumns = [
      "id",
      "title",
      "subject",
      "classroom",
      "duration_minutes",
      "questions_json",
      "answer_key_json",
      "source_sha256",
      "bank_id",
      "version",
      "archived",
    ];
    const examValues = [
      catalog.id,
      catalog.title,
      catalog.subject,
      "IV-A",
      90,
      JSON.stringify(catalog.questions),
      JSON.stringify(catalog.answerKey),
      catalog.sourceSha256,
      catalog.id,
      canonicalExamVersionSql(catalog.id),
      0,
    ];
    const sql = [
      reseedTransactionStart(
        acceptedBackup!.snapshots,
        acceptedBackup!.meta.sha256,
      ),
      "DELETE FROM ruang_ujian.auth_sessions;",
      "DELETE FROM ruang_ujian.attempts;",
      "UPDATE ruang_ujian.participants SET source_participant_id=NULL WHERE source_participant_id IS NOT NULL;",
      "DELETE FROM ruang_ujian.participants;",
      "UPDATE ruang_ujian.exam_sessions SET parent_id=NULL WHERE parent_id IS NOT NULL;",
      "DELETE FROM ruang_ujian.exam_sessions;",
      "INSERT INTO ruang_ujian.classrooms(id,name,active) VALUES ('IV-A','IV-A',1) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,active=1;",
      `UPDATE ruang_ujian.exams SET archived=1 WHERE id<>${quote(catalog.id)};`,
      `INSERT INTO ruang_ujian.exams(${examColumns.join(",")}) VALUES (${examValues.map((value, i) => (examColumns[i] === "version" ? value : quote(value))).join(",")}) ON CONFLICT(id) DO UPDATE SET ${examColumns
        .slice(1)
        .map((k) => `${k}=EXCLUDED.${k}`)
        .join(",")};`,
      `UPDATE ruang_ujian.students SET active=0 WHERE classroom='IV-A' AND code NOT IN (${students.map((s) => quote(s.code)).join(",")});`,
      `INSERT INTO ruang_ujian.teacher_accounts(id,username,name,password_hash,role,active,created_at) VALUES (${quote(randomUUID())},'nadia','Nadia Karlina',${quote(teacherHash)},'teacher',1,${now}) ON CONFLICT(username) DO UPDATE SET name=EXCLUDED.name,password_hash=EXCLUDED.password_hash,role=EXCLUDED.role,active=1;`,
      "DELETE FROM ruang_ujian.teaching_assignments WHERE teacher_id=(SELECT id FROM ruang_ujian.teacher_accounts WHERE username='nadia');",
      "INSERT INTO ruang_ujian.teaching_assignments(teacher_id,classroom,subject) SELECT id,'IV-A','*' FROM ruang_ujian.teacher_accounts WHERE username='nadia';",
      `UPDATE ruang_ujian.app_config SET teacher_password_hash=${quote(teacherHash)} WHERE id=true;`,
      `INSERT INTO ruang_ujian.exam_sessions(id,exam_id,code,status,duration_minutes,created_at,opened_at,scheduled_at,label) VALUES (${quote(plan.id)},${quote(catalog.id)},${quote(plan.code)},'open',90,${now},${scheduledAt},${scheduledAt},'SAS Pancasila IV-A — Selasa 1 Desember 2026 08.00 WIB');`,
    ];
    const credentials = [];
    for (const student of students) {
      const participantId = randomUUID();
      sql.push(
        `INSERT INTO ruang_ujian.students(id,classroom,code,name,active) VALUES (${quote(randomUUID())},'IV-A',${quote(student.code)},${quote(student.name)},1) ON CONFLICT(classroom,code) DO UPDATE SET name=EXCLUDED.name,active=1,revision=ruang_ujian.students.revision+1;`,
      );
      sql.push(
        `INSERT INTO ruang_ujian.participants(id,session_id,code,name,pin_hash,student_id) SELECT ${quote(participantId)},${quote(plan.id)},${quote(student.code)},${quote(student.name)},${quote(await passwordHash(pin, pepper))},id FROM ruang_ujian.students WHERE classroom='IV-A' AND code=${quote(student.code)};`,
      );
      credentials.push({ ...student, id: participantId, pin });
    }
    // Media SQL only; the exam row has already been replaced above.
    const mediaSql = (await readFile(".private/import/catalog.sql", "utf8"))
      .split("\n")
      .filter((line) => line.startsWith("INSERT INTO ruang_ujian.media "));
    if (mediaSql.length !== 4)
      throw Error("STOP: empat media soal wajib tersedia.");
    sql.push(
      ...mediaSql.map((line) =>
        line.replace(
          "ON CONFLICT(id) DO NOTHING",
          "ON CONFLICT(id) DO UPDATE SET exam_id=EXCLUDED.exam_id,mime=EXCLUDED.mime,base64=EXCLUDED.base64",
        ),
      ),
    );
    sql.push(
      `INSERT INTO ruang_ujian.audit_logs(id,action,object_id,created_at,actor_name,details_json) VALUES (${quote(randomUUID())},'operations.reseed',${quote(plan.id)},${now},'Reseed disetujui pengguna',${quote(JSON.stringify({ students: 31, questions: 40, scheduledAt, profile, backup: true, backupSha256: acceptedBackup!.meta.sha256 }))});`,
    );
    sql.push(
      `DO $$ BEGIN
      IF (SELECT count(*) FROM ruang_ujian.exam_sessions)<>1
        OR (SELECT count(*) FROM ruang_ujian.participants)<>31
        OR (SELECT count(*) FROM ruang_ujian.students WHERE classroom='IV-A' AND active=1)<>31
        OR (SELECT count(*) FROM ruang_ujian.attempts)<>0
        OR (SELECT count(*) FROM ruang_ujian.participants p JOIN ruang_ujian.students s ON s.id=p.student_id WHERE p.code=s.code AND p.name=s.name AND s.active=1)<>31
        OR NOT EXISTS(SELECT 1 FROM ruang_ujian.exam_sessions WHERE id=${quote(plan.id)} AND scheduled_at=${scheduledAt})
        OR (SELECT json_array_length(questions_json::json) FROM ruang_ujian.exams WHERE id=${quote(catalog.id)})<>40
        OR NOT EXISTS (SELECT 1 FROM ruang_ujian.exams e WHERE ${selectableCanonicalExamSql(catalog.id)})
      THEN RAISE EXCEPTION 'Reseed assertions failed; transaction rolled back'; END IF;
    END $$;`,
      "COMMIT;",
    );
    await query(sql.join("\n"));
    // A database receipt has already consumed this backup atomically with the
    // reseed. This local marker is advisory; crashes here cannot permit replay.
    await secretWrite(`${root}/backup-${profile}.json`, {
      ...acceptedBackup!.meta,
      consumedAt: new Date().toISOString(),
    });
    config.TEACHER_PASSWORD_HASH = teacherHash;
    await secretWrite(
      `.private/${profile}.vars`,
      Object.entries(config)
        .map(([k, v]) => `${k}=${v}`)
        .join("\n") + "\n",
    );
    await secretWrite(
      `.private/teacher-${profile}.txt`,
      `Ruang Ujian — akses guru ${profile}\nUsername: nadia\nKata sandi: ${password}\nHalaman: ${config.APP_ORIGIN}/guru\nJangan bagikan akses guru kepada peserta.\n`,
    );
    const cards = {
      createdAt: new Date().toISOString(),
      profile,
      exam: { id: catalog.id, title: catalog.title },
      session: { id: plan.id, code: plan.code, scheduledAt, duration: 90 },
      credentials,
    };
    await secretWrite(`${root}/cards-${profile}.json`, cards);
    const csvCell = (value: unknown) =>
      `"${String(value).replaceAll('"', '""')}"`;
    await secretWrite(
      `${root}/cards-${profile}.csv`,
      "\ufeff" +
        [
          ["Kode Sesi", "Nomor Peserta", "Nama", "Kelas", "PIN", "Mulai (WIB)"]
            .map(csvCell)
            .join(","),
          ...credentials.map((c) =>
            [plan.code, c.code, c.name, "IV-A", c.pin, "01 Desember 2026 08:00"]
              .map(csvCell)
              .join(","),
          ),
        ].join("\n") +
        "\n",
    );
    console.log(
      `${profile}: reseed selesai, 31 siswa/peserta, 40 soal, kode sesi ${plan.code}, 1 Desember 2026 08.00 WIB.`,
    );
  }
  if (args.phase === "verify") {
    const catalog = JSON.parse(
      await readFile(".private/import/catalog.json", "utf8"),
    );
    const result = await query(`SELECT
      (SELECT count(*) FROM ruang_ujian.teacher_accounts WHERE username='nadia' AND active=1) AS teacher,
      (SELECT count(*) FROM ruang_ujian.students WHERE classroom='IV-A' AND active=1) AS students,
      (SELECT count(*) FROM ruang_ujian.exam_sessions) AS sessions,
      (SELECT count(*) FROM ruang_ujian.participants) AS participants,
      (SELECT count(*) FROM ruang_ujian.participants WHERE student_id IS NOT NULL) AS linked_students,
      (SELECT count(*) FROM ruang_ujian.attempts) AS attempts,
      (SELECT json_array_length(questions_json::json) FROM ruang_ujian.exams e WHERE ${selectableCanonicalExamSql(catalog.id)}) AS questions,
      (SELECT count(*) FROM ruang_ujian.exams e WHERE ${selectableCanonicalExamSql(catalog.id)}) AS selectable_source,
      (SELECT count(*) FROM ruang_ujian.exam_sessions WHERE exam_id=${quote(catalog.id)}) AS canonical_sessions,
      (SELECT count(*) FROM ruang_ujian.media WHERE exam_id=${quote(catalog.id)}) AS media,
      (SELECT scheduled_at FROM ruang_ujian.exam_sessions LIMIT 1) AS scheduled_at,
      (SELECT code FROM ruang_ujian.exam_sessions LIMIT 1) AS code`);
    const row = result[0];
    for (const [key, expected] of Object.entries({
      teacher: 1,
      students: 31,
      sessions: 1,
      participants: 31,
      linked_students: 31,
      attempts: 0,
      questions: 40,
      selectable_source: 1,
      canonical_sessions: 1,
      media: 4,
      scheduled_at: Date.parse("2026-12-01T08:00:00+07:00"),
    }))
      if (Number(row[key]) !== expected)
        throw Error(`${profile}: verifikasi ${key} tidak cocok.`);
    const cards = JSON.parse(
      await readFile(`${root}/cards-${profile}.json`, "utf8"),
    );
    const roster = await query(
      "SELECT code,name FROM ruang_ujian.students WHERE classroom='IV-A' AND active=1 ORDER BY code",
    );
    const expectedRoster = cards.credentials.map(
      (c: { code: string; name: string }) => ({ code: c.code, name: c.name }),
    );
    if (
      JSON.stringify(roster) !== JSON.stringify(expectedRoster) ||
      row.code !== cards.session.code
    )
      throw Error(
        `${profile}: data roster atau kode tidak sama dengan sumber.`,
      );
    const [exam] = await query(
      `SELECT questions_json,answer_key_json FROM ruang_ujian.exams WHERE id=${quote(catalog.id)}`,
    );
    if (
      JSON.stringify(JSON.parse(String(exam.questions_json))) !==
        JSON.stringify(catalog.questions) ||
      JSON.stringify(JSON.parse(String(exam.answer_key_json))) !==
        JSON.stringify(catalog.answerKey)
    )
      throw Error(`${profile}: isi soal/kunci berbeda dari sumber.`);
    const [account] = await query(
      "SELECT password_hash FROM ruang_ujian.teacher_accounts WHERE username='nadia'",
    );
    const password = (
      await readFile(".private/teacher-production.txt", "utf8")
    ).match(/^Kata sandi: (.+)$/m)?.[1];
    if (
      !password ||
      !(await verifyPassword(
        password,
        config.AUTH_SECRET,
        String(account.password_hash),
      ))
    )
      throw Error(
        `${profile}: hash akun Nadia tidak cocok; nilai rahasia tidak ditampilkan.`,
      );
    await secretWrite(`${root}/verified-${profile}.json`, {
      ...row,
      verifiedAt: new Date().toISOString(),
    });
    console.log(
      `${profile}: data terverifikasi — 1 guru nadia, 31 siswa/peserta, 40 soal/4 media, jadwal 08.00 WIB, sesi ${row.code}.`,
    );
  }
} catch (error) {
  // Don't let database exceptions print queries containing private data.
  if (error instanceof Error && !("query" in error) && !("parameters" in error))
    console.error(error.message);
  else
    console.error("Operasi database gagal; nilai rahasia tidak ditampilkan.");
  process.exitCode = 1;
} finally {
  await local?.end({ timeout: 5 });
}
