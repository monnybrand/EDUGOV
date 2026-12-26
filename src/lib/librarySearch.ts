import type { Student } from '../types';

export type LibraryStudentSearchRecord = Pick<
  Student,
  'id' | 'firstName' | 'middleName' | 'lastName' | 'admissionNumber' | 'classLevel' | 'stream'
>;

export const searchLibraryStudents = (
  students: LibraryStudentSearchRecord[],
  query: string,
  limit = 10
): LibraryStudentSearchRecord[] => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return [];

  return students
    .filter(student =>
      `${student.firstName} ${student.middleName || ''} ${student.lastName} ${student.admissionNumber} ${student.classLevel} ${student.stream}`
        .toLowerCase()
        .includes(normalizedQuery)
    )
    .slice(0, limit);
};
