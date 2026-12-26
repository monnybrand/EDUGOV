import type {
  ExamRecord,
  LibraryLoan,
  Student,
  TeacherStaff
} from '../types';
import { getCurrentLibraryLoan } from './librarySearch';

export const PASSING_SCORE = 30;

export interface AssessmentPeriod {
  key: string;
  year: number;
  term: ExamRecord['term'];
  examType: ExamRecord['examType'];
}

export interface StudentProgressionReview {
  student: Student;
  outcome: 'Promote' | 'Graduate' | 'Hold' | 'Unavailable';
  nextClass?: string;
  averageScore?: number;
  missingSubjects: string[];
  failedSubjects: Array<{ subject: string; score: number }>;
  reason?: string;
}

export interface StudentClearanceStatus {
  feeBalance: number;
  activeLoans: LibraryLoan[];
  libraryFines: number;
  cleared: boolean;
}

const normalize = (value: string | null | undefined) => (value || '').trim().toLowerCase();

const periodKey = (
  year: number,
  term: ExamRecord['term'],
  examType: ExamRecord['examType']
) => `${year}|${term}|${examType}`;

export const listPublishedAssessmentPeriods = (records: ExamRecord[]): AssessmentPeriod[] => {
  const periods = new Map<string, AssessmentPeriod>();
  records.filter(record => record.status === 'Published').forEach(record => {
    const key = periodKey(record.year, record.term, record.examType);
    periods.set(key, {
      key,
      year: record.year,
      term: record.term,
      examType: record.examType
    });
  });

  const examOrder: ExamRecord['examType'][] = ['Annual / Mock', 'Terminal 1', 'Midterm 2', 'Midterm 1'];
  return [...periods.values()].sort((first, second) =>
    second.year - first.year
    || second.term.localeCompare(first.term)
    || examOrder.indexOf(first.examType) - examOrder.indexOf(second.examType)
  );
};

const matchesPeriod = (record: ExamRecord, period: AssessmentPeriod) =>
  record.year === period.year
  && record.term === period.term
  && record.examType === period.examType
  && record.status === 'Published';

type SubjectAssignment = Pick<TeacherStaff, 'teachingSubjects' | 'assignedClasses'>;

const subjectsAssignedToStudent = (student: Student, staff: SubjectAssignment[]): string[] => {
  const classNames = new Set([
    normalize(student.classLevel),
    normalize(`${student.classLevel} ${student.stream}`),
    normalize(student.stream)
  ]);
  const combinationNames = new Set([
    normalize(`${student.classLevel} ${student.combination || ''}`),
    normalize(student.combination || '')
  ]);

  return staff
    .filter(member => member.teachingSubjects?.length)
    .filter(member => (member.assignedClasses || []).some(assignedClass => {
      const assigned = normalize(assignedClass);
      return student.subjectScope === 'Combination'
        ? combinationNames.has(assigned)
        : classNames.has(assigned);
    }))
    .flatMap(member => member.teachingSubjects);
};

const getExpectedSubjects = (
  student: Student,
  students: Student[],
  staff: SubjectAssignment[],
  periodRecords: ExamRecord[]
): string[] => {
  const peers = students.filter(peer =>
    peer.status === 'Active'
    && peer.classLevel === student.classLevel
    && normalize(peer.stream) === normalize(student.stream)
  );
  const studentPeriodRecords = periodRecords.filter(record => record.studentId === student.id);
  const expected = student.subjectScope === 'Combination'
    ? [
        ...(student.subjects || []).map(subject => subject.subjectName),
        ...subjectsAssignedToStudent(student, staff),
        ...studentPeriodRecords.map(record => record.subjectName)
      ]
    : [
        ...subjectsAssignedToStudent(student, staff),
        ...peers.flatMap(peer => (peer.subjects || []).map(subject => subject.subjectName)),
        ...periodRecords
          .filter(record =>
            record.classLevel === student.classLevel
            && (!record.stream || normalize(record.stream) === normalize(student.stream))
          )
          .map(record => record.subjectName)
      ];

  const uniqueSubjects = new Map<string, string>();
  expected.filter(Boolean).forEach(subject => {
    if (!uniqueSubjects.has(normalize(subject))) uniqueSubjects.set(normalize(subject), subject.trim());
  });
  return [...uniqueSubjects.values()];
};

