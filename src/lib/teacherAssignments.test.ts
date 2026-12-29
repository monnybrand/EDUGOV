import assert from 'node:assert/strict';
import test from 'node:test';
import { getTanzaniaSubjects } from '../data/tanzaniaSubjects';
import type { TeacherStaff, User } from '../types';
import {
  hasTeachingAssignments,
  getClassLevelFromAssignment,
  getTeacherClassLevels,
  getSchoolClassOptions,
  getSchoolClassLevelOptions,
  getTeacherAssignmentScope,
  getTeacherSubjectsForClass,
  isTeachingUser,
  matchesClassAssignment,
  matchesTeacherScope,
  sameClassLocation
} from './teacherAssignments';
import { getTanzaniaClassLevels } from './tanzaniaEducation';

const teacher: TeacherStaff = {
  id: 'staff-1',
  tscNumber: '',
  fullName: 'Amina Teacher',
  gender: 'Female',
  qualification: 'Bachelor with Education',
  specialization: '',
  teachingSubjects: ['Legacy subject'],
  assignedClasses: ['Legacy class'],
  teachingAssignments: [
    { className: 'Form 1 A', subjectName: 'Biology' },
    { className: 'Form 2 B', subjectName: 'Chemistry' }
  ],
  role: 'Teacher',
  phone: '',
  email: 'amina@example.com',
  avatar: '',
  employmentDate: '',
  status: 'Active'
};

const user: User = {
  id: 'user-1',
  name: 'Amina Teacher',
  email: 'amina@example.com',
  role: 'teacher',
  roleTitle: 'Teacher',
  avatar: ''
};

test('class-subject assignments scope teachers to only their assigned pairs', () => {
  assert.deepEqual(getTeacherAssignmentScope(user, [teacher]), {
    assignedClasses: ['Form 1 A', 'Form 2 B'],
    teachingSubjects: ['Biology', 'Chemistry'],
    classTeacherClasses: []
  });
  assert.deepEqual(getTeacherSubjectsForClass('Form 1 A', teacher.teachingAssignments || [], teacher.teachingSubjects), ['Biology']);
  assert.deepEqual(getTeacherSubjectsForClass('Form 1', teacher.teachingAssignments || [], teacher.teachingSubjects), ['Biology']);
  assert.deepEqual(getTeacherSubjectsForClass('Form 3 A', teacher.teachingAssignments || [], teacher.teachingSubjects), []);
});

test('class-level subject assignments cover every stream while class-teacher assignments remain stream-specific', () => {
  assert.equal(matchesClassAssignment('Form 1', 'A', ['Form 1']), true);
  assert.equal(matchesClassAssignment('Form 1', 'B', ['Form 1']), true);
  assert.equal(matchesClassAssignment('Form 1', 'B', ['Form 1 A']), false);
  assert.equal(matchesClassAssignment('Form 2', 'A', ['A']), false);
  assert.equal(getClassLevelFromAssignment('Form 1 A', ['Form 1', 'Form 10']), 'Form 1');
  assert.deepEqual(getSchoolClassLevelOptions({
    classes: [
      { id: '1', name: 'Form 1', stream: 'A', capacity: 40 },
      { id: '2', name: 'Form 1', stream: 'B', capacity: 40 }
    ],
    classLevels: ['Form 1']
  }), ['Form 1']);
  assert.deepEqual(
    getTeacherAssignmentScope(user, [teacher], ['Form 1', 'Form 2']).assignedClasses,
    ['Form 1', 'Form 2']
  );
});

test('class location comparisons ignore capitalization and extra whitespace but require the same stream', () => {
  assert.equal(sameClassLocation('Form 1', 'Kino A', 'form 1', ' kino   a '), true);
  assert.equal(sameClassLocation('Form 1', 'Kino A', 'Form 1', 'Kino B'), false);
  assert.equal(sameClassLocation('Form 1', 'Kino A', 'Form 2', 'Kino A'), false);
});

