import type { SchoolInfo, Student, TeacherStaff, TeacherTeachingAssignment, User } from '../types';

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
  const teachingAssignments = member?.teachingAssignments || [];
  return {
    assignedClasses: teachingAssignments.length
      ? Array.from(new Set(teachingAssignments.map(assignment => assignment.className)))
      : member?.assignedClasses || [],
    teachingSubjects: teachingAssignments.length
      ? Array.from(new Set(teachingAssignments.map(assignment => assignment.subjectName)))
      : member?.teachingSubjects || [],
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

export const getTeacherSubjectsForClass = (
  className: string,
  assignments: TeacherTeachingAssignment[],
  legacySubjects: string[]
): string[] => {
  if (!assignments.length) return legacySubjects;
  return Array.from(new Set(assignments
    .filter(assignment => assignment.className === className)
    .map(assignment => assignment.subjectName)
    .filter(Boolean)));
};

export const getSchoolClassOptions = (school: Pick<SchoolInfo, 'classes' | 'classLevels' | 'streams'>): string[] => {
  const configuredClasses = school.classes?.length
    ? school.classes.map(configuration => ({
        name: configuration.name,
        streams: configuration.stream ? [configuration.stream] : school.streams || []
      }))
    : (school.classLevels || []).map(name => ({ name, streams: school.streams || [] }));

  return Array.from(new Set(configuredClasses.flatMap(configuration =>
    configuration.streams.length
      ? configuration.streams.map(stream => `${configuration.name} ${stream}`.trim())
      : [configuration.name.trim()]
  ).filter(Boolean)));
};
