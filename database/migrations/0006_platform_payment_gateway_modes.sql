ALTER TABLE platform_gateway_configs
  ADD COLUMN payment_environment TEXT NOT NULL DEFAULT 'live';

ALTER TABLE platform_gateway_configs
  ADD COLUMN payment_connection_status TEXT NOT NULL DEFAULT 'not_tested';

ALTER TABLE platform_gateway_configs
  ADD COLUMN payment_last_tested_at TEXT NOT NULL DEFAULT '';
