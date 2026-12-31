import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CUSTOM_ROLE_SYSTEM_ROLES,
  normalizeSchoolSystemRole,
  ROLE_PERMISSIONS,
  ROLE_DEFAULT_SCREENS,
  ROLE_SCHOOL_RECORD_COLLECTIONS,
  canEditStudentRecord
} from '../src/lib/roles.ts';
import { getTeacherSubjectOptions, matchesAssignedClass, matchesTeachingSubject } from '../src/lib/teacherAssignments.ts';
import { resolveSchoolMemberships } from '../src/lib/schoolMembership.ts';
import type { Student } from '../src/types/index.ts';

test('custom roles map to six unique school staff roles', () => {
  assert.deepEqual([...CUSTOM_ROLE_SYSTEM_ROLES], ['admin', 'academic_master', 'teacher', 'bursar', 'receptionist', 'librarian']);
  assert.equal(normalizeSchoolSystemRole('Teacher'), 'teacher');
  assert.equal(normalizeSchoolSystemRole('bursar'), 'bursar');
  assert.equal(normalizeSchoolSystemRole('librarian'), 'librarian');
  assert.equal(normalizeSchoolSystemRole('academic_master'), 'academic_master');
  assert.equal(normalizeSchoolSystemRole('owner'), null);
  assert.equal(normalizeSchoolSystemRole('system_owner'), null);
});

test('school role menus use least-privilege module restrictions', () => {
  assert.equal(ROLE_PERMISSIONS.system_owner.includes('system_owner'), true);
  assert.equal(ROLE_PERMISSIONS.admin.includes('system_owner'), false);
  assert.equal(ROLE_PERMISSIONS.owner.includes('system_owner'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('exam_marks_entry'), true);
  assert.equal(ROLE_DEFAULT_SCREENS.teacher, 'dashboard');
  assert.equal(ROLE_PERMISSIONS.teacher.includes('staff_management'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('school_setup'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('finance_overview'), false);
  assert.equal(ROLE_PERMISSIONS.bursar.includes('invoicing'), true);
  assert.equal(ROLE_PERMISSIONS.bursar.includes('staff_management'), false);
  assert.equal(ROLE_PERMISSIONS.receptionist.includes('register_student'), true);
  assert.equal(ROLE_PERMISSIONS.receptionist.includes('staff_management'), false);
  assert.equal(ROLE_DEFAULT_SCREENS.receptionist, 'student_directory');
  assert.equal(ROLE_PERMISSIONS.librarian.includes('library'), true);
  assert.equal(ROLE_PERMISSIONS.librarian.includes('student_directory'), true);
  assert.equal(ROLE_PERMISSIONS.librarian.includes('staff_management'), false);
  assert.equal(ROLE_PERMISSIONS.librarian.includes('finance_overview'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('library'), false);
  assert.equal(ROLE_PERMISSIONS.owner.includes('library'), true);
  assert.equal(ROLE_PERMISSIONS.admin.includes('library'), true);
  assert.equal(ROLE_PERMISSIONS.owner.includes('student_progression'), true);
  assert.equal(ROLE_PERMISSIONS.admin.includes('student_progression'), true);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('student_progression'), false);
  assert.equal(ROLE_PERMISSIONS.bursar.includes('student_progression'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('class_timetable'), true);
  assert.equal(ROLE_PERMISSIONS.student.includes('school_calendar'), true);
  assert.equal(ROLE_PERMISSIONS.academic_master.includes('class_timetable'), true);
  assert.equal(ROLE_DEFAULT_SCREENS.academic_master, 'academic_marks_review');
  assert.equal(ROLE_PERMISSIONS.academic_master.includes('academic_marks_review'), true);
  assert.equal(ROLE_PERMISSIONS.academic_master.includes('finance_overview'), false);
  assert.equal(ROLE_PERMISSIONS.academic_master.includes('staff_management'), false);
});

test('only school administrators and student-record staff can edit student records', () => {
  assert.equal(canEditStudentRecord('owner'), true);
  assert.equal(canEditStudentRecord('admin'), true);
  assert.equal(canEditStudentRecord('receptionist'), true);
  assert.equal(canEditStudentRecord('student'), false);
  assert.equal(canEditStudentRecord('parent'), false);
  assert.equal(canEditStudentRecord('teacher'), false);
  assert.equal(canEditStudentRecord('bursar'), false);
});

test('school data loading is restricted to role-appropriate collections', () => {
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.admin.includes('auditLogs'), true);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.teacher.includes('auditLogs'), false);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.academic_master.includes('staff'), false);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.librarian.includes('transactions'), false);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.parent.includes('staff'), false);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.student.includes('auditLogs'), false);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.student.includes('classTimetables'), true);
  assert.equal(ROLE_SCHOOL_RECORD_COLLECTIONS.parent.includes('schoolCalendar'), true);
});

test('school membership resolution rejects ambiguous memberships instead of choosing one', () => {
  assert.deepEqual(resolveSchoolMemberships([]), { kind: 'none' });
  assert.deepEqual(resolveSchoolMemberships([{ school_id: 'school-a', role: 'owner' }]), {
    kind: 'single',
    membership: { school_id: 'school-a', role: 'owner' }
  });
  assert.deepEqual(resolveSchoolMemberships([
    { school_id: 'school-a', role: 'owner' },
    { school_id: 'school-b', role: 'owner' }
  ]), { kind: 'ambiguous' });
  assert.deepEqual(resolveSchoolMemberships([{ school_id: '', role: 'owner' }]), { kind: 'invalid' });
});

test('teacher assignment matching is restricted to class and subject', () => {
  const student = {
    classLevel: 'Form 1',
    stream: 'A'
  } as Student;
  assert.equal(matchesAssignedClass(student, ['Form 1 A']), true);
  assert.equal(matchesAssignedClass(student, [' form 1   a ']), true);
  assert.equal(matchesAssignedClass(student, ['Form 1 B']), false);
  assert.equal(matchesAssignedClass(student, ['Form 2 A']), false);
  assert.equal(matchesTeachingSubject('English Language', ['English']), true);
  assert.equal(matchesTeachingSubject('Mathematics', ['English']), false);
  assert.deepEqual(
    getTeacherSubjectOptions(['Mathematics (MATH)', 'English (ENG)'], ['Mathematics', 'Kiswahili']),
    ['Mathematics (MATH)', 'Kiswahili']
  );
});
