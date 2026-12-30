CREATE OR REPLACE FUNCTION public.try_profile_timestamp(value text)
RETURNS timestamptz
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
  IF value IS NULL OR btrim(value) = '' THEN
    RETURN NULL;
  END IF;
  RETURN value::timestamptz;
EXCEPTION
  WHEN SQLSTATE '22007' OR SQLSTATE '22008' OR SQLSTATE '22P02' THEN
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.try_profile_timestamp(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.school_has_active_subscription(target_school_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT CASE
      WHEN lower(btrim(COALESCE(school.profile ->> 'status', 'Active'))) NOT IN ('active', 'trial')
        OR lower(btrim(COALESCE(school.profile ->> 'subscriptionStatus', school.profile ->> 'status', 'Active'))) NOT IN ('active', 'trial')
        THEN false
      WHEN NULLIF(btrim(school.profile ->> 'subscriptionActivatedAt'), '') IS NOT NULL
        THEN COALESCE(
          public.try_profile_timestamp(school.profile ->> 'subscriptionEndsAt') > statement_timestamp(),
          false
        )
      ELSE COALESCE(
        public.try_profile_timestamp(school.profile ->> 'trialEndsAt'),
        school.created_at + interval '720 hours'
      ) > statement_timestamp()
    END
    FROM public.schools AS school
    WHERE school.id = target_school_id
  ), false);
$$;

