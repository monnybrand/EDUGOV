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
  if (!currentUser) return { assignedClasses: [], teachingSubjects: [], classTeacherClasses: [] };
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

export const hasTeachingAssignments = (
  currentUser: User | null,
  staff: TeacherStaff[]
): boolean => {
  const scope = getTeacherAssignmentScope(currentUser, staff);
  return scope.assignedClasses.length > 0 && scope.teachingSubjects.length > 0;
};

export const isTeachingUser = (
  currentUser: User | null,
  staff: TeacherStaff[]
): boolean => currentUser?.role === 'teacher'
  || (currentUser?.role === 'academic_master' && hasTeachingAssignments(currentUser, staff));

export const matchesAssignedClass = (
  student: Student,
  assignedClasses: string[]
): boolean => {
  if (!assignedClasses.length) return false;
  const fullClass = `${student.classLevel} ${student.stream}`.trim();
  const normalizedClass = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();
  return assignedClasses.some(assigned => {
    const normalized = normalizedClass(assigned);
    return normalized === normalizedClass(student.classLevel)
      || normalized === normalizedClass(fullClass)
      || normalized === normalizedClass(student.stream);
  });
};

export const getTeacherClassLevels = (
  assignedClasses: string[],
  configuredClassLevels: string[]
): string[] => Array.from(new Set(assignedClasses.map(assigned => {
  const normalizedAssignment = assigned.trim().replace(/\s+/g, ' ').toLowerCase();
  const configuredLevel = configuredClassLevels.find(level => {
    const normalizedLevel = level.trim().replace(/\s+/g, ' ').toLowerCase();
    return normalizedAssignment === normalizedLevel || normalizedAssignment.startsWith(`${normalizedLevel} `);
  });
  if (configuredLevel) return configuredLevel;
  return assigned.match(/^(?:form|standard)\s+\d+/i)?.[0] || assigned.trim();
}).filter(Boolean)));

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
