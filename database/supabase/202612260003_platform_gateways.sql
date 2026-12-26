create table if not exists public.platform_gateway_configs (
  id text primary key check (id = 'default'),
  payment_provider text not null default 'clickpesa',
  payment_merchant_id text not null default '',
  payment_api_key_encrypted text not null default '',
  payment_client_id text not null default '',
  payment_checkout_url text not null default '',
  payment_webhook_url text not null default '',
  payment_webhook_secret_encrypted text not null default '',
  sms_provider text not null default 'meseji',
  sms_api_key_encrypted text not null default '',
  sms_sender_id text not null default '',
  sms_api_base_url text not null default 'https://meseji.co.tz/api/v1',
  updated_at timestamptz not null default now()
);

alter table public.platform_gateway_configs enable row level security;

comment on table public.platform_gateway_configs is
  'Platform-owner gateway settings. Secrets are encrypted by the application and accessible only through the server service role.';