REVOKE ALL ON FUNCTION public.school_has_active_subscription(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.school_has_active_subscription(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.school_has_package_entitlement(
  target_school_id text,
  target_entitlement text
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT public.school_has_active_subscription(school.id)
        AND CASE lower(btrim(COALESCE(school.profile ->> 'packageName', 'Starter')))
          WHEN 'starter' THEN target_entitlement IN (
            'studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting'
          )
          WHEN 'growth' THEN target_entitlement IN (
            'studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting',
            'attendance', 'examMarks', 'sms', 'onlinePayments',
            'advancedReporting', 'schoolPlanning'
          )
          WHEN 'enterprise' THEN target_entitlement IN (
            'studentDirectory', 'feeTracking', 'manualPayments', 'basicReporting',
            'attendance', 'examMarks', 'sms', 'onlinePayments',
            'advancedReporting', 'schoolPlanning', 'whatsapp'
          )
          ELSE false
        END
      FROM public.schools AS school
      WHERE school.id = target_school_id
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.school_has_package_entitlement(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.school_has_package_entitlement(text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.protect_school_package_assignment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  trusted_actor boolean := COALESCE(auth.role() = 'service_role', false)
    OR COALESCE(auth.jwt() -> 'app_metadata' ->> 'role' = 'system_owner', false);
BEGIN
  IF trusted_actor THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.profile := (
      COALESCE(NEW.profile, '{}'::jsonb)
        - ARRAY[
          'packageName', 'subscriptionStatus', 'subscriptionActivatedAt',
          'subscriptionEndsAt', 'trialEndsAt', 'trialStatus',
          'trialDaysCarriedOver', 'billingCycle', 'monthlyFee', 'billedAmount'
        ]::text[]
    ) || jsonb_build_object('packageName', 'Starter', 'status', 'Active');
  ELSIF EXISTS (
    SELECT 1
    FROM unnest(ARRAY[
      'packageName', 'status', 'subscriptionStatus', 'subscriptionActivatedAt',
      'subscriptionEndsAt', 'trialEndsAt', 'trialStatus',
      'trialDaysCarriedOver', 'billingCycle', 'monthlyFee', 'billedAmount'
    ]) AS protected_field(field_name)
    WHERE OLD.profile -> protected_field.field_name IS DISTINCT FROM NEW.profile -> protected_field.field_name
      AND NOT (
        protected_field.field_name = 'packageName'
        AND OLD.profile ->> 'packageName' IS NULL
        AND NEW.profile ->> 'packageName' = 'Starter'
      )
      AND NOT (
        protected_field.field_name = 'status'
        AND OLD.profile ->> 'status' IS NULL
        AND NEW.profile ->> 'status' = 'Active'
      )
  ) THEN
    RAISE EXCEPTION 'Only the platform owner or verified subscription activation can change subscription fields.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_school_package_seat_limits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  school_package text;
  seat_limit integer;
  existing_seats integer;
  adding_admin_seat boolean;
  adding_staff_seat boolean;
BEGIN
  adding_admin_seat := NEW.role IN ('owner', 'admin')
    AND (
      TG_OP = 'INSERT'
      OR OLD.school_id IS DISTINCT FROM NEW.school_id
      OR OLD.role NOT IN ('owner', 'admin')
    );
  adding_staff_seat := NEW.role IN ('academic_master', 'teacher', 'bursar', 'receptionist', 'librarian')
    AND (
      TG_OP = 'INSERT'
      OR OLD.school_id IS DISTINCT FROM NEW.school_id
      OR OLD.role NOT IN ('academic_master', 'teacher', 'bursar', 'receptionist', 'librarian')
    );

  IF NOT adding_admin_seat AND NOT adding_staff_seat THEN
    RETURN NEW;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.school_id, 0));

  SELECT lower(btrim(COALESCE(school.profile ->> 'packageName', 'starter')))
  INTO school_package
  FROM public.schools AS school
  WHERE school.id = NEW.school_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'The school package could not be verified.'
      USING ERRCODE = '23503';
  END IF;
  IF NOT public.school_has_active_subscription(NEW.school_id) THEN
    RAISE EXCEPTION 'The school subscription is inactive.'
      USING ERRCODE = '42501';
  END IF;

  IF adding_admin_seat THEN
    seat_limit := CASE school_package
      WHEN 'enterprise' THEN NULL
      WHEN 'growth' THEN 3
      ELSE 1
    END;
    SELECT count(*)::integer
    INTO existing_seats
    FROM public.school_members AS member
    WHERE member.school_id = NEW.school_id
      AND member.role IN ('owner', 'admin')
      AND (TG_OP = 'INSERT' OR member.auth_user_id <> NEW.auth_user_id);
    IF seat_limit IS NOT NULL AND existing_seats >= seat_limit THEN
      RAISE EXCEPTION 'The % package allows at most % owner/admin seats.', initcap(school_package), seat_limit
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF adding_staff_seat THEN
    seat_limit := CASE school_package
      WHEN 'enterprise' THEN NULL
      WHEN 'growth' THEN 200
      ELSE 50
    END;
    SELECT count(*)::integer
    INTO existing_seats
    FROM public.school_members AS member
    WHERE member.school_id = NEW.school_id
      AND member.role IN ('academic_master', 'teacher', 'bursar', 'receptionist', 'librarian')
      AND (TG_OP = 'INSERT' OR member.auth_user_id <> NEW.auth_user_id);
    IF seat_limit IS NOT NULL AND existing_seats >= seat_limit THEN
      RAISE EXCEPTION 'The % package allows at most % staff seats.', initcap(school_package), seat_limit
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP POLICY IF EXISTS "school package limits school record access" ON public.school_records;

CREATE POLICY "school package limits school record access"
  ON public.school_records AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    public.school_has_active_subscription(school_id)
    AND CASE collection
      WHEN 'attendanceRecords' THEN public.school_has_package_entitlement(school_id, 'attendance')
      WHEN 'examRecords' THEN public.school_has_package_entitlement(school_id, 'examMarks')
      WHEN 'classTimetables' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      WHEN 'schoolCalendar' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      ELSE true
    END
  )
  WITH CHECK (
    public.school_has_active_subscription(school_id)
    AND CASE collection
      WHEN 'attendanceRecords' THEN public.school_has_package_entitlement(school_id, 'attendance')
      WHEN 'examRecords' THEN public.school_has_package_entitlement(school_id, 'examMarks')
      WHEN 'classTimetables' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      WHEN 'schoolCalendar' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      ELSE true
    END
  );
