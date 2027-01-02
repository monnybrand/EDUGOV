import type { ExamRecord, GradeDivision, Student, SubjectGrade } from '../types';
import { getTanzaniaCombinationSubjects, isTanzaniaCombinationSubject } from './tanzaniaEducation';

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

// Use a four-point GPA scale for the school's letter grades.
const gpaGradePoints: Record<SubjectGrade['grade'], number> = {
  A: 4,
  B: 3,
  C: 2,
  D: 1,
  F: 0
};

const calculateGradePointAverage = (subjects: Pick<SubjectGrade, 'grade'>[]): number | null => {
  if (!subjects.length) return null;
  const total = subjects.reduce((sum, subject) => sum + gpaGradePoints[subject.grade], 0);
  return Number((total / subjects.length).toFixed(2));
};

const normalizeSubjectName = (name: string): string => name.trim().replace(/\s+/g, ' ').toLowerCase();

const getCombinationSubjectNames = (student: Student): string[] => (
  student.subjectScope === 'Combination' && student.combination
    ? getTanzaniaCombinationSubjects(student.combination)
    : []
);

const getEligibleSubjectGrades = (student: Student): SubjectGrade[] => {
  const subjects = student.subjects || [];
  const combinationSubjects = getCombinationSubjectNames(student);
  if (!combinationSubjects.length) return subjects;
  return subjects.filter(subject =>
    isTanzaniaCombinationSubject(student.combination || '', subject.subjectName)
  );
};

export const recalculateStudentDivision = (student: Student): Student => {
  const subjects = getEligibleSubjectGrades(student);
  const { points, division } = calculateTanzaniaDivision(student.classLevel, subjects);
  const currentGpa = calculateGradePointAverage(subjects) ?? student.currentGpa;
  return {
    ...student,
    subjects,
    currentGpa,
    projectedPoints: points,
    projectedDivision: division
  };
};

export interface StudentAcademicSubject {
  subjectCode: string;
  subjectName: string;
  subjectNameSw: string;
  score: number | null;
  grade: SubjectGrade['grade'] | null;
  points: number | null;
  remarks: string;
  teacherName: string;
}

export interface StudentAcademicResults {
  subjects: StudentAcademicSubject[];
  averageScore: number | null;
  currentGpa: number;
  projectedPoints: number;
  projectedDivision: GradeDivision;
}

export const getStudentAcademicResults = (
  student: Student,
  examRecords: ExamRecord[]
): StudentAcademicResults => {
  const publishedRecords = examRecords
    .filter(record => record.studentId === student.id && record.status === 'Published')
    .sort((first, second) => first.updatedAt.localeCompare(second.updatedAt));
  const updatedStudent = recalculateStudentDivision(
    publishedRecords.reduce(applyPublishedExamRecord, student)
  );
  const savedSubjects = updatedStudent.subjects || [];
  const combinationSubjectNames = getCombinationSubjectNames(student);
  const subjects: StudentAcademicSubject[] = combinationSubjectNames.length
    ? combinationSubjectNames.map(subjectName => {
        const saved = savedSubjects.find(subject =>
          normalizeSubjectName(subject.subjectName) === normalizeSubjectName(subjectName)
        );
        return {
          subjectCode: saved?.subjectCode || '',
          subjectName: subjectName,
          subjectNameSw: saved?.subjectNameSw || '',
          score: saved?.score ?? null,
          grade: saved?.grade ?? null,
          points: saved?.points ?? null,
          remarks: saved?.remarks || 'Awaiting published marks',
          teacherName: saved?.teacherName || ''
        };
      })
    : savedSubjects.map(subject => ({
        ...subject,
        score: subject.score,
        grade: subject.grade,
        points: subject.points
      }));
  const markedSubjects = subjects.filter(
    (subject): subject is StudentAcademicSubject & { score: number; grade: SubjectGrade['grade']; points: number } =>
      subject.score !== null && subject.grade !== null && subject.points !== null
  );
  const averageScore = markedSubjects.length
    ? markedSubjects.reduce((sum, subject) => sum + subject.score, 0) / markedSubjects.length
    : null;
  const currentGpa = calculateGradePointAverage(markedSubjects) ?? updatedStudent.currentGpa ?? 0;
  const division = markedSubjects.length
    ? calculateTanzaniaDivision(student.classLevel, markedSubjects)
    : {
        points: updatedStudent.projectedPoints,
        division: updatedStudent.projectedDivision
      };

  return {
    subjects,
    averageScore,
    currentGpa,
    projectedPoints: division.points,
    projectedDivision: division.division
  };
};

