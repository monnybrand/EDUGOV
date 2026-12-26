-- Shared student/guardian portal accounts.
-- The account belongs to one Supabase Auth user and maps to exactly one student.
-- Temporary passwords remain in Supabase Auth; this table never stores passwords.

alter table public.school_members
  drop constraint if exists school_members_role_check;

alter table public.school_members
  add constraint school_members_role_check
  check (role in (
    'owner', 'admin', 'teacher', 'bursar', 'receptionist', 'librarian',
    'student', 'parent'
  ));

create table if not exists public.student_portal_accounts (
  school_id text not null references public.schools(id) on delete cascade,
  student_id text not null,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  portal_username text not null,
  internal_email text not null,
  status text not null default 'active' check (status in ('active', 'disabled')),
  must_change_password boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (school_id, student_id),
  unique (auth_user_id),
  unique (portal_username)
);

alter table public.student_portal_accounts enable row level security;

create policy "portal account holders read own mapping"
  on public.student_portal_accounts for select to authenticated
  using (
    auth_user_id = auth.uid()
    or public.is_school_admin(school_id)
  );

create policy "administrative staff read portal mappings"
  on public.student_portal_accounts for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = student_portal_accounts.school_id
      and member.auth_user_id = auth.uid()
      and member.role in ('owner', 'admin', 'receptionist')
  ));

-- Replace broad school-record reads with a student/parent ownership boundary.
drop policy if exists "members can read school records" on public.school_records;

create policy "authorized members read school records"
  on public.school_records for select to authenticated
  using (
    exists (
      select 1 from public.school_members member
      where member.school_id = school_records.school_id
        and member.auth_user_id = auth.uid()
        and member.role in (
          'owner', 'admin', 'teacher', 'bursar', 'receptionist', 'librarian'
        )
    )
    or (
      school_records.collection in (
        'students', 'attendanceRecords', 'examRecords', 'invoices',
        'transactions', 'feeStructure'
      )
      and exists (
        select 1 from public.school_members member
        join public.student_portal_accounts portal
          on portal.school_id = member.school_id
         and portal.auth_user_id = member.auth_user_id
        where member.school_id = school_records.school_id
          and member.auth_user_id = auth.uid()
          and member.role in ('student', 'parent')
          and portal.status = 'active'
          and (
            (school_records.collection = 'students'
              and school_records.record_id = portal.student_id)
            or (school_records.collection in ('attendanceRecords', 'examRecords', 'invoices', 'transactions')
              and school_records.payload->>'studentId' = portal.student_id)
            or school_records.collection = 'feeStructure'
          )
      )
    )
  );

-- Student/guardian accounts cannot mutate records; school staff retain existing
-- collection-specific write policy.
drop policy if exists "members can write school records" on public.school_records;
create policy "staff can write school records"
  on public.school_records for all to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (school_records.collection = 'students' and member.role = 'receptionist')
        or (school_records.collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
        or (school_records.collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
      )
  ))
  with check (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (school_records.collection = 'students' and member.role = 'receptionist')
        or (school_records.collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
        or (school_records.collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
      )
  ));

comment on table public.student_portal_accounts is
  'School-scoped shared student/guardian Supabase account mapping. Passwords are never stored here.';
