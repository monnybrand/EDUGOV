import type { LibraryLoan, Student } from '../types';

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

export const getCurrentLibraryLoan = (loan: LibraryLoan, now = new Date()): LibraryLoan => {
  if (loan.status === 'Returned') return loan;
  const dueAt = new Date(`${loan.dueAt}T23:59:59`).getTime();
  if (!Number.isFinite(dueAt) || dueAt >= now.getTime()) return loan;

  const overdueDays = Math.floor((now.getTime() - dueAt) / 86400000);
  return {
    ...loan,
    status: 'Overdue',
    fineTzs: Math.max(loan.fineTzs || 0, overdueDays * 500)
  };
};
