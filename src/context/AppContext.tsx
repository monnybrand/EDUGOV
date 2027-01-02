import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { Session } from '@supabase/supabase-js';
import { 
  ScreenId, 
  User, 
  UserRole,
  SchoolInfo, 
  Student, 
  TeacherStaff, 
  FeeStructureItem, 
  PaymentTransaction, 
  Invoice,
  NotificationItem, 
  Language,
  AttendanceRecord,
  ExamRecord,
  LibraryBook,
  LibraryLoan,
  TimetableEntry,
  SchoolCalendarEvent,
  AuditLogEntry
} from '../types';
import { 
  INITIAL_SCHOOL, 
  INITIAL_STUDENTS, 
  INITIAL_STAFF, 
  INITIAL_FEE_STRUCTURE, 
  INITIAL_TRANSACTIONS, 
  INITIAL_NOTIFICATIONS 
} from '../data/initialData';
import { supabase } from '../lib/supabase';
import { apiFetch } from '../lib/api';
import { hasSchoolEntitlement, isSchoolSubscriptionActive, normalizePackageName, type Entitlement } from '../lib/packages';
import { hasSystemOwnerRole, requiresPortalPasswordChange } from '../lib/platformAccess';
import { validateSchoolAccountRegistration } from '../lib/authValidation';
import {
  ROLE_PERMISSIONS as SHARED_ROLE_PERMISSIONS,
  ROLE_DEFAULT_SCREENS as SHARED_ROLE_DEFAULT_SCREENS,
  ROLE_SCHOOL_RECORD_COLLECTIONS,
  canEditStudentRecord
} from '../lib/roles';
import type { SchoolRecordCollection } from '../lib/roles';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, getTeacherClassLevels, hasTeachingAssignments, isTeachingUser, matchesAssignedClass, matchesTeacherScope, matchesTeachingSubject } from '../lib/teacherAssignments';
import { applyPublishedExamRecord, recalculateStudentDivision } from '../lib/examReview';
import {
  applyPaymentToInvoice,
  reconcileAnnualStudentInvoices,
  summarizeStudentFeesFromInvoices
} from '../lib/feeBilling';
import { getAcademicTerms } from '../lib/schoolSettings';
import { getInactivityStatus, SESSION_IDLE_TIMEOUT_MS, SESSION_WARNING_LEAD_MS } from '../lib/sessionTimeout';
import { reportPublicSecurityActivity, reportSchoolSecurityActivity } from '../lib/securityActivity';
import type { SchoolSecurityActivity } from '../lib/securityActivityEvents';

const legacyDemoStorageKeys = [
  'sims-demo-school-v1',
  'sims-demo-students-v1',
  'sims-demo-staff-v1',
  'sims-demo-fees-v1',
  'sims-demo-transactions-v1',
  'sims-demo-invoices-v1',
  'sims-demo-attendance-v1',
  'sims-demo-exams-v1'
];
const legacyLocalStorageKeys = [
  'sims-local-school-v1',
  'sims-local-students-v1',
  'sims-local-staff-v1',
  'sims-local-fees-v1',
  'sims-local-transactions-v1',
  'sims-local-invoices-v1',
  'sims-local-attendance-v1',
  'sims-local-exams-v1'
];
const SCHOOL_RECORD_PAGE_SIZE = 100;
const SCREEN_SCHOOL_RECORD_COLLECTIONS: Partial<Record<ScreenId, readonly SchoolRecordCollection[]>> = {
  dashboard: ['students', 'staff', 'transactions', 'examRecords'],
  student_directory: ['students'],
  student_profile: [],
  register_student: ['students', 'staff', 'feeStructure', 'invoices'],
  academic_performance: ['students', 'examRecords', 'attendanceRecords'],
  academic_marks_review: ['students', 'staff', 'examRecords'],
  student_progression: ['students', 'examRecords', 'invoices', 'libraryLoans'],
  exam_marks_entry: ['students', 'staff', 'examRecords'],
  attendance_tracking: ['students', 'staff', 'attendanceRecords'],
  class_timetable: ['students', 'staff', 'classTimetables'],
  school_calendar: ['schoolCalendar'],
  finance_overview: ['students', 'invoices', 'transactions', 'feeStructure'],
  fee_structure: ['students', 'invoices', 'feeStructure'],
  invoicing: ['students', 'invoices', 'feeStructure'],
  invoicing_payments: ['students', 'invoices', 'transactions'],
  ministry_reporting: ['students', 'examRecords', 'attendanceRecords', 'invoices'],
  staff_management: ['staff'],
  library: ['students', 'libraryBooks', 'libraryLoans'],
  security_audit: ['auditLogs']
};

if (typeof window !== 'undefined') {
  try {
    legacyDemoStorageKeys.forEach(key => window.localStorage.removeItem(key));
  } catch {
    // The app can still start cleanly if browser storage is unavailable.
  }
}

export const ROLE_PERMISSIONS = SHARED_ROLE_PERMISSIONS;
export const ROLE_DEFAULT_SCREENS = SHARED_ROLE_DEFAULT_SCREENS;

interface AppContextType {
  // Navigation & User
  activeScreen: ScreenId;
  navigateTo: (screen: ScreenId, studentId?: string) => void;
  goBack: () => void;
  canGoBack: boolean;
  currentUser: User | null;
  authInitializing: boolean;
  authRestoreError: string;
  mustChangePortalPassword: boolean;
  passwordRecoveryMode: boolean;
  setPasswordRecoveryMode: (enabled: boolean) => void;
  databaseStatus: 'connecting' | 'connected' | 'unavailable';
  enterLocalWorkspace: () => void;
  setCurrentUser: (user: User | null) => void;
  loginWithEmail: (email: string, password?: string, restoredSession?: Session) => Promise<{ success: boolean; targetScreen: ScreenId; role: UserRole; error?: string; mustChangePassword?: boolean }>;
  signUpSchoolOwner: (fullName: string, email: string, password: string, schoolName: string) => Promise<{ success: boolean; needsEmailConfirmation: boolean; error?: string }>;
  recordSecurityActivity: (event: SchoolSecurityActivity, schoolId?: string) => Promise<void>;
  logout: () => void;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (enText: string, swText: string) => string;
  isScreenAllowed: (screen: ScreenId, role?: UserRole) => boolean;
  getAllowedScreens: (role?: UserRole) => ScreenId[];
  getDefaultScreenForRole: (role?: UserRole) => ScreenId;

  // School Data
  school: SchoolInfo;
  updateSchool: (data: Partial<SchoolInfo>) => void;

  // Students
  students: Student[];
  studentPageInfo: { total: number; hasMore: boolean; loading: boolean };
  loadMoreStudents: () => Promise<void>;
  selectedStudentId: string;
  selectedStudent: Student | undefined;
  setSelectedStudentId: (id: string) => void;
  addStudent: (student: Omit<Student, 'id'>) => Promise<Student>;
  updateStudent: (id: string, data: Partial<Student>) => Promise<void>;
  updateStudents: (updates: Array<{ id: string; data: Partial<Student> }>) => Promise<void>;

  // Staff
  staff: TeacherStaff[];
  addStaff: (staffMember: Omit<TeacherStaff, 'id'>) => Promise<void>;
  updateStaff: (id: string, data: Partial<TeacherStaff>) => Promise<void>;
  deleteStaff: (id: string) => void;

  // Finance & Fees
  feeStructure: FeeStructureItem[];
  addFeeItem: (item: Omit<FeeStructureItem, 'id'>) => Promise<FeeStructureItem>;
  updateFeeItem: (id: string, item: Omit<FeeStructureItem, 'id'>) => Promise<FeeStructureItem>;
  deleteFeeItem: (id: string) => Promise<void>;
  updateFeeStructure: (items: FeeStructureItem[] | any) => void;
  transactions: PaymentTransaction[];
  invoices: Invoice[];
  addInvoice: (invoice: Invoice) => void;
  recordPayment: (payment: Omit<PaymentTransaction, 'id' | 'receiptNumber'>) => Promise<PaymentTransaction>;

  // Attendance
  attendanceRecords: AttendanceRecord[];
  markAttendance: (records: AttendanceRecord[]) => void;

  // Marks / Exams
  examRecords: ExamRecord[];
  saveExamRecord: (record: ExamRecord) => Promise<boolean>;
  saveExamRecords: (records: ExamRecord[]) => Promise<{ complete: boolean; saved: number; total: number }>;
  reviewExamSubmission: (submissionId: string, decision: 'approve' | 'reject', notes?: string) => Promise<boolean>;

  // Library
  libraryBooks: LibraryBook[];
  libraryLoans: LibraryLoan[];
  saveLibraryBook: (book: LibraryBook) => void;
  deleteLibraryBook: (id: string) => void;
  saveLibraryLoan: (loan: LibraryLoan) => void;

  // School planning
  timetableEntries: TimetableEntry[];
  saveTimetableEntries: (entries: TimetableEntry[]) => Promise<void>;
  deleteTimetableEntry: (id: string) => Promise<void>;
  schoolCalendarEvents: SchoolCalendarEvent[];
  saveSchoolCalendarEvents: (events: SchoolCalendarEvent[]) => Promise<void>;
  deleteSchoolCalendarEvent: (id: string) => Promise<void>;

  // Notifications
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => void;
  dismissNotification: (id: string) => void;
  addNotification: (notification: Omit<NotificationItem, 'id' | 'time' | 'read'>) => string;

  // Active Receipt / Report Modal trigger
  activeReceipt: PaymentTransaction | null;
  setActiveReceipt: (receipt: PaymentTransaction | null) => void;
  activeReportCardStudent: Student | null;
  setActiveReportCardStudent: (student: Student | null) => void;

