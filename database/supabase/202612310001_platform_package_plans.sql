create table if not exists public.platform_package_plans (
  plan_key text primary key check (plan_key in ('Starter', 'Growth', 'Enterprise')),
  display_name text not null check (length(btrim(display_name)) between 1 and 40),
  monthly_price bigint not null check (monthly_price > 0 and monthly_price <= 1000000000),
  sort_order smallint not null unique check (sort_order between 1 and 3),
  updated_at timestamptz not null default now()
);

insert into public.platform_package_plans (plan_key, display_name, monthly_price, sort_order)
values
  ('Starter', 'Starter', 50000, 1),
  ('Growth', 'Growth', 95000, 2),
  ('Enterprise', 'Enterprise', 180000, 3)
on conflict (plan_key) do nothing;

alter table public.platform_package_plans enable row level security;
revoke all on public.platform_package_plans from anon, authenticated;
grant all on public.platform_package_plans to service_role;

comment on table public.platform_package_plans is
  'Globally shared package labels and prices. Read and write through the application server only.';
