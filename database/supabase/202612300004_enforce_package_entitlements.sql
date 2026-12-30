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
      SELECT CASE lower(btrim(COALESCE(school.profile ->> 'packageName', 'Starter')))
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
    NEW.profile := COALESCE(NEW.profile, '{}'::jsonb)
      || jsonb_build_object('packageName', 'Starter');
  ELSIF OLD.profile -> 'packageName' IS DISTINCT FROM NEW.profile -> 'packageName' THEN
    RAISE EXCEPTION 'Only the platform owner can change a school package.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER protect_school_package_assignment
  BEFORE INSERT OR UPDATE OF profile ON public.schools
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_school_package_assignment();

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

CREATE TRIGGER enforce_school_package_seat_limits
  BEFORE INSERT OR UPDATE OF school_id, role ON public.school_members
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_school_package_seat_limits();

CREATE POLICY "school package limits school record access"
  ON public.school_records AS RESTRICTIVE
  FOR ALL TO authenticated
  USING (
    CASE collection
      WHEN 'attendanceRecords' THEN public.school_has_package_entitlement(school_id, 'attendance')
      WHEN 'examRecords' THEN public.school_has_package_entitlement(school_id, 'examMarks')
      WHEN 'classTimetables' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      WHEN 'schoolCalendar' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      ELSE true
    END
  )
  WITH CHECK (
    CASE collection
      WHEN 'attendanceRecords' THEN public.school_has_package_entitlement(school_id, 'attendance')
      WHEN 'examRecords' THEN public.school_has_package_entitlement(school_id, 'examMarks')
      WHEN 'classTimetables' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      WHEN 'schoolCalendar' THEN public.school_has_package_entitlement(school_id, 'schoolPlanning')
      ELSE true
    END
  );