  auditLogs: AuditLogEntry[];
  addAuditLog: (action: string, details: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

interface NavigationEntry {
  id: number;
  screen: ScreenId;
  studentId: string;
}

const sessionNavigationStorageKey = 'tsms-session-navigation-v1';
const knownScreens: ScreenId[] = [
  'login', 'school_registration', 'customer_support', 'system_owner', 'subscription', 'payment_settings',
  'school_setup', 'dashboard', 'student_directory', 'student_profile', 'register_student',
  'academic_performance', 'academic_marks_review', 'student_progression', 'exam_marks_entry',
  'attendance_tracking', 'class_timetable', 'school_calendar',
  'finance_overview', 'fee_structure', 'invoicing', 'invoicing_payments',
  'ministry_reporting', 'staff_management', 'library', 'security_audit'
];

const getSavedNavigation = (): { screen: ScreenId; studentId: string } | null => {
  try {
    const saved = window.sessionStorage.getItem(sessionNavigationStorageKey);
    if (!saved) return null;
    const parsed = JSON.parse(saved) as { screen?: unknown; studentId?: unknown };
    if (typeof parsed.screen !== 'string' || !knownScreens.includes(parsed.screen as ScreenId)) return null;
    return {
      screen: parsed.screen as ScreenId,
      studentId: typeof parsed.studentId === 'string' ? parsed.studentId : ''
    };
  } catch {
    return null;
  }
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeScreen, setActiveScreen] = useState<ScreenId>('login');
  const [canGoBack, setCanGoBack] = useState(false);
  const navigationStack = useRef<NavigationEntry[]>([{ id: 0, screen: 'login', studentId: '' }]);
  const navigationIndex = useRef(0);
  const nextNavigationId = useRef(1);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const intentionalSignOut = useRef(false);
  const [authInitializing, setAuthInitializing] = useState(Boolean(supabase));
  const [authRestoreError, setAuthRestoreError] = useState('');
  const [mustChangePortalPassword, setMustChangePortalPassword] = useState(false);
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false);
  const passwordRecoveryPending = useRef(false);
  const sessionRestoreStarted = useRef(false);
  const [databaseStatus, setDatabaseStatus] = useState<'connecting' | 'connected' | 'unavailable'>('connecting');
  const [databaseLoaded, setDatabaseLoaded] = useState(false);
  const [language, setLanguage] = useState<Language>('en');
  const [school, setSchool] = useState<SchoolInfo>(INITIAL_SCHOOL);
  const [students, setStudents] = useState<Student[]>(INITIAL_STUDENTS);
  const [studentPageInfo, setStudentPageInfo] = useState({ total: 0, hasMore: false, loading: false });
  const studentPageOffset = useRef(0);
  const studentPageLoading = useRef(false);
  const studentCollectionComplete = useRef(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [staff, setStaff] = useState<TeacherStaff[]>(INITIAL_STAFF);
  const [feeStructure, setFeeStructure] = useState<FeeStructureItem[]>(INITIAL_FEE_STRUCTURE);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>(INITIAL_TRANSACTIONS);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>(INITIAL_NOTIFICATIONS);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [examRecords, setExamRecords] = useState<ExamRecord[]>([]);
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [libraryLoans, setLibraryLoans] = useState<LibraryLoan[]>([]);
  const [timetableEntries, setTimetableEntries] = useState<TimetableEntry[]>([]);
  const [schoolCalendarEvents, setSchoolCalendarEvents] = useState<SchoolCalendarEvent[]>([]);
  const [loadedSchoolCollectionsVersion, setLoadedSchoolCollectionsVersion] = useState(0);
  const loadedSchoolCollections = useRef<{
    key: string;
    collections: Set<SchoolRecordCollection>;
  }>({ key: '', collections: new Set() });
  const loadingSchoolCollections = useRef(new Set<string>());
  const loadedSchoolStudentDetails = useRef(new Set<string>());
  const loadingSchoolStudentDetails = useRef(new Set<string>());

  const updatePasswordRecoveryMode = (enabled: boolean) => {
    passwordRecoveryPending.current = enabled;
    setPasswordRecoveryMode(enabled);
  };
  const [activeReceipt, setActiveReceipt] = useState<PaymentTransaction | null>(null);
  const [activeReportCardStudent, setActiveReportCardStudent] = useState<Student | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  useEffect(() => {
    if (!currentUser || activeScreen === 'login') return;
    try {
      window.sessionStorage.setItem(sessionNavigationStorageKey, JSON.stringify({
        screen: activeScreen,
        studentId: selectedStudentId
      }));
    } catch {
      // Session restoration is best-effort when browser storage is unavailable.
    }
  }, [activeScreen, currentUser, selectedStudentId]);

  useEffect(() => {
    window.history.replaceState({ tsmsNavigationId: 0 }, '');
    const handlePopState = (event: PopStateEvent) => {
      const stack = navigationStack.current;
      const destinationIndex = stack.findIndex(entry => entry.id === event.state?.tsmsNavigationId);
      if (destinationIndex < 0) return;

      const destination = stack[destinationIndex];
      navigationIndex.current = destinationIndex;
      setCanGoBack(destinationIndex > 0);
      setActiveScreen(destination.screen);
      setSelectedStudentId(destination.studentId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (supabase) {
      setDatabaseLoaded(true);
      return;
    }

    const readLocal = <T,>(key: string, fallback: T): T => {
      try {
        const raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) as T : fallback;
      } catch {
        return fallback;
      }
    };
    const clearOldLocalCopies = () => legacyLocalStorageKeys.forEach(key => window.localStorage.removeItem(key));

    const loadDatabase = async () => {
      try {
        const response = await fetch('/api/data');
        if (!response.ok) throw new Error('Local database unavailable.');
        const data = await response.json();
        let snapshot = data.snapshot;

        if (!snapshot) {
          const localSnapshot = {
            school: readLocal('sims-local-school-v1', INITIAL_SCHOOL),
            students: readLocal<Student[]>('sims-local-students-v1', []),
            staff: readLocal<TeacherStaff[]>('sims-local-staff-v1', []),
            feeStructure: readLocal<FeeStructureItem[]>('sims-local-fees-v1', []),
            invoices: readLocal<Invoice[]>('sims-local-invoices-v1', []),
            transactions: readLocal<PaymentTransaction[]>('sims-local-transactions-v1', []),
            attendanceRecords: readLocal<AttendanceRecord[]>('sims-local-attendance-v1', []),
            examRecords: readLocal<ExamRecord[]>('sims-local-exams-v1', []),
            classTimetables: [],
            schoolCalendar: [],
            libraryBooks: [],
            libraryLoans: [],
            users: [],
            notifications: [],
            auditLogs: []
          };
          const hasLocalRecords = Boolean(localSnapshot.school.name) || Object.entries(localSnapshot)
            .filter(([key]) => key !== 'school')
            .some(([, records]) => Array.isArray(records) && records.length > 0);

          if (hasLocalRecords) {
            const migrationResponse = await fetch('/api/data', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(localSnapshot)
            });
            if (!migrationResponse.ok) throw new Error('Could not migrate existing local records to SQLite.');
            snapshot = localSnapshot;
          }
        }

        if (snapshot) {
          setSchool(snapshot.school || INITIAL_SCHOOL);
          setStudents(snapshot.students || []);
          setStaff(snapshot.staff || []);
          setFeeStructure(snapshot.feeStructure || []);
          setTransactions(snapshot.transactions || []);
          setInvoices(snapshot.invoices || []);
          setAttendanceRecords(snapshot.attendanceRecords || []);
          setExamRecords(snapshot.examRecords || []);
          setTimetableEntries(snapshot.classTimetables || []);
          setSchoolCalendarEvents(snapshot.schoolCalendar || []);
          setLibraryBooks(snapshot.libraryBooks || []);
          setLibraryLoans(snapshot.libraryLoans || []);
          setNotifications(snapshot.notifications || []);
          setAuditLogs(snapshot.auditLogs || []);
        }
        clearOldLocalCopies();
        setDatabaseStatus('connected');
        setDatabaseLoaded(true);
      } catch {
        setDatabaseStatus('unavailable');
      }
    };

    loadDatabase();
  }, []);

  useEffect(() => {
    if (!databaseLoaded) return;
    if (supabase) return;
    fetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        school,
        students,
        staff,
        feeStructure,
        invoices,
        transactions,
        attendanceRecords,
        examRecords,
        classTimetables: timetableEntries,
        schoolCalendar: schoolCalendarEvents,
        libraryBooks,
        libraryLoans,
        users: [],
        notifications,
        auditLogs
      })
    })
      .then(response => {
        if (!response.ok) throw new Error('Local database write failed.');
        setDatabaseStatus('connected');
      })
      .catch(() => setDatabaseStatus('unavailable'));
  }, [databaseLoaded, currentUser?.schoolId, school, students, staff, feeStructure, invoices, transactions, attendanceRecords, examRecords, timetableEntries, schoolCalendarEvents, libraryBooks, libraryLoans, notifications, auditLogs]);

  const selectedStudent = students.find(s => s.id === selectedStudentId);

  const clearSchoolScopedState = () => {
    setCurrentUser(null);
    loadedSchoolCollections.current = { key: '', collections: new Set() };
    loadingSchoolCollections.current.clear();
    loadedSchoolStudentDetails.current.clear();
    loadingSchoolStudentDetails.current.clear();
    setLoadedSchoolCollectionsVersion(version => version + 1);
    studentPageOffset.current = 0;
    studentPageLoading.current = false;
    studentCollectionComplete.current = true;
    setStudentPageInfo({ total: 0, hasMore: false, loading: false });
    setMustChangePortalPassword(false);
    setSchool(INITIAL_SCHOOL);
    setStudents([]);
    setSelectedStudentId('');
    setStaff([]);
    setFeeStructure([]);
    setTransactions([]);
    setInvoices([]);
    setNotifications([]);
    setAttendanceRecords([]);
    setExamRecords([]);
    setTimetableEntries([]);
    setSchoolCalendarEvents([]);
    setLibraryBooks([]);
    setLibraryLoans([]);
    setActiveReceipt(null);
    setActiveReportCardStudent(null);
    setAuditLogs([]);
  };

  const signOutIntentionally = async (scope: 'local' | 'global' = 'local') => {
    if (!supabase) return null;
    intentionalSignOut.current = true;
    try {
      const { error } = await supabase.auth.signOut({ scope });
      if (error) intentionalSignOut.current = false;
      return error;
    } catch (error) {
      intentionalSignOut.current = false;
      throw error;
    }
  };

  const getAllowedScreens = (role?: UserRole): ScreenId[] => {
    if (!role) {
      return ['login', 'school_registration', 'customer_support'];
    }
    return [...(ROLE_PERMISSIONS[role] || ['login']), 'customer_support'];
  };

  const isScreenAllowed = (
    screen: ScreenId,
    role?: UserRole,
    user: User | null = currentUser,
    staffMembers: TeacherStaff[] = staff,
    schoolInfo: SchoolInfo = school
  ): boolean => {
    if (!knownScreens.includes(screen)) return false;
    if (screen === 'login' || screen === 'customer_support') return true;
    if (!role) return false;
    const allowed = ROLE_PERMISSIONS[role] || [];
    const assignedTeacher = hasTeachingAssignments(user, staffMembers)
      || getTeacherAssignmentScope(user, staffMembers).classTeacherClasses.length > 0;
    const teacherDutyScreen = ['student_directory', 'student_profile', 'academic_performance', 'exam_marks_entry', 'attendance_tracking'].includes(screen);
    if (!allowed.includes(screen) && !(role === 'academic_master' && assignedTeacher && teacherDutyScreen)) return false;
    if (role === 'system_owner') return true;
    if (user?.id !== 'local-administrator' && !isSchoolSubscriptionActive(schoolInfo, schoolInfo.createdAt)) {
      return (role === 'owner' || role === 'admin') && screen === 'subscription';
    }
    if (screen === 'attendance_tracking' && (role === 'student' || role === 'parent')) return true;

    let entitlementRequired: Entitlement | null = null;
    if (screen === 'attendance_tracking') entitlementRequired = 'attendance';
    if (screen === 'exam_marks_entry') entitlementRequired = 'examMarks';
    if (screen === 'ministry_reporting') entitlementRequired = 'advancedReporting';
    if (screen === 'payment_settings') entitlementRequired = 'onlinePayments';
    if (screen === 'invoicing_payments' || screen === 'invoicing') entitlementRequired = 'feeTracking';
    if (screen === 'fee_structure' || screen === 'finance_overview') entitlementRequired = 'feeTracking';
    if (screen === 'academic_performance') entitlementRequired = 'basicReporting';
    if (screen === 'student_directory' || screen === 'student_profile' || screen === 'register_student') entitlementRequired = 'studentDirectory';
    if (screen === 'class_timetable' || screen === 'school_calendar') entitlementRequired = 'schoolPlanning';
    return entitlementRequired
      ? hasSchoolEntitlement(schoolInfo, schoolInfo.createdAt, entitlementRequired)
      : true;
  };

  const getDefaultScreenForRole = (role?: UserRole): ScreenId => {
    if (!role) return 'login';
    return ROLE_DEFAULT_SCREENS[role] || 'login';
  };

  const resetNavigation = (screen: ScreenId, studentId = '') => {
    const entry = { id: nextNavigationId.current++, screen, studentId };
    navigationStack.current = [entry];
    navigationIndex.current = 0;
    setCanGoBack(false);
    window.history.replaceState({ tsmsNavigationId: entry.id }, '');
    setActiveScreen(screen);
    setSelectedStudentId(studentId);
  };

  const replaceCurrentNavigation = (screen: ScreenId, studentId?: string) => {
    const currentEntry = navigationStack.current[navigationIndex.current];
    const entry = {
      id: nextNavigationId.current++,
      screen,
      studentId: studentId ?? currentEntry?.studentId ?? ''
    };
    navigationStack.current[navigationIndex.current] = entry;
    window.history.replaceState({ tsmsNavigationId: entry.id }, '');
    setActiveScreen(screen);
    setSelectedStudentId(entry.studentId);
  };

  const navigateTo = (screen: ScreenId, studentId?: string) => {
    // Role-based access validation
    if (currentUser && screen !== 'login') {
      if (!isScreenAllowed(screen, currentUser.role)) {
        const defaultScreen = getDefaultScreenForRole(currentUser.role);
        addNotification({
          title: t('Access Restricted', 'Huna Ruhusa ya Sehemu Hii'),
          message: t(
            `Your assigned role (${currentUser.roleTitle || currentUser.role}) cannot access this section.`,
            `Wadhifa wako (${currentUser.roleTitle || currentUser.role}) hauna mamlaka ya kuona ukurasa huu.`
          ),
          type: 'warning'
        });
        replaceCurrentNavigation(defaultScreen);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    if (screen === 'login') {
      resetNavigation(screen);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const currentEntry = navigationStack.current[navigationIndex.current];
    const nextEntry = {
      id: nextNavigationId.current++,
      screen,
      studentId: studentId ?? selectedStudentId
    };
    if (currentEntry?.screen === screen && currentEntry.studentId === nextEntry.studentId) return;

    navigationStack.current = [
      ...navigationStack.current.slice(0, navigationIndex.current + 1),
      nextEntry
    ];
    navigationIndex.current += 1;
    setCanGoBack(true);
    window.history.pushState({ tsmsNavigationId: nextEntry.id }, '');
    setSelectedStudentId(nextEntry.studentId);
    setActiveScreen(screen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    if (navigationIndex.current > 0) window.history.back();
  };

  const loginWithEmail = async (
    email: string,
    password?: string,
    restoredSession?: Session
  ): Promise<{ success: boolean; targetScreen: ScreenId; role: UserRole; error?: string; mustChangePassword?: boolean }> => {
    if (!supabase) return { success: false, targetScreen: 'login', role: 'teacher', error: 'Supabase is not configured.' };

    let authData: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>['data'] | null = null;
    let authError: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>['error'] = null;
    let portalSession: { mustChangePassword?: boolean; schoolId?: string; studentId?: string } | null = null;

    if (restoredSession) {
      authData = { user: restoredSession.user, session: restoredSession };
    } else if (!password) {
      return { success: false, targetScreen: 'login', role: 'teacher', error: 'The password is missing.' };
    } else if (!email.trim().includes('@')) {
      const response = await apiFetch('/api/auth/portal/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portalUsername: email.trim(), password })
      });
      const result = await response.json().catch(() => null) as {
        accessToken?: string;
        refreshToken?: string;
        expiresAt?: number;
        user?: any;
        mustChangePassword?: boolean;
        schoolId?: string;
        studentId?: string;
        error?: string;
      } | null;
      if (!response.ok || !result?.accessToken || !result.refreshToken) {
        return { success: false, targetScreen: 'login', role: 'student', error: result?.error || 'The portal username or password is incorrect.' };
      }
      const sessionResult = await supabase.auth.setSession({
        access_token: result.accessToken,
        refresh_token: result.refreshToken
      });
      authError = sessionResult.error;
      authData = sessionResult.data;
      portalSession = result;
    } else {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      authData = result.data;
      authError = result.error;
    }
    const data = authData;
    const error = authError;
    if (error || !data.user) {
      const message = error?.message?.toLowerCase() || '';
      if (message.includes('email not confirmed')) {
        return { success: false, targetScreen: 'login', role: 'teacher', error: 'Confirm your email address before signing in.' };
      }
      if (message.includes('invalid login credentials')) {
        return { success: false, targetScreen: 'login', role: 'teacher', error: 'The email or password is incorrect.' };
      }
      return { success: false, targetScreen: 'login', role: 'teacher', error: error?.message || 'Sign in failed.' };
    }

    clearSchoolScopedState();

    if (hasSystemOwnerRole(data.user.app_metadata)) {
      const role: UserRole = 'system_owner';
      const ownerUser: User = {
        id: data.user.id,
        name: data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'System Owner',
        email: data.user.email || email.trim(),
        packageName: 'Enterprise',
        role,
        roleTitle: 'System Owner',
        avatar: data.user.user_metadata?.avatar_url || ''
      };
      setCurrentUser(ownerUser);
      const savedNavigation = restoredSession ? getSavedNavigation() : null;
      const destination = savedNavigation
        && isScreenAllowed(savedNavigation.screen, role, ownerUser, [], INITIAL_SCHOOL)
        ? savedNavigation
        : { screen: 'system_owner' as const, studentId: '' };
      setAuthRestoreError('');
      resetNavigation(destination.screen, destination.studentId);
      if (!restoredSession) void recordSecurityActivity('sign_in_succeeded');
      return { success: true, targetScreen: 'system_owner', role };
    }

    if (portalSession?.mustChangePassword === true
      || requiresPortalPasswordChange(data.user.app_metadata)) {
      const role: UserRole = data.user.user_metadata?.role === 'parent' ? 'parent' : 'student';
      setMustChangePortalPassword(true);
      setAuthRestoreError('');
      resetNavigation('login');
      if (!restoredSession) await recordSecurityActivity('sign_in_succeeded', portalSession?.schoolId);
      return { success: true, targetScreen: 'login', role, mustChangePassword: true };
    }

    try {
      const pendingRaw = window.localStorage.getItem('sims-pending-school-bootstrap');
      if (pendingRaw) {
        const pending = JSON.parse(pendingRaw) as { schoolId?: string; schoolName?: string };
        if (pending.schoolId && pending.schoolName) {
          const { error: bootstrapError } = await supabase.rpc('bootstrap_school', {
            p_school_id: pending.schoolId,
            p_profile: { name: pending.schoolName, status: 'Active', packageName: 'Starter' }
          });
          if (!bootstrapError) window.localStorage.removeItem('sims-pending-school-bootstrap');
        }
      }
    } catch {
      // Continue to membership validation; an invalid pending record cannot grant access.
    }

    let membership: { school_id: string; role: string } | null = null;
    try {
      const response = await apiFetch('/api/auth/school-membership');
      const result = await response.json().catch(() => null) as {
        membership?: { school_id: string; role: string } | null;
        error?: string;
      } | null;
      if (!response.ok) {
        if (response.status < 500) await signOutIntentionally('local');
        return {
          success: false,
          targetScreen: 'login',
          role: 'teacher',
          error: result?.error || `School access could not be verified (${response.status}).`
        };
      }
      if (!result) {
        return {
          success: false,
          targetScreen: 'login',
          role: 'teacher',
          error: 'The school server returned an invalid access response. Please retry.'
        };
      }
      membership = result.membership || null;
    } catch (error) {
      return {
        success: false,
        targetScreen: 'login',
        role: 'teacher',
        error: `Your account signed in, but school access could not be verified. ${error instanceof Error ? error.message : 'The school server is unavailable; please retry.'}`
      };
    }

    if (!membership) {
      await signOutIntentionally('local');
      return {
        success: false,
        targetScreen: 'login',
        role: 'teacher',
        error: 'Your account is not linked to a school. Ask the school administrator to add your account.'
      };
    }

    const candidateRole = membership.role;
    if (!['owner', 'admin', 'academic_master', 'teacher', 'bursar', 'receptionist', 'librarian', 'student', 'parent'].includes(candidateRole)) {
      await signOutIntentionally('local');
      return {
        success: false,
        targetScreen: 'login',
        role: 'teacher',
        error: 'Your school account has an unsupported role. Ask the school administrator to check your access.'
      };
    }

    const role = candidateRole as UserRole;
    const customRoleName = typeof data.user.user_metadata?.custom_role_name === 'string'
      ? data.user.user_metadata.custom_role_name.trim()
      : '';
    const roleTitle = customRoleName || (role === 'owner' || role === 'admin'
      ? 'School Administrator'
      : role === 'academic_master'
        ? 'Academic Master'
      : role === 'librarian'
        ? 'Librarian'
        : role === 'student'
          ? 'Student / Guardian'
          : role === 'parent'
            ? 'Parent / Guardian'
        : role);
    const readableCollections = ROLE_SCHOOL_RECORD_COLLECTIONS[role];
    const schoolId = membership.school_id;
    const portalStudentId = portalSession?.studentId
      || (typeof data.user.user_metadata?.student_id === 'string' ? data.user.user_metadata.student_id : '');
    const isStudentPortal = role === 'student' || role === 'parent';
    const initialScreen = getDefaultScreenForRole(role);
    const paginatedStudentDirectory = role === 'receptionist' && initialScreen === 'student_directory';
    const initialScreenCollections = isStudentPortal
      ? [...readableCollections]
      : (SCREEN_SCHOOL_RECORD_COLLECTIONS[initialScreen] || [])
        .filter(collection => readableCollections.includes(collection));
    let linkedTeacher: TeacherStaff | null = null;
    if (role === 'teacher') {
      try {
        const response = await apiFetch(`/api/teacher/assignment?schoolId=${encodeURIComponent(schoolId)}`);
        const assignmentData = await response.json().catch(() => ({})) as {
          staff?: TeacherStaff;
          error?: string;
        };
        if (!response.ok || !assignmentData.staff) {
          throw new Error(assignmentData.error || 'Your teaching assignments could not be loaded.');
        }
        linkedTeacher = assignmentData.staff;
      } catch (error) {
        addNotification({
          title: 'Teaching assignments unavailable',
          message: error instanceof Error ? error.message : 'Your teaching assignments could not be loaded.',
          type: 'warning'
        });
      }
    }
    const teacherAssignedClasses = [
      ...(linkedTeacher?.teachingAssignments || []).map(assignment => assignment.className),
      ...(linkedTeacher?.assignedClasses || []),
      ...(linkedTeacher?.classTeacherClasses || [])
    ];
    const teacherClassLevels = getTeacherClassLevels(teacherAssignedClasses, []);
    const fetchSchoolRecords = async () => {
      if (!isStudentPortal) {
        if (!initialScreenCollections.length) return { data: [], error: null };
        if (paginatedStudentDirectory) {
            return supabase
              .from('school_records')
              .select('collection, payload, updated_at', { count: 'exact' })
              .eq('school_id', schoolId)
              .eq('collection', 'students')
              .order('record_id', { ascending: true })
              .range(0, SCHOOL_RECORD_PAGE_SIZE - 1);
        }
        if (role === 'teacher') {
          const [studentsResult, examRecordsResult] = teacherClassLevels.length
              ? await Promise.all([
                  supabase
                    .from('school_records')
                    .select('collection, payload, updated_at')
                    .eq('school_id', schoolId)
                    .eq('collection', 'students')
                    .in('payload->>classLevel', teacherClassLevels)
                    .order('updated_at', { ascending: true }),
                  supabase
                    .from('school_records')
                    .select('collection, payload, updated_at')
                    .eq('school_id', schoolId)
                    .eq('collection', 'examRecords')
                    .in('payload->>classLevel', teacherClassLevels)
                    .order('updated_at', { ascending: true })
                ])
              : [{ data: [], error: null }, { data: [], error: null }];
          return {
              data: [
                ...(studentsResult.data || []),
                ...(examRecordsResult.data || []),
                ...(linkedTeacher ? [{
                  collection: 'staff',
                  payload: linkedTeacher,
                  updated_at: ''
                }] : [])
              ],
              error: studentsResult.error || examRecordsResult.error
          };
        }
        return supabase
            .from('school_records')
            .select('collection, payload, updated_at')
            .eq('school_id', schoolId)
            .in('collection', [...initialScreenCollections])
            .order('updated_at', { ascending: true });
      }

      const studentRecordId = portalStudentId || '__unlinked_portal_account__';
      const [studentRecords, studentRelatedRecords, sharedRecords] = await Promise.all([
        supabase
            .from('school_records')
            .select('collection, payload, updated_at')
            .eq('school_id', schoolId)
            .eq('collection', 'students')
            .eq('record_id', studentRecordId),
        supabase
            .from('school_records')
            .select('collection, payload, updated_at')
            .eq('school_id', schoolId)
            .in('collection', ['examRecords', 'invoices', 'transactions', 'attendanceRecords'])
            .contains('payload', { studentId: studentRecordId })
            .order('updated_at', { ascending: true }),
        supabase
            .from('school_records')
            .select('collection, payload, updated_at')
            .eq('school_id', schoolId)
            .in('collection', ['feeStructure', 'classTimetables', 'schoolCalendar'])
            .order('updated_at', { ascending: true })
      ]);
      return {
        data: [
            ...(studentRecords.data || []),
            ...(studentRelatedRecords.data || []),
            ...(sharedRecords.data || [])
        ],
        error: studentRecords.error || studentRelatedRecords.error || sharedRecords.error,
        count: studentRecords.data?.length || 0
      };
    };
    const [schoolResult, schoolRecordsResult] = await Promise.all([
      supabase
        .from('schools')
        .select('profile, created_at')
        .eq('id', membership.school_id)
        .maybeSingle(),
      fetchSchoolRecords()
    ]);
    const { data: school, error: schoolError } = schoolResult;
    if (schoolError) {
      await signOutIntentionally('local');
      return {
        success: false,
        targetScreen: 'login',
        role: 'teacher',
        error: `Your school profile could not be loaded (${schoolError.code || 'request failed'}): ${schoolError.message}`
      };
    }
    const schoolProfile = school?.profile;
    const schoolName = typeof schoolProfile?.name === 'string' ? schoolProfile.name : membership.school_id;
    const schoolCreatedAt = typeof school?.created_at === 'string' ? school.created_at : undefined;
    const trialEndsAt = typeof schoolProfile?.trialEndsAt === 'string'
      ? schoolProfile.trialEndsAt
      : undefined;
    setSchool({
      ...INITIAL_SCHOOL,
      ...(schoolProfile || {}),
      packageName: normalizePackageName(schoolProfile?.packageName),
      status: typeof schoolProfile?.status === 'string' ? schoolProfile.status : 'Active',
      createdAt: schoolCreatedAt,
      trialEndsAt,
      id: membership.school_id,
      name: schoolName
    });

    const { data: schoolRecords, error: schoolRecordsError } = schoolRecordsResult;
    if (schoolRecordsError) {
      await signOutIntentionally('local');
      clearSchoolScopedState();
      return {
        success: false,
        targetScreen: 'login',
        role: 'teacher',
        error: `Your school records could not be loaded (${schoolRecordsError.code || 'request failed'}): ${schoolRecordsError.message}`
      };
    }

    loadedSchoolCollections.current = {
      key: `${data.user.id}:${schoolId}:${role}`,
      collections: new Set(initialScreenCollections)
    };
    loadingSchoolCollections.current.clear();
    setLoadedSchoolCollectionsVersion(version => version + 1);

    const recordsFor = (collection: string) => (schoolRecords || [])
      .filter(record => record.collection === collection)
      .map(record => record.payload)
      .filter(Boolean);
    let loadedStudents = recordsFor('students') as Student[];
    const loadedExamRecords = recordsFor('examRecords') as ExamRecord[];
    const loadedStaff = recordsFor('staff') as TeacherStaff[];
    let loadedInvoices = recordsFor('invoices') as Invoice[];
    if (initialScreenCollections.includes('students')) {
      const studentTotal = paginatedStudentDirectory
        ? schoolRecordsResult.count ?? loadedStudents.length
        : loadedStudents.length;
      studentPageOffset.current = loadedStudents.length;
      studentCollectionComplete.current = !paginatedStudentDirectory || loadedStudents.length >= studentTotal;
      setStudentPageInfo({
        total: studentTotal,
        hasMore: loadedStudents.length < studentTotal,
        loading: false
      });
    } else {
      studentPageOffset.current = 0;
      studentCollectionComplete.current = false;
      setStudentPageInfo({ total: 0, hasMore: false, loading: false });
    }
    if (role === 'student' || role === 'parent') {
      if (!portalStudentId) {
        addNotification({
          title: 'Student portal is not linked',
          message: 'Your account has no linked student record. Contact the school administrator.',
          type: 'alert'
        });
      } else {
        try {
          const response = await apiFetch('/api/student-portal/fee-invoices/reconcile', { method: 'POST' });
          const result = await response.json().catch(() => ({})) as {
            invoices?: Invoice[];
            student?: Student;
            billingWarning?: string;
            error?: string;
          };
          if (!response.ok || !result.student || !result.invoices) {
            throw new Error(result.error || 'Your invoices could not be refreshed.');
          }
          loadedStudents = loadedStudents.some(student => student.id === result.student!.id)
            ? loadedStudents.map(student => student.id === result.student!.id ? result.student! : student)
            : [result.student, ...loadedStudents];
          loadedInvoices = [
            ...loadedInvoices.filter(invoice => invoice.studentId !== result.student!.id),
            ...result.invoices
          ];
          if (result.billingWarning) {
            addNotification({
              title: 'No fee invoice available yet',
              message: result.billingWarning,
              type: 'warning'
            });
          }
        } catch (error) {
          addNotification({
            title: 'Student invoices could not be refreshed',
            message: error instanceof Error ? error.message : 'School billing records are unavailable.',
            type: 'warning'
          });
        }
      }
    }
    if (role === 'academic_master') {
      try {
        const response = await apiFetch(`/api/teacher/assignment?schoolId=${encodeURIComponent(membership.school_id)}`);
        if (response.ok) {
          const assignmentData = await response.json() as { staff?: TeacherStaff };
          if (assignmentData.staff) loadedStaff.push(assignmentData.staff);
        } else if (response.status !== 404) {
          const errorData = await response.json().catch(() => ({}));
          addNotification({
            title: 'Teaching assignments unavailable',
            message: errorData.error || 'Your optional teaching assignments could not be loaded.',
            type: 'warning'
          });
        }
      } catch {
        addNotification({
          title: 'Teaching assignments unavailable',
          message: 'Your academic account signed in, but optional teaching assignments could not be loaded.',
          type: 'warning'
        });
      }
    }
    setStudents(loadedExamRecords.reduce(
      (schoolStudents, record) => schoolStudents.map(student => applyPublishedExamRecord(student, record)),
      loadedStudents.map(recalculateStudentDivision)
    ));
    setStaff(loadedStaff);
    setFeeStructure(recordsFor('feeStructure') as FeeStructureItem[]);
    setAuditLogs(recordsFor('auditLogs').reverse() as AuditLogEntry[]);
    setInvoices(loadedInvoices);
    setTransactions(recordsFor('transactions') as PaymentTransaction[]);
    setAttendanceRecords(recordsFor('attendanceRecords') as AttendanceRecord[]);
    setTimetableEntries(recordsFor('classTimetables') as TimetableEntry[]);
    setSchoolCalendarEvents(recordsFor('schoolCalendar') as SchoolCalendarEvent[]);
    setLibraryBooks(recordsFor('libraryBooks') as LibraryBook[]);
    setLibraryLoans(recordsFor('libraryLoans') as LibraryLoan[]);
    setExamRecords(loadedExamRecords);
    setSelectedStudentId(
      portalStudentId
    );
    const subscriptionActive = isSchoolSubscriptionActive(schoolProfile, schoolCreatedAt);
    const targetScreen = !subscriptionActive && (role === 'owner' || role === 'admin')
      ? 'subscription'
      : getDefaultScreenForRole(role);
    const restoredUser: User = {
      id: data.user.id,
      name: data.user.user_metadata?.full_name || data.user.email?.split('@')[0] || 'School user',
      email: data.user.email || email.trim(),
      packageName: normalizePackageName(schoolProfile?.packageName),
      role,
      roleTitle,
      avatar: data.user.user_metadata?.avatar_url || '',
      schoolId: membership.school_id,
      schoolName,
      studentId: portalStudentId || undefined
    };
    setCurrentUser(restoredUser);
    const mustChangePassword = requiresPortalPasswordChange(data.user.app_metadata);
    const savedNavigation = restoredSession && !mustChangePassword ? getSavedNavigation() : null;
    const destination = savedNavigation
      && isScreenAllowed(savedNavigation.screen, role, restoredUser, loadedStaff, {
        ...INITIAL_SCHOOL,
        ...(schoolProfile || {}),
        packageName: normalizePackageName(schoolProfile?.packageName),
        status: typeof schoolProfile?.status === 'string' ? schoolProfile.status : 'Active',
        createdAt: schoolCreatedAt,
        trialEndsAt,
        id: membership.school_id,
        name: schoolName
      })
      ? savedNavigation
      : { screen: mustChangePassword ? 'login' as const : targetScreen, studentId: '' };
    setAuthRestoreError('');
    resetNavigation(destination.screen, destination.studentId);
    if (!restoredSession) void recordSecurityActivity('sign_in_succeeded', membership.school_id);
    return {
      success: true,
      targetScreen,
      role,
      mustChangePassword
    };
  };

  const signUpSchoolOwner = async (
    fullName: string,
    email: string,
    password: string,
    schoolName: string
  ): Promise<{ success: boolean; needsEmailConfirmation: boolean; error?: string }> => {
    if (!supabase) return { success: false, needsEmailConfirmation: false, error: 'Supabase is not configured.' };
    const validationError = validateSchoolAccountRegistration(fullName, email, password, schoolName);
    if (validationError) return { success: false, needsEmailConfirmation: false, error: validationError };
    const normalizedEmail = email.trim();
    const normalizedFullName = fullName.trim();
    const normalizedSchoolName = schoolName.trim();

    const schoolId = `${normalizedSchoolName
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'school'}-${crypto.randomUUID().slice(0, 8)}`;

    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        data: {
          role: 'owner',
          full_name: normalizedFullName,
          school_id: schoolId,
          school_name: normalizedSchoolName
        },
        emailRedirectTo: `${window.location.origin}/?registration_confirmation=1`
      }
    });

    if (error) {
      if (error.status === 429) {
        return {
          success: false,
          needsEmailConfirmation: false,
          error: 'Too many signup requests. Wait a few minutes, then try again.'
        };
      }
      return { success: false, needsEmailConfirmation: false, error: error.message };
    }
    clearSchoolScopedState();
    if (!data.session) {
      window.localStorage.setItem('sims-pending-school-bootstrap', JSON.stringify({
        schoolId: schoolId.trim(),
        schoolName: normalizedSchoolName
      }));
      resetNavigation('login');
      return { success: true, needsEmailConfirmation: true };
    }

    const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const { error: bootstrapError } = await supabase.rpc('bootstrap_school', {
      p_school_id: schoolId.trim(),
      p_profile: {
        name: normalizedSchoolName,
        status: 'Trial',
        subscriptionStatus: 'Trial',
        trialStatus: 'active',
        trialEndsAt,
        packageName: 'Starter'
      }
    });

    if (bootstrapError) {
      await signOutIntentionally('local');
      return { success: false, needsEmailConfirmation: false, error: bootstrapError.message };
    }

    await signOutIntentionally('local');
    clearSchoolScopedState();
    resetNavigation('login');
    return { success: true, needsEmailConfirmation: false };
  };

  const enterLocalWorkspace = () => {
    const localUser: User = {
      id: 'local-administrator',
      name: 'Local Administrator',
      email: 'local@localhost',
      packageName: 'Starter',
      role: 'admin',
      roleTitle: 'Local Development Session',
      avatar: '',
      schoolId: school.id,
      schoolName: school.name || 'Unconfigured School'
    };
    setCurrentUser(localUser);
    resetNavigation('dashboard');
  };

  const logout = () => {
    if (currentUser) {
      setAuditLogs(prev => [{
        id: `audit_${Date.now()}`,
        action: 'Logout',
        details: 'User signed out',
        actor: currentUser.email,
        time: new Date().toLocaleString()
      }, ...prev].slice(0, 500));
    }
    void signOutIntentionally('global').then(error => {
      if (error) {
        addNotification({
          title: 'Sign-out could not be completed',
          message: error.message,
          type: 'alert'
        });
      }
    }).catch(error => {
      addNotification({
        title: 'Sign-out could not be completed',
        message: error instanceof Error ? error.message : 'The authentication session could not be cleared.',
        type: 'alert'
      });
    });
    setAuthRestoreError('');
    try {
      window.sessionStorage.removeItem(sessionNavigationStorageKey);
    } catch {
      // Signing out must still work when browser storage is unavailable.
    }
    if (supabase) clearSchoolScopedState();
    else setCurrentUser(null);
    resetNavigation('login');
  };

  useEffect(() => {
    if (!supabase || sessionRestoreStarted.current) return;
    sessionRestoreStarted.current = true;

    const recoveryQuery = new URLSearchParams(window.location.search);
    const registrationConfirmation = recoveryQuery.get('registration_confirmation') === '1';
    const recoveryHash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    if (recoveryQuery.get('password_recovery') === '1' || recoveryHash.get('type') === 'recovery') {
      updatePasswordRecoveryMode(true);
    }

    const { data: authSubscription } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') {
        updatePasswordRecoveryMode(true);
        resetNavigation('login');
        setAuthInitializing(false);
      }
      if (event === 'SIGNED_OUT') {
        if (intentionalSignOut.current) {
          intentionalSignOut.current = false;
          return;
        }
        if (currentUserRef.current) {
          void reportPublicSecurityActivity('session_expired').catch(error => {
            addNotification({
              title: 'Security event could not be recorded',
              message: error instanceof Error ? error.message : 'The session expiration event could not be saved.',
              type: 'warning'
            });
          });
          clearSchoolScopedState();
          resetNavigation('login');
          const message = 'Your session expired. Sign in again to continue.';
          setAuthRestoreError(message);
          addNotification({
            title: 'Session expired',
            message,
            type: 'warning'
          });
        }
      }
    });

    void (async () => {
      try {
        if (passwordRecoveryPending.current) return;
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (passwordRecoveryPending.current) return;
        if (registrationConfirmation && !data.session?.user) {
          setAuthRestoreError('Email confirmation could not be verified. Open the newest confirmation link or request another email.');
          addNotification({
            title: 'Confirmation link unavailable',
            message: 'Open the newest confirmation email or request another link, then return here to sign in.',
            type: 'warning'
          });
          window.history.replaceState(window.history.state, '', window.location.pathname);
          return;
        }
        if (registrationConfirmation && data.session?.user) {
          const pendingRaw = window.localStorage.getItem('sims-pending-school-bootstrap');
          let pending: { schoolId?: string; schoolName?: string } = {};
          if (pendingRaw) {
            try {
              pending = JSON.parse(pendingRaw) as { schoolId?: string; schoolName?: string };
            } catch {
              pending = {};
            }
          }
          const schoolId = pending.schoolId
            || (typeof data.session.user.user_metadata?.school_id === 'string' ? data.session.user.user_metadata.school_id : '');
          const schoolName = pending.schoolName
            || (typeof data.session.user.user_metadata?.school_name === 'string' ? data.session.user.user_metadata.school_name : '');
          if (!schoolId || !schoolName) {
            setAuthRestoreError('Email confirmed, but school setup details could not be verified. Contact support before trying again.');
          } else {
            const trialEndsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
            const { error: bootstrapError } = await supabase.rpc('bootstrap_school', {
              p_school_id: schoolId,
              p_profile: {
                name: schoolName,
                status: 'Trial',
                subscriptionStatus: 'Trial',
                trialStatus: 'active',
                trialEndsAt,
                packageName: 'Starter'
              }
            });
            if (bootstrapError) {
              setAuthRestoreError(`Email confirmed, but school setup failed: ${bootstrapError.message}`);
            } else {
              window.localStorage.removeItem('sims-pending-school-bootstrap');
              setAuthRestoreError('Email confirmed. Your school account is ready; sign in with your email and password.');
              addNotification({
                title: 'School account ready',
                message: 'Your email is confirmed. Sign in with your email and password to continue.',
                type: 'success'
              });
            }
          }
          await signOutIntentionally('local');
          clearSchoolScopedState();
          resetNavigation('login');
          window.history.replaceState(window.history.state, '', window.location.pathname);
          return;
        }
        if (!data.session?.user) {
          setAuthRestoreError('');
          return;
        }

        const result = await loginWithEmail(data.session.user.email || '', undefined, data.session);
        if (!result.success) {
          setAuthRestoreError('Your saved sign-in could not be verified. Please check your connection, then sign in again.');
          addNotification({
            title: 'Session could not be restored',
            message: 'Please check your connection, then sign in again.',
            type: 'warning'
          });
        }
      } catch {
        setAuthRestoreError('Your saved sign-in could not be verified. Please check your connection, then sign in again.');
        addNotification({
          title: 'Session could not be restored',
          message: 'Please check your connection, then sign in again.',
          type: 'warning'
        });
      } finally {
        setAuthInitializing(false);
      }
    })();

    return () => authSubscription.subscription.unsubscribe();
  }, []);

  const t = (enText: string, swText: string) => {
    return language === 'sw' ? swText : enText;
  };

  const updateSchool = (data: Partial<SchoolInfo>) => {
    setSchool(prev => ({ ...prev, ...data }));
  };

  const addStudent = async (studentData: Omit<Student, 'id'>): Promise<Student> => {
    const newId = `std_${globalThis.crypto.randomUUID()}`;
    const newStudent: Student = {
      ...studentData,
      id: newId
    };

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'students',
          record_id: newId,
          payload: newStudent,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }

    setStudents(prev => [newStudent, ...prev]);
    setSelectedStudentId(newId);
    return newStudent;
  };

  const loadMoreStudents = async () => {
    if (!supabase || !currentUser?.schoolId || !studentPageInfo.hasMore || studentPageLoading.current) return;
    studentPageLoading.current = true;
    const userId = currentUser.id;
    const schoolId = currentUser.schoolId;
    const start = studentPageOffset.current;
    setStudentPageInfo(previous => ({ ...previous, loading: true }));
    try {
      const { data, count, error } = await supabase
        .from('school_records')
        .select('payload', { count: 'exact' })
        .eq('school_id', schoolId)
        .eq('collection', 'students')
        .order('record_id', { ascending: true })
        .range(start, start + SCHOOL_RECORD_PAGE_SIZE - 1);
      if (error) throw error;
      const activeUser = currentUserRef.current;
      if (!activeUser || activeUser.id !== userId || activeUser.schoolId !== schoolId) return;

      const nextStudents = (data || [])
        .map(row => row.payload as Student)
        .filter(student => Boolean(student?.id))
        .map(recalculateStudentDivision);
      const recordsWithPublishedMarks = examRecords.reduce(
        (schoolStudents, record) => schoolStudents.map(student => applyPublishedExamRecord(student, record)),
        nextStudents
      );
      setStudents(previous => {
        const byId = new Map(previous.map(student => [student.id, student]));
        recordsWithPublishedMarks.forEach(student => byId.set(student.id, student));
        return Array.from(byId.values());
      });

      const nextOffset = start + nextStudents.length;
      const total = count ?? studentPageInfo.total;
      const hasMore = nextStudents.length === SCHOOL_RECORD_PAGE_SIZE && nextOffset < total;
      studentPageOffset.current = nextOffset;
      studentCollectionComplete.current = !hasMore;
      setStudentPageInfo({ total, hasMore, loading: false });
    } catch (error) {
      if (currentUserRef.current?.id === userId && currentUserRef.current.schoolId === schoolId) {
        addNotification({
          title: 'More students could not be loaded',
          message: error instanceof Error ? error.message : 'The next student page could not be retrieved.',
          type: 'alert'
        });
        setStudentPageInfo(previous => ({ ...previous, loading: false }));
      }
    } finally {
      if (currentUserRef.current?.id === userId && currentUserRef.current.schoolId === schoolId) {
        studentPageLoading.current = false;
      }
    }
  };

  const updateStudent = async (id: string, data: Partial<Student>) => {
    if (!canEditStudentRecord(currentUser?.role)) {
      throw new Error('You do not have permission to edit student records.');
    }
    const student = students.find(item => item.id === id);
    if (!student) throw new Error(`Student record ${id} no longer exists.`);
    const updated = { ...student, ...data };

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'students',
          record_id: id,
          payload: updated,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }

    setStudents(previous => previous.map(item => item.id === id ? updated : item));
  };

  const updateStudents = async (updates: Array<{ id: string; data: Partial<Student> }>) => {
    if (!updates.length) return;
    const updatedRecords = updates.map(({ id, data }) => {
      const student = students.find(item => item.id === id);
      if (!student) throw new Error(`Student record ${id} no longer exists.`);
      return { ...student, ...data };
    });

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert(updatedRecords.map(student => ({
          school_id: currentUser.schoolId!,
          collection: 'students',
          record_id: student.id,
          payload: student,
          updated_at: new Date().toISOString()
        })), { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }

    const recordsById = new Map(updatedRecords.map(student => [student.id, student]));
    setStudents(previous => previous.map(student => recordsById.get(student.id) || student));
  };

  const addStaff = async (staffData: Omit<TeacherStaff, 'id'>) => {
    const newId = `stf_${Date.now()}`;
    const created = { ...staffData, id: newId };
    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'staff',
          record_id: newId,
          payload: created,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }
    setStaff(prev => [...prev, created]);
  };

  const updateStaff = async (id: string, data: Partial<TeacherStaff>) => {
    const existing = staff.find(member => member.id === id);
    if (!existing) throw new Error('The staff record could not be found.');
    const updated = { ...existing, ...data };
    if (supabase && currentUser?.schoolId && ['owner', 'admin'].includes(currentUser.role)) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'staff',
          record_id: id,
          payload: updated,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }
    setStaff(prev => prev.map(member => member.id === id ? updated : member));
  };

  const deleteStaff = (id: string) => {
    setStaff(prev => prev.filter(s => s.id !== id));
    if (supabase && currentUser?.schoolId) {
      void supabase
        .from('school_records')
        .delete()
        .eq('school_id', currentUser.schoolId)
        .eq('collection', 'staff')
        .eq('record_id', id);
    }
  };

  const addFeeItem = async (itemData: Omit<FeeStructureItem, 'id'>): Promise<FeeStructureItem> => {
    const newId = `fee_${globalThis.crypto.randomUUID()}`;
    const created = { ...itemData, id: newId };

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'feeStructure',
          record_id: newId,
          payload: created,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }

    setFeeStructure(prev => [...(prev || []), created]);
    return created;
  };

  const updateFeeItem = async (id: string, itemData: Omit<FeeStructureItem, 'id'>): Promise<FeeStructureItem> => {
    const updated = { ...itemData, id };

    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'feeStructure',
          record_id: id,
          payload: updated,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
      if (error) throw error;
    }

    setFeeStructure(prev => (prev || []).map(item => item.id === id ? updated : item));
    return updated;
  };

  const deleteFeeItem = async (id: string) => {
    if (supabase && currentUser?.schoolId) {
      const { error } = await supabase
        .from('school_records')
        .delete()
        .eq('school_id', currentUser.schoolId)
        .eq('collection', 'feeStructure')
        .eq('record_id', id);
      if (error) throw error;
    }
    setFeeStructure(prev => (prev || []).filter(item => item.id !== id));
  };

  const updateFeeStructure = (newItems: FeeStructureItem[] | any) => {
    let normalized: FeeStructureItem[] = [];
    if (Array.isArray(newItems)) {
      normalized = newItems;
    } else if (newItems && (newItems.boarderItems || newItems.dayScholarItems)) {
      normalized = [
        ...(newItems.boarderItems || []),
        ...(newItems.dayScholarItems || [])
      ];
    }
    setFeeStructure(normalized);
    if (supabase && currentUser?.schoolId) {
      void (async () => {
        await supabase
          .from('school_records')
          .delete()
          .eq('school_id', currentUser.schoolId)
          .eq('collection', 'feeStructure');

        if (normalized.length) {
          await supabase
            .from('school_records')
            .upsert(normalized.map(item => ({
              school_id: currentUser.schoolId!,
              collection: 'feeStructure',
              record_id: item.id,
              payload: item,
              updated_at: new Date().toISOString()
            })), { onConflict: 'school_id,collection,record_id' });
        }
      })();
    }
  };

  const recordPayment = async (paymentData: Omit<PaymentTransaction, 'id' | 'receiptNumber'>): Promise<PaymentTransaction> => {
    if (supabase && currentUser?.schoolId) {
      const response = await apiFetch('/api/payments/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          invoiceId: paymentData.invoiceId,
          amountTzs: paymentData.amountTzs,
          paymentMethod: paymentData.paymentMethod,
          transactionReference: paymentData.transactionReference,
          payerName: paymentData.payerName,
          payerPhone: paymentData.payerPhone
        })
      });
      const data = await response.json().catch(() => ({})) as {
        invoice?: Invoice;
        student?: Student;
        transaction?: PaymentTransaction;
        error?: string;
      };
      if (!response.ok || !data.invoice || !data.student || !data.transaction) {
        throw new Error(data.error || 'The payment could not be recorded.');
      }
      setTransactions(prev => [data.transaction!, ...prev.filter(item => item.id !== data.transaction!.id)]);
      setInvoices(prev => [data.invoice!, ...prev.filter(item => item.id !== data.invoice!.id)]);
      setStudents(prev => prev.map(student => student.id === data.student!.id ? data.student! : student));
      return data.transaction;
    }

    const receiptNo = `REC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const newTransaction: PaymentTransaction = {
      ...paymentData,
      id: `txn_${Date.now()}`,
      receiptNumber: receiptNo
    };

    const invoice = invoices.find(item => item.id === paymentData.invoiceId);
    if (!invoice || invoice.studentId !== paymentData.studentId) {
      throw new Error('The selected invoice could not be matched to this student.');
    }
    const updatedInvoice = applyPaymentToInvoice(invoice, paymentData.amountTzs);
    const updatedInvoices = invoices.map(item =>
      item.id === updatedInvoice.id ? updatedInvoice : item
    );

    setTransactions(prev => [newTransaction, ...prev]);
    if (supabase && currentUser?.schoolId) {
      void supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'transactions',
          record_id: newTransaction.id,
          payload: newTransaction,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
    }

    setInvoices(updatedInvoices);
    if (supabase && currentUser?.schoolId) {
      void supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'invoices',
          record_id: updatedInvoice.id,
          payload: updatedInvoice,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
    }

    setStudents(prev => prev.map(student =>
      student.id === paymentData.studentId
        ? summarizeStudentFeesFromInvoices(student, updatedInvoices)
        : student
    ));

    return newTransaction;
  };

  const addInvoice = (invoice: Invoice) => {
    const updatedInvoices = [invoice, ...invoices.filter(existing => existing.id !== invoice.id)];
    setInvoices(updatedInvoices);
    setStudents(previous => previous.map(student =>
      student.id === invoice.studentId
        ? summarizeStudentFeesFromInvoices(student, updatedInvoices)
        : student
    ));
    if (supabase && currentUser?.schoolId) {
      void supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'invoices',
          record_id: invoice.id,
          payload: invoice,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
    }
  };

  const billingReconciliationKey = JSON.stringify({
    schoolId: currentUser?.schoolId,
    role: currentUser?.role,
    year: new Date().getFullYear(),
    billingDataLoaded: !supabase || ([
      'students',
      'invoices',
      'feeStructure'
    ] as const).every(collection => loadedSchoolCollections.current.collections.has(collection)),
    academicTerms: school.academicTerms,
    feeStructure,
    students: students.map(student => [
      student.id,
      student.admissionNumber,
      student.firstName,
      student.middleName,
      student.lastName,
      student.classLevel,
      student.category,
      student.status
    ])
  });

  useEffect(() => {
    if (!databaseLoaded || !['owner', 'admin', 'bursar'].includes(currentUser?.role || '')) return;
    if (supabase && !([
      'students',
      'invoices',
      'feeStructure'
    ] as const).every(collection => loadedSchoolCollections.current.collections.has(collection))) return;
    if (supabase && currentUser?.schoolId) {
      void (async () => {
        try {
          const response = await apiFetch('/api/billing/reconcile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ schoolId: currentUser.schoolId })
          });
          const result = await response.json().catch(() => ({})) as {
            invoices?: Invoice[];
            students?: Student[];
            error?: string;
          };
          if (!response.ok || !result.invoices || !result.students) {
            throw new Error(result.error || 'Automatic invoices and student balances could not be saved.');
          }
          if (result.invoices.length) {
            setInvoices(previous => {
              const byId = new Map(previous.map(invoice => [invoice.id, invoice]));
              result.invoices!.forEach(invoice => byId.set(invoice.id, invoice));
              return Array.from(byId.values());
            });
          }
          if (result.students.length) {
            setStudents(previous => {
              const updatedById = new Map(result.students!.map(student => [student.id, student]));
              return previous.map(student => updatedById.get(student.id) || student);
            });
          }
        } catch (error) {
          addNotification({
            title: 'Automatic billing could not be saved',
            message: error instanceof Error ? error.message : 'Automatic invoices and student balances could not be saved.',
            type: 'alert'
          });
        }
      })();
      return;
    }

    const year = new Date().getFullYear();
    const nextInvoices = reconcileAnnualStudentInvoices(
      students,
      feeStructure,
      getAcademicTerms(school.academicTerms),
      year,
      invoices
    );
    const changedInvoices = nextInvoices.filter(invoice => {
      const current = invoices.find(existing => existing.id === invoice.id);
      return !current || JSON.stringify(current) !== JSON.stringify(invoice);
    });
    const nextStudents = students.map(student =>
      summarizeStudentFeesFromInvoices(student, nextInvoices)
    );
    const changedStudents = nextStudents.filter(student => {
      const current = students.find(existing => existing.id === student.id);
      return current && (
        current.totalFeesInvoiced !== student.totalFeesInvoiced
        || current.totalFeesPaid !== student.totalFeesPaid
        || current.balanceDue !== student.balanceDue
        || current.feeStatus !== student.feeStatus
      );
    });
    if (!changedInvoices.length && !changedStudents.length) return;

    if (changedInvoices.length) setInvoices(nextInvoices);
    if (changedStudents.length) setStudents(nextStudents);
  }, [databaseLoaded, currentUser?.role, currentUser?.schoolId, billingReconciliationKey]);

  const markAttendance = (newRecords: AttendanceRecord[]) => {
    const scope = getTeacherAssignmentScope(currentUser, staff, getSchoolClassLevelOptions(school, students.map(student => student.classLevel)));
    const scopedRecords = isTeachingUser(currentUser, staff)
      ? newRecords.filter(record => {
          const student = students.find(item => item.id === record.studentId);
          return student && matchesTeacherScope(student, scope);
        })
      : newRecords;
    setAttendanceRecords(prev => {
      const recordsById = new Map(prev.map(record => [record.id, record]));
      scopedRecords.forEach(record => recordsById.set(record.id, record));
      return Array.from(recordsById.values());
    });
    if (supabase && currentUser?.schoolId) {
      void Promise.all(scopedRecords.map(async record => {
        if (isTeachingUser(currentUser, staff)) {
          const response = await apiFetch('/api/teacher/academic-write', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                schoolId: currentUser.schoolId,
                collection: 'attendanceRecords',
                record
              })
          });
          const result = await response.json().catch(() => null) as { error?: string } | null;
          if (!response.ok) throw new Error(result?.error || `Attendance could not be saved (${response.status}).`);
          return;
        }
        const { error } = await supabase
          .from('school_records')
          .upsert({
            school_id: currentUser.schoolId!,
            collection: 'attendanceRecords',
            record_id: record.id,
            payload: record,
            updated_at: new Date().toISOString()
          }, { onConflict: 'school_id,collection,record_id' });
        if (error) throw error;
      })).catch(error => {
        addNotification({
          title: 'Attendance could not be saved',
          message: error instanceof Error ? error.message : 'The school database could not save attendance.',
          type: 'alert'
        });
      });
    }
  };

  const saveExamRecord = async (record: ExamRecord): Promise<boolean> => {
    if (isTeachingUser(currentUser, staff)) {
      const scope = getTeacherAssignmentScope(currentUser, staff, getSchoolClassLevelOptions(school, students.map(student => student.classLevel)));
      const student = students.find(item => item.id === record.studentId);
      if (!student
        || !matchesAssignedClass(student, scope.assignedClasses)
        || !matchesTeachingSubject(record.subjectName, scope.teachingSubjects)) {
        addAuditLog('Restricted exam edit blocked', `Unauthorized class or subject edit blocked for ${record.studentName}.`);
        addNotification({
          title: 'Edit restricted',
          message: 'You can only edit marks for your assigned classes and subjects.',
          type: 'warning'
        });
        return false;
      }
    }

    if (supabase && currentUser?.schoolId) {
      try {
        if (isTeachingUser(currentUser, staff)) {
          const response = await apiFetch('/api/teacher/academic-write', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              schoolId: currentUser.schoolId,
              collection: 'examRecords',
              record
            })
          });
          const result = await response.json().catch(() => null) as { error?: string } | null;
          if (!response.ok) throw new Error(result?.error || `The server rejected the marks (${response.status}).`);
        } else {
          const { error } = await supabase
            .from('school_records')
            .upsert({
              school_id: currentUser.schoolId,
              collection: 'examRecords',
              record_id: record.id,
              payload: record,
              updated_at: new Date().toISOString()
            }, { onConflict: 'school_id,collection,record_id' });
          if (error) throw error;
        }
      } catch (error) {
        addNotification({
          title: 'Marks could not be saved',
          message: error instanceof Error ? error.message : 'The school database could not save these marks.',
          type: 'alert'
        });
        return false;
      }
    }

    setExamRecords(prev => {
      const idx = prev.findIndex(r => r.id === record.id);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = record;
        return updated;
      }
      return [record, ...prev];
    });

    if (record.status === 'Published') {
      setStudents(prev => prev.map(student => applyPublishedExamRecord(student, record)));
    }
    return true;
  };

  const saveExamRecords = async (
    records: ExamRecord[]
  ): Promise<{ complete: boolean; saved: number; total: number }> => {
    if (!records.length) return { complete: false, saved: 0, total: 0 };
    if (isTeachingUser(currentUser, staff)) {
      addNotification({
        title: 'Bulk marks not allowed',
        message: 'Teacher accounts must submit marks only for their assigned classes and subjects.',
        type: 'warning'
      });
      return { complete: false, saved: 0, total: records.length };
    }

    const batchSize = 500;
    let savedCount = 0;
    for (let index = 0; index < records.length; index += batchSize) {
      const batch = records.slice(index, index + batchSize);
      if (supabase && currentUser?.schoolId) {
        try {
          const { error } = await supabase
            .from('school_records')
            .upsert(batch.map(record => ({
              school_id: currentUser.schoolId!,
              collection: 'examRecords',
              record_id: record.id,
              payload: record,
              updated_at: new Date().toISOString()
            })), { onConflict: 'school_id,collection,record_id' });
          if (error) throw error;
        } catch (error) {
          addNotification({
            title: 'Marks could not be saved',
            message: error instanceof Error ? error.message : 'The school database could not save this batch of marks.',
            type: 'alert'
          });
          return { complete: false, saved: savedCount, total: records.length };
        }
      }

      setExamRecords(previous => {
        const recordsById = new Map(previous.map(record => [record.id, record]));
        batch.forEach(record => recordsById.set(record.id, record));
        return Array.from(recordsById.values());
      });

      const publishedByStudent = new Map<string, ExamRecord[]>();
      batch.filter(record => record.status === 'Published').forEach(record => {
        const studentRecords = publishedByStudent.get(record.studentId) || [];
        studentRecords.push(record);
        publishedByStudent.set(record.studentId, studentRecords);
      });
      if (publishedByStudent.size) {
        setStudents(previous => previous.map(student =>
          (publishedByStudent.get(student.id) || []).reduce<Student>(
            (updated, record) => applyPublishedExamRecord(updated, record),
            student
          )
        ));
      }
      savedCount += batch.length;
    }
    return { complete: true, saved: savedCount, total: records.length };
  };

  const reviewExamSubmission = async (
    submissionId: string,
    decision: 'approve' | 'reject',
    notes = ''
  ): Promise<boolean> => {
    if (currentUser?.role !== 'academic_master' || !currentUser.schoolId) {
      addNotification({
        title: 'Review not allowed',
        message: 'Only the assigned academic master can approve or reject submitted marks.',
        type: 'warning'
      });
      return false;
    }

    try {
      const response = await apiFetch('/api/academic/exam-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          submissionId,
          decision,
          notes
        })
      });
      const result = await response.json().catch(() => null) as {
        records?: ExamRecord[];
        error?: string;
      } | null;
      if (!response.ok || !result?.records?.length) {
        throw new Error(result?.error || `The review could not be saved (${response.status}).`);
      }

      setExamRecords(previous => previous.map(existing =>
        result.records?.find(record => record.id === existing.id) || existing
      ));
      if (decision === 'approve') {
        setStudents(previous => result.records!.reduce(
          (updatedStudents, record) => updatedStudents.map(student => applyPublishedExamRecord(student, record)),
          previous
        ));
      }
      addNotification({
        title: decision === 'approve' ? 'Marks approved' : 'Marks returned to teacher',
        message: decision === 'approve'
          ? `${result.records.length} student marks are now published.`
          : `${result.records.length} student marks were rejected with review feedback.`,
        type: decision === 'approve' ? 'success' : 'info'
      });
      return true;
    } catch (error) {
      addNotification({
        title: 'Review could not be saved',
        message: error instanceof Error ? error.message : 'The academic review request failed.',
        type: 'alert'
      });
      return false;
    }
  };

  const markNotificationRead = (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const dismissNotification = (id: string) => {
    setNotifications(prev => prev.filter(n => n.id !== id));
  };

  const addNotification = (notif: Omit<NotificationItem, 'id' | 'time' | 'read'>) => {
    const newNotif: NotificationItem = {
      ...notif,
      id: `notif_${Date.now()}`,
      time: 'Just now',
      read: false
    };
    setNotifications(prev => [newNotif, ...prev]);
    return newNotif.id;
  };

  const recordSecurityActivity = async (event: SchoolSecurityActivity, schoolId?: string) => {
    const activitySchoolId = schoolId ?? currentUserRef.current?.schoolId;
    try {
      const entry = await reportSchoolSecurityActivity(event, schoolId);
      if (entry && currentUserRef.current?.schoolId === activitySchoolId) {
        setAuditLogs(prev => [entry, ...prev].slice(0, 500));
      }
    } catch (error) {
      addNotification({
        title: 'Security activity could not be saved',
        message: error instanceof Error ? error.message : 'The security activity could not be recorded.',
        type: 'warning'
      });
    }
  };

  useEffect(() => {
    if (!supabase || !databaseLoaded || !currentUser?.schoolId || activeScreen === 'login') return;

    const dataKey = `${currentUser.id}:${currentUser.schoolId}:${currentUser.role}`;
    const schoolId = currentUser.schoolId;
    if (loadedSchoolCollections.current.key !== dataKey) return;
    const allowedCollections = ROLE_SCHOOL_RECORD_COLLECTIONS[currentUser.role];
    const schoolCollectionLoadKey = (collection: SchoolRecordCollection) => `${dataKey}:${collection}`;
    const needsFullStudentCollection = activeScreen !== 'student_directory'
      && !studentCollectionComplete.current;
    const requestedCollections = (SCREEN_SCHOOL_RECORD_COLLECTIONS[activeScreen] || [])
      .filter(collection =>
        allowedCollections.includes(collection)
        && (!loadedSchoolCollections.current.collections.has(collection)
          || (collection === 'students' && needsFullStudentCollection))
        && !loadingSchoolCollections.current.has(schoolCollectionLoadKey(collection))
      );
    const isStudentProfile = activeScreen === 'student_profile'
      && Boolean(selectedStudentId)
      && currentUser.role !== 'student'
      && currentUser.role !== 'parent';
    const reportCardStudentId = activeReportCardStudent?.id || '';
    const detailStudentId = isStudentProfile ? selectedStudentId : reportCardStudentId;
    const isReportCardOnly = Boolean(reportCardStudentId) && !isStudentProfile;
    const studentDetailKey = (collection: SchoolRecordCollection) =>
      `${dataKey}:${detailStudentId}:${collection}`;
    const requestedDetailCollections = isStudentProfile || isReportCardOnly
      ? (isReportCardOnly
        ? ['examRecords'] as const
        : ['examRecords', 'attendanceRecords', 'invoices', 'transactions'] as const)
        .filter(collection =>
          allowedCollections.includes(collection)
          && !loadedSchoolCollections.current.collections.has(collection)
          && !loadedSchoolStudentDetails.current.has(studentDetailKey(collection))
          && !loadingSchoolStudentDetails.current.has(studentDetailKey(collection))
        )
      : [];
    const loadSelectedStudent = isStudentProfile
      && !students.some(student => student.id === detailStudentId)
      && !loadedSchoolStudentDetails.current.has(studentDetailKey('students'))
      && !loadingSchoolStudentDetails.current.has(studentDetailKey('students'));
    if (!requestedCollections.length && !requestedDetailCollections.length && !loadSelectedStudent) return;
    requestedCollections.forEach(collection =>
      loadingSchoolCollections.current.add(schoolCollectionLoadKey(collection))
    );
    requestedDetailCollections.forEach(collection =>
      loadingSchoolStudentDetails.current.add(studentDetailKey(collection))
    );
    if (loadSelectedStudent) loadingSchoolStudentDetails.current.add(studentDetailKey('students'));

    void (async () => {
      try {
        const [collectionResult, studentDetailsResult, selectedStudentResult] = await Promise.all([
          requestedCollections.length
            ? supabase
              .from('school_records')
              .select('collection, payload, updated_at')
              .eq('school_id', schoolId)
              .in('collection', requestedCollections)
              .order('updated_at', { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          requestedDetailCollections.length
            ? supabase
              .from('school_records')
              .select('collection, payload, updated_at')
              .eq('school_id', schoolId)
              .in('collection', requestedDetailCollections)
              .contains('payload', { studentId: detailStudentId })
              .order('updated_at', { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          loadSelectedStudent
            ? supabase
              .from('school_records')
              .select('payload')
              .eq('school_id', schoolId)
              .eq('collection', 'students')
              .eq('record_id', detailStudentId)
              .maybeSingle()
            : Promise.resolve({ data: null, error: null })
        ]);
        const error = collectionResult.error || studentDetailsResult.error || selectedStudentResult.error;
        if (error) throw error;

        const activeUser = currentUserRef.current;
        if (!activeUser
          || activeUser.id !== currentUser.id
          || activeUser.schoolId !== schoolId
          || activeUser.role !== currentUser.role) return;
        const records = collectionResult.data || [];
        const recordsFor = (collection: SchoolRecordCollection) => records
          .filter(record => record.collection === collection)
          .map(record => record.payload)
          .filter(Boolean);
        const details = studentDetailsResult.data || [];
        const detailsFor = (collection: SchoolRecordCollection) => details
          .filter(record => record.collection === collection)
          .map(record => record.payload)
          .filter(Boolean);

        const loadedStudents = requestedCollections.includes('students')
          ? recordsFor('students') as Student[]
          : students;
        const selectedStudent = selectedStudentResult.data?.payload as Student | undefined;
        const studentsWithSelectedRecord = selectedStudent
          ? [...loadedStudents.filter(student => student.id !== selectedStudent.id), selectedStudent]
          : loadedStudents;
        const loadedExamRecords = requestedCollections.includes('examRecords')
          ? recordsFor('examRecords') as ExamRecord[]
          : [...examRecords, ...detailsFor('examRecords') as ExamRecord[]];
        const publishedStudents = loadedExamRecords.reduce(
            (schoolStudents, record) => schoolStudents.map(student => applyPublishedExamRecord(student, record)),
            studentsWithSelectedRecord.map(recalculateStudentDivision)
          );
        if (requestedCollections.includes('students')
          || requestedCollections.includes('examRecords')
          || details.length
          || selectedStudent) {
          setStudents(publishedStudents);
        }
        if (requestedCollections.includes('staff')) setStaff(recordsFor('staff') as TeacherStaff[]);
        if (requestedCollections.includes('feeStructure')) setFeeStructure(recordsFor('feeStructure') as FeeStructureItem[]);
        if (requestedCollections.includes('invoices')) setInvoices(recordsFor('invoices') as Invoice[]);
        if (requestedCollections.includes('transactions')) setTransactions(recordsFor('transactions') as PaymentTransaction[]);
        if (requestedCollections.includes('attendanceRecords')) setAttendanceRecords(recordsFor('attendanceRecords') as AttendanceRecord[]);
        if (requestedCollections.includes('examRecords')) setExamRecords(loadedExamRecords);
        if (details.length && requestedDetailCollections.includes('examRecords')) {
          setExamRecords(previous => [...previous, ...detailsFor('examRecords') as ExamRecord[]]);
        }
        if (requestedDetailCollections.includes('invoices')) {
          setInvoices(previous => {
            const byId = new Map(previous.map(invoice => [invoice.id, invoice]));
            (detailsFor('invoices') as Invoice[]).forEach(invoice => byId.set(invoice.id, invoice));
            return Array.from(byId.values());
          });
        }
        if (requestedDetailCollections.includes('transactions')) {
          setTransactions(previous => {
            const byId = new Map(previous.map(transaction => [transaction.id, transaction]));
            (detailsFor('transactions') as PaymentTransaction[]).forEach(transaction => byId.set(transaction.id, transaction));
            return Array.from(byId.values());
          });
        }
        if (requestedDetailCollections.includes('attendanceRecords')) {
          setAttendanceRecords(previous => {
            const byId = new Map(previous.map(record => [record.id, record]));
            (detailsFor('attendanceRecords') as AttendanceRecord[]).forEach(record => byId.set(record.id, record));
            return Array.from(byId.values());
          });
        }
        if (requestedCollections.includes('libraryBooks')) setLibraryBooks(recordsFor('libraryBooks') as LibraryBook[]);
        if (requestedCollections.includes('libraryLoans')) setLibraryLoans(recordsFor('libraryLoans') as LibraryLoan[]);
        if (requestedCollections.includes('classTimetables')) setTimetableEntries(recordsFor('classTimetables') as TimetableEntry[]);
        if (requestedCollections.includes('schoolCalendar')) setSchoolCalendarEvents(recordsFor('schoolCalendar') as SchoolCalendarEvent[]);
        if (requestedCollections.includes('auditLogs')) setAuditLogs(recordsFor('auditLogs').reverse() as AuditLogEntry[]);

        requestedCollections.forEach(collection => loadedSchoolCollections.current.collections.add(collection));
        if (requestedCollections.includes('students')) {
          studentPageOffset.current = loadedStudents.length;
          studentCollectionComplete.current = true;
          setStudentPageInfo({ total: loadedStudents.length, hasMore: false, loading: false });
        }
        requestedDetailCollections.forEach(collection =>
          loadedSchoolStudentDetails.current.add(studentDetailKey(collection))
        );
        if (selectedStudent) loadedSchoolStudentDetails.current.add(studentDetailKey('students'));
        setLoadedSchoolCollectionsVersion(version => version + 1);
      } catch (error) {
        if (currentUserRef.current?.id === currentUser.id) {
          addNotification({
            title: 'Screen data could not be loaded',
            message: error instanceof Error ? error.message : 'The requested school records could not be loaded.',
            type: 'alert'
          });
        }
      } finally {
        requestedCollections.forEach(collection =>
          loadingSchoolCollections.current.delete(schoolCollectionLoadKey(collection))
        );
        requestedDetailCollections.forEach(collection =>
          loadingSchoolStudentDetails.current.delete(studentDetailKey(collection))
        );
        if (loadSelectedStudent) loadingSchoolStudentDetails.current.delete(studentDetailKey('students'));
      }
    })();
  }, [
    activeScreen,
    currentUser?.id,
    currentUser?.role,
    currentUser?.schoolId,
    databaseLoaded,
    activeReportCardStudent?.id,
    selectedStudentId,
    loadedSchoolCollectionsVersion
  ]);

  useEffect(() => {
    if (!currentUser) return;

    let lastActivityAt = Date.now();
    let lastScheduledAt = lastActivityAt;
    let warningNotificationId: string | null = null;
    let sessionExpired = false;
    let warningTimer: number | undefined;
    let expiryTimer: number | undefined;

    const clearTimers = () => {
      if (warningTimer !== undefined) window.clearTimeout(warningTimer);
      if (expiryTimer !== undefined) window.clearTimeout(expiryTimer);
    };

    const dismissWarning = () => {
      if (!warningNotificationId) return;
      dismissNotification(warningNotificationId);
      warningNotificationId = null;
    };

    const expireSession = async () => {
      if (sessionExpired) return;
      sessionExpired = true;
      clearTimers();
      dismissWarning();
      await recordSecurityActivity('session_expired', currentUser.schoolId);
      logout();
      const message = t(
        'You were signed out after 30 minutes of inactivity. Sign in again to continue.',
        'Umetolewa baada ya dakika 30 bila shughuli. Ingia tena ili kuendelea.'
      );
      setAuthRestoreError(message);
      addNotification({
        title: t('Session expired', 'Kipindi kimeisha'),
        message,
        type: 'warning'
      });
    };

    const scheduleTimers = () => {
      clearTimers();
      const elapsed = Math.max(0, Date.now() - lastActivityAt);
      const remaining = Math.max(0, SESSION_IDLE_TIMEOUT_MS - elapsed);
      const warningDelay = Math.max(0, remaining - SESSION_WARNING_LEAD_MS);

      warningTimer = window.setTimeout(() => {
        const status = getInactivityStatus(lastActivityAt, Date.now());
        if (status.expired) {
          void expireSession();
        } else if (status.warning && !warningNotificationId) {
          warningNotificationId = addNotification({
            title: t('Session ending soon', 'Kipindi kinaisha hivi karibuni'),
            message: t(
              'You will be signed out in one minute due to inactivity. Continue using the system to stay signed in.',
              'Utatolewa baada ya dakika moja bila shughuli. Endelea kutumia mfumo ili ubaki umeingia.'
            ),
            type: 'warning'
          });
        }
      }, warningDelay);

      expiryTimer = window.setTimeout(() => {
        if (getInactivityStatus(lastActivityAt, Date.now()).expired) {
          void expireSession();
        } else {
          scheduleTimers();
        }
      }, remaining);
    };

    const handleActivity = () => {
      const now = Date.now();
      if (getInactivityStatus(lastActivityAt, now).expired) {
        void expireSession();
        return;
      }

      lastActivityAt = now;
      dismissWarning();
      if (now - lastScheduledAt < 1000) return;
      lastScheduledAt = now;
      scheduleTimers();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') handleActivity();
    };

    scheduleTimers();
    window.addEventListener('pointerdown', handleActivity, { passive: true });
    window.addEventListener('pointermove', handleActivity, { passive: true });
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('scroll', handleActivity, { passive: true });
    window.addEventListener('touchstart', handleActivity, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimers();
      dismissWarning();
      window.removeEventListener('pointerdown', handleActivity);
      window.removeEventListener('pointermove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [currentUser?.id, language]);

  const addAuditLog = (action: string, details: string) => {
    const entry: AuditLogEntry = {
      id: `audit_${Date.now()}`,
      action,
      details,
      actor: currentUser?.email || 'system',
      time: new Date().toLocaleString()
    };
    setAuditLogs(prev => [entry, ...prev].slice(0, 500));
    if (supabase && currentUser?.schoolId) {
      void supabase
        .from('school_records')
        .upsert({
          school_id: currentUser.schoolId,
          collection: 'auditLogs',
          record_id: entry.id,
          payload: entry,
          updated_at: new Date().toISOString()
        }, { onConflict: 'school_id,collection,record_id' });
    }
  };

  const saveLibraryBook = (book: LibraryBook) => {
    if (currentUser?.role !== 'owner' && currentUser?.role !== 'admin' && currentUser?.role !== 'librarian') {
      addAuditLog('Library write blocked', `Unauthorized book update attempt for ${book.title}.`);
      return;
    }
    setLibraryBooks(prev => [book, ...prev.filter(existing => existing.id !== book.id)]);
    if (supabase && currentUser?.schoolId) {
      void apiFetch('/api/library/write', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          collection: 'libraryBooks',
          record: book
        })
      }).catch(() => undefined);
      void supabase.from('school_records').upsert({
        school_id: currentUser.schoolId,
        collection: 'libraryBooks',
        record_id: book.id,
        payload: book,
        updated_at: new Date().toISOString()
      }, { onConflict: 'school_id,collection,record_id' });
    }
  };

  const deleteLibraryBook = (id: string) => {
    if (currentUser?.role !== 'owner' && currentUser?.role !== 'admin' && currentUser?.role !== 'librarian') return;
    setLibraryBooks(prev => prev.filter(book => book.id !== id));
    if (supabase && currentUser?.schoolId) {
      void apiFetch('/api/library/write', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          collection: 'libraryBooks',
          deleteId: id
        })
      }).catch(() => undefined);
      void supabase.from('school_records')
        .delete()
        .eq('school_id', currentUser.schoolId)
        .eq('collection', 'libraryBooks')
        .eq('record_id', id);
    }
  };

  const saveLibraryLoan = (loan: LibraryLoan) => {
    if (currentUser?.role !== 'owner' && currentUser?.role !== 'admin' && currentUser?.role !== 'librarian') {
      addAuditLog('Library loan blocked', `Unauthorized loan update attempt for ${loan.studentName}.`);
      return;
    }
    setLibraryLoans(prev => [loan, ...prev.filter(existing => existing.id !== loan.id)]);
    if (supabase && currentUser?.schoolId) {
      void apiFetch('/api/library/write', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          collection: 'libraryLoans',
          record: loan
        })
      }).catch(() => undefined);
      void supabase.from('school_records').upsert({
        school_id: currentUser.schoolId,
        collection: 'libraryLoans',
        record_id: loan.id,
        payload: loan,
        updated_at: new Date().toISOString()
      }, { onConflict: 'school_id,collection,record_id' });
    }
  };

  const requirePlanningEditor = () => {
    if (!['owner', 'admin', 'academic_master'].includes(currentUser?.role || '')) {
      throw new Error('Only an owner, administrator, or academic master can edit school planning records.');
    }
    if (!hasSchoolEntitlement(school, school.createdAt, 'schoolPlanning')) {
      throw new Error('Timetables and the school calendar are available on Growth and Enterprise plans.');
    }
  };

  const saveTimetableEntries = async (entries: TimetableEntry[]) => {
    requirePlanningEditor();
    if (!entries.length) return;
    if (supabase) {
      if (!currentUser?.schoolId) throw new Error('Your school membership is missing. Sign in again and retry.');
      const { error } = await supabase.from('school_records').upsert(entries.map(entry => ({
        school_id: currentUser.schoolId!,
        collection: 'classTimetables',
        record_id: entry.id,
        payload: entry,
        updated_at: new Date().toISOString()
      })), { onConflict: 'school_id,collection,record_id' });
      if (error) throw new Error(`The timetable could not be saved: ${error.message}`);
    }
    setTimetableEntries(previous => {
      const records = new Map(previous.map(entry => [entry.id, entry]));
      entries.forEach(entry => records.set(entry.id, entry));
      return [...records.values()];
    });
  };

  const deleteTimetableEntry = async (id: string) => {
    requirePlanningEditor();
    if (supabase) {
      if (!currentUser?.schoolId) throw new Error('Your school membership is missing. Sign in again and retry.');
      const { error } = await supabase.from('school_records')
        .delete()
        .eq('school_id', currentUser.schoolId)
        .eq('collection', 'classTimetables')
        .eq('record_id', id);
      if (error) throw new Error(`The timetable entry could not be deleted: ${error.message}`);
    }
    setTimetableEntries(previous => previous.filter(entry => entry.id !== id));
  };

  const saveSchoolCalendarEvents = async (events: SchoolCalendarEvent[]) => {
    requirePlanningEditor();
    if (!events.length) return;
    if (supabase) {
      if (!currentUser?.schoolId) throw new Error('Your school membership is missing. Sign in again and retry.');
      const { error } = await supabase.from('school_records').upsert(events.map(event => ({
        school_id: currentUser.schoolId!,
        collection: 'schoolCalendar',
        record_id: event.id,
        payload: event,
        updated_at: new Date().toISOString()
      })), { onConflict: 'school_id,collection,record_id' });
      if (error) throw new Error(`The school calendar could not be saved: ${error.message}`);
    }
    setSchoolCalendarEvents(previous => {
      const records = new Map(previous.map(event => [event.id, event]));
      events.forEach(event => records.set(event.id, event));
      return [...records.values()];
    });
  };

  const deleteSchoolCalendarEvent = async (id: string) => {
    requirePlanningEditor();
    if (supabase) {
      if (!currentUser?.schoolId) throw new Error('Your school membership is missing. Sign in again and retry.');
      const { error } = await supabase.from('school_records')
        .delete()
        .eq('school_id', currentUser.schoolId)
        .eq('collection', 'schoolCalendar')
        .eq('record_id', id);
      if (error) throw new Error(`The calendar event could not be deleted: ${error.message}`);
    }
    setSchoolCalendarEvents(previous => previous.filter(event => event.id !== id));
  };

  return (
    <AppContext.Provider value={{
      activeScreen,
      navigateTo,
      goBack,
      canGoBack,
      currentUser,
      authInitializing,
      authRestoreError,
      mustChangePortalPassword,
      passwordRecoveryMode,
      setPasswordRecoveryMode: updatePasswordRecoveryMode,
      databaseStatus,
      enterLocalWorkspace,
      setCurrentUser,
      loginWithEmail,
      signUpSchoolOwner,
      recordSecurityActivity,
      logout,
      language,
      setLanguage,
      t,
      isScreenAllowed,
      getAllowedScreens,
      getDefaultScreenForRole,
      school,
      updateSchool,
      students,
      studentPageInfo,
      loadMoreStudents,
      selectedStudentId,
      selectedStudent,
      setSelectedStudentId,
      addStudent,
      updateStudent,
      updateStudents,
      staff,
      addStaff,
      updateStaff,
      deleteStaff,
      feeStructure,
      addFeeItem,
      updateFeeItem,
      deleteFeeItem,
      updateFeeStructure,
      transactions,
      invoices,
      addInvoice,
      recordPayment,
      attendanceRecords,
      markAttendance,
      examRecords,
      saveExamRecord,
      saveExamRecords,
      reviewExamSubmission,
      libraryBooks,
      libraryLoans,
      saveLibraryBook,
      deleteLibraryBook,
      saveLibraryLoan,
      timetableEntries,
      saveTimetableEntries,
      deleteTimetableEntry,
      schoolCalendarEvents,
      saveSchoolCalendarEvents,
      deleteSchoolCalendarEvent,
      notifications,
      markNotificationRead,
      dismissNotification,
      addNotification,
      activeReceipt,
      setActiveReceipt,
      activeReportCardStudent,
      setActiveReportCardStudent,
      auditLogs,
      addAuditLog
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
