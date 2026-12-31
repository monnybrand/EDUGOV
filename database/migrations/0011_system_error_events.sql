CREATE TABLE IF NOT EXISTS system_error_events (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL CHECK (source IN ('server', 'browser')),
  request_id TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT '',
  endpoint TEXT NOT NULL DEFAULT '',
  status_code INTEGER,
  summary TEXT NOT NULL CHECK (length(summary) <= 500),
  screen TEXT NOT NULL DEFAULT '',
  actor_user_id TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_system_error_events_created
  ON system_error_events(created_at DESC);
