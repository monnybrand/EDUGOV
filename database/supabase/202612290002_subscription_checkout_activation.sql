alter table public.subscription_payments
  add column if not exists provider text not null default 'clickpesa'
    check (provider in ('clickpesa', 'pesapal', 'malipo', 'azampay', 'selcom'));

create or replace function public.activate_subscription_payment(
  p_payment_id text,
  p_provider_reference text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  payment_row public.subscription_payments%rowtype;
  school_profile jsonb;
  current_time_utc timestamptz := now();
  subscription_start timestamptz;
  subscription_end timestamptz;
begin
  select * into payment_row
  from public.subscription_payments
  where id = p_payment_id
  for update;

  if not found then
    return false;
  end if;

  if payment_row.status = 'paid' then
    return false;
  end if;

  if payment_row.status <> 'pending'
    or payment_row.package_name not in ('Starter', 'Growth', 'Enterprise')
    or payment_row.billing_cycle not in ('monthly', 'yearly') then
    return false;
  end if;

  select coalesce(profile, '{}'::jsonb) into school_profile
  from public.schools
  where id = payment_row.school_id
  for update;

  if not found then
    raise exception 'Payment school does not exist';
  end if;

  subscription_start := greatest(
    current_time_utc,
    coalesce(nullif(school_profile->>'subscriptionEndsAt', '')::timestamptz, current_time_utc)
  );
  subscription_end := case payment_row.billing_cycle
    when 'yearly' then subscription_start + interval '1 year'
    else subscription_start + interval '1 month'
  end;

  update public.schools
  set profile = school_profile || jsonb_build_object(
    'packageName', payment_row.package_name,
    'billingCycle', payment_row.billing_cycle,
    'status', 'Active',
    'subscriptionStatus', 'Active',
    'subscriptionActivatedAt', current_time_utc,
    'subscriptionEndsAt', subscription_end
  ),
  updated_at = current_time_utc
  where id = payment_row.school_id;

  update public.subscription_payments
  set status = 'paid',
      paid_at = current_time_utc,
      provider_reference = coalesce(p_provider_reference, provider_reference)
  where id = p_payment_id;

  return true;
end;
$$;

revoke all on function public.activate_subscription_payment(text, text) from public, anon, authenticated;
grant execute on function public.activate_subscription_payment(text, text) to service_role;
