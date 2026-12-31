export type ScreenId =
  | 'login'
  | 'school_registration'
  | 'customer_support'
  | 'system_owner'
  | 'subscription'
  | 'payment_settings'
  | 'school_setup'
  | 'dashboard'
  | 'student_directory'
  | 'student_profile'
  | 'register_student'
  | 'academic_performance'
  | 'academic_marks_review'
  | 'student_progression'
  | 'exam_marks_entry'
  | 'attendance_tracking'
  | 'class_timetable'
  | 'school_calendar'
  | 'finance_overview'
  | 'fee_structure'
  | 'invoicing'
  | 'invoicing_payments'
  | 'ministry_reporting'
  | 'staff_management'
  | 'library'
  | 'security_audit';

export type UserRole =
  | 'admin'
  | 'academic_master'
  | 'owner'
  | 'system_owner'
  | 'teacher'
  | 'bursar'
  | 'receptionist'
  | 'librarian'
  | 'inspector'
  | 'parent'
  | 'student';

export type Language = 'en' | 'sw';

export type PackageName = 'Starter' | 'Growth' | 'Enterprise';

export interface AuditLogEntry {
  id: string;
  action: string;
  details: string;
  actor: string;
  time: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  packageName?: PackageName;
  role: UserRole;
  roleTitle: string;
  avatar: string;
  nidaNumber?: string;
  phone?: string;
  schoolId?: string;
  schoolName?: string;
  studentId?: string; // Linked student for Parent / Student role
}

export interface SchoolInfo {
  id: string;
  name: string;
  logoUrl?: string;
  packageName?: PackageName;
  billingCycle?: 'monthly' | 'yearly';
  subscriptionStatus?: string;
  createdAt?: string;
  trialEndsAt?: string;
  trialStatus?: string;
  trialDaysCarriedOver?: number;
  subscriptionActivatedAt?: string;
  subscriptionEndsAt?: string;
  registrationNumber?: string;
  regNumber?: string;
  examinationCentreNo: string;
  region: string;
  district: string;
  ward: string;
  level: 'Primary' | 'Secondary (O-Level)' | 'High School (A-Level)' | 'Combined O & A Level' | string;
  ownership: 'Government' | 'Private' | 'Faith-Based' | string;
  mediumOfInstruction: 'English' | 'Swahili' | 'Bilingual' | string;
  headOfSchool: string;
  headPhone: string;
  headEmail: string;
  establishedYear: number;
  totalStudents: number;
  totalTeachers: number;
  postalAddress: string;
  motto: string;
  accreditedBy: string;
  status: 'Active' | 'Pending Approval' | 'Audited' | string;
  classLevels: string[];
  availableSubjects?: string[];
  boardingHouses?: string[];
  streams?: string[];
  combinations?: string[];
  classes?: ClassConfiguration[];
  academicTerms?: AcademicTerm[];
  identifierSettings?: SchoolIdentifierSettings;
}

export interface AcademicTerm {
  id: string;
  name: string;
  feeSharePercent: number;
  feeDueDate?: string;
}

export interface SchoolIdentifierSettings {
  studentPrefix: string;
  staffPrefix: string;
  includeYear: boolean;
}

export interface ClassConfiguration {
  id: string;
  name: string;
  stream: string;
  capacity: number;
  maleCapacity?: number;
  femaleCapacity?: number;
}

export type GradeDivision = 'Division I' | 'Division II' | 'Division III' | 'Division IV' | 'Division 0' | 'Not Applicable' | 'Pending';

export interface SubjectGrade {
  subjectCode: string;
  subjectName: string;
  subjectNameSw: string;
  score: number; // 0-100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  points: number; // A=1, B=2, C=3, D=4, F=5
  remarks: string;
  teacherName: string;
}

export interface Student {
  id: string;
  admissionNumber: string;
  linNumber: string; // Learner Identification Number
  nationalIdNumber?: string;
  firstName: string;
  middleName: string;
  lastName: string;
  gender: 'Female' | 'Male';
  dob: string;
  classLevel: string; // e.g. "Form 4"
  stream: string; // e.g. "Science A", "Arts B"
  combination?: string;
  subjectScope?: 'All Subjects' | 'Combination';
  category: 'Day Scholar' | 'Boarder';
  boardingHouse?: string; // e.g. "Kilimanjaro House"
  avatar: string;
  dateEnrolled: string;
  status: 'Active' | 'Transferred' | 'Graduated' | 'Suspended';
  
