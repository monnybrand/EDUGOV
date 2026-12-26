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
