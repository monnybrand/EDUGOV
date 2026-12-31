create table if not exists public.system_error_events (
  id text primary key,
  source text not null check (source in ('server', 'browser')),
  request_id text not null,
  method text not null default '',
  endpoint text not null default '',
  status_code integer,
  summary text not null check (length(summary) <= 500),
  screen text not null default '',
  actor_user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists system_error_events_created_idx
  on public.system_error_events(created_at desc);

alter table public.system_error_events enable row level security;
revoke all on public.system_error_events from anon, authenticated;
grant all on public.system_error_events to service_role;

comment on table public.system_error_events is
  'Sanitized application failure summaries visible to the System Owner through the server only.';
