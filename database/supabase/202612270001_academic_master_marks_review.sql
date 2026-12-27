alter table public.school_members
  drop constraint if exists school_members_role_check;

alter table public.school_members
  add constraint school_members_role_check
  check (role in (
    'owner', 'admin', 'academic_master', 'teacher', 'bursar',
    'receptionist', 'librarian', 'student', 'parent'
  ));

create or replace function public.provision_school_member(
  p_school_id text,
  p_auth_user_id uuid,
  p_role text
)
returns public.school_members
language plpgsql
security definer
set search_path = public
as $$
declare
  member public.school_members;
begin
  if not public.is_school_admin(p_school_id) then
    raise exception 'Only a school owner or admin can provision staff';
  end if;
  if p_role not in ('admin', 'academic_master', 'teacher', 'bursar', 'receptionist', 'librarian') then
    raise exception 'Invalid staff role';
  end if;

  insert into public.school_members (school_id, auth_user_id, role)
  values (p_school_id, p_auth_user_id, p_role)
  on conflict (school_id, auth_user_id) do update set role = excluded.role
  returning * into member;
  return member;
end;
$$;

drop policy if exists "members can read authorized school records" on public.school_records;
drop policy if exists "members can read school records" on public.school_records;
drop policy if exists "authorized members read school records" on public.school_records;

create policy "members can read authorized school records"
  on public.school_records for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (member.role = 'academic_master' and collection in ('students', 'examRecords'))
        or (member.role = 'librarian' and collection in ('students', 'libraryBooks', 'libraryLoans'))
        or (
          member.role not in ('owner', 'admin', 'academic_master', 'librarian')
          and collection not in ('libraryBooks', 'libraryLoans')
        )
      )
  ));

drop policy if exists "members can write school records" on public.school_records;
drop policy if exists "staff can write school records" on public.school_records;

create policy "members can write school records"
  on public.school_records for all to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (collection = 'students' and member.role = 'receptionist')
        or (collection = 'attendanceRecords' and member.role = 'teacher')
        or (collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
        or (collection in ('libraryBooks', 'libraryLoans') and member.role = 'librarian')
      )
  ))
  with check (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (collection = 'students' and member.role = 'receptionist')
        or (collection = 'attendanceRecords' and member.role = 'teacher')
        or (collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
        or (collection in ('libraryBooks', 'libraryLoans') and member.role = 'librarian')
      )
  ));

comment on function public.provision_school_member(text, uuid, text) is
  'Assigns a signed-up Supabase Auth user to a school. Callable only by school owner/admin.';
