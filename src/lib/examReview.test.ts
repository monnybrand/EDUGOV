import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExamRecord, Student } from '../types';
import { INITIAL_STUDENTS } from '../data/initialData';
import { applyPublishedExamRecord, getExamSubmissionId } from './examReview';

const record: ExamRecord = {
  id: 'terminal-english-student-1',
  studentId: 'student-1',
  studentName: 'Asha Mushi',
  admissionNumber: 'TS-001',
  classLevel: 'Form 1',
  stream: 'A',
  subjectCode: 'ENG',
  subjectName: 'English',
  examType: 'Terminal 1',
  term: 'Term 1',
  year: 2026,
  continuousAssessment: 25,
  finalExamScore: 45,
  totalScore: 70,
  grade: 'B',
  points: 2,
  teacherRemarks: 'Good progress',
  enteredBy: 'Teacher',
  updatedAt: '2026-12-27T00:00:00.000Z',
  status: 'Pending Approval'
};

test('submission identifiers group the same assessment and separate teachers', () => {
  assert.equal(getExamSubmissionId(record, 'teacher-1'), getExamSubmissionId(record, 'teacher-1'));
  assert.notEqual(getExamSubmissionId(record, 'teacher-1'), getExamSubmissionId(record, 'teacher-2'));
  assert.notEqual(getExamSubmissionId(record, 'teacher-1'), getExamSubmissionId({ ...record, stream: 'B' }, 'teacher-1'));
});

test('only approved marks update the student academic summary', () => {
  const student: Student = {
    ...INITIAL_STUDENTS[0],
    id: 'student-1',
    subjects: [],
    projectedPoints: 35,
    projectedDivision: 'Division 0'
  };
  assert.equal(applyPublishedExamRecord(student, record), student);

  const published = applyPublishedExamRecord(student, { ...record, status: 'Published' });
  assert.equal(published.subjects[0].score, 70);
  assert.equal(published.subjects[0].grade, 'B');
});
