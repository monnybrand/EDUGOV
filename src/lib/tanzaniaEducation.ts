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
