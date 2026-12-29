import type { SchoolInfo, Student, TeacherStaff, TeacherTeachingAssignment, User } from '../types';

export type TeacherAssignmentScope = {
  assignedClasses: string[];
  teachingSubjects: string[];
  classTeacherClasses: string[];
};

export const getTeacherAssignmentScope = (
  currentUser: User | null,
  staff: TeacherStaff[],
  configuredClassLevels: string[] = []
): TeacherAssignmentScope => {
  if (!currentUser) return { assignedClasses: [], teachingSubjects: [], classTeacherClasses: [] };
  const member = staff.find(item =>
    item.email?.trim().toLowerCase() === currentUser.email.trim().toLowerCase()
  );
  const teachingAssignments = member?.teachingAssignments || [];
  const normalizeAssignedClasses = (classes: string[]) => Array.from(new Set(classes.map(className =>
    getClassLevelFromAssignment(className, configuredClassLevels)
  )));
  return {
    assignedClasses: teachingAssignments.length
      ? normalizeAssignedClasses(teachingAssignments.map(assignment => assignment.className))
      : normalizeAssignedClasses(member?.assignedClasses || []),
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

export const matchesTeacherScope = (
  student: Pick<Student, 'classLevel' | 'stream'>,
  scope: TeacherAssignmentScope
): boolean => matchesAssignedClass(student, scope.assignedClasses)
  || matchesAssignedClass(student, scope.classTeacherClasses);

export const isTeachingUser = (
  currentUser: User | null,
  staff: TeacherStaff[]
): boolean => currentUser?.role === 'teacher'
  || (currentUser?.role === 'academic_master' && (
    hasTeachingAssignments(currentUser, staff)
    || getTeacherAssignmentScope(currentUser, staff).classTeacherClasses.length > 0
  ));

export const matchesAssignedClass = (
  student: Pick<Student, 'classLevel' | 'stream'>,
  assignedClasses: string[]
): boolean => matchesClassAssignment(student.classLevel, student.stream, assignedClasses);

const normalizeClassName = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

export const sameClassLocation = (
  classLevel: string,
  stream: string,
  otherClassLevel: string,
  otherStream: string
): boolean => normalizeClassName(classLevel) === normalizeClassName(otherClassLevel)
  && normalizeClassName(stream) === normalizeClassName(otherStream);

export const matchesClassAssignment = (
  classLevel: string,
  stream: string,
  assignedClasses: string[]
): boolean => {
  if (!assignedClasses.length) return false;
  const fullClass = `${classLevel} ${stream}`.trim();
  return assignedClasses.some(assigned => {
    const normalized = normalizeClassName(assigned);
    return normalized === normalizeClassName(classLevel)
      || normalized === normalizeClassName(fullClass);
  });
};

export const getSchoolClassLevelOptions = (
  school: Pick<SchoolInfo, 'classes' | 'classLevels'>,
  additionalClassLevels: string[] = []
): string[] => {
  const classLevels = Array.isArray(school.classLevels) ? school.classLevels : [];
  const configuredClasses = Array.isArray(school.classes)
    ? school.classes.map(configuration => configuration?.name)
    : [];
  return Array.from(new Set([
    ...classLevels,
    ...configuredClasses,
    ...additionalClassLevels
  ].filter((level): level is string => typeof level === 'string')
    .map(level => level.trim())
    .filter(Boolean)));
};

export const getClassLevelFromAssignment = (
  className: string,
  classLevels: string[]
): string => {
  const normalizedClass = normalizeClassName(className);
  const matchingLevel = [...classLevels]
    .sort((left, right) => right.length - left.length)
    .find(level => {
      const normalizedLevel = normalizeClassName(level);
      return normalizedClass === normalizedLevel || normalizedClass.startsWith(`${normalizedLevel} `);
    });
  return matchingLevel || className.trim();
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
    .filter(assignment => {
      const selectedClass = normalizeClassName(className);
      const assignedClass = normalizeClassName(assignment.className);
      return selectedClass === assignedClass
        || selectedClass.startsWith(`${assignedClass} `)
        || assignedClass.startsWith(`${selectedClass} `);
    })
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
