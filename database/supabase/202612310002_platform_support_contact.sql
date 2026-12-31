create table if not exists public.platform_support_contact (
  id text primary key check (id = 'default'),
  organization_name text not null default 'TSMS Customer Support',
  email text not null default '',
  phone text not null default '',
  whatsapp text not null default '',
  website text not null default '',
  office_hours text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.platform_support_contact (id) values ('default')
on conflict (id) do nothing;

alter table public.platform_support_contact enable row level security;
revoke all on public.platform_support_contact from anon, authenticated;
grant all on public.platform_support_contact to service_role;

comment on table public.platform_support_contact is
  'Public support contact details configured by the System Owner and served through the application server.';
