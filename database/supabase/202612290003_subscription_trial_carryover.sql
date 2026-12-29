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
  school_created_at timestamptz;
  current_time_utc timestamptz := now();
  existing_subscription_end timestamptz;
  trial_end timestamptz;
  trial_remaining interval := interval '0';
  trial_days_carried_over integer := 0;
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

  select coalesce(profile, '{}'::jsonb), created_at
  into school_profile, school_created_at
  from public.schools
  where id = payment_row.school_id
  for update;

  if not found then
    raise exception 'Payment school does not exist';
  end if;

  existing_subscription_end := coalesce(
    nullif(school_profile->>'subscriptionEndsAt', '')::timestamptz,
    current_time_utc
  );
  trial_end := coalesce(
    nullif(school_profile->>'trialEndsAt', '')::timestamptz,
    school_created_at + interval '30 days'
  );

  if not (school_profile ? 'subscriptionActivatedAt')
    and existing_subscription_end <= current_time_utc
    and trial_end > current_time_utc then
    trial_remaining := trial_end - current_time_utc;
    trial_days_carried_over := ceil(extract(epoch from trial_remaining) / 86400)::integer;
  end if;

  subscription_start := greatest(current_time_utc, existing_subscription_end);
  subscription_end := subscription_start + trial_remaining + case payment_row.billing_cycle
    when 'yearly' then interval '1 year'
    else interval '1 month'
  end;

  update public.schools
  set profile = school_profile || jsonb_build_object(
    'packageName', payment_row.package_name,
    'billingCycle', payment_row.billing_cycle,
    'status', 'Active',
    'subscriptionStatus', 'Active',
    'subscriptionActivatedAt', current_time_utc,
    'subscriptionEndsAt', subscription_end,
    'trialEndsAt', trial_end,
    'trialStatus', 'converted',
    'trialEndedAt', current_time_utc,
    'trialDaysCarriedOver', trial_days_carried_over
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

with first_paid_payment as (
  select school_id, min(coalesce(paid_at, created_at)) as first_paid_at
  from public.subscription_payments
  where status = 'paid'
  group by school_id
),
eligible_subscriptions as (
  select
    school.id,
    first_paid_payment.first_paid_at,
    coalesce(
      nullif(school.profile->>'trialEndsAt', '')::timestamptz,
      school.created_at + interval '30 days'
    ) as trial_end,
    nullif(school.profile->>'subscriptionEndsAt', '')::timestamptz as subscription_end
  from public.schools as school
  join first_paid_payment on first_paid_payment.school_id = school.id
  where school.profile ? 'subscriptionActivatedAt'
    and not (school.profile ? 'trialDaysCarriedOver')
)
update public.schools as school
set profile = school.profile || jsonb_build_object(
  'subscriptionEndsAt', eligible_subscriptions.subscription_end
    + (eligible_subscriptions.trial_end - eligible_subscriptions.first_paid_at),
  'trialEndsAt', eligible_subscriptions.trial_end,
  'trialStatus', 'converted',
  'trialEndedAt', eligible_subscriptions.first_paid_at,
  'trialDaysCarriedOver', ceil(
    extract(epoch from (eligible_subscriptions.trial_end - eligible_subscriptions.first_paid_at)) / 86400
  )::integer
),
updated_at = now()
from eligible_subscriptions
where school.id = eligible_subscriptions.id
  and eligible_subscriptions.subscription_end is not null
  and eligible_subscriptions.trial_end > eligible_subscriptions.first_paid_at;
