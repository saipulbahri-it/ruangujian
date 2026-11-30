import { readFile, readdir } from "node:fs/promises";

/** Each call must execute on one connection (including BEGIN/COMMIT batches). */
export type MigrationQuery = (
  sql: string,
) => Promise<Record<string, unknown>[]>;

type Index = [
  name: string,
  table: string,
  columns: string,
  kind?: "primary" | "unique",
];
type ForeignKey = [table: string, column: string, target: string];
type Shape = {
  tables: string[];
  // ! means NOT NULL. These include every column introduced by the migration.
  columns: Record<string, string>;
  defaults?: Record<string, string>;
  indexes: Index[];
  foreignKeys: ForeignKey[];
};

const shapes: Record<string, Shape> = {
  "20261130105201": {
    tables: [
      "exams",
      "media",
      "exam_sessions",
      "participants",
      "auth_sessions",
      "attempts",
      "login_failures",
      "audit_logs",
      "app_config",
    ],
    columns: {
      exams:
        "id:text! title:text! subject:text! classroom:text! duration_minutes:integer! questions_json:text! answer_key_json:text! source_sha256:text!",
      media: "id:text! exam_id:text! mime:text! base64:text!",
      exam_sessions:
        "id:text! exam_id:text! code:text! status:text! duration_minutes:integer! created_at:bigint! opened_at:bigint closed_at:bigint published:integer!",
      participants:
        "id:text! session_id:text! code:text! name:text! pin_hash:text!",
      auth_sessions:
        "token_hash:text! role:text! participant_id:text expires_at:bigint!",
      attempts:
        "id:text! participant_id:text! session_id:text! started_at:bigint! ends_at:bigint! revision:integer! answers_json:text! flagged_json:text! submitted_at:bigint receipt:text submission_key:text submitted_hash:text manual_scores_json:text! grade_revision:integer!",
      login_failures: "bucket:text! created_at:bigint!",
      audit_logs: "id:text! action:text! object_id:text! created_at:bigint!",
      app_config:
        "id:boolean! auth_secret:text! teacher_password_hash:text! app_origin:text!",
    },
    defaults: {
      "exam_sessions.status": "'draft'::text",
      "exam_sessions.published": "0",
      "attempts.revision": "0",
      "attempts.answers_json": "'{}'::text",
      "attempts.flagged_json": "'[]'::text",
      "attempts.manual_scores_json": "'{}'::text",
      "attempts.grade_revision": "0",
      "app_config.id": "true",
    },
    indexes: [
      ["exams_pkey", "exams", "id", "primary"],
      ["media_pkey", "media", "id", "primary"],
      ["exam_sessions_pkey", "exam_sessions", "id", "primary"],
      ["exam_sessions_code_key", "exam_sessions", "code", "unique"],
      ["participants_pkey", "participants", "id", "primary"],
      [
        "participants_session_id_code_key",
        "participants",
        "session_id,code",
        "unique",
      ],
      ["auth_sessions_pkey", "auth_sessions", "token_hash", "primary"],
      ["attempts_pkey", "attempts", "id", "primary"],
      ["attempts_participant_id_key", "attempts", "participant_id", "unique"],
      ["attempts_receipt_key", "attempts", "receipt", "unique"],
      ["audit_logs_pkey", "audit_logs", "id", "primary"],
      ["app_config_pkey", "app_config", "id", "primary"],
      ["login_failures_bucket", "login_failures", "bucket,created_at"],
      ["attempts_session", "attempts", "session_id"],
      ["auth_expiry", "auth_sessions", "expires_at"],
      ["auth_participant", "auth_sessions", "participant_id"],
      ["media_exam", "media", "exam_id"],
    ],
    foreignKeys: [
      ["media", "exam_id", "exams"],
      ["exam_sessions", "exam_id", "exams"],
      ["participants", "session_id", "exam_sessions"],
      ["auth_sessions", "participant_id", "participants"],
      ["attempts", "participant_id", "participants"],
      ["attempts", "session_id", "exam_sessions"],
    ],
  },
  "20261130151245": {
    tables: [
      "teacher_accounts",
      "teaching_assignments",
      "classrooms",
      "students",
    ],
    columns: {
      teacher_accounts:
        "id:text! username:text! name:text! password_hash:text! role:text! active:integer! created_at:bigint!",
      teaching_assignments: "teacher_id:text! classroom:text! subject:text!",
      classrooms: "id:text! name:text! active:integer!",
      students:
        "id:text! classroom:text! code:text! name:text! active:integer! revision:integer!",
      auth_sessions: "teacher_id:text",
      exams: "bank_id:text! version:integer! archived:integer!",
      exam_sessions:
        "archived:integer! parent_id:text kind:text! run_no:integer! label:text",
      participants: "student_id:text source_participant_id:text",
      audit_logs: "actor_id:text actor_name:text! details_json:text!",
    },
    defaults: {
      "teacher_accounts.active": "1",
      "classrooms.active": "1",
      "students.active": "1",
      "students.revision": "0",
      "exams.version": "1",
      "exams.archived": "0",
      "exam_sessions.archived": "0",
      "exam_sessions.kind": "'regular'::text",
      "exam_sessions.run_no": "1",
      "audit_logs.actor_name": "'Pengelola utama'::text",
      "audit_logs.details_json": "'{}'::text",
    },
    indexes: [
      ["teacher_accounts_pkey", "teacher_accounts", "id", "primary"],
      [
        "teacher_accounts_username_key",
        "teacher_accounts",
        "username",
        "unique",
      ],
      [
        "teaching_assignments_pkey",
        "teaching_assignments",
        "teacher_id,classroom,subject",
        "primary",
      ],
      ["classrooms_pkey", "classrooms", "id", "primary"],
      ["classrooms_name_key", "classrooms", "name", "unique"],
      ["students_pkey", "students", "id", "primary"],
      ["students_classroom_code_key", "students", "classroom,code", "unique"],
      ["exams_bank_version", "exams", "bank_id,version", "unique"],
      ["students_class_active", "students", "classroom,active,code"],
      ["auth_teacher", "auth_sessions", "teacher_id"],
      ["sessions_parent", "exam_sessions", "parent_id"],
      ["participants_student", "participants", "student_id"],
      ["participants_source", "participants", "source_participant_id"],
      ["audit_created", "audit_logs", "created_at DESC"],
      ["audit_actor", "audit_logs", "actor_id,created_at DESC"],
      [
        "assignments_class_subject",
        "teaching_assignments",
        "classroom,subject",
      ],
    ],
    foreignKeys: [
      ["teaching_assignments", "teacher_id", "teacher_accounts"],
      ["students", "classroom", "classrooms"],
      ["auth_sessions", "teacher_id", "teacher_accounts"],
      ["exam_sessions", "parent_id", "exam_sessions"],
      ["participants", "student_id", "students"],
      ["participants", "source_participant_id", "participants"],
      ["audit_logs", "actor_id", "teacher_accounts"],
    ],
  },
  "20261130170000": {
    tables: [],
    columns: { exam_sessions: "scheduled_at:bigint" },
    indexes: [],
    foreignKeys: [],
  },
  "20261201040000": {
    tables: [],
    columns: { participants: "pin_ciphertext:text" },
    indexes: [],
    foreignKeys: [],
  },
};

