import assert from 'node:assert/strict';
import test from 'node:test';
import type { ExamRecord, Student } from '../types';
import { INITIAL_STUDENTS } from '../data/initialData';
import {
  applyPublishedExamRecord,
  calculateTanzaniaDivision,
  formatAuditLogDetails,
  formatExamReviewAuditDetails,
  formatLegacyExamReviewAuditDetails,
  getStudentAcademicResults,
  getExamSubmissionId
} from './examReview';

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

test('exam review audit details show assessment context without submission identifiers', () => {
  const legacyDetails = '1 exam marks approved for submission ["8975aa0f-b790-4e18-addd-5ea000b71b06",2026,"Term 1","Terminal 1","Form 1","kino a","","English Language"].';
  const formattedLegacy = formatLegacyExamReviewAuditDetails(legacyDetails);
  assert.equal(
    formattedLegacy,
    '1 mark approved: English Language - Form 1 kino a (Term 1, Terminal 1, 2026).'
  );
  assert.equal(formattedLegacy.includes('8975aa0f-b790-4e18-addd-5ea000b71b06'), false);
  assert.equal(formatExamReviewAuditDetails(2, 'reject', record), '2 marks returned for correction: English - Form 1 A (Term 1, Terminal 1, 2026).');
  assert.equal(formatAuditLogDetails('Exam marks approved', 'Marks approved for submission [internal record: 8975aa0f-b790-4e18-addd-5ea000b71b06].'), 'Marks approved.');
  assert.equal(formatAuditLogDetails('School account updated', 'Updated school_id for record_id 8975aa0f-b790-4e18-addd-5ea000b71b06.'), 'School account updated.');
});

test('only approved marks update the student academic summary', () => {
  const student: Student = {
    ...INITIAL_STUDENTS[0],
    id: 'student-1',
    classLevel: 'Form 1',
    subjects: [],
    projectedPoints: 35,
    projectedDivision: 'Division 0'
  };
  assert.equal(applyPublishedExamRecord(student, record), student);

  const published = applyPublishedExamRecord(student, { ...record, status: 'Published' });
  assert.equal(published.subjects[0].score, 70);
  assert.equal(published.subjects[0].grade, 'B');
  assert.equal(published.projectedDivision, 'Not Applicable');
});

test('publishing all Form 4 subject records updates the student summary and division', () => {
  const student: Student = {
    ...INITIAL_STUDENTS[0],
    id: 'student-1',
    classLevel: 'Form 4',
    subjects: [],
    projectedPoints: 35,
    projectedDivision: 'Division 0'
  };
  const publishedRecords = Array.from({ length: 7 }, (_, index): ExamRecord => ({
    ...record,
    id: `terminal-subject-${index}`,
    classLevel: 'Form 4',
    subjectCode: `SUB${index}`,
    subjectName: `Subject ${index + 1}`,
    totalScore: 80,
    grade: 'A',
    points: 1,
    status: 'Published'
  }));
  const updatedStudent = publishedRecords.reduce(
    (updated, examRecord) => applyPublishedExamRecord(updated, examRecord),
    student
  );

  assert.equal(updatedStudent.subjects.length, 7);
  assert.equal(updatedStudent.projectedPoints, 7);
  assert.equal(updatedStudent.projectedDivision, 'Division I');
});

test('PCM results show every combination subject, exclude unrelated marks, and calculate average and GPA', () => {
  const student: Student = {
    ...INITIAL_STUDENTS[0],
    id: 'student-1',
    classLevel: 'Form 5',
    subjectScope: 'Combination',
    combination: 'PCM',
    currentGpa: 0,
    subjects: [],
    projectedPoints: 0,
    projectedDivision: 'Pending'
  };
  const publishedRecords: ExamRecord[] = [
    { ...record, id: 'physics-mark', subjectName: 'Physics', subjectCode: 'PHY', totalScore: 80, grade: 'A', points: 1, status: 'Published' as const },
    { ...record, id: 'kiswahili-mark', subjectName: 'Kiswahili', subjectCode: 'KIS', totalScore: 99, grade: 'A', points: 1, status: 'Published' as const }
  ];

  const results = getStudentAcademicResults(student, publishedRecords);

  assert.deepEqual(results.subjects.map(subject => subject.subjectName), [
    'General Studies',
    'Basic Applied Mathematics',
    'Physics',
    'Chemistry',
    'Advanced Mathematics'
  ]);
  assert.equal(results.subjects.find(subject => subject.subjectName === 'Physics')?.score, 80);
  assert.equal(results.subjects.find(subject => subject.subjectName === 'Kiswahili'), undefined);
  assert.equal(results.subjects.filter(subject => subject.score === null).length, 4);
  assert.equal(results.averageScore, 80);
  assert.equal(results.currentGpa, 4);
});

test('Tanzania divisions use best seven CSEE results and classify failures as Division 0', () => {
  const cseeSubjects = Array.from({ length: 7 }, (_, index) => ({
    subjectName: `Subject ${index + 1}`,
    score: 60,
    points: 2
  }));
  assert.deepEqual(calculateTanzaniaDivision('Form 4', cseeSubjects), {
    points: 14,
    division: 'Division I'
  });
  assert.deepEqual(calculateTanzaniaDivision('Form 4', cseeSubjects.slice(0, 6)), {
    points: 35,
    division: 'Division 0'
  });
});

test('A-Level division uses three principal subjects and lower school stages have no division', () => {
  const acseeSubjects = [
    { subjectName: 'Physics', score: 85 },
    { subjectName: 'Chemistry', score: 75 },
    { subjectName: 'Mathematics', score: 65 },
    { subjectName: 'General Studies', score: 95 }
  ];
  assert.deepEqual(calculateTanzaniaDivision('Form 6', acseeSubjects), {
    points: 6,
    division: 'Division I'
  });
  assert.equal(calculateTanzaniaDivision('Standard 7', acseeSubjects).division, 'Not Applicable');
});
