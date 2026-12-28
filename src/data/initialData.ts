import { NotificationItem, PaymentTransaction, SchoolInfo, Student, TeacherStaff, User, FeeStructureItem } from '../types';
import { DEFAULT_ACADEMIC_TERMS, DEFAULT_IDENTIFIER_SETTINGS } from '../lib/schoolSettings';

export const INITIAL_USERS: User[] = [];
export const INITIAL_STUDENTS: Student[] = [];
export const INITIAL_STAFF: TeacherStaff[] = [];
export const INITIAL_FEE_STRUCTURE: FeeStructureItem[] = [];
export const INITIAL_TRANSACTIONS: PaymentTransaction[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_SCHOOL: SchoolInfo = {
  id: 'school-unconfigured',
  name: '',
  packageName: 'Starter',
  regNumber: '',
  examinationCentreNo: '',
  region: '',
  district: '',
  ward: '',
  level: 'Secondary (O-Level)',
  ownership: 'Private',
  mediumOfInstruction: 'Bilingual',
  headOfSchool: '',
  headPhone: '',
  headEmail: '',
  establishedYear: 0,
  totalStudents: 0,
  totalTeachers: 0,
  postalAddress: '',
  motto: '',
  accreditedBy: '',
  status: 'Pending Approval',
  classLevels: [],
  boardingHouses: [],
  streams: [],
  combinations: [],
  classes: [],
  academicTerms: DEFAULT_ACADEMIC_TERMS,
  identifierSettings: DEFAULT_IDENTIFIER_SETTINGS
};

export const TANZANIA_EDUCATION_LEVELS = [
  'Nursery / Pre-primary',
  'Pre-primary and Primary',
  'Primary',
  'Secondary (O-Level)',
  'High School (A-Level)',
  'Primary and Secondary',
  'Primary, O-Level and A-Level',
  'Pre-primary, Primary and Secondary',
  'Combined O & A Level',
  'Nursery, Primary and Secondary',
  'All Levels',
  'Other / Custom'
] as const;

export const TANZANIA_STREAM_OPTIONS = [
  'General',
  'Science',
  'Arts',
  'Commercial',
  'Technical',
  'Science A',
  'Arts B',
  'Business',
  'Computer Studies'
] as const;

export const TANZANIA_A_LEVEL_COMBINATIONS = [
  'PCM',
  'PCB',
  'PGM',
  'HGL',
  'HGE',
  'HGK',
  'EGM',
  'HKL',
  'CBG',
  'CBA',
  'ECA'
] as const;
