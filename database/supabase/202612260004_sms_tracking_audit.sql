create table if not exists public.school_sms_usage (
  school_id text not null references public.schools(id) on delete cascade,
  usage_month text not null check (usage_month ~ '^[0-9]{4}-[0-9]{2}$'),
  sent_count integer not null default 0 check (sent_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (school_id, usage_month)
);

create table if not exists public.school_sms_messages (
  id text primary key,
  school_id text not null references public.schools(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  provider_batch_id text,
  recipient_count integer not null check (recipient_count > 0),
  status text not null check (status in ('queued', 'sent', 'delivered', 'partial', 'failed', 'unknown')),
  encrypted_payload text not null,
  error_message text,
  retry_of text references public.school_sms_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists school_sms_messages_history_idx
  on public.school_sms_messages(school_id, created_at desc);

create table if not exists public.platform_audit_events (
  id text primary key,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text not null,
  action text not null,
  details text not null,
  created_at timestamptz not null default now()
);

create index if not exists platform_audit_events_created_idx
  on public.platform_audit_events(created_at desc);

alter table public.school_sms_usage enable row level security;
alter table public.school_sms_messages enable row level security;
alter table public.platform_audit_events enable row level security;

drop policy if exists "school administrators can read SMS usage" on public.school_sms_usage;
create policy "school administrators can read SMS usage"
  on public.school_sms_usage for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_sms_usage.school_id
      and member.auth_user_id = auth.uid()
      and member.role in ('owner', 'admin', 'bursar', 'receptionist')
  ));

drop policy if exists "school administrators can read SMS history" on public.school_sms_messages;
create policy "school administrators can read SMS history"
  on public.school_sms_messages for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_sms_messages.school_id
      and member.auth_user_id = auth.uid()
      and member.role in ('owner', 'admin', 'bursar', 'receptionist')
  ));

create or replace function public.reserve_school_sms_quota(
  p_school_id text,
  p_usage_month text,
  p_recipients integer,
  p_quota integer
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  current_count integer;
begin
  if p_recipients <= 0 or p_usage_month !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'Invalid SMS quota reservation.';
  end if;

  insert into public.school_sms_usage (school_id, usage_month, sent_count, updated_at)
  select p_school_id, p_usage_month, p_recipients, now()
  where p_quota is null or p_recipients <= p_quota
  on conflict (school_id, usage_month) do update
      set sent_count = school_sms_usage.sent_count + excluded.sent_count,
        updated_at = now()
    where p_quota is null
        or school_sms_usage.sent_count + excluded.sent_count <= p_quota
  returning sent_count into current_count;

  return coalesce(current_count, -1);
end;
$$;

create or replace function public.release_school_sms_quota(
  p_school_id text,
  p_usage_month text,
  p_recipients integer
)
returns void
language sql
security definer
set search_path = public
as $$
  update public.school_sms_usage
    set sent_count = greatest(0, sent_count - p_recipients),
        updated_at = now()
    where school_id = p_school_id and usage_month = p_usage_month;
$$;

revoke all on function public.reserve_school_sms_quota(text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.release_school_sms_quota(text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_school_sms_quota(text, text, integer, integer) to service_role;
grant execute on function public.release_school_sms_quota(text, text, integer) to service_role;

comment on table public.school_sms_messages is
  'School-scoped SMS delivery history. Message content and recipient numbers are encrypted by the application for retry support.';
comment on table public.platform_audit_events is
  'Append-only application audit events for platform-owner configuration and payment actions.';
