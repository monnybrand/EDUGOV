alter table public.school_records
  drop constraint if exists school_records_collection_check;

alter table public.school_records
  add constraint school_records_collection_check
  check (collection in (
    'students', 'staff', 'feeStructure', 'invoices', 'transactions',
    'attendanceRecords', 'examRecords', 'libraryBooks', 'libraryLoans',
    'users', 'notifications', 'auditLogs', 'classTimetables', 'schoolCalendar'
  ));

drop policy if exists "members can read school planning records" on public.school_records;
create policy "members can read school planning records"
  on public.school_records for select to authenticated
  using (
    collection in ('classTimetables', 'schoolCalendar')
    and exists (
      select 1 from public.school_members member
      where member.school_id = school_records.school_id
        and member.auth_user_id = auth.uid()
    )
  );

drop policy if exists "academic staff can manage school planning records" on public.school_records;
create policy "academic staff can manage school planning records"
  on public.school_records for all to authenticated
  using (
    collection in ('classTimetables', 'schoolCalendar')
    and exists (
      select 1 from public.school_members member
      where member.school_id = school_records.school_id
        and member.auth_user_id = auth.uid()
        and member.role in ('owner', 'admin', 'academic_master')
    )
  )
  with check (
    collection in ('classTimetables', 'schoolCalendar')
    and exists (
      select 1 from public.school_members member
      where member.school_id = school_records.school_id
        and member.auth_user_id = auth.uid()
        and member.role in ('owner', 'admin', 'academic_master')
    )
  );
