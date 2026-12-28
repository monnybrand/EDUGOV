import assert from 'node:assert/strict';
import test from 'node:test';
import type { AttendanceRecord } from '../types';
import { summarizeStudentAttendance } from './attendance';

const record = (date: string, status: AttendanceRecord['status'], session: AttendanceRecord['session']): AttendanceRecord => ({
  id: `${date}:${session}`,
  date,
  classLevel: 'Form 1',
  stream: 'A',
  session,
  studentId: 'student-1',
  studentName: 'Test Student',
  admissionNumber: 'ADM-001',
  status,
  smsSentToParent: false,
  markedBy: 'Teacher'
});

test('summarizes attendance by school day across multiple sessions', () => {
  const summary = summarizeStudentAttendance([
    record('2026-01-05', 'Present', 'Morning Assembly'),
    record('2026-01-05', 'Absent', 'Afternoon Class'),
    record('2026-01-06', 'Excused', 'Morning Assembly'),
    record('2026-01-06', 'Excused', 'Afternoon Class'),
    record('2026-01-07', 'Absent', 'Morning Assembly'),
    record('2026-01-08', 'Dispensary', 'Morning Assembly')
  ]);

  assert.deepEqual(summary, {
    attendanceRate: 50,
    daysPresent: 2,
    daysExcused: 1,
    daysAbsent: 1
  });
});

test('returns zero totals when the student has no attendance records', () => {
  assert.deepEqual(summarizeStudentAttendance([]), {
    attendanceRate: 0,
    daysPresent: 0,
    daysExcused: 0,
    daysAbsent: 0
  });
});
