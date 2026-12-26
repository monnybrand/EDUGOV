CREATE TABLE IF NOT EXISTS school_sms_usage (
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  usage_month TEXT NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0 CHECK (sent_count >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (school_id, usage_month)
);

CREATE TABLE IF NOT EXISTS school_sms_messages (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  created_by TEXT,
  provider_batch_id TEXT,
  recipient_count INTEGER NOT NULL CHECK (recipient_count > 0),
  status TEXT NOT NULL CHECK (status IN ('queued', 'sent', 'delivered', 'partial', 'failed', 'unknown')),
  encrypted_payload TEXT NOT NULL,
  error_message TEXT,
  retry_of TEXT REFERENCES school_sms_messages(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_school_sms_messages_history
  ON school_sms_messages(school_id, created_at DESC);

CREATE TABLE IF NOT EXISTS platform_audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_email TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_platform_audit_events_created
  ON platform_audit_events(created_at DESC);
