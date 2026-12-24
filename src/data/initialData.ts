import { NotificationItem, PaymentTransaction, SchoolInfo, Student, TeacherStaff, User, FeeStructureItem } from '../types';

export const INITIAL_USERS: User[] = [];
export const INITIAL_STUDENTS: Student[] = [];
export const INITIAL_STAFF: TeacherStaff[] = [];
export const INITIAL_FEE_STRUCTURE: FeeStructureItem[] = [];
export const INITIAL_TRANSACTIONS: PaymentTransaction[] = [];
export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_SCHOOL: SchoolInfo = {
  id: 'school-unconfigured',
  name: '',
  regNumber: '',
  nectaCentreNo: '',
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
  streams: []
};