const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;
const relation = (table: string) =>
  `to_regclass(${literal(`ruang_ujian.${table}`)})`;
const columnExists = (table: string, column: string) =>
  `EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid=${relation(table)} AND attname=${literal(column)} AND attnum>0 AND NOT attisdropped)`;

function invariants(shape: Shape) {
  const checks: { name: string; present: string; complete: string }[] = [];
  for (const table of shape.tables) {
    checks.push({
      name: `table:${table}`,
      present: `${relation(table)} IS NOT NULL`,
      complete: `EXISTS (SELECT 1 FROM pg_class c WHERE c.oid=${relation(table)} AND c.relkind='r' AND c.relrowsecurity
        AND NOT EXISTS (SELECT 1 FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) acl
          LEFT JOIN pg_roles r ON r.oid=acl.grantee WHERE acl.grantee=0 OR r.rolname IN ('anon','authenticated')))`,
    });
  }
  for (const [table, definitions] of Object.entries(shape.columns)) {
    for (const definition of definitions.split(" ")) {
      const [column, type] = definition.split(":");
      const defaultValue = shape.defaults?.[`${table}.${column}`];
      checks.push({
        name: `column:${table}.${column}`,
        present: columnExists(table, column),
        complete: `EXISTS (SELECT 1 FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
          WHERE a.attrelid=${relation(table)} AND a.attname=${literal(column)} AND a.attnum>0 AND NOT a.attisdropped
          AND format_type(a.atttypid,a.atttypmod)=${literal(type.replace("!", ""))} AND a.attnotnull=${type.endsWith("!")}
          AND ${defaultValue === undefined ? "d.oid IS NULL" : `pg_get_expr(d.adbin,d.adrelid)=${literal(defaultValue)}`})`,
      });
    }
  }
  for (const [name, table, definition, kind] of shape.indexes) {
    const columns = definition.split(",");
    checks.push({
      name: `index:${name}`,
      present: `${relation(name)} IS NOT NULL`,
      complete: `EXISTS (SELECT 1 FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid JOIN pg_am am ON am.oid=c.relam
        WHERE i.indexrelid=${relation(name)} AND i.indrelid=${relation(table)}
        AND i.indisvalid AND i.indisready AND i.indisunique=${!!kind} AND i.indisprimary=${kind === "primary"}
        AND i.indpred IS NULL AND i.indexprs IS NULL AND am.amname='btree' AND i.indnatts=${columns.length}
        AND ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY k(num,ord)
          JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.num ORDER BY k.ord)
          =ARRAY[${columns.map((c) => literal(c.replace(" DESC", ""))).join(",")}]
        AND ARRAY(SELECT o::integer FROM unnest(i.indoption) o)=ARRAY[${columns.map((c) => (c.endsWith(" DESC") ? 3 : 0)).join(",")}])`,
    });
  }
  for (const [table, column, target] of shape.foreignKeys) {
    checks.push({
      name: `foreign-key:${table}.${column}`,
      present: "false", // Its column already detects partially applied DDL.
      complete: `EXISTS (SELECT 1 FROM pg_constraint c
        JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[1]
        JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attnum=c.confkey[1]
        WHERE c.contype='f' AND c.conrelid=${relation(table)} AND a.attname=${literal(column)}
        AND c.confrelid=${relation(target)} AND b.attname='id'
        AND cardinality(c.conkey)=1 AND c.convalidated AND NOT c.condeferrable
        AND c.confupdtype='a' AND c.confdeltype='a')`,
    });
  }
  return checks;
}

