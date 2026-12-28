const PRIMARY_SUBJECTS = [
  'Kiswahili',
  'English',
  'Mathematics',
  'Science and Technology',
  'Social Studies',
  'Civic and Moral Education',
  'Vocational Skills',
  'Arts and Sports',
  'Religious Education',
  'Arabic'
];

const O_LEVEL_SUBJECTS = [
  'Kiswahili',
  'English Language',
  'Basic Mathematics',
  'Additional Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Geography',
  'History',
  'Civics',
  'Commerce',
  'Bookkeeping',
  'Agriculture',
  'Computer Studies',
  'Information and Computer Studies',
  'Literature in English',
  'Food and Nutrition',
  'Home Economics',
  'Technical Drawing',
  'Engineering Science',
  'Building Construction',
  'Electrical Engineering',
  'Fine Art',
  'Music',
  'French',
  'Arabic',
  'Chinese',
  'Bible Knowledge',
  'Islamic Knowledge',
  'Sports and Physical Education'
];

const A_LEVEL_SUBJECTS = [
  'General Studies',
  'Basic Applied Mathematics',
  'Advanced Mathematics',
  'Biology',
  'Chemistry',
  'Physics',
  'Geography',
  'History',
  'Kiswahili',
  'English Language',
  'Literature in English',
  'Economics',
  'Commerce',
  'Accountancy',
  'Computer Science',
  'Agriculture',
  'Food and Human Nutrition',
  'Fine Art',
  'Music',
  'French',
  'Arabic',
  'Chinese',
  'Bible Knowledge',
  'Islamic Knowledge'
];

export const getTanzaniaSubjects = (level: string): string[] => {
  const normalizedLevel = level.toLowerCase();
  const hasPrimary = normalizedLevel.includes('primary');
  const hasSecondary = normalizedLevel.includes('secondary') || normalizedLevel.includes('o-level');
  const hasHighSchool = normalizedLevel.includes('high school') || normalizedLevel.includes('a-level');
  const subjects = [
    ...(hasPrimary ? PRIMARY_SUBJECTS : []),
    ...(hasSecondary ? O_LEVEL_SUBJECTS : []),
    ...(hasHighSchool ? A_LEVEL_SUBJECTS : [])
  ];
  if (!subjects.length && normalizedLevel.includes('combined')) {
    return Array.from(new Set([...O_LEVEL_SUBJECTS, ...A_LEVEL_SUBJECTS]));
  }
  if (!subjects.length && normalizedLevel === 'primary') return [...PRIMARY_SUBJECTS];
  if (!subjects.length && normalizedLevel === 'secondary (o-level)') return [...O_LEVEL_SUBJECTS];
  if (!subjects.length && normalizedLevel === 'high school (a-level)') return [...A_LEVEL_SUBJECTS];
  return Array.from(new Set(subjects));
};
