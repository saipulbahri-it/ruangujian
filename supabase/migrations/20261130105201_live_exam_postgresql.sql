CREATE SCHEMA IF NOT EXISTS ruang_ujian;
REVOKE ALL ON SCHEMA ruang_ujian FROM PUBLIC, anon, authenticated;
CREATE TABLE ruang_ujian.exams (
 id text PRIMARY KEY, title text NOT NULL, subject text NOT NULL, classroom text NOT NULL,
 duration_minutes integer NOT NULL CHECK(duration_minutes BETWEEN 5 AND 180),
 questions_json text NOT NULL CHECK(json_typeof(questions_json::json)='array'),
 answer_key_json text NOT NULL CHECK(json_typeof(answer_key_json::json)='object'), source_sha256 text NOT NULL
);
CREATE TABLE ruang_ujian.media (id text PRIMARY KEY, exam_id text NOT NULL REFERENCES ruang_ujian.exams(id), mime text NOT NULL, base64 text NOT NULL);
CREATE TABLE ruang_ujian.exam_sessions (
 id text PRIMARY KEY, exam_id text NOT NULL REFERENCES ruang_ujian.exams(id), code text UNIQUE NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','open','closed')),
 duration_minutes integer NOT NULL CHECK(duration_minutes BETWEEN 5 AND 180),
 created_at bigint NOT NULL, opened_at bigint, closed_at bigint, published integer NOT NULL DEFAULT 0 CHECK(published IN (0,1))
);
CREATE TABLE ruang_ujian.participants (
 id text PRIMARY KEY, session_id text NOT NULL REFERENCES ruang_ujian.exam_sessions(id), code text NOT NULL,
 name text NOT NULL, pin_hash text NOT NULL, UNIQUE(session_id,code)
);
CREATE TABLE ruang_ujian.auth_sessions (
 token_hash text PRIMARY KEY, role text NOT NULL CHECK(role IN ('teacher','student')),
 participant_id text REFERENCES ruang_ujian.participants(id), expires_at bigint NOT NULL
);
CREATE TABLE ruang_ujian.attempts (
 id text PRIMARY KEY, participant_id text UNIQUE NOT NULL REFERENCES ruang_ujian.participants(id), session_id text NOT NULL REFERENCES ruang_ujian.exam_sessions(id),
 started_at bigint NOT NULL, ends_at bigint NOT NULL, revision integer NOT NULL DEFAULT 0,
 answers_json text NOT NULL DEFAULT '{}' CHECK(json_typeof(answers_json::json)='object'), flagged_json text NOT NULL DEFAULT '[]' CHECK(json_typeof(flagged_json::json)='array'),
 submitted_at bigint, receipt text UNIQUE, submission_key text, submitted_hash text,
 manual_scores_json text NOT NULL DEFAULT '{}' CHECK(json_typeof(manual_scores_json::json)='object'),grade_revision integer NOT NULL DEFAULT 0,
 CHECK ((submitted_at IS NULL AND receipt IS NULL) OR (submitted_at IS NOT NULL AND receipt IS NOT NULL))
);
CREATE TABLE ruang_ujian.login_failures (bucket text NOT NULL, created_at bigint NOT NULL);
CREATE INDEX login_failures_bucket ON ruang_ujian.login_failures(bucket,created_at);
CREATE INDEX attempts_session ON ruang_ujian.attempts(session_id);
CREATE INDEX auth_expiry ON ruang_ujian.auth_sessions(expires_at);
CREATE INDEX auth_participant ON ruang_ujian.auth_sessions(participant_id);
CREATE INDEX media_exam ON ruang_ujian.media(exam_id);
CREATE TABLE ruang_ujian.audit_logs (id text PRIMARY KEY, action text NOT NULL, object_id text NOT NULL, created_at bigint NOT NULL);
CREATE TABLE ruang_ujian.app_config (id boolean PRIMARY KEY DEFAULT true CHECK(id), auth_secret text NOT NULL, teacher_password_hash text NOT NULL, app_origin text NOT NULL);
DO $$ DECLARE t record; BEGIN
 FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='ruang_ujian' LOOP
  EXECUTE format('ALTER TABLE ruang_ujian.%I ENABLE ROW LEVEL SECURITY',t.tablename);
  EXECUTE format('REVOKE ALL ON TABLE ruang_ujian.%I FROM PUBLIC, anon, authenticated',t.tablename);
 END LOOP;
END $$;
COMMENT ON SCHEMA ruang_ujian IS 'Private exam data. Access only through authenticated Ruang Ujian backend. Not exposed through the Supabase Data API.';
