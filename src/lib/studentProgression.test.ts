import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getStudentClearanceStatus,
  listPublishedAssessmentPeriods,
  reviewStudentProgression,
  type AssessmentPeriod
} from './studentProgression.ts';
import type { ExamRecord, LibraryLoan, Student } from '../types/index.ts';

const period: AssessmentPeriod = {
  key: '2025|Term 2|Annual / Mock',
  year: 2025,
  term: 'Term 2',
  examType: 'Annual / Mock'
};

const makeStudent = (overrides: Partial<Student> = {}): Student => ({
  id: 'student-1',
  admissionNumber: 'ADM-001',
  firstName: 'Amina',
  middleName: '',
  lastName: 'Mussa',
  classLevel: 'Form 1',
  stream: 'A',
  status: 'Active',
  subjectScope: 'All Subjects',
  subjects: [
    { subjectCode: 'M', subjectName: 'Mathematics', subjectNameSw: '', score: 50, grade: 'C', points: 3, remarks: '', teacherName: '' },
    { subjectCode: 'E', subjectName: 'English', subjectNameSw: '', score: 50, grade: 'C', points: 3, remarks: '', teacherName: '' }
  ],
  balanceDue: 0,
  ...overrides
} as Student);

const makeRecord = (
  subjectName: string,
  totalScore: number,
  studentId = 'student-1',
  classLevel = 'Form 1'
): ExamRecord => ({
  id: `${subjectName}-${studentId}`,
  studentId,
  studentName: 'Amina Mussa',
  admissionNumber: 'ADM-001',
  classLevel,
  stream: 'A',
  subjectCode: '',
  subjectName,
  examType: period.examType,
  term: period.term,
  year: period.year,
  continuousAssessment: 0,
  finalExamScore: totalScore,
  totalScore,
  grade: totalScore >= 30 ? 'D' : 'F',
  points: totalScore >= 30 ? 4 : 5,
  teacherRemarks: '',
  enteredBy: 'Teacher',
  updatedAt: '2025-11-01T10:00:00.000Z',
  status: 'Published'
});

const subjectAssignments = [
  { teachingSubjects: ['Mathematics', 'English'], assignedClasses: ['Form 1'] }
];

test('promotion options include only published assessment periods', () => {
  const records = [
    makeRecord('Mathematics', 40),
    { ...makeRecord('English', 50), status: 'Draft' as const }
  ];

  assert.deepEqual(listPublishedAssessmentPeriods(records), [period]);
});

test('every required subject must meet 30/100 before promotion', () => {
  const student = makeStudent();
  const reviews = reviewStudentProgression(
    [student],
    [makeRecord('Mathematics', 30), makeRecord('English', 80)],
    subjectAssignments,
    ['Form 1', 'Form 2'],
    period
  );

  assert.equal(reviews[0].outcome, 'Promote');
  assert.equal(reviews[0].nextClass, 'Form 2');
  assert.equal(reviews[0].averageScore, 55);
});

test('failed or missing marks keep a student in the current class', () => {
  const student = makeStudent();
  const failed = reviewStudentProgression(
    [student],
    [makeRecord('Mathematics', 29), makeRecord('English', 80)],
    subjectAssignments,
    ['Form 1', 'Form 2'],
    period
  )[0];
  const missing = reviewStudentProgression(
    [student],
    [makeRecord('Mathematics', 60)],
    subjectAssignments,
    ['Form 1', 'Form 2'],
    period
  )[0];

  assert.equal(failed.outcome, 'Hold');
  assert.deepEqual(failed.failedSubjects, [{ subject: 'Mathematics', score: 29 }]);
  assert.equal(missing.outcome, 'Hold');
  assert.deepEqual(missing.missingSubjects, ['English']);
});

test('a passing student in the final configured class graduates', () => {
  const student = makeStudent({ classLevel: 'Form 4' });
  const reviews = reviewStudentProgression(
    [student],
    [makeRecord('Mathematics', 30, 'student-1', 'Form 4'), makeRecord('English', 45, 'student-1', 'Form 4')],
    [{ teachingSubjects: ['Mathematics', 'English'], assignedClasses: ['Form 4'] }],
    ['Form 4'],
    period
  );

  assert.equal(reviews[0].outcome, 'Graduate');
  assert.equal(reviews[0].nextClass, undefined);
});

test('combination students are not held for another combination’s subject assignments', () => {
  const student = makeStudent({
    classLevel: 'Form 5',
    subjectScope: 'Combination',
    combination: 'PCM',
    subjects: [
      { subjectCode: 'P', subjectName: 'Physics', subjectNameSw: '', score: 50, grade: 'C', points: 3, remarks: '', teacherName: '' },
      { subjectCode: 'C', subjectName: 'Chemistry', subjectNameSw: '', score: 50, grade: 'C', points: 3, remarks: '', teacherName: '' },
      { subjectCode: 'M', subjectName: 'Mathematics', subjectNameSw: '', score: 50, grade: 'C', points: 3, remarks: '', teacherName: '' }
    ]
  });
  const reviews = reviewStudentProgression(
    [student],
    [
      makeRecord('Physics', 50, student.id, 'Form 5'),
      makeRecord('Chemistry', 40, student.id, 'Form 5'),
      makeRecord('Mathematics', 60, student.id, 'Form 5')
    ],
    [{ teachingSubjects: ['Biology', 'Chemistry', 'Physics'], assignedClasses: ['Form 5'] }],
    ['Form 5'],
    period
  );

  assert.equal(reviews[0].outcome, 'Graduate');
});

test('graduation clearance reflects fees, overdue library loans, and returned items', () => {
  const student = makeStudent({ balanceDue: 12000 });
  const loan: LibraryLoan = {
    id: 'loan-1',
    bookId: 'book-1',
    bookTitle: 'Science',
    studentId: student.id,
    studentName: 'Amina Mussa',
    admissionNumber: student.admissionNumber,
    issuedAt: '2025-02-01',
    dueAt: '2025-03-01',
    fineTzs: 0,
    status: 'Borrowed',
    issuedBy: 'Librarian'
  };
  const now = new Date('2025-03-10T12:00:00.000Z');
  const outstanding = getStudentClearanceStatus(student, [loan], now);
  const cleared = getStudentClearanceStatus(
    makeStudent({ balanceDue: 0 }),
    [{ ...loan, status: 'Returned' }],
    now
  );

  assert.equal(outstanding.feeBalance, 12000);
  assert.equal(outstanding.activeLoans[0].status, 'Overdue');
  assert.equal(outstanding.libraryFines, 4000);
  assert.equal(outstanding.cleared, false);
  assert.equal(cleared.cleared, true);
});