export const reviewStudentProgression = (
  students: Student[],
  examRecords: ExamRecord[],
  staff: SubjectAssignment[],
  classLevels: string[],
  period: AssessmentPeriod
): StudentProgressionReview[] => {
  const orderedClasses = classLevels.map(level => level.trim()).filter(Boolean);
  const periodRecords = examRecords.filter(record => matchesPeriod(record, period));

  return students
    .filter(student => student.status === 'Active')
    .map(student => {
      const alreadyProcessed = student.progressionHistory?.some(entry =>
        entry.sourceYear === period.year
        && entry.term === period.term
        && entry.examType === period.examType
      );
      if (alreadyProcessed) {
        return {
          student,
          outcome: 'Unavailable',
          missingSubjects: [],
          failedSubjects: [],
          reason: 'This student has already been processed for this assessment period.'
        };
      }

      const currentIndex = orderedClasses.indexOf(student.classLevel);
      if (currentIndex < 0) {
        return {
          student,
          outcome: 'Unavailable',
          missingSubjects: [],
          failedSubjects: [],
          reason: 'Student class is not in the configured class progression order.'
        };
      }

      const expectedSubjects = getExpectedSubjects(student, students, staff, periodRecords);
      if (!expectedSubjects.length) {
        return {
          student,
          outcome: 'Unavailable',
          missingSubjects: [],
          failedSubjects: [],
          reason: 'No subject list is configured or available for this student and class.'
        };
      }

      const studentRecords = periodRecords.filter(record =>
        record.studentId === student.id
        && record.classLevel === student.classLevel
        && (!record.stream || normalize(record.stream) === normalize(student.stream))
      );
      const latestBySubject = new Map<string, ExamRecord>();
      studentRecords.forEach(record => {
        const key = normalize(record.subjectName);
        const existing = latestBySubject.get(key);
        if (!existing || record.updatedAt > existing.updatedAt) latestBySubject.set(key, record);
      });

      const missingSubjects = expectedSubjects.filter(subject => !latestBySubject.has(normalize(subject)));
      const failedSubjects = expectedSubjects.flatMap(subject => {
        const record = latestBySubject.get(normalize(subject));
        return record && record.totalScore < PASSING_SCORE
          ? [{ subject, score: record.totalScore }]
          : [];
      });

      if (missingSubjects.length || failedSubjects.length) {
        return {
          student,
          outcome: 'Hold',
          missingSubjects,
          failedSubjects,
          reason: missingSubjects.length
            ? 'Published marks are missing for one or more required subjects.'
            : 'At least one subject is below the 30/100 pass mark.'
        };
      }

      const averageScore = expectedSubjects.reduce(
        (total, subject) => total + (latestBySubject.get(normalize(subject))?.totalScore || 0),
        0
      ) / expectedSubjects.length;
      const nextClass = orderedClasses[currentIndex + 1];

      return {
        student,
        outcome: nextClass ? 'Promote' : 'Graduate',
        nextClass,
        averageScore,
        missingSubjects: [],
        failedSubjects: []
      };
    });
};

export const getStudentClearanceStatus = (
  student: Student,
  loans: LibraryLoan[],
  now = new Date()
): StudentClearanceStatus => {
  const activeLoans = loans
    .filter(loan => loan.studentId === student.id && loan.status !== 'Returned')
    .map(loan => getCurrentLibraryLoan(loan, now));
  const feeBalance = Math.max(0, student.balanceDue || 0);
  const libraryFines = activeLoans.reduce((total, loan) => total + Math.max(0, loan.fineTzs || 0), 0);

  return {
    feeBalance,
    activeLoans,
    libraryFines,
    cleared: feeBalance === 0 && activeLoans.length === 0 && libraryFines === 0
  };
};
