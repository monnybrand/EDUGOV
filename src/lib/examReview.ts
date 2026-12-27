import type { ExamRecord, Student } from '../types';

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
  const passedPoints = subjects
    .filter(subject => subject.score >= 30)
    .map(subject => subject.points)
    .sort((first, second) => first - second);
  const projectedPoints = passedPoints.length >= 7
    ? passedPoints.slice(0, 7).reduce((sum, points) => sum + points, 0)
    : 35;
  const projectedDivision = passedPoints.length < 7 || projectedPoints > 33 ? 'Division 0'
    : projectedPoints <= 17 ? 'Division I'
      : projectedPoints <= 21 ? 'Division II'
        : projectedPoints <= 25 ? 'Division III'
          : 'Division IV';

  return { ...student, subjects, projectedPoints, projectedDivision };
};
