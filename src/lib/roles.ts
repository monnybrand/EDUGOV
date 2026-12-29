import type { ScreenId, UserRole } from '../types';

export type SchoolSystemRole = 'admin' | 'academic_master' | 'teacher' | 'bursar' | 'receptionist' | 'librarian';
export type ManagedSystemRole = SchoolSystemRole | 'owner';

export const SCHOOL_SYSTEM_ROLES: readonly SchoolSystemRole[] =
  ['admin', 'academic_master', 'teacher', 'bursar', 'receptionist', 'librarian'];

export const CUSTOM_ROLE_SYSTEM_ROLES = SCHOOL_SYSTEM_ROLES;

export const normalizeSchoolSystemRole = (value: unknown): SchoolSystemRole | null => {
  return typeof value === 'string' && SCHOOL_SYSTEM_ROLES.includes(value.trim().toLowerCase() as SchoolSystemRole)
    ? value.trim().toLowerCase() as SchoolSystemRole
    : null;
};

export const ROLE_PERMISSIONS: Record<UserRole, ScreenId[]> = {
  system_owner: [
    'system_owner', 'subscription', 'school_registration', 'school_setup',
    'dashboard', 'student_directory', 'student_profile', 'register_student',
    'academic_performance', 'exam_marks_entry', 'attendance_tracking',
    'finance_overview', 'fee_structure', 'invoicing', 'invoicing_payments',
    'ministry_reporting', 'payment_settings', 'staff_management', 'security_audit', 'library'
  ],
  owner: [
    'subscription', 'payment_settings', 'school_setup', 'dashboard',
    'student_directory', 'student_profile', 'register_student',
    'academic_performance', 'student_progression', 'exam_marks_entry', 'attendance_tracking', 'class_timetable', 'school_calendar',
    'finance_overview', 'fee_structure', 'invoicing', 'invoicing_payments',
    'ministry_reporting', 'staff_management', 'security_audit', 'library'
  ],
  admin: [
    'subscription', 'payment_settings', 'school_setup', 'dashboard',
    'student_directory', 'student_profile', 'register_student',
    'academic_performance', 'student_progression', 'exam_marks_entry', 'attendance_tracking', 'class_timetable', 'school_calendar',
    'finance_overview', 'fee_structure', 'invoicing', 'invoicing_payments',
    'ministry_reporting', 'staff_management', 'security_audit', 'library'
  ],
  academic_master: [
    'dashboard', 'academic_performance', 'academic_marks_review', 'class_timetable', 'school_calendar'
  ],
  librarian: [
    'dashboard', 'library', 'student_directory', 'student_profile', 'class_timetable', 'school_calendar'
  ],
  teacher: [
    'dashboard', 'student_directory', 'student_profile',
    'academic_performance', 'exam_marks_entry', 'attendance_tracking', 'class_timetable', 'school_calendar'
  ],
  bursar: [
    'dashboard', 'payment_settings', 'student_directory', 'student_profile',
    'finance_overview', 'fee_structure', 'invoicing', 'invoicing_payments', 'class_timetable', 'school_calendar'
  ],
  receptionist: [
    'dashboard', 'student_directory', 'student_profile',
    'register_student', 'attendance_tracking', 'class_timetable', 'school_calendar'
  ],
  inspector: ['dashboard', 'ministry_reporting', 'academic_performance', 'attendance_tracking', 'student_directory', 'student_profile', 'class_timetable', 'school_calendar'],
  parent: ['dashboard', 'student_profile', 'academic_performance', 'invoicing_payments', 'attendance_tracking', 'class_timetable', 'school_calendar'],
  student: ['dashboard', 'student_profile', 'academic_performance', 'invoicing_payments', 'attendance_tracking', 'class_timetable', 'school_calendar']
};

export const ROLE_DEFAULT_SCREENS: Record<UserRole, ScreenId> = {
  system_owner: 'system_owner',
  owner: 'dashboard',
  admin: 'dashboard',
  academic_master: 'academic_marks_review',
  teacher: 'dashboard',
  bursar: 'finance_overview',
  receptionist: 'student_directory',
  librarian: 'library',
  inspector: 'ministry_reporting',
  parent: 'student_profile',
  student: 'student_profile'
};

export const canEditStudentRecord = (role?: UserRole): boolean =>
  role === 'owner' || role === 'admin' || role === 'receptionist';

export type SchoolRecordCollection =
  | 'students'
  | 'staff'
  | 'feeStructure'
  | 'invoices'
  | 'transactions'
  | 'attendanceRecords'
  | 'examRecords'
  | 'auditLogs'
  | 'libraryBooks'
  | 'libraryLoans'
  | 'classTimetables'
  | 'schoolCalendar';

const SCHOOL_ADMIN_COLLECTIONS: readonly SchoolRecordCollection[] = [
  'students', 'staff', 'feeStructure', 'invoices', 'transactions',
  'attendanceRecords', 'examRecords', 'auditLogs', 'libraryBooks', 'libraryLoans',
  'classTimetables', 'schoolCalendar'
];

const STANDARD_STAFF_COLLECTIONS: readonly SchoolRecordCollection[] = [
  'students', 'staff', 'feeStructure', 'invoices', 'transactions',
  'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar'
];

export const ROLE_SCHOOL_RECORD_COLLECTIONS: Record<UserRole, readonly SchoolRecordCollection[]> = {
  system_owner: [],
  owner: SCHOOL_ADMIN_COLLECTIONS,
  admin: SCHOOL_ADMIN_COLLECTIONS,
  academic_master: ['students', 'examRecords', 'classTimetables', 'schoolCalendar'],
  teacher: ['students', 'staff', 'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar'],
  bursar: [...STANDARD_STAFF_COLLECTIONS, 'classTimetables', 'schoolCalendar'],
  receptionist: [...STANDARD_STAFF_COLLECTIONS, 'classTimetables', 'schoolCalendar'],
  librarian: ['students', 'libraryBooks', 'libraryLoans', 'classTimetables', 'schoolCalendar'],
  inspector: ['classTimetables', 'schoolCalendar'],
  parent: ['students', 'feeStructure', 'invoices', 'transactions', 'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar'],
  student: ['students', 'feeStructure', 'invoices', 'transactions', 'attendanceRecords', 'examRecords', 'classTimetables', 'schoolCalendar']
};

