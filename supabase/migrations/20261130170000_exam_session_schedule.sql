ALTER TABLE ruang_ujian.exam_sessions ADD COLUMN IF NOT EXISTS scheduled_at bigint;
COMMENT ON COLUMN ruang_ujian.exam_sessions.scheduled_at IS 'Earliest student join/start time as Unix epoch milliseconds; NULL preserves unscheduled session behavior.';
