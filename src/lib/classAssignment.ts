import { ClassConfiguration, Student } from '../types';

export type AssignmentResult = {
  className: string | null;
  reason?: string;
};

export const assignStudentToClass = (
  classes: ClassConfiguration[],
  students: Student[],
  gender: 'Female' | 'Male',
  stream: string
): AssignmentResult => {
  const eligible = classes.filter(configuration =>
    !configuration.stream ||
    !stream ||
    configuration.stream === stream
  );

  if (!eligible.length) {
    return { className: null, reason: 'No class is configured for this stream.' };
  }

  const ranked = eligible.map(configuration => {
    const enrolled = students.filter(student => student.classLevel === configuration.name);
    const maleCount = enrolled.filter(student => student.gender === 'Male').length;
    const femaleCount = enrolled.filter(student => student.gender === 'Female').length;
    const genderCount = gender === 'Male' ? maleCount : femaleCount;
    const genderLimit = gender === 'Male'
      ? configuration.maleCapacity
      : configuration.femaleCapacity;

    return {
      configuration,
      totalCount: enrolled.length,
      genderCount,
      genderLimit,
      hasCapacity: enrolled.length < configuration.capacity
        && (!genderLimit || genderCount < genderLimit)
    };
  }).filter(candidate => candidate.hasCapacity);

  if (!ranked.length) {
    return { className: null, reason: 'All eligible classes are full.' };
  }

  ranked.sort((left, right) => {
    if (left.genderCount !== right.genderCount) return left.genderCount - right.genderCount;
    if (left.totalCount !== right.totalCount) return left.totalCount - right.totalCount;
    return left.configuration.name.localeCompare(right.configuration.name);
  });

  return { className: ranked[0].configuration.name };
};
