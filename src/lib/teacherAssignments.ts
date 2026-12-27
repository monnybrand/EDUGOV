import type { Student, TeacherStaff, User } from '../types';

export type TeacherAssignmentScope = {
  assignedClasses: string[];
  teachingSubjects: string[];
  classTeacherClasses: string[];
};

export const getTeacherAssignmentScope = (
  currentUser: User | null,
  staff: TeacherStaff[]
): TeacherAssignmentScope => {
  if (!currentUser || currentUser.role !== 'teacher') {
    return { assignedClasses: [], teachingSubjects: [], classTeacherClasses: [] };
  }
  const member = staff.find(item =>
    item.email?.trim().toLowerCase() === currentUser.email.trim().toLowerCase()
  );
  return {
    assignedClasses: member?.assignedClasses || [],
    teachingSubjects: member?.teachingSubjects || [],
    classTeacherClasses: member?.classTeacherClasses || []
  };
};

export const matchesAssignedClass = (
  student: Student,
  assignedClasses: string[]
): boolean => {
  if (!assignedClasses.length) return false;
  const fullClass = `${student.classLevel} ${student.stream}`.trim();
  return assignedClasses.some(assigned => {
    const normalized = assigned.trim();
    return normalized === student.classLevel
      || normalized === fullClass
      || normalized === student.stream;
  });
};

export const matchesTeachingSubject = (
  subjectName: string,
  teachingSubjects: string[]
): boolean => teachingSubjects.some(subject =>
  subjectName.toLowerCase().startsWith(subject.trim().toLowerCase())
);

export const getTeacherSubjectOptions = (
  availableSubjects: string[],
  teachingSubjects: string[]
): string[] => Array.from(new Set(teachingSubjects.flatMap(assignedSubject => {
  const matches = availableSubjects.filter(subject => matchesTeachingSubject(subject, [assignedSubject]));
  return matches.length ? matches : [assignedSubject.trim()];
}).filter(Boolean)));
