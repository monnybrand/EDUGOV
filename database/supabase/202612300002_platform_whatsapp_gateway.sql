alter table public.platform_gateway_configs
  add column if not exists whatsapp_config_encrypted text not null default '';