  // Guardian / Parent
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string;
  guardianOccupation: string;
  residentialAddress: string;
  region: string;

  // Medical / Special Needs
  specialNeeds?: string;
  medicalConditions?: string;
  emergencyContact: string;

  // Academic Summary
  currentGpa: number;
  rankInClass: number;
  totalStudentsInClass: number;
  projectedDivision: GradeDivision;
  projectedPoints: number;
  subjects: SubjectGrade[];

  // Attendance
  attendanceRate: number; // percentage e.g. 96.4
  daysPresent: number;
  daysAbsent: number;
  daysExcused: number;

  // Financial Summary
  totalFeesInvoiced: number; // in TZS
  totalFeesPaid: number; // in TZS
  balanceDue: number; // in TZS
  feeStatus: 'Cleared' | 'Partial' | 'Arrears' | 'Pending';
  gepgControlNumber: string;

  // Conduct
  conductGrade: 'A' | 'B' | 'C' | 'D' | 'Pending';
  extracurricular: string[];
  headmasterRemarks: string;
  progressionHistory?: StudentProgressionEntry[];
}

export interface StudentProgressionEntry {
  sourceYear: number;
  targetYear: number;
  fromClass: string;
  toClass?: string;
  action: 'Promoted' | 'Graduated';
  examType: ExamRecord['examType'];
  term: ExamRecord['term'];
  averageScore: number;
  completedAt: string;
  completedBy: string;
}

export type SchoolWeekday = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

export interface TimetableEntry {
  id: string;
  day: SchoolWeekday;
  startTime: string;
  endTime: string;
  classLevel: string;
  subject: string;
  teacherName: string;
  room: string;
}

export type SchoolCalendarCategory = 'Term' | 'Holiday' | 'Examination' | 'Meeting' | 'School Event' | 'Other';

export interface SchoolCalendarEvent {
  id: string;
  title: string;
  category: SchoolCalendarCategory;
  startDate: string;
  endDate: string;
  description: string;
}

export interface ExamRecord {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  stream: string;
  subjectCode: string;
  subjectName: string;
  examType: 'Midterm 1' | 'Terminal 1' | 'Midterm 2' | 'Annual / Mock';
  term: string;
  year: number;
  continuousAssessment: number; // /30
  finalExamScore: number; // /70
  totalScore: number; // /100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  points: number;
  teacherRemarks: string;
  enteredBy: string;
  updatedAt: string;
  status: 'Draft' | 'Pending Approval' | 'Rejected' | 'Published';
  submissionId?: string;
  submittedById?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
}

export interface AttendanceRecord {
  id: string;
  date: string;
  classLevel: string;
  stream: string;
  session: 'Morning Assembly' | 'Afternoon Class';
  studentId: string;
  studentName: string;
  admissionNumber: string;
  status: 'Present' | 'Absent' | 'Excused' | 'Dispensary';
  reason?: string;
  smsSentToParent: boolean;
  markedBy: string;
}

export interface LibraryBook {
  id: string;
  title: string;
  author: string;
  isbn?: string;
  category: string;
  totalCopies: number;
  availableCopies: number;
  shelfLocation: string;
  status: 'Available' | 'Limited' | 'Unavailable';
  addedAt: string;
}

export interface LibraryLoan {
  id: string;
  bookId: string;
  bookTitle: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  issuedAt: string;
  dueAt: string;
  returnedAt?: string;
  fineTzs: number;
  status: 'Borrowed' | 'Overdue' | 'Returned';
  issuedBy: string;
}

export interface FeeItem {
  id: string;
  category: 'Boarder' | 'Day Scholar';
  name: string;
  nameSw: string;
  amountTzs: number;
  frequency: 'Annual' | 'Per Term' | 'Once-off';
  isMandatory: boolean;
  applicableGrades: string[];
}

export interface FeeStructure {
  totalBoarderFee: number;
  totalDayScholarFee: number;
  boarderItems: FeeItem[];
  dayScholarItems: FeeItem[];
}

