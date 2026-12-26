import type { AcademicTerm, ExamRecord, SchoolIdentifierSettings } from '../types';

export const DEFAULT_ACADEMIC_TERMS: AcademicTerm[] = [
  { id: 'term-1', name: 'Term 1', feeSharePercent: 50, feeDueDate: '10 January' },
  { id: 'term-2', name: 'Term 2', feeSharePercent: 30, feeDueDate: '05 May' },
  { id: 'term-3', name: 'Term 3', feeSharePercent: 20, feeDueDate: '01 September' }
];

export const DEFAULT_IDENTIFIER_SETTINGS: SchoolIdentifierSettings = {
  studentPrefix: 'STU',
  staffPrefix: 'STAFF',
  includeYear: true
};

export const getAcademicTerms = (terms?: AcademicTerm[]): AcademicTerm[] =>
  terms?.length ? terms : DEFAULT_ACADEMIC_TERMS;

export const getIdentifierSettings = (
  settings?: Partial<SchoolIdentifierSettings>
): SchoolIdentifierSettings => ({
  ...DEFAULT_IDENTIFIER_SETTINGS,
  ...settings
});

export const formatSchoolIdentifierExample = (
  prefix: string,
  includeYear: boolean,
  year = new Date().getFullYear()
): string => {
  const normalizedPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'PREFIX';
  return [normalizedPrefix, ...(includeYear ? [String(year)] : []), 'XXXXXXXXXXXX'].join('-');
};

export const createSchoolIdentifier = (
  prefix: string,
  includeYear: boolean,
  existingIdentifiers: string[],
  now = new Date(),
  createRandomPart = () => {
    const uuid = globalThis.crypto?.randomUUID?.();
    if (!uuid) throw new Error('Secure ID generation is unavailable. Use a supported, secure browser.');
    return uuid.replace(/-/g, '').slice(0, 12).toUpperCase();
  }
): string => {
  const normalizedPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!normalizedPrefix) throw new Error('Set a valid ID prefix in School & Academic Settings first.');

  const used = new Set(existingIdentifiers.map(identifier => identifier.trim().toUpperCase()));
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const parts = [normalizedPrefix];
    if (includeYear) parts.push(String(now.getFullYear()));
    parts.push(createRandomPart().toUpperCase());
    const candidate = parts.join('-');
    if (!used.has(candidate)) return candidate;
  }

  throw new Error('Could not generate a unique school ID. Please try again.');
};

export interface AssessmentChoice {
  key: string;
  label: string;
  term: string;
  examType: ExamRecord['examType'];
  year: number;
}

const assessmentTypes: ExamRecord['examType'][] = [
  'Terminal 1',
  'Midterm 1',
  'Midterm 2',
  'Annual / Mock'
];

export const buildAssessmentChoices = (
  terms: AcademicTerm[],
  year = new Date().getFullYear()
): AssessmentChoice[] => terms.flatMap(term =>
  assessmentTypes.map(examType => ({
    key: `${term.id}::${examType}::${year}`,
    label: `${term.name} ${examType === 'Terminal 1' ? 'Terminal' : examType} ${year}`,
    term: term.name,
    examType,
    year
  }))
);

export const buildFeeTermSplit = (terms: AcademicTerm[]): Record<string, number> =>
  Object.fromEntries(terms.map(term => [term.id, term.feeSharePercent]));

export const allocateEqualTermShares = (count: number): number[] => {
  if (count < 1) return [];
  const base = Math.floor(100 / count);
  const remainder = 100 - base * count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
};
