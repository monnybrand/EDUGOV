const A_LEVEL_CORE_SUBJECTS = ['General Studies', 'Basic Applied Mathematics'];

const A_LEVEL_COMBINATION_SUBJECTS: Record<string, string[]> = {
  PCM: ['Physics', 'Chemistry', 'Advanced Mathematics'],
  PCB: ['Physics', 'Chemistry', 'Biology'],
  PGM: ['Physics', 'Geography', 'Advanced Mathematics'],
  HGL: ['History', 'Geography', 'English Language'],
  HGE: ['History', 'Geography', 'Economics'],
  HGK: ['History', 'Geography', 'Kiswahili'],
  EGM: ['Economics', 'Geography', 'Advanced Mathematics'],
  HKL: ['History', 'Kiswahili', 'English Language'],
  CBG: ['Chemistry', 'Biology', 'Geography'],
  CBA: ['Chemistry', 'Biology', 'Agriculture'],
  ECA: ['Economics', 'Commerce', 'Accountancy']
};

export const getTanzaniaCombinationSubjects = (combination: string): string[] => {
  const subjects = A_LEVEL_COMBINATION_SUBJECTS[combination.trim().toUpperCase()];
  return subjects ? [...A_LEVEL_CORE_SUBJECTS, ...subjects] : [];
};

export const isTanzaniaCombinationSubject = (combination: string, subjectName: string): boolean => {
  const normalizedSubject = subjectName.trim().toLowerCase().replace(/\s+/g, ' ');
  return getTanzaniaCombinationSubjects(combination).some(subject =>
    subject.toLowerCase().replace(/\s+/g, ' ') === normalizedSubject
  );
};

export const isTanzaniaFormFourClass = (classLevel: string): boolean =>
  /^form\s*4(?:\s|$)/i.test(classLevel.trim());

export const getTanzaniaClassLevels = (level: string): string[] => {
  const normalizedLevel = level.toLowerCase();
  const allLevels = normalizedLevel.includes('all levels');
  const hasNursery = allLevels || normalizedLevel.includes('nursery') || normalizedLevel.includes('pre-primary');
  const hasPrimary = allLevels || normalizedLevel.replaceAll('pre-primary', '').includes('primary');
  const hasSecondary = allLevels
    || normalizedLevel.includes('secondary')
    || normalizedLevel.includes('o-level')
    || normalizedLevel.includes('combined o & a level');
  const hasHighSchool = allLevels
    || normalizedLevel.includes('high school')
    || normalizedLevel.includes('a-level')
    || normalizedLevel.includes('combined o & a level');

  return [
    ...(hasNursery ? ['Pre-primary'] : []),
    ...(hasPrimary ? Array.from({ length: 7 }, (_, index) => `Standard ${index + 1}`) : []),
    ...(hasSecondary ? Array.from({ length: 4 }, (_, index) => `Form ${index + 1}`) : []),
    ...(hasHighSchool ? ['Form 5', 'Form 6'] : [])
  ];
};
