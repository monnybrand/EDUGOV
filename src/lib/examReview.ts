import type { ExamRecord, GradeDivision, Student } from '../types';

type DivisionSubject = {
  subjectName: string;
  score: number;
  points?: number;
};

export const calculateTanzaniaDivision = (
  classLevel: string,
  subjects: DivisionSubject[]
): { points: number; division: GradeDivision } => {
  const formMatch = (classLevel || '').trim().match(/^Form\s+(\d+)$/i);
  const formNumber = formMatch ? Number(formMatch[1]) : null;
  if (formNumber !== 4 && formNumber !== 6) return { points: 0, division: 'Not Applicable' };

  if (formNumber === 4) {
    const passed = subjects
      .filter(subject => subject.score >= 30)
      .map(subject => subject.points ?? 5)
      .sort((first, second) => first - second);
    if (passed.length < 7) return { points: 35, division: 'Division 0' };
    const points = passed.slice(0, 7).reduce((sum, value) => sum + value, 0);
    const division = points <= 17 ? 'Division I'
      : points <= 21 ? 'Division II'
        : points <= 25 ? 'Division III'
          : points <= 33 ? 'Division IV'
            : 'Division 0';
    return { points, division };
  }

  const principalSubjects = subjects
    .filter(subject => !subject.subjectName.toLowerCase().includes('general studies'))
    .map(subject => ({
      score: subject.score,
      points: subject.score >= 80 ? 1
        : subject.score >= 70 ? 2
          : subject.score >= 60 ? 3
            : subject.score >= 50 ? 4
              : subject.score >= 40 ? 5
                : subject.score >= 35 ? 6
                  : 7
    }))
    .sort((first, second) => first.points - second.points);
  const passed = principalSubjects.filter(subject => subject.score >= 40);
  if (passed.length < 3) return { points: 21, division: 'Division 0' };
  const points = passed.slice(0, 3).reduce((sum, subject) => sum + subject.points, 0);
  const division = points <= 9 ? 'Division I'
    : points <= 12 ? 'Division II'
      : points <= 17 ? 'Division III'
        : points <= 19 ? 'Division IV'
          : 'Division 0';
  return { points, division };
};

export const recalculateStudentDivision = (student: Student): Student => {
  const { points, division } = calculateTanzaniaDivision(student.classLevel, student.subjects);
  return { ...student, projectedPoints: points, projectedDivision: division };
};

type ExamSubmissionFields = Pick<
  ExamRecord,
  'year' | 'term' | 'examType' | 'classLevel' | 'stream' | 'subjectCode' | 'subjectName'
>;

export const getExamSubmissionId = (
  record: ExamSubmissionFields,
  submittedById: string
): string => JSON.stringify([
  submittedById,
  record.year,
  record.term,
  record.examType,
  record.classLevel,
  record.stream,
  record.subjectCode,
  record.subjectName
]);

export const applyPublishedExamRecord = (student: Student, record: ExamRecord): Student => {
  if (record.status !== 'Published' || student.id !== record.studentId) return student;

  const subjectName = record.subjectName.toLowerCase();
  const existingIndex = student.subjects.findIndex(subject =>
    subject.subjectCode === record.subjectCode || subject.subjectName.toLowerCase() === subjectName
  );
  const subjects = [...student.subjects];
  subjects[existingIndex >= 0 ? existingIndex : subjects.length] = {
    subjectCode: record.subjectCode,
    subjectName: record.subjectName,
    subjectNameSw: existingIndex >= 0 ? subjects[existingIndex].subjectNameSw : record.subjectName,
    score: record.totalScore,
    grade: record.grade,
    points: record.points,
    remarks: record.teacherRemarks,
    teacherName: record.enteredBy
  };
  return recalculateStudentDivision({ ...student, subjects });
};
