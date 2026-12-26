CREATE TABLE IF NOT EXISTS student_portal_accounts (
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL,
  auth_user_id TEXT NOT NULL,
  portal_username TEXT NOT NULL UNIQUE,
  internal_email TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  must_change_password INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (school_id, student_id),
  UNIQUE (auth_user_id)
);
