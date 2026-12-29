alter table public.platform_gateway_configs
  add column if not exists payment_environment text not null default 'live',
  add column if not exists payment_connection_status text not null default 'not_tested',
  add column if not exists payment_last_tested_at text not null default '';