test('administrator and academic-master logins can use linked teacher assignments without another account', () => {
  const administrator = { ...user, role: 'admin' as const, roleTitle: 'School Administrator' };
  const academicMaster = { ...user, role: 'academic_master' as const, roleTitle: 'Academic Master' };
  assert.equal(isTeachingUser(administrator, [teacher]), false);
  assert.equal(hasTeachingAssignments(administrator, [teacher]), true);
  assert.equal(isTeachingUser(academicMaster, [teacher]), true);
  assert.deepEqual(getTeacherAssignmentScope(administrator, [teacher]).assignedClasses, ['Form 1 A', 'Form 2 B']);
});

test('a class-teacher-only assignment is limited to the selected stream', () => {
  const academicMaster = { ...user, role: 'academic_master' as const, roleTitle: 'Academic Master' };
  const classTeacher = {
    ...teacher,
    teachingSubjects: [],
    assignedClasses: [],
    teachingAssignments: [],
    classTeacherClasses: ['Form 1 A']
  };
  const scope = getTeacherAssignmentScope(academicMaster, [classTeacher]);
  assert.equal(isTeachingUser(academicMaster, [classTeacher]), true);
  assert.equal(matchesTeacherScope({ classLevel: 'Form 1', stream: 'A' }, scope), true);
  assert.equal(matchesTeacherScope({ classLevel: 'Form 1', stream: 'B' }, scope), false);
});

test('school class options include configured streams without duplicates', () => {
  assert.deepEqual(getSchoolClassOptions({
    classes: [
      { id: '1', name: 'Form 1', stream: '', capacity: 40 },
      { id: '2', name: 'Form 2', stream: 'B', capacity: 40 }
    ],
    classLevels: ['Form 1', 'Form 2'],
    streams: ['A', 'B']
  }), ['Form 1 A', 'Form 1 B', 'Form 2 B']);
});

test('school class level options ignore malformed persisted class values', () => {
  const malformedLevels = [{ classLevel: 'Form 1' }] as unknown as string[];
  assert.deepEqual(getSchoolClassLevelOptions({ classLevels: [], classes: [] }, malformedLevels), []);
});

test('teacher class result levels include assigned classes even without enrolled students', () => {
  assert.deepEqual(
    getTeacherClassLevels(['Form 1 A', 'Standard 3', 'Custom Class Stream A'], ['Form 1', 'Standard 3']),
    ['Form 1', 'Standard 3', 'Custom Class Stream A']
  );
});

test('legacy teacher assignments keep their previous class and subject scope', () => {
  const legacyTeacher = { ...teacher, teachingAssignments: undefined };
  assert.deepEqual(getTeacherAssignmentScope(user, [legacyTeacher]).assignedClasses, ['Legacy class']);
  assert.deepEqual(getTeacherSubjectsForClass('Form 1 A', [], ['Legacy subject']), ['Legacy subject']);
});

test('subject catalogue includes the selected curriculum level and combined schools', () => {
  assert.ok(getTanzaniaSubjects('Primary').includes('Mathematics'));
  assert.ok(getTanzaniaSubjects('Primary and Secondary').includes('Biology'));
  assert.ok(getTanzaniaSubjects('High School (A-Level)').includes('General Studies'));
  const combined = getTanzaniaSubjects('Combined O & A Level');
  assert.ok(combined.includes('Basic Mathematics'));
  assert.ok(combined.includes('General Studies'));
  assert.equal(new Set(combined).size, combined.length);
});

test('education stages generate default class levels and pre-primary subjects', () => {
  assert.deepEqual(getTanzaniaClassLevels('Nursery / Pre-primary'), ['Pre-primary']);
  assert.equal(getTanzaniaClassLevels('Primary and Secondary').length, 11);
  assert.ok(getTanzaniaSubjects('Nursery / Pre-primary').includes('Numeracy'));
  assert.equal(getTanzaniaClassLevels('Other / Custom').length, 0);
});
