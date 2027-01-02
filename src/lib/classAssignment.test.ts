import assert from 'node:assert/strict';
import test from 'node:test';
import { assignStudentToPlacement, assignStudentToStream } from './classAssignment.ts';

test('stream assignment keeps class sizes balanced and ignores students in other classes', () => {
  const students = [
    { classLevel: 'Form 4', stream: 'A' },
    { classLevel: 'Form 4', stream: 'A' },
    { classLevel: 'Form 4', stream: 'B' },
    { classLevel: 'Form 3', stream: 'B' }
  ];

  assert.equal(assignStudentToStream(['A', 'B'], students, 'Form 4'), 'B');
});

test('stream assignment distributes ties evenly and falls back when no streams are configured', () => {
  const students = [
    { classLevel: 'Form 4', stream: 'A' },
    { classLevel: 'Form 4', stream: 'B' }
  ];

  assert.equal(assignStudentToStream(['A', 'B'], students, 'Form 4'), 'A');
  assert.equal(assignStudentToStream([], students, 'Form 4'), 'General');
});

test('placement selects a configured stream with available capacity for the requested class', () => {
  const classes = [
    { id: 'form4-a', name: 'Form 4', stream: 'A', capacity: 2 },
    { id: 'form4-b', name: 'Form 4', stream: 'B', capacity: 2 }
  ];
  const students = [
    { classLevel: 'Form 4', stream: 'A', gender: 'Female' as const },
    { classLevel: 'Form 4', stream: 'A', gender: 'Male' as const },
    { classLevel: 'Form 4', stream: 'B', gender: 'Female' as const }
  ];

  assert.deepEqual(assignStudentToPlacement(classes, students, 'Female', ['A', 'B'], 'Form 4'), {
    className: 'Form 4',
    stream: 'B'
  });
});
