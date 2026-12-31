CREATE TABLE IF NOT EXISTS platform_support_contact (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  organization_name TEXT NOT NULL DEFAULT 'TSMS Customer Support',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  whatsapp TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  office_hours TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO platform_support_contact (id) VALUES ('default');
