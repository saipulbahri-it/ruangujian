import { randomUUID } from "node:crypto";
import { open, rename, rm } from "node:fs/promises";

/** Same-directory rename: interruption cannot leave a truncated config/manifest. */
export async function atomicSecretWrite(path: string, value: unknown) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    const file = await open(temporary, "wx", 0o600);
    try {
      await file.writeFile(
        typeof value === "string" ? value : JSON.stringify(value, null, 2),
      );
      await file.sync();
    } finally {
      await file.close();
    }
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

export const sqlValue = (value: string) => `'${value.replaceAll("'", "''")}'`;
const identifier = (value: string) => `"${value.replaceAll('"', '""')}"`;
const table = (name: string) => `ruang_ujian.${identifier(name)}`;
const arraySql = (items: string[]) =>
  `ARRAY[${items.map(sqlValue).join(",")}]::text[]`;

export interface BackupSnapshot {
  table_name: string;
  snapshot_columns: string[];
  snapshot_sha256: string;
}

const criticalTables = [
  "exam_sessions",
  "participants",
  "attempts",
  "auth_sessions",
];
const migrationTables = [
  "teacher_accounts",
  "teaching_assignments",
  "classrooms",
  "students",
];
const receiptTable = "operational_reseed_receipts";

// Only these additive migration fields may be absent from a pre-migration
// backup. Their live values must still be the exact migration defaults.
const additiveDefaults: Record<string, Record<string, string>> = {
  auth_sessions: { teacher_id: "NULL::text" },
  exams: { bank_id: "t.id", version: "1", archived: "0" },
  exam_sessions: {
    archived: "0",
    parent_id: "NULL::text",
    kind: "'regular'::text",
    run_no: "1",
    label: "NULL::text",
    scheduled_at: "NULL::bigint",
  },
  participants: {
    student_id: "NULL::text",
    source_participant_id: "NULL::text",
    pin_ciphertext: "NULL::text",
  },
  audit_logs: {
    actor_id: "NULL::text",
    actor_name: "'Pengelola utama'::text",
    details_json: "'{}'::text",
  },
};

/**
 * Compute on PostgreSQL, not JS: jsonb text preserves numeric precision and has
 * canonical object key order. Sorting the row texts makes this a multiset hash
 * (duplicates retained), independent of scan/aggregation order. JSON escapes
 * literal newlines, so the row delimiter is unambiguous.
 */
const fingerprintSql = (rowExpression: string, from: string) =>
  `(SELECT encode(sha256(convert_to(COALESCE(string_agg(row_data::text,E'\\n' ORDER BY row_data::text COLLATE "C"),''),'UTF8')),'hex')
    FROM (SELECT ${rowExpression} AS row_data FROM ${from}) snapshot_rows)`;

const columnsSql = (name: string) =>
  `ARRAY(SELECT a.attname::text FROM pg_attribute a WHERE a.attrelid=${sqlValue(`ruang_ujian.${identifier(name)}`)}::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum)`;

/** Every UNION branch is evaluated in one statement/MVCC snapshot. */
export function backupSnapshotSql(names: string[]) {
  if (!names.length) throw Error("STOP: tidak ada tabel untuk backup.");
  return (
    names
      .map(
        (name) => `SELECT ${sqlValue(name)} AS table_name,
    COALESCE((SELECT jsonb_agg(to_jsonb(t)) FROM ${table(name)} t),'[]'::jsonb) AS rows,
    COALESCE((SELECT jsonb_agg(to_jsonb(t))::text FROM ${table(name)} t),'[]') AS rows_json,
    ${columnsSql(name)} AS snapshot_columns,
    ${fingerprintSql("to_jsonb(t)", `${table(name)} t`)} AS snapshot_sha256`,
      )
      .join("\nUNION ALL\n") + ";"
  );
}

/** Old checksum-only backups are intentionally not accepted for deletion. */
export function readBackupSnapshots(data: unknown): BackupSnapshot[] {
  if (!Array.isArray(data))
    throw Error("STOP: snapshot backup tidak tersedia.");
  const names = new Set<string>();
  const snapshots = data.map((row): BackupSnapshot => {
    if (
      !row ||
      typeof row.table_name !== "string" ||
      !row.table_name ||
      names.has(row.table_name) ||
      !Array.isArray(row.snapshot_columns) ||
      !row.snapshot_columns.length ||
      row.snapshot_columns.some((c: unknown) => typeof c !== "string" || !c) ||
      new Set(row.snapshot_columns).size !== row.snapshot_columns.length ||
      typeof row.snapshot_sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(row.snapshot_sha256) ||
      typeof row.rows_json !== "string"
    )
      throw Error("STOP: backup perlu snapshot baru sebelum reseed.");
    names.add(row.table_name);
    return {
      table_name: row.table_name,
      snapshot_columns: row.snapshot_columns,
      snapshot_sha256: row.snapshot_sha256,
    };
  });
  if (criticalTables.some((name) => !names.has(name)))
    throw Error("STOP: backup tabel sesi/jawaban tidak lengkap.");
  return snapshots;
}

/**
 * Must be the start of the SAME transaction as DELETE/UPDATE/COMMIT.
 * Locks cover every backed-up table and every table introduced by the approved
 * migration. After waiting for writers, READ COMMITTED takes a fresh snapshot.
 * Any changed application row, removed field, unknown added field/table, or non-default
 * migration field fails closed. Added migration tables must still be pristine.
 *
 * The durable, transactional receipt prevents replay even if post-COMMIT local
 * file writes fail, the CLI crashes, or two apply processes share one backup.
 */
