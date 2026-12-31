PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS schools (
  id TEXT PRIMARY KEY,
  profile_json TEXT NOT NULL CHECK (json_valid(profile_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS school_records (
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  collection TEXT NOT NULL CHECK (collection IN (
    'students', 'staff', 'feeStructure', 'invoices', 'transactions',
    'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar',
    'libraryBooks', 'libraryLoans', 'users', 'notifications', 'auditLogs'
  )),
  record_id TEXT NOT NULL,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (school_id, collection, record_id)
);

CREATE INDEX IF NOT EXISTS idx_school_records_collection
  ON school_records(school_id, collection);

CREATE TABLE IF NOT EXISTS payment_configs (
  school_id TEXT PRIMARY KEY,
  merchant_id TEXT NOT NULL,
  encrypted_api_key TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS platform_gateway_configs (
  id TEXT PRIMARY KEY CHECK (id = 'default'),
  payment_provider TEXT NOT NULL DEFAULT 'clickpesa',
  payment_environment TEXT NOT NULL DEFAULT 'live',
  payment_connection_status TEXT NOT NULL DEFAULT 'not_tested',
  payment_last_tested_at TEXT NOT NULL DEFAULT '',
  payment_merchant_id TEXT NOT NULL DEFAULT '',
  payment_api_key_encrypted TEXT NOT NULL DEFAULT '',
  payment_client_id TEXT NOT NULL DEFAULT '',
  payment_checkout_url TEXT NOT NULL DEFAULT '',
  payment_webhook_url TEXT NOT NULL DEFAULT '',
  payment_webhook_secret_encrypted TEXT NOT NULL DEFAULT '',
  sms_provider TEXT NOT NULL DEFAULT 'meseji',
  sms_api_key_encrypted TEXT NOT NULL DEFAULT '',
  sms_sender_id TEXT NOT NULL DEFAULT '',
  sms_api_base_url TEXT NOT NULL DEFAULT 'https://meseji.co.tz/api/v1',
  whatsapp_config_encrypted TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS platform_package_plans (
  plan_key TEXT PRIMARY KEY CHECK (plan_key IN ('Starter', 'Growth', 'Enterprise')),
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 40),
  monthly_price INTEGER NOT NULL CHECK (monthly_price > 0 AND monthly_price <= 1000000000),
  sort_order INTEGER NOT NULL UNIQUE CHECK (sort_order BETWEEN 1 AND 3),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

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

CREATE TABLE IF NOT EXISTS subscription_payments (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'clickpesa',
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  created_at TEXT NOT NULL,
  paid_at TEXT,
  provider_reference TEXT
);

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

CREATE INDEX IF NOT EXISTS idx_subscription_payments_school
  ON subscription_payments(school_id, created_at DESC);