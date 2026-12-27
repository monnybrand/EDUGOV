-- Keep generated school-facing identifiers unique within each school.
create unique index if not exists school_records_student_admission_number_uidx
  on public.school_records (school_id, upper(btrim(payload ->> 'admissionNumber')))
  where collection = 'students'
    and nullif(btrim(payload ->> 'admissionNumber'), '') is not null;

create unique index if not exists school_records_staff_number_uidx
  on public.school_records (school_id, upper(btrim(payload ->> 'staffNumber')))
  where collection = 'staff'
    and nullif(btrim(payload ->> 'staffNumber'), '') is not null;
 