export function reseedTransactionStart(
  snapshots: BackupSnapshot[],
  backupSha256: string,
) {
  if (!/^[a-f0-9]{64}$/.test(backupSha256))
    throw Error("STOP: identitas backup tidak valid.");
  const names = [
    ...new Set([
      ...snapshots.map((s) => s.table_name),
      ...migrationTables,
      receiptTable,
    ]),
  ].sort();
  // The shared migration runner may introduce/update its own ledger between
  // backup and apply. It has no learner data and apply never changes it.
  const newMigrationLedger = !names.includes("schema_migrations");
  const checks: string[] = [
    ...(newMigrationLedger
      ? [
          `IF to_regclass('ruang_ujian.schema_migrations') IS NOT NULL THEN
        LOCK TABLE ruang_ujian.schema_migrations IN ACCESS EXCLUSIVE MODE;
      END IF;`,
        ]
      : []),
    `IF EXISTS (SELECT 1 FROM ${table(receiptTable)} WHERE backup_sha256=${sqlValue(backupSha256)})
      THEN RAISE EXCEPTION 'STOP: backup already consumed; take a new backup'; END IF;`,
    `IF ARRAY(SELECT tablename::text FROM pg_tables WHERE schemaname='ruang_ujian' ${newMigrationLedger ? "AND tablename<>'schema_migrations'" : ""} ORDER BY tablename COLLATE "C") <> ${arraySql(names)}
      THEN RAISE EXCEPTION 'STOP: table set changed; take a new backup'; END IF;`,
  ];
  for (const snapshot of snapshots) {
    const name = snapshot.table_name;
    if (name === "schema_migrations") continue;
    const columns = snapshot.snapshot_columns;
    const added = Object.entries(additiveDefaults[name] ?? {}).filter(
      ([column]) => !columns.includes(column),
    );
    const allowed = [...columns, ...added.map(([column]) => column)];
    checks.push(
      `IF NOT (${columnsSql(name)} @> ${arraySql(columns)})
        OR NOT (${columnsSql(name)} <@ ${arraySql(allowed)})
        THEN RAISE EXCEPTION 'STOP: backup schema changed; take a new backup'; END IF;`,
    );
    // All approved migrations have run at apply time. A new field carrying
    // non-default data must itself be backed up, rather than silently ignored.
    for (const [column, expression] of added)
      checks.push(`IF EXISTS (SELECT 1 FROM ${table(name)} t WHERE t.${identifier(column)} IS DISTINCT FROM ${expression})
        THEN RAISE EXCEPTION 'STOP: unbacked migration field changed; take a new backup'; END IF;`);
    const projection = `(SELECT jsonb_object_agg(key,value) FROM jsonb_each(to_jsonb(t)) WHERE key=ANY(${arraySql(columns)}))`;
    checks.push(`IF ${fingerprintSql(projection, `${table(name)} t`)} <> ${sqlValue(snapshot.snapshot_sha256)}
      THEN RAISE EXCEPTION 'STOP: backup stale; take a new backup'; END IF;`);
  }
  for (const name of migrationTables.filter(
    (name) => !snapshots.some((s) => s.table_name === name),
  )) {
    if (name === "classrooms") {
      checks.push(`IF EXISTS (
        WITH expected AS (SELECT 'IV-A'::text AS id,'IV-A'::text AS name,1 AS active UNION SELECT classroom,classroom,1 FROM ruang_ujian.exams)
        (SELECT id,name,active FROM ruang_ujian.classrooms EXCEPT SELECT * FROM expected)
        UNION ALL (SELECT * FROM expected EXCEPT SELECT id,name,active FROM ruang_ujian.classrooms)
      ) THEN RAISE EXCEPTION 'STOP: unbacked classrooms changed; take a new backup'; END IF;`);
    } else {
      checks.push(`IF EXISTS (SELECT 1 FROM ${table(name)})
        THEN RAISE EXCEPTION 'STOP: unbacked migration table changed; take a new backup'; END IF;`);
    }
  }
  return [
    "BEGIN ISOLATION LEVEL READ COMMITTED;",
    "SELECT pg_advisory_xact_lock(20261201);",
    `CREATE TABLE IF NOT EXISTS ${table(receiptTable)} (
      backup_sha256 text PRIMARY KEY, consumed_at timestamptz NOT NULL DEFAULT clock_timestamp()
    );`,
    `ALTER TABLE ${table(receiptTable)} ENABLE ROW LEVEL SECURITY;`,
    `REVOKE ALL ON TABLE ${table(receiptTable)} FROM PUBLIC, anon, authenticated;`,
    `LOCK TABLE ${names.map(table).join(",")} IN ACCESS EXCLUSIVE MODE;`,
    `DO $reseed_guard$ BEGIN\n${checks.join("\n")}\nEND $reseed_guard$;`,
    `INSERT INTO ${table(receiptTable)}(backup_sha256) VALUES (${sqlValue(backupSha256)});`,
  ].join("\n");
}

/** Keep the canonical ID, but never put it below an archived bank version. */
export function canonicalExamVersionSql(id: string) {
  return `GREATEST(
    COALESCE((SELECT MAX(version) FROM ruang_ujian.exams WHERE bank_id=${sqlValue(id)} AND id<>${sqlValue(id)}),0)+1,
    COALESCE((SELECT version FROM ruang_ujian.exams WHERE id=${sqlValue(id)}),1)
  )`;
}

/** Match the actual teacher source selector, including archived higher rows. */
export function selectableCanonicalExamSql(id: string) {
  return `e.id=${sqlValue(id)} AND e.bank_id=${sqlValue(id)} AND e.archived=0
    AND e.version=(SELECT MAX(v.version) FROM ruang_ujian.exams v WHERE v.bank_id=e.bank_id)`;
}
