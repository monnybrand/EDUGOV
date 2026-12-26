import assert from 'node:assert/strict';
import test from 'node:test';
import { searchLibraryStudents, type LibraryStudentSearchRecord } from '../src/lib/librarySearch.ts';

const makeStudent = (overrides: Partial<LibraryStudentSearchRecord> = {}): LibraryStudentSearchRecord => ({
  id: 'student-1',
  firstName: 'Asha',
  middleName: 'Neema',
  lastName: 'Mussa',
  admissionNumber: 'GH-001',
  classLevel: 'Form 2',
  stream: 'Science',
  ...overrides
});

test('library student search matches names, admission numbers, classes, and streams', () => {
  const students = [
    makeStudent(),
    makeStudent({
      id: 'student-2',
      firstName: 'Juma',
      middleName: '',
      lastName: 'Salum',
      admissionNumber: 'GH-002',
      classLevel: 'Form 1',
      stream: 'Arts'
    })
  ];

  assert.deepEqual(searchLibraryStudents(students, 'asha neema mussa').map(student => student.id), ['student-1']);
  assert.deepEqual(searchLibraryStudents(students, 'gh-002').map(student => student.id), ['student-2']);
  assert.deepEqual(searchLibraryStudents(students, 'form 2 science').map(student => student.id), ['student-1']);
  assert.deepEqual(searchLibraryStudents(students, '  '), []);
});

test('library student search caps the displayed matches', () => {
  const students = Array.from({ length: 12 }, (_, index) =>
    makeStudent({ id: `student-${index}`, firstName: `Asha${index}` })
  );

  assert.equal(searchLibraryStudents(students, 'asha').length, 10);
});