export interface FeeStructureItem {
  id: string;
  name: string;
  nameSw: string;
  category: 'Tuition' | 'Boarding' | 'Examination' | 'Development' | 'Uniforms & Material' | 'Other';
  classLevels: string[]; // e.g. ["Form 1", "Form 2", "Form 3", "Form 4"]
  classAmountsTzs?: Record<string, number>;
  appliesTo: 'All' | 'Boarders Only' | 'Day Scholars Only' | 'Form 4 & 6 Candidates';
  amountTzs: number;
  frequency?: 'Annual' | 'Per Term' | 'Once-off';
  isMandatory: boolean;
  termSplit: Record<string, number>;
  description: string;
}

export interface InvoiceItem {
  feeItemId?: string;
  name?: string;
  description?: string;
  amountTzs: number;
  termAmountsTzs?: Record<string, number>;
}

export interface InvoiceInstallment {
  termId: string;
  term: string;
  dueDate: string;
  amountTzs: number;
  paidAmountTzs: number;
  balanceTzs: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  academicYear: string;
  term: string;
  dateIssued?: string;
  issuedDate?: string;
  dueDate: string;
  items: InvoiceItem[];
  amountTzs: number;
  totalAmountTzs?: number;
  paidAmountTzs: number;
  balanceTzs: number;
  gepgControlNumber: string;
  status: 'Paid' | 'Partially Paid' | 'Partial' | 'Unpaid' | 'Overdue';
  billingKind?: 'automatic' | 'supplemental' | 'manual';
  billingYear?: number;
  installments?: InvoiceInstallment[];
}

export interface PaymentTransaction {
  id: string;
  receiptNumber: string;
  invoiceId: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  classLevel: string;
  amountTzs: number;
  paymentMethod: 'GePG Portal' | 'M-Pesa' | 'Airtel Money' | 'Tigo Pesa' | 'CRDB SimBanking' | 'NMB Bank' | string;
  transactionReference: string; // e.g. MPESA-QK8712984
  gepgControlNumber: string;
  date: string;
  payerName: string;
  payerPhone: string;
  status: 'Verified' | 'Pending Reconciliation' | 'Reversed' | string;
  collectedBy: string;
  remarks: string;
}

export type Transaction = PaymentTransaction;

export interface StaffMember {
  id: string;
  staffNumber?: string;
  tscNumber: string;
  fullName: string;
  gender: 'Female' | 'Male' | string;
  qualification: string;
  specialization?: string;
  assignedSubjects: string[];
  role: string;
  phone: string;
  email: string;
  avatar: string;
  systemRole?: 'Teacher' | 'Accountant' | 'Receptionist' | 'Head of School' | 'Academic Master' | 'Discipline Master' | 'ICT Admin' | string;
  username?: string;
  password?: string;
  accountStatus?: 'Active' | 'Disabled' | 'Pending';
  accessPermissions?: string[];
}

export interface TeacherStaff {
  id: string;
  staffNumber?: string;
  tscNumber: string; // Teachers' Service Commission #
  fullName: string;
  gender: 'Female' | 'Male';
  qualification: 'Master of Education' | 'Bachelor with Education' | 'Diploma in Secondary Ed' | 'Postgraduate Diploma' | string;
  specialization: string; // e.g. "Physics & Mathematics"
  teachingSubjects: string[];
  assignedClasses: string[];
  teachingAssignments?: TeacherTeachingAssignment[];
  classTeacherClasses?: string[];
  role: 'Teacher' | 'Accountant' | 'Receptionist' | 'Head of School' | 'Academic Master' | 'Discipline Master' | 'Head of Department' | 'Senior Teacher' | 'Chief Bursar' | 'ICT Administrator' | string;
  phone: string;
  email: string;
  employmentDate: string;
  avatar: string;
  status: 'Active' | 'On Leave' | 'Seconded' | string;
  systemRole?: 'Teacher' | 'Accountant' | 'Receptionist' | 'Head of School' | 'Academic Master' | 'Discipline Master' | 'ICT Admin' | string;
  username?: string;
  password?: string;
  accountStatus?: 'Active' | 'Disabled' | 'Pending';
  accessPermissions?: string[];
}

export interface TeacherTeachingAssignment {
  className: string;
  subjectName: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'alert';
  time?: string;
  read?: boolean;
  linkScreen?: ScreenId;
}
