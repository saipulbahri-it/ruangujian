CREATE TABLE ruang_ujian.teacher_accounts (
 id text PRIMARY KEY, username text NOT NULL UNIQUE CHECK(username ~ '^[a-z0-9._-]{3,80}$'),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 100), password_hash text NOT NULL,
 role text NOT NULL CHECK(role IN ('admin','teacher')), active integer NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at bigint NOT NULL
);
CREATE TABLE ruang_ujian.teaching_assignments (
 teacher_id text NOT NULL REFERENCES ruang_ujian.teacher_accounts(id), classroom text NOT NULL, subject text NOT NULL,
 PRIMARY KEY(teacher_id,classroom,subject)
);
CREATE TABLE ruang_ujian.classrooms (
 id text PRIMARY KEY, name text NOT NULL UNIQUE, active integer NOT NULL DEFAULT 1 CHECK(active IN (0,1))
);
INSERT INTO ruang_ujian.classrooms VALUES ('IV-A','IV-A',1);
INSERT INTO ruang_ujian.classrooms (id,name) SELECT DISTINCT classroom,classroom FROM ruang_ujian.exams ON CONFLICT DO NOTHING;
CREATE TABLE ruang_ujian.students (
 id text PRIMARY KEY, classroom text NOT NULL REFERENCES ruang_ujian.classrooms(id), code text NOT NULL,
 name text NOT NULL, active integer NOT NULL DEFAULT 1 CHECK(active IN (0,1)), revision integer NOT NULL DEFAULT 0,
 UNIQUE(classroom,code), CHECK(length(code) BETWEEN 1 AND 20), CHECK(length(name) BETWEEN 1 AND 100)
);
ALTER TABLE ruang_ujian.auth_sessions ADD COLUMN teacher_id text REFERENCES ruang_ujian.teacher_accounts(id);
ALTER TABLE ruang_ujian.exams ADD COLUMN bank_id text;
UPDATE ruang_ujian.exams SET bank_id=id;
ALTER TABLE ruang_ujian.exams ALTER COLUMN bank_id SET NOT NULL;
ALTER TABLE ruang_ujian.exams ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0);
ALTER TABLE ruang_ujian.exams ADD COLUMN archived integer NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
CREATE UNIQUE INDEX exams_bank_version ON ruang_ujian.exams(bank_id,version);
ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN archived integer NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN parent_id text REFERENCES ruang_ujian.exam_sessions(id);
ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN kind text NOT NULL DEFAULT 'regular' CHECK(kind IN ('regular','duplicate','remedial'));
ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN run_no integer NOT NULL DEFAULT 1 CHECK(run_no>0);
ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN label text;
ALTER TABLE ruang_ujian.participants ADD COLUMN student_id text REFERENCES ruang_ujian.students(id);
ALTER TABLE ruang_ujian.participants ADD COLUMN source_participant_id text REFERENCES ruang_ujian.participants(id);
ALTER TABLE ruang_ujian.audit_logs ADD COLUMN actor_id text REFERENCES ruang_ujian.teacher_accounts(id);
ALTER TABLE ruang_ujian.audit_logs ADD COLUMN actor_name text NOT NULL DEFAULT 'Pengelola utama';
ALTER TABLE ruang_ujian.audit_logs ADD COLUMN details_json text NOT NULL DEFAULT '{}' CHECK(json_typeof(details_json::json)='object');
CREATE INDEX students_class_active ON ruang_ujian.students(classroom,active,code);
CREATE INDEX auth_teacher ON ruang_ujian.auth_sessions(teacher_id);
CREATE INDEX sessions_parent ON ruang_ujian.exam_sessions(parent_id);
CREATE INDEX participants_student ON ruang_ujian.participants(student_id);
CREATE INDEX participants_source ON ruang_ujian.participants(source_participant_id);
CREATE INDEX audit_created ON ruang_ujian.audit_logs(created_at DESC);
CREATE INDEX audit_actor ON ruang_ujian.audit_logs(actor_id,created_at DESC);
CREATE INDEX assignments_class_subject ON ruang_ujian.teaching_assignments(classroom,subject);
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='ruang_ujian' LOOP
  EXECUTE format('ALTER TABLE ruang_ujian.%I ENABLE ROW LEVEL SECURITY',t.tablename);
  EXECUTE format('REVOKE ALL ON TABLE ruang_ujian.%I FROM PUBLIC, anon, authenticated',t.tablename);
 END LOOP;
END $$;
