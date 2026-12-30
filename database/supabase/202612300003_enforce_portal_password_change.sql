CREATE OR REPLACE FUNCTION public.portal_password_change_completed()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT auth_user.raw_app_meta_data ->> 'portal_password_change_required' IS DISTINCT FROM 'true'
      FROM auth.users AS auth_user
      WHERE auth_user.id = (SELECT auth.uid())
    ),
    true
  );
$$;

REVOKE ALL ON FUNCTION public.portal_password_change_completed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.portal_password_change_completed() TO authenticated;

UPDATE auth.users AS auth_user
SET raw_app_meta_data = COALESCE(auth_user.raw_app_meta_data, '{}'::jsonb)
  || jsonb_build_object('portal_password_change_required', true)
FROM public.student_portal_accounts AS portal
WHERE portal.auth_user_id = auth_user.id
  AND portal.status = 'active';

UPDATE public.student_portal_accounts
SET must_change_password = true,
    updated_at = now()
WHERE status = 'active';

DROP POLICY IF EXISTS "portal password change required to read records" ON public.school_records;
CREATE POLICY "portal password change required to read records"
  ON public.school_records AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_password_change_completed()));

DROP POLICY IF EXISTS "portal password change required to read account mapping" ON public.student_portal_accounts;
CREATE POLICY "portal password change required to read account mapping"
  ON public.student_portal_accounts AS RESTRICTIVE
  FOR SELECT TO authenticated
  USING ((SELECT public.portal_password_change_completed()));
