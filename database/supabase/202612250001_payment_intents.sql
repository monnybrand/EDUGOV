create table if not exists public.fee_payment_intents (
  id text primary key,
  school_id text not null references public.schools(id) on delete cascade,
  invoice_id text not null,
  student_id text not null,
  amount bigint not null check (amount > 0),
  currency text not null default 'TZS',
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'cancelled')),
  provider text not null,
  provider_reference text,
  checkout_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.payment_configs
  add column if not exists provider text not null default 'clickpesa';
alter table public.payment_configs
  add column if not exists active boolean not null default true;

create index if not exists fee_payment_intents_school_idx
  on public.fee_payment_intents(school_id, created_at desc);
create index if not exists fee_payment_intents_invoice_idx
  on public.fee_payment_intents(invoice_id);

alter table public.fee_payment_intents enable row level security;

create policy "school members can read fee payment intents"
  on public.fee_payment_intents for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = fee_payment_intents.school_id
      and member.auth_user_id = auth.uid()
  ));
