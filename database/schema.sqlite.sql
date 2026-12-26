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
    'attendanceRecords', 'examRecords', 'libraryBooks', 'libraryLoans', 'users', 'notifications', 'auditLogs'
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
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS subscription_payments (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  package_name TEXT NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'TZS',
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'failed')),
  created_at TEXT NOT NULL,
  paid_at TEXT,
  provider_reference TEXT
);

CREATE INDEX IF NOT EXISTS idx_subscription_payments_school
  ON subscription_payments(school_id, created_at DESC);