/**
 * Shared by local/QA migration CLI and operational reseed's phase=migrate.
 * No connection or credential handling here. Unknown migrations are applied,
 * never adopted; legacy adoption is limited to the explicitly audited shapes.
 */
export async function runTrackedMigrations(
  query: MigrationQuery,
  options: { directory?: string } = {},
): Promise<void> {
  const directory = options.directory ?? "supabase/migrations";
  const files = (await readdir(directory))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const versions = files.map((file) => file.split("_")[0]);
  if (
    versions.some((v) => !/^\d+$/.test(v)) ||
    new Set(versions).size !== versions.length
  )
    throw Error("Invalid or duplicate migration version.");

  await query(`BEGIN;
    SELECT pg_advisory_xact_lock(20261130,105201);
    CREATE SCHEMA IF NOT EXISTS ruang_ujian;
    CREATE TABLE IF NOT EXISTS ruang_ujian.schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE ruang_ujian.schema_migrations ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON ruang_ujian.schema_migrations FROM PUBLIC,anon,authenticated;
    COMMIT;`);

  for (const file of files) {
    const version = file.split("_")[0];
    const checks = shapes[version] ? invariants(shapes[version]) : [];
    const complete = checks.length
      ? checks.map((c) => `(${c.complete})`).join(" AND ")
      : "true";
    const present = checks.length
      ? checks.map((c) => `(${c.present})`).join(" OR ")
      : "false";
    const inspected = await query(
      [
        `SELECT 'history' AS name, EXISTS (SELECT 1 FROM ruang_ujian.schema_migrations WHERE version=${literal(version)}) AS present, true AS complete`,
        ...checks.map(
          (c) =>
            `SELECT ${literal(c.name)} AS name, (${c.present}) AS present, (${c.complete}) AS complete`,
        ),
      ].join("\nUNION ALL\n"),
    );
    const names = ["history", ...checks.map((c) => c.name)];
    if (
      inspected.length !== names.length ||
      names.some(
        (name) =>
          inspected.filter(
            (r) =>
              r.name === name &&
              typeof r.present === "boolean" &&
              typeof r.complete === "boolean",
          ).length !== 1,
      )
    )
      throw Error(`Migration ${version}: invalid schema inspection response.`);
    const recorded = inspected.find((r) => r.name === "history")!.present;
    const incomplete = inspected.filter((r) => r.complete !== true);
    const anyPresent = inspected.some(
      (r) => r.name !== "history" && r.present === true,
    );
    if (incomplete.length && (recorded || anyPresent))
      throw Error(
        `Migration ${version}: partial schema; manual repair required (${incomplete.map((r) => r.name).join(", ")}).`,
      );
    if (recorded) continue;
    const adopt = checks.length > 0 && incomplete.length === 0;
    const source = await readFile(`${directory}/${file}`, "utf8");

    // The preliminary inspection gives useful diagnostics, but is not trusted:
    // recheck adoption/application and insert history under the same lock/tx.
    await query(`BEGIN;
      SELECT pg_advisory_xact_lock(20261130,105201);
      DO $migration_runner$
      BEGIN
        IF EXISTS (SELECT 1 FROM ruang_ujian.schema_migrations WHERE version=${literal(version)}) THEN
          IF NOT (${complete}) THEN
            RAISE EXCEPTION 'Migration ${version}: tracked schema is incomplete; manual repair required';
          END IF;
        ELSE
          ${
            adopt
              ? `IF NOT (${complete}) THEN
            RAISE EXCEPTION 'Migration ${version}: schema changed; refusing adoption';
          END IF;`
              : `IF (${present}) THEN
            IF NOT (${complete}) THEN
              RAISE EXCEPTION 'Migration ${version}: partial schema; refusing adoption or replay';
            END IF;
          ELSE
            EXECUTE ${literal(source)};
            IF NOT (${complete}) THEN
              RAISE EXCEPTION 'Migration ${version}: schema verification failed';
            END IF;
          END IF;`
          }
          INSERT INTO ruang_ujian.schema_migrations(version) VALUES (${literal(version)});
        END IF;
      END
      $migration_runner$;
      COMMIT;`);
  }
}
