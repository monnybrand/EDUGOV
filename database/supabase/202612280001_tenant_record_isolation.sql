-- Replace the broad read policy with explicit staff access and portal ownership.
drop policy if exists "members can read authorized school records" on public.school_records;
drop policy if exists "members can read school records" on public.school_records;
drop policy if exists "authorized members read school records" on public.school_records;

create policy "members can read authorized school records"
  on public.school_records for select to authenticated
  using (
    exists (
      select 1 from public.school_members member
      where member.school_id = school_records.school_id
        and member.auth_user_id = auth.uid()
        and (
          member.role in ('owner', 'admin')
          or (member.role = 'academic_master' and school_records.collection in ('students', 'examRecords'))
          or (member.role = 'librarian' and school_records.collection in ('students', 'libraryBooks', 'libraryLoans'))
          or (
            member.role in ('teacher', 'bursar', 'receptionist')
            and school_records.collection in (
              'students', 'staff', 'feeStructure', 'invoices', 'transactions',
              'attendanceRecords', 'examRecords'
            )
          )
        )
    )
    or (
      school_records.collection in (
        'students', 'attendanceRecords', 'examRecords', 'invoices',
        'transactions', 'feeStructure'
      )
      and exists (
        select 1
        from public.school_members member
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
            or (school_records.collection in (
              'attendanceRecords', 'examRecords', 'invoices', 'transactions'
            ) and school_records.payload ->> 'studentId' = portal.student_id)
            or school_records.collection = 'feeStructure'
          )
      )
    )
  );
