create extension if not exists pgcrypto;

create table if not exists public.schools (
  id text primary key,
  profile jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.school_members (
  school_id text not null references public.schools(id) on delete cascade,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  primary key (school_id, auth_user_id)
);

create table if not exists public.school_records (
  school_id text not null references public.schools(id) on delete cascade,
  collection text not null check (collection in (
    'students', 'staff', 'feeStructure', 'invoices', 'transactions',
    'attendanceRecords', 'examRecords', 'users', 'notifications', 'auditLogs'
  )),
  record_id text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (school_id, collection, record_id)
);

create index if not exists school_records_payload_gin_idx
  on public.school_records using gin (payload);

create table if not exists public.payment_configs (
  school_id text primary key references public.schools(id) on delete cascade,
  merchant_id text not null,
  encrypted_api_key text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.subscription_payments (
  id text primary key,
  school_id text not null references public.schools(id) on delete cascade,
  package_name text not null,
  billing_cycle text not null check (billing_cycle in ('monthly', 'yearly')),
  amount bigint not null check (amount > 0),
  currency text not null default 'TZS',
  status text not null check (status in ('pending', 'paid', 'failed')),
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  provider_reference text
);

create index if not exists subscription_payments_school_idx
  on public.subscription_payments(school_id, created_at desc);

alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.school_records enable row level security;
alter table public.subscription_payments enable row level security;
alter table public.payment_configs enable row level security;

create policy "members can read their school"
  on public.schools for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = schools.id and member.auth_user_id = auth.uid()
  ));

create policy "members can read their membership"
  on public.school_members for select to authenticated
  using (auth_user_id = auth.uid());

create policy "members can read school records"
  on public.school_records for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id and member.auth_user_id = auth.uid()
  ));

create policy "members can write school records"
  on public.school_records for all to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (collection = 'students' and member.role = 'receptionist')
        or (collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
        or (collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
      )
  ))
  with check (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (collection = 'students' and member.role = 'receptionist')
        or (collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
        or (collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
      )
  ));

create policy "members can read subscription payments"
  on public.subscription_payments for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = subscription_payments.school_id and member.auth_user_id = auth.uid()
  ));

comment on table public.school_records is
  'JSONB record collections used during local-first development; normalize high-volume collections as the Supabase migration evolves.';
comment on table public.payment_configs is
  'Service-role only. Never expose provider secrets to browser clients.';