type ExamSubmissionFields = Pick<
  ExamRecord,
  'year' | 'term' | 'examType' | 'classLevel' | 'stream' | 'subjectCode' | 'subjectName'
>;

type ExamReviewAuditContext = {
  year?: number;
  term?: string;
  examType?: string;
  classLevel?: string;
  stream?: string;
  subjectName?: string;
};

export const formatExamReviewAuditDetails = (
  count: number,
  decision: 'approve' | 'reject',
  context: ExamReviewAuditContext
): string => {
  const subject = context.subjectName?.trim();
  const className = [context.classLevel, context.stream].filter(Boolean).join(' ').trim();
  const assessment = [context.term, context.examType, context.year]
    .filter(value => value !== undefined && value !== null && String(value).trim())
    .join(', ');
  const action = decision === 'approve' ? 'approved' : 'returned for correction';
  const quantity = `${count} mark${count === 1 ? '' : 's'} ${action}`;
  const description = [subject, className].filter(Boolean).join(' - ');
  return `${quantity}${description ? `: ${description}` : ' after academic review'}${assessment ? ` (${assessment})` : ''}.`;
};

export const formatLegacyExamReviewAuditDetails = (details: string): string => {
  const match = details.match(/^(?:(\d+)\s+)?exam marks?\s+(approved|returned|rejected)\s+for submission\s+([\s\S]+?)\s*\.?$/i);
  if (!match) return details;

  const count = Number(match[1] || 1);
  const decision = match[2].toLowerCase() === 'approved' ? 'approve' : 'reject';
  try {
    const rawSubmission = match[3].trim();
    const arrayStart = rawSubmission.indexOf('[');
    const arrayEnd = rawSubmission.lastIndexOf(']');
    const submission = JSON.parse(
      arrayStart >= 0 && arrayEnd > arrayStart
        ? rawSubmission.slice(arrayStart, arrayEnd + 1)
        : rawSubmission
    ) as unknown;
    if (!Array.isArray(submission)) {
      return formatExamReviewAuditDetails(count, decision, {});
    }
    return formatExamReviewAuditDetails(count, decision, {
      year: typeof submission[1] === 'number' ? submission[1] : undefined,
      term: typeof submission[2] === 'string' ? submission[2] : undefined,
      examType: typeof submission[3] === 'string' ? submission[3] : undefined,
      classLevel: typeof submission[4] === 'string' ? submission[4] : undefined,
      stream: typeof submission[5] === 'string' ? submission[5] : undefined,
      subjectName: typeof submission[7] === 'string' ? submission[7] : undefined
    });
  } catch {
    return formatExamReviewAuditDetails(count, decision, {});
  }
};

export const formatAuditLogDetails = (action: string, details: string): string => {
  const formattedReview = formatLegacyExamReviewAuditDetails(details);
  if (formattedReview !== details) return formattedReview;
  if (/[0-9a-f]{8}-[0-9a-f-]{27,}/i.test(details)
    || /\b(?:school_id|record_id|submissionid|collection|payload)\b/i.test(details)) {
    return `${action.replace(/^(Exam marks|Teacher marks)/i, 'Marks')}.`;
  }
  return details;
};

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

  const combinationSubjects = getCombinationSubjectNames(student);
  if (combinationSubjects.length
    && !isTanzaniaCombinationSubject(student.combination || '', record.subjectName)) {
    return recalculateStudentDivision(student);
  }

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
