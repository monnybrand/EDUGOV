alter table public.school_members
  drop constraint if exists school_members_role_check;

alter table public.school_members
  add constraint school_members_role_check
  check (role in (
    'owner', 'admin', 'teacher', 'bursar', 'receptionist', 'librarian'
  ));

alter table public.school_records
  drop constraint if exists school_records_collection_check;

alter table public.school_records
  add constraint school_records_collection_check
  check (collection in (
    'students', 'staff', 'feeStructure', 'invoices', 'transactions',
    'attendanceRecords', 'examRecords', 'libraryBooks', 'libraryLoans',
    'users', 'notifications', 'auditLogs'
  ));

drop policy if exists "members can read school records" on public.school_records;

create policy "members can read authorized school records"
  on public.school_records for select to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (member.role = 'librarian' and collection in ('students', 'libraryBooks', 'libraryLoans'))
        or (
          member.role not in ('owner', 'admin', 'librarian')
          and collection not in ('libraryBooks', 'libraryLoans')
        )
      )
  ));

drop policy if exists "members can write school records" on public.school_records;

create policy "members can write school records"
  on public.school_records for all to authenticated
  using (exists (
    select 1 from public.school_members member
    where member.school_id = school_records.school_id
      and member.auth_user_id = auth.uid()
      and (
        member.role in ('owner', 'admin')
        or (collection = 'students' and member.role = 'receptionist')
        or (collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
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
        or (collection in ('attendanceRecords', 'examRecords') and member.role = 'teacher')
        or (collection in ('feeStructure', 'invoices', 'transactions') and member.role = 'bursar')
        or (collection in ('libraryBooks', 'libraryLoans') and member.role = 'librarian')
      )
  ));
