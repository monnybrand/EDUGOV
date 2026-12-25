import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CUSTOM_ROLE_SYSTEM_ROLES,
  normalizeSchoolSystemRole,
  ROLE_PERMISSIONS,
  ROLE_DEFAULT_SCREENS
} from '../src/lib/roles.ts';

test('custom roles only map to the four school staff roles', () => {
  assert.deepEqual([...CUSTOM_ROLE_SYSTEM_ROLES], ['admin', 'teacher', 'bursar', 'receptionist']);
  assert.equal(normalizeSchoolSystemRole('Teacher'), 'teacher');
  assert.equal(normalizeSchoolSystemRole('bursar'), 'bursar');
  assert.equal(normalizeSchoolSystemRole('owner'), null);
  assert.equal(normalizeSchoolSystemRole('system_owner'), null);
});

test('school role menus use least-privilege module restrictions', () => {
  assert.equal(ROLE_PERMISSIONS.system_owner.includes('system_owner'), true);
  assert.equal(ROLE_PERMISSIONS.admin.includes('system_owner'), false);
  assert.equal(ROLE_PERMISSIONS.owner.includes('system_owner'), false);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('exam_marks_entry'), true);
  assert.equal(ROLE_PERMISSIONS.teacher.includes('finance_overview'), false);
  assert.equal(ROLE_PERMISSIONS.bursar.includes('invoicing'), true);
  assert.equal(ROLE_PERMISSIONS.bursar.includes('staff_management'), false);
  assert.equal(ROLE_PERMISSIONS.receptionist.includes('register_student'), true);
  assert.equal(ROLE_PERMISSIONS.receptionist.includes('staff_management'), false);
  assert.equal(ROLE_DEFAULT_SCREENS.receptionist, 'student_directory');
});
