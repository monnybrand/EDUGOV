import assert from 'node:assert/strict';
import test from 'node:test';
import { getTanzaniaSubjects } from '../data/tanzaniaSubjects';
import type { TeacherStaff, User } from '../types';
import {
  getTeacherClassLevels,
  getSchoolClassOptions,
  getTeacherAssignmentScope,
  getTeacherSubjectsForClass
} from './teacherAssignments';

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
  assert.deepEqual(getTeacherSubjectsForClass('Form 3 A', teacher.teachingAssignments || [], teacher.teachingSubjects), []);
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
