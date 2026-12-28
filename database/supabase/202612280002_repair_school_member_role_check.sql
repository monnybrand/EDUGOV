-- Restore the supported membership roles if an earlier deployment left a stale check.
alter table public.school_members
  drop constraint if exists school_members_role_check;

alter table public.school_members
  add constraint school_members_role_check
  check (role in (
    'owner', 'admin', 'academic_master', 'teacher', 'bursar',
    'receptionist', 'librarian', 'student', 'parent'
  ));
