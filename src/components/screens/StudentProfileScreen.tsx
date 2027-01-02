import React, { useEffect, useState } from 'react';
import { 
  UserCheck, 
  Award, 
  CalendarCheck, 
  DollarSign, 
  FileText, 
  MessageSquare, 
  ArrowLeft, 
  Phone, 
  Mail, 
  MapPin, 
  ShieldCheck, 
  CheckCircle2, 
  AlertCircle, 
  HeartPulse, 
  Sparkles,
  BookOpen,
  Printer,
  ChevronRight,
  Pencil,
  Save
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  Radar, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip 
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { SendSmsModal } from '../modals/SendSmsModal';
import { hasSchoolEntitlement } from '../../lib/packages';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, matchesTeacherScope } from '../../lib/teacherAssignments';
import { isValidEmailAddress } from '../../lib/authValidation';
import { filterPersonNameInput, isValidNonFutureDate, isValidPersonName, isValidPhoneNumber } from '../../lib/formValidation';
import { summarizeStudentAttendance } from '../../lib/attendance';
import { filterTransactionsForStudent } from '../../lib/feeBilling';
import { isTanzaniaFormFourClass } from '../../lib/tanzaniaEducation';
import { apiFetch } from '../../lib/api';
import { canEditStudentRecord } from '../../lib/roles';
import { getStudentAcademicResults } from '../../lib/examReview';
import type { Invoice, PaymentTransaction } from '../../types';

export const StudentProfileScreen: React.FC = () => {
  const { 
    selectedStudent, 
    students,
    invoices,
    recordPayment,
    navigateTo, 
    school, 
    setActiveReportCardStudent, 
    setActiveReceipt,
    transactions,
    examRecords,
    attendanceRecords,
    updateStudent,
    addNotification,
    currentUser,
    staff,
    t 
  } = useApp();

  const [activeTab, setActiveTab] = useState<'academics' | 'bio' | 'attendance' | 'finance'>('academics');
  const [showSmsModal, setShowSmsModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSavingStudentChanges, setIsSavingStudentChanges] = useState(false);
  const [showPortalAccessForm, setShowPortalAccessForm] = useState(false);
  const [isActivatingPortal, setIsActivatingPortal] = useState(false);
  const [showPortalSmsForm, setShowPortalSmsForm] = useState(false);
  const [isSendingPortalCredentials, setIsSendingPortalCredentials] = useState(false);
  const [showPasswordChangeForm, setShowPasswordChangeForm] = useState(false);
  const [newPortalPassword, setNewPortalPassword] = useState('');
  const [confirmPortalPassword, setConfirmPortalPassword] = useState('');
  const [isChangingPortalPassword, setIsChangingPortalPassword] = useState(false);
  const [paymentInvoiceId, setPaymentInvoiceId] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Bank Transfer' | 'Mobile Money'>('Cash');
  const [paymentReference, setPaymentReference] = useState('');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const isTeacher = currentUser?.role === 'teacher';
  const isPortalUser = currentUser?.role === 'student' || currentUser?.role === 'parent';
  const canEditStudentInfo = canEditStudentRecord(currentUser?.role);
  const canRecordPayment = ['owner', 'admin', 'bursar'].includes(currentUser?.role || '');
  const canManageStudentPortal = ['owner', 'admin', 'receptionist'].includes(currentUser?.role || '');
  const assignmentScope = getTeacherAssignmentScope(
    currentUser,
    staff,
    getSchoolClassLevelOptions(school, students.map(item => item.classLevel))
  );

  const student = selectedStudent;
  const studentInvoices = invoices.filter(invoice => invoice.studentId === student?.id);
  const selectedPaymentInvoice = studentInvoices.find(invoice => invoice.id === paymentInvoiceId);

  if (!student) {
    return (
      <div className="p-8 text-center text-slate-500">
        <p>No student found.</p>
        <button 
          onClick={() => navigateTo(isPortalUser ? 'dashboard' : 'student_directory')}
          className="mt-4 px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-bold"
        >
          {isPortalUser ? 'Return to Dashboard' : 'Return to Directory'}
        </button>
      </div>
    );
  }

  const studentTransactions = filterTransactionsForStudent<PaymentTransaction>(transactions || [], student);
  const isFormFourStudent = isTanzaniaFormFourClass(student.classLevel);
  const studentAttendanceRecords = attendanceRecords.filter(record => record.studentId === student.id);
  const attendanceSummary = studentAttendanceRecords.length > 0
    ? summarizeStudentAttendance(studentAttendanceRecords)
    : {
        attendanceRate: student.attendanceRate ?? 0,
        daysPresent: student.daysPresent ?? 0,
        daysExcused: student.daysExcused ?? 0,
        daysAbsent: student.daysAbsent ?? 0
      };

  const academicResults = getStudentAcademicResults(student, examRecords);
  const eligibleSubjectNames = new Set(
    academicResults.subjects.map(subject => subject.subjectName.trim().toLowerCase())
  );
  const radarData = academicResults.subjects
    .filter(subject => subject.score !== null)
    .map(subject => ({
    subject: subject.subjectName ? subject.subjectName.split(' ')[0] : 'Subject',
    score: subject.score || 0,
    fullMark: 100
  }));

  const publishedStudentExamRecords = examRecords.filter(record =>
    record.studentId === student.id
    && record.status === 'Published'
    && eligibleSubjectNames.has(record.subjectName.trim().toLowerCase())
  );
  const publishedExamAverage = academicResults.averageScore;
  const termTotals = new Map<string, { term: string; total: number; count: number }>();
  publishedStudentExamRecords.forEach(record => {
    const key = `${record.term} ${record.year}`;
    const entry = termTotals.get(key) || { term: key, total: 0, count: 0 };
    entry.total += record.totalScore;
    entry.count += 1;
    termTotals.set(key, entry);
  });
  const termProgressData = Array.from(termTotals.values(), entry => ({
    term: entry.term,
    average: entry.total / entry.count
  }));
  const studentAge = student.dob
    ? Math.max(0, Math.floor((Date.now() - new Date(student.dob).getTime()) / 31557600000))
    : undefined;
  const latestVerifiedTransaction = studentTransactions.find(transaction => transaction.status === 'Verified');
  const [editForm, setEditForm] = useState({
    firstName: student.firstName,
    middleName: student.middleName,
    lastName: student.lastName,
    gender: student.gender,
    dob: student.dob,
    nationalIdNumber: student.nationalIdNumber || '',
    classLevel: student.classLevel,
    stream: student.stream,
    subjectScope: student.subjectScope || 'All Subjects',
    combination: student.combination || '',
    category: student.category,
    boardingHouse: student.boardingHouse || '',
    guardianName: student.guardianName,
    guardianPhone: student.guardianPhone,
    guardianEmail: student.guardianEmail,
    residentialAddress: student.residentialAddress,
    medicalConditions: student.medicalConditions || '',
    specialNeeds: student.specialNeeds || ''
  });

  useEffect(() => {
    setEditForm({
      firstName: student.firstName,
      middleName: student.middleName,
      lastName: student.lastName,
      gender: student.gender,
      dob: student.dob,
      nationalIdNumber: student.nationalIdNumber || '',
      classLevel: student.classLevel,
      stream: student.stream,
      category: student.category,
      boardingHouse: student.boardingHouse || '',
      guardianName: student.guardianName,
      guardianPhone: student.guardianPhone,
      guardianEmail: student.guardianEmail,
      residentialAddress: student.residentialAddress,
      medicalConditions: student.medicalConditions || '',
      specialNeeds: student.specialNeeds || ''
    });
  }, [student.id]);

  if (currentUser?.role === 'teacher' && !matchesTeacherScope(student, assignmentScope)) {
    return (
      <div role="alert" className="m-6 rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <p className="font-bold">This student is outside your assigned classes.</p>
        <button type="button" onClick={() => navigateTo('student_directory')} className="mt-3 font-semibold underline">
          Return to your assigned students
        </button>
      </div>
    );
  }

  const saveStudentChanges = async () => {
    if (!canEditStudentInfo || isSavingStudentChanges) return;
    if (!isValidPersonName(editForm.firstName) || !isValidPersonName(editForm.lastName)
      || !isValidPersonName(editForm.middleName, true) || !isValidPersonName(editForm.guardianName, true)) {
      addNotification({ title: 'Check student or guardian name', message: 'Use English letters A-Z and spaces only.', type: 'warning' });
      return;
    }
    if (!isValidPhoneNumber(editForm.guardianPhone, true)) {
      addNotification({ title: 'Check guardian phone', message: 'Enter a phone number containing 7 to 15 digits, or leave it blank.', type: 'warning' });
      return;
    }
    if (editForm.guardianEmail && !isValidEmailAddress(editForm.guardianEmail)) {
      addNotification({ title: 'Check guardian email', message: 'Enter a valid email address, or leave it blank.', type: 'warning' });
      return;
    }
    if (!isValidNonFutureDate(editForm.dob)) {
      addNotification({ title: 'Check date of birth', message: 'Enter a valid date of birth that is not in the future.', type: 'warning' });
      return;
    }
    setIsSavingStudentChanges(true);
    try {
      await updateStudent(student.id, {
        ...editForm,
        boardingHouse: editForm.category === 'Boarder' ? editForm.boardingHouse : undefined
      });
      setIsEditing(false);
      addNotification({
        title: 'Student profile updated',
        message: 'The changes were saved to the school database.',
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Student profile not updated',
        message: error instanceof Error ? error.message : 'The student record could not be saved.',
        type: 'error'
      });
    } finally {
      setIsSavingStudentChanges(false);
    }
  };

  const openPaymentForm = (invoice: Invoice) => {
    setPaymentInvoiceId(invoice.id);
    setPaymentAmount(String(invoice.balanceTzs));
    setPaymentReference('');
    setPayerName(student.guardianName || '');
    setPayerPhone(student.guardianPhone || '');
  };

  const handleRecordStudentPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPaymentInvoice) return;
    const amountTzs = Number(paymentAmount);
    if (!Number.isSafeInteger(amountTzs) || amountTzs <= 0 || amountTzs > selectedPaymentInvoice.balanceTzs) {
      addNotification({
        title: 'Invalid payment amount',
        message: 'Enter a positive whole amount no greater than the invoice balance.',
        type: 'warning'
      });
      return;
    }

    setIsRecordingPayment(true);
    try {
      const transaction = await recordPayment({
        invoiceId: selectedPaymentInvoice.id,
        studentId: student.id,
        studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        classLevel: student.classLevel,
        amountTzs,
        paymentMethod,
        transactionReference: paymentReference.trim(),
        gepgControlNumber: selectedPaymentInvoice.gepgControlNumber || '',
        date: new Date().toISOString().slice(0, 10),
        payerName: payerName.trim() || student.guardianName || student.firstName,
        payerPhone: payerPhone.trim() || student.guardianPhone,
        status: 'Verified',
        collectedBy: currentUser?.name || '',
        remarks: ''
      });
      setPaymentInvoiceId('');
      setActiveReceipt(transaction);
      addNotification({
        title: 'Payment recorded',
        message: `${transaction.receiptNumber} was issued for TZS ${amountTzs.toLocaleString()}.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Payment not recorded',
        message: error instanceof Error ? error.message : 'The payment could not be saved.',
        type: 'alert'
      });
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleActivateStudentPortal = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!currentUser?.schoolId) {
      addNotification({
        title: 'Portal account not activated',
        message: 'Your signed-in account is not linked to a school.',
        type: 'error'
      });
      return;
    }

    setIsActivatingPortal(true);
    try {
      const response = await apiFetch('/api/student-portal/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          studentId: student.id
        })
      });
      const result = await response.json().catch(() => null) as {
        portalUsername?: string;
        initialPassword?: string;
        temporaryPassword?: string;
        error?: string;
      } | null;
      const passwordToShare = result?.initialPassword || result?.temporaryPassword;
      if (!response.ok || !result?.portalUsername || !passwordToShare) {
        throw new Error(result?.error || 'The student portal account could not be activated.');
      }

      addNotification({
        title: 'Student & guardian account activated',
        message: `Portal username: ${result.portalUsername} • Temporary password: ${passwordToShare} • Give these credentials securely to the student and guardian; a new password is required at first sign-in.`,
        type: 'success'
      });
      setShowPortalAccessForm(false);
    } catch (error) {
      addNotification({
        title: 'Student portal activation failed',
        message: error instanceof Error ? error.message : 'The student portal account could not be activated.',
        type: 'error'
      });
    } finally {
      setIsActivatingPortal(false);
    }
  };

  const handleSendPortalCredentials = async () => {
    if (!currentUser?.schoolId || !student.guardianPhone.trim()) return;

    setIsSendingPortalCredentials(true);
    let credentials: { portalUsername: string; temporaryPassword: string } | undefined;
    let smsAttempted = false;
    try {
      const activationResponse = await apiFetch('/api/student-portal/accounts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ schoolId: currentUser.schoolId, studentId: student.id })
      });
      const activation = await activationResponse.json().catch(() => null) as {
        portalUsername?: string;
        temporaryPassword?: string;
        initialPassword?: string;
        error?: string;
      } | null;
      const temporaryPassword = activation?.temporaryPassword || activation?.initialPassword;
      if (!activationResponse.ok || !activation?.portalUsername || !temporaryPassword) {
        throw new Error(activation?.error || 'The portal login could not be reset.');
      }
      credentials = { portalUsername: activation.portalUsername, temporaryPassword };

      const message = `${school.name} student portal login. Username: ${credentials.portalUsername}. Temporary password: ${credentials.temporaryPassword}. Sign in at ${window.location.origin} and change the password after login.`;
      smsAttempted = true;
      const smsResponse = await apiFetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser.schoolId,
          message,
          contacts: student.guardianPhone
        })
      });
      const smsResult = await smsResponse.json().catch(() => null) as {
        status?: string;
        acceptedRecipients?: number;
        error?: string;
      } | null;
      if (!smsResponse.ok || Number(smsResult?.acceptedRecipients || 0) < 1) {
        const statusNotConfirmed = smsResult?.status === 'unknown';
        addNotification({
          title: statusNotConfirmed ? 'Credential SMS status not confirmed' : 'Credential SMS was not accepted',
          message: `${smsResult?.error || 'The SMS provider did not confirm acceptance.'} The portal password was reset. Username: ${credentials.portalUsername}; temporary password: ${credentials.temporaryPassword}. Share securely if needed${statusNotConfirmed ? '; check the SMS history before trying again.' : '.'}`,
          type: 'warning'
        });
        return;
      }

      addNotification({
        title: 'Portal credentials accepted for SMS',
        message: `The SMS provider accepted the login credentials for ${student.guardianName} at ${student.guardianPhone}. Delivery is not guaranteed; a new password is required at first sign-in.`,
        type: 'success'
      });
      setShowPortalSmsForm(false);
    } catch (error) {
      const recoveryDetails = credentials
        ? ` Username: ${credentials.portalUsername}; temporary password: ${credentials.temporaryPassword}. Share securely if the SMS was not delivered.`
        : '';
      addNotification({
        title: smsAttempted ? 'Credential SMS status not confirmed' : 'Portal credentials could not be prepared',
        message: `${error instanceof Error ? error.message : 'The portal credentials could not be sent.'}${recoveryDetails}${smsAttempted ? ' Check SMS history before retrying.' : ''}`,
        type: 'error'
      });
    } finally {
      setIsSendingPortalCredentials(false);
    }
  };

  const handleChangePortalPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPortalPassword.length < 8) {
      addNotification({
        title: 'Password too short',
        message: 'Choose a password with at least 8 characters.',
        type: 'warning'
      });
      return;
    }
    if (newPortalPassword !== confirmPortalPassword) {
      addNotification({
        title: 'Passwords do not match',
        message: 'Re-enter the new password and try again.',
        type: 'warning'
      });
      return;
    }

    setIsChangingPortalPassword(true);
    try {
      const response = await apiFetch('/api/auth/portal/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: newPortalPassword })
      });
      const result = await response.json().catch(() => null) as { success?: boolean; error?: string; auditWarning?: string } | null;
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'The password could not be changed.');
      }
      if (result.auditWarning) {
        addNotification({
          title: 'Security activity could not be saved',
          message: result.auditWarning,
          type: 'warning'
        });
      }

      setNewPortalPassword('');
      setConfirmPortalPassword('');
      setShowPasswordChangeForm(false);
      addNotification({
        title: 'Password updated',
        message: 'Your student/guardian account password was changed.',
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Password change failed',
        message: error instanceof Error ? error.message : 'The password could not be changed.',
        type: 'error'
      });
    } finally {
      setIsChangingPortalPassword(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Back Navigation Bar */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigateTo(isPortalUser ? 'dashboard' : 'student_directory')}
          className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isPortalUser ? t("Back to Dashboard", "Rudi kwenye Dashibodi") : t("Back to Student Directory", "Rudi kwenye Orodha ya Wanafunzi")}</span>
        </button>

        <div className="flex items-center space-x-2">
          {isPortalUser && <button
            type="button"
            onClick={() => setShowPasswordChangeForm(true)}
            className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs"
          >
            {t('Change Password', 'Badilisha Nenosiri')}
          </button>}
          {canEditStudentInfo && <button
            type="button"
            onClick={() => {
              setActiveTab('bio');
              setIsEditing(current => !current);
            }}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-1.5"
          >
            {isEditing ? <Save className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            <span>{isEditing ? t('Cancel Editing', 'Ghairi Uhariri') : t('Edit Student', 'Hariri Mwanafunzi')}</span>
          </button>}
          {canManageStudentPortal && <button
            type="button"
            onClick={() => setShowPortalAccessForm(true)}
            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-semibold shadow-xs"
          >
            {t('Issue / Reset Portal Access', 'Weka / Badilisha Taarifa za Portal')}
          </button>}
          {canManageStudentPortal && hasSchoolEntitlement(school, school.createdAt, 'sms') && <button
            type="button"
            disabled={!student.guardianPhone.trim() || isSendingPortalCredentials}
            onClick={() => setShowPortalSmsForm(true)}
            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-semibold shadow-xs disabled:cursor-not-allowed disabled:opacity-50"
          >
            <MessageSquare className="mr-1 inline h-4 w-4" />
            {t('Reset & SMS Login', 'Weka upya na tuma SMS')}
          </button>}
          {hasSchoolEntitlement(school, school.createdAt, 'sms') && !isTeacher && !isPortalUser && <button
            onClick={() => setShowSmsModal(true)}
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs flex items-center space-x-1.5 transition-colors"
          >
            <MessageSquare className="w-4 h-4 text-blue-600" />
            <span>{t("SMS Parent", "Tuma SMS")}</span>
          </button>}
          <button
            id="btn-print-report-card"
            onClick={() => setActiveReportCardStudent(student)}
            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold shadow-sm flex items-center space-x-1.5 transition-colors"
          >
            <FileText className="w-4 h-4 text-emerald-400" />
            <span>{t("Terminal Report Card", "Ripoti ya Muhula")}</span>
          </button>
        </div>
      </div>

      {showPasswordChangeForm && isPortalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-password-change-title"
            onSubmit={handleChangePortalPassword}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div>
              <h2 id="student-password-change-title" className="text-lg font-bold text-slate-900">
                {t('Change account password', 'Badilisha nenosiri la akaunti')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t('Choose a new password with at least 8 characters.', 'Chagua nenosiri jipya lenye angalau herufi 8.')}
              </p>
            </div>
            <label className="block text-sm font-semibold text-slate-700">
              {t('New password', 'Nenosiri jipya')}
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={newPortalPassword}
                onChange={event => setNewPortalPassword(event.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              {t('Confirm new password', 'Thibitisha nenosiri jipya')}
              <input
                type="password"
                required
                minLength={8}
                maxLength={128}
                autoComplete="new-password"
                value={confirmPortalPassword}
                onChange={event => setConfirmPortalPassword(event.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isChangingPortalPassword}
                onClick={() => {
                  setShowPasswordChangeForm(false);
                  setNewPortalPassword('');
                  setConfirmPortalPassword('');
                }}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
              >
                {t('Cancel', 'Ghairi')}
              </button>
              <button
                type="submit"
                disabled={isChangingPortalPassword}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {isChangingPortalPassword ? t('Saving…', 'Inahifadhi…') : t('Save password', 'Hifadhi nenosiri')}
              </button>
            </div>
          </form>
        </div>
      )}

      {showPortalAccessForm && canManageStudentPortal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-portal-access-title"
            onSubmit={handleActivateStudentPortal}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div>
              <h2 id="student-portal-access-title" className="text-lg font-bold text-slate-900">
                {t('Issue or reset portal access', 'Weka au badilisha ufikiaji wa portal')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t(
                  'This creates or resets the shared student and guardian login. A random temporary password will be generated and displayed once after activation; share it securely. A new password is required at first sign-in.',
                  'Hii huunda au kubadilisha akaunti ya pamoja ya mwanafunzi na mzazi. Nenosiri la muda nasibu litatengenezwa na kuonyeshwa mara moja baada ya kuwezesha; litume kwa usalama. Nenosiri jipya linahitajika wakati wa kuingia kwa mara ya kwanza.'
                )}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isActivatingPortal}
                onClick={() => setShowPortalAccessForm(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
              >
                {t('Cancel', 'Ghairi')}
              </button>
              <button
                type="submit"
                disabled={isActivatingPortal}
                className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {isActivatingPortal
                  ? t('Saving...', 'Inahifadhi...')
                  : t('Activate / Reset Login', 'Weka / Badilisha Akaunti')}
              </button>
            </div>
          </form>
        </div>
      )}

      {showPortalSmsForm && canManageStudentPortal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="student-portal-sms-title"
            onSubmit={event => {
              event.preventDefault();
              void handleSendPortalCredentials();
            }}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div>
              <h2 id="student-portal-sms-title" className="text-lg font-bold text-slate-900">
                {t('Reset login and send credentials', 'Weka upya akaunti na tuma taarifa')}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {t(
                  `This resets the shared student/guardian password and sends the new username and temporary password to ${student.guardianPhone}. The old password will stop working. This uses the school's SMS quota; delivery is not guaranteed.`,
                  `Hii itaweka upya nenosiri la mwanafunzi/mzazi na kutuma jina jipya la mtumiaji na nenosiri la muda kwa ${student.guardianPhone}. Nenosiri la zamani halitatumika tena. SMS itatumia mgao wa shule; uwasilishaji haujahakikishwa.`
                )}
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={isSendingPortalCredentials}
                onClick={() => setShowPortalSmsForm(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
              >
                {t('Cancel', 'Ghairi')}
              </button>
              <button
                type="submit"
                disabled={isSendingPortalCredentials}
                className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              >
                {isSendingPortalCredentials
                  ? t('Sending...', 'Inatuma...')
                  : t('Reset and send SMS', 'Weka upya na tuma SMS')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hero Dossier Header */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-emerald-950 border border-slate-800 rounded-2xl p-6 sm:p-8 text-white shadow-xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-center space-x-5">
            <div className="relative">
              <img
                src={student.avatar}
                alt={student.firstName}
                className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover ring-4 ring-emerald-500/40 shadow-2xl"
              />
              <span className="absolute -bottom-2 -right-2 bg-emerald-500 text-slate-950 font-black text-xs px-2 py-0.5 rounded-full shadow">
                #{student.rankInClass} Rank
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  {student.firstName} {student.middleName} {student.lastName}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-mono font-bold">
                  {academicResults.projectedDivision}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-medium">
                  {student.classLevel} - {student.stream}
                </span>
              </div>

              {!isTeacher && <p className="text-xs text-slate-300">
                National ID: <span className="font-mono">{student.nationalIdNumber || 'Not provided'}</span>
              </p>}
              <p className="text-xs text-slate-400">
                {student.category} • {student.boardingHouse || 'Day Scholar'} • Enrolled: {student.dateEnrolled}
              </p>
            </div>
          </div>

          {/* Quick stats pillbox */}
          <div className={`grid ${isTeacher ? 'grid-cols-2' : 'grid-cols-3'} gap-3 w-full md:w-auto text-center text-xs`}>
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">
                {publishedExamAverage === null ? t("GPA Score", "GPA") : t("Subject Average", "Wastani wa Masomo")}
              </span>
              <p className="text-lg font-black text-emerald-400 font-mono">
                {publishedExamAverage === null
                  ? academicResults.currentGpa.toFixed(2)
                  : `${publishedExamAverage.toFixed(1)}%`}
              </p>
              {publishedExamAverage !== null && (
                <p className="text-[10px] text-slate-400">{t("GPA", "GPA")}: {academicResults.currentGpa.toFixed(2)} / 4.00</p>
              )}
            </div>
            <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Attendance", "Mahudhurio")}</span>
              <p className="text-lg font-black text-blue-400 font-mono">{attendanceSummary.attendanceRate}%</p>
            </div>
            {!isTeacher && <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
              <span className="text-[10px] text-slate-400 uppercase font-semibold">{t("Fee Status", "Ada")}</span>
              <p className="text-sm font-black text-emerald-400 uppercase mt-1">{student.feeStatus || 'Cleared'}</p>
            </div>}
          </div>
        </div>
      </div>

      {/* Profile Dossier Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex border-b border-slate-200 bg-slate-50 px-6 gap-6 overflow-x-auto text-xs font-bold">
          {[
            { id: 'academics', label: t("1. Academic Performance", "1. Matokeo ya Masomo"), icon: Award },
            { id: 'bio', label: t("2. Guardian & Medical Bio", "2. Taarifa Binafsi & Mzazi"), icon: UserCheck },
            { id: 'attendance', label: t("3. Attendance & Conduct", "3. Mahudhurio na Tabia"), icon: CalendarCheck },
            { id: 'finance', label: t("4. Fees & GePG Statement", "4. Ankara za Ada na GePG"), icon: DollarSign }
          ].filter(tab => !isTeacher || tab.id !== 'finance').map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-4 flex items-center space-x-2 border-b-2 transition-all whitespace-nowrap ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700 font-extrabold'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-6 sm:p-8">
          {/* TAB 1: ACADEMICS */}
          {activeTab === 'academics' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                    {isFormFourStudent
                      ? t("Form 4 Science Core Subject Breakdown & Continuous Assessment", "Matokeo ya Masomo ya Sayansi Kidato cha 4")
                      : `${student.classLevel} Subject Breakdown & Continuous Assessment`}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {t("School grading scale: A (75-100), B (65-74), C (45-64), D (30-44), F (0-29)", "Viwango vya shule: A, B, C, D, F")}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-600">
                    {t('Student class:', 'Darasa la mwanafunzi:')} {student.classLevel}{student.stream ? ` • ${student.stream}` : ''}
                  </p>
                </div>
                <div className="px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-bold text-emerald-800">
                  {academicResults.projectedDivision === 'Pending' ? t('No published results yet', 'Hakuna matokeo yaliyochapishwa') : `${t('Projected Points:', 'Pointi:')} ${academicResults.projectedPoints} (${academicResults.projectedDivision})`}
                </div>
              </div>

              {/* Subject Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                      <th className="p-3">Code</th>
                      <th className="p-3">{t("Subject", "Somo")}</th>
                      <th className="p-3 text-center">{t("Score %", "Alama %")}</th>
                      <th className="p-3 text-center">{t("Grade", "Daraja")}</th>
                      <th className="p-3 text-center">{t("Grade Points", "Pointi")}</th>
                      <th className="p-3">{t("Teacher Remarks", "Maoni ya Mwalimu")}</th>
                      <th className="p-3">{t("Teacher", "Mwalimu")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {academicResults.subjects.map((sub, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/50">
                        <td className="p-3 font-mono font-semibold text-slate-500">{sub.subjectCode}</td>
                        <td className="p-3 font-bold text-slate-900">
                          {sub.subjectName} {sub.subjectNameSw && <span className="text-[11px] text-slate-500 font-normal">({sub.subjectNameSw})</span>}
                        </td>
                        <td className="p-3 text-center font-bold text-slate-900">{sub.score === null ? '—' : `${sub.score}%`}</td>
                        <td className="p-3 text-center">
                          <span className={`inline-block w-6 py-0.5 rounded font-black text-xs text-center ${
                            sub.grade === 'A' ? 'bg-emerald-100 text-emerald-800' :
                            sub.grade === 'B' ? 'bg-blue-100 text-blue-800' :
                            sub.grade === 'C' ? 'bg-amber-100 text-amber-800' :
                            sub.grade === null ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-800'
                          }`}>
                            {sub.grade || '—'}
                          </span>
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-slate-800">{sub.points ?? '—'}</td>
                        <td className="p-3 text-slate-700 italic text-[11px]">{sub.remarks}</td>
                        <td className="p-3 text-slate-500 text-[11px]">{sub.teacherName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Visual Performance Charts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    {t("Subject Competence Radar (Out of 100%)", "Uwezo wa Masomo (Kati ya 100%)")}
                  </h4>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={radarData}>
                        <PolarGrid />
                        <PolarAngleAxis dataKey="subject" tick={{ fontSize: 10 }} />
                        <PolarRadiusAxis domain={[0, 100]} />
                        <Radar name={`${student.firstName} ${student.lastName}`} dataKey="score" stroke="#059669" fill="#059669" fillOpacity={0.4} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    {t("Published Assessment Average by Term", "Wastani wa Mitihani Iliyochapishwa kwa Muhula")}
                  </h4>
                  <div className="h-56">
                    {termProgressData.length ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={termProgressData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <XAxis dataKey="term" tick={{ fontSize: 10 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                          <Tooltip />
                          <Bar dataKey="average" fill="#0284c7" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : <p className="h-full flex items-center justify-center text-xs text-slate-500">No published assessments yet.</p>}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BIO & GUARDIAN */}
          {activeTab === 'bio' && (
            <div className="space-y-6 animate-in fade-in duration-200 text-xs">
              {isEditing && (
                <div className="p-5 border border-emerald-200 bg-emerald-50/40 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm">Edit Student Information</h3>
                    <button type="button" onClick={saveStudentChanges} disabled={isSavingStudentChanges} className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl font-bold flex items-center gap-1.5 disabled:opacity-50">
                      <Save className="w-4 h-4" /> {isSavingStudentChanges ? 'Saving…' : 'Save Changes'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <label className="font-semibold">First name<input value={editForm.firstName} onChange={e => setEditForm({ ...editForm, firstName: filterPersonNameInput(e.target.value) })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Middle name<input value={editForm.middleName} onChange={e => setEditForm({ ...editForm, middleName: filterPersonNameInput(e.target.value) })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Surname<input value={editForm.lastName} onChange={e => setEditForm({ ...editForm, lastName: filterPersonNameInput(e.target.value) })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Gender<select value={editForm.gender} onChange={e => setEditForm({ ...editForm, gender: e.target.value as 'Female' | 'Male' })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option>Female</option><option>Male</option></select></label>
                    <label className="font-semibold">Date of birth<input type="date" value={editForm.dob} onChange={e => setEditForm({ ...editForm, dob: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">National ID<input value={editForm.nationalIdNumber} onChange={e => setEditForm({ ...editForm, nationalIdNumber: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Class<select value={editForm.classLevel} onChange={e => setEditForm({ ...editForm, classLevel: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option value="">Select class</option>{(school.classes || school.classLevels?.map(name => ({ id: name, name, stream: '', capacity: 40 })) || []).map(configuration => <option key={configuration.id} value={configuration.name}>{configuration.name}</option>)}</select></label>
                    <label className="font-semibold">Stream / combination<select value={editForm.stream} onChange={e => setEditForm({ ...editForm, stream: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option value="">Select stream</option>{(school.streams || []).map(stream => <option key={stream} value={stream}>{stream}</option>)}</select></label>
                    <label className="font-semibold">Subject selection<select value={editForm.subjectScope} onChange={e => setEditForm({ ...editForm, subjectScope: e.target.value as 'All Subjects' | 'Combination', combination: e.target.value === 'All Subjects' ? '' : editForm.combination })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option>All Subjects</option><option>Combination</option></select></label>
                    {editForm.subjectScope === 'Combination' && <label className="font-semibold">Subject combination<select value={editForm.combination} onChange={e => setEditForm({ ...editForm, combination: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option value="">Select combination</option>{(school.combinations || []).map(combination => <option key={combination} value={combination}>{combination}</option>)}</select></label>}
                    <label className="font-semibold">Accommodation<select value={editForm.category} onChange={e => setEditForm({ ...editForm, category: e.target.value as 'Boarder' | 'Day Scholar', boardingHouse: e.target.value === 'Boarder' ? editForm.boardingHouse : '' })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option>Day Scholar</option><option>Boarder</option></select></label>
                    {editForm.category === 'Boarder' && <label className="font-semibold">Dormitory<select value={editForm.boardingHouse} onChange={e => setEditForm({ ...editForm, boardingHouse: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal"><option value="">Select dormitory</option>{(school.boardingHouses || []).map(house => <option key={house} value={house}>{house}</option>)}</select></label>}
                    <label className="font-semibold">Guardian name<input value={editForm.guardianName} onChange={e => setEditForm({ ...editForm, guardianName: filterPersonNameInput(e.target.value) })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Guardian phone<input value={editForm.guardianPhone} onChange={e => setEditForm({ ...editForm, guardianPhone: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Guardian email<input type="email" value={editForm.guardianEmail} onChange={e => setEditForm({ ...editForm, guardianEmail: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold sm:col-span-2">Residential address<input value={editForm.residentialAddress} onChange={e => setEditForm({ ...editForm, residentialAddress: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Medical conditions<input value={editForm.medicalConditions} onChange={e => setEditForm({ ...editForm, medicalConditions: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                    <label className="font-semibold">Special needs<input value={editForm.specialNeeds} onChange={e => setEditForm({ ...editForm, specialNeeds: e.target.value })} className="mt-1 w-full p-2 border rounded-lg font-normal" /></label>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Guardian Particulars */}
                <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm border-b border-slate-200 pb-2">
                    <UserCheck className="w-4 h-4 text-emerald-700" />
                    <span>{t("Primary Parent / Guardian Particulars", "Taarifa za Mzazi / Mlezi")}</span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <span className="text-slate-500">{t("Guardian Full Name", "Jina Kamili la Mzazi")}:</span>
                      <p className="font-bold text-slate-900 text-sm">{student.guardianName} ({student.guardianRelation})</p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t("Occupation / Institution", "Kazi / Taasisi")}:</span>
                      <p className="font-semibold text-slate-800">{student.guardianOccupation}</p>
                    </div>
                    <div className="flex items-center space-x-4">
                      <div>
                        <span className="text-slate-500">{t("Phone (+255)", "Namba ya Simu")}:</span>
                        <p className="font-mono font-bold text-emerald-800">{student.guardianPhone}</p>
                      </div>
                      <div>
                        <span className="text-slate-500">{t("Emergency Contact", "Simu ya Dharura")}:</span>
                        <p className="font-mono font-medium text-slate-700">{student.emergencyContact}</p>
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-500">{t("Residential Address", "Mahali Anapoishi")}:</span>
                      <p className="font-medium text-slate-800">{student.residentialAddress}, {student.region}</p>
                    </div>
                  </div>
                </div>

                {/* Medical & Student Particulars */}
                <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-4">
                  <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm border-b border-slate-200 pb-2">
                    <HeartPulse className="w-4 h-4 text-rose-600" />
                    <span>{t("Medical & Boarding Information", "Afya na Makazi ya Hosteli")}</span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <span className="text-slate-500">{t("Boarding Accommodation", "Hosteli")}:</span>
                      <p className="font-bold text-slate-900">{student.boardingHouse || 'Day Scholar'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t("Medical Conditions / Allergies", "Hali ya Kiafya / Mzio")}:</span>
                      <p className="font-semibold text-slate-800 bg-rose-50 border border-rose-200 p-2 rounded-lg text-rose-900 mt-1">
                        {student.medicalConditions || 'No chronic health issues reported.'}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t("Special Needs Accommodation", "Mahitaji Maalum")}:</span>
                      <p className="text-slate-800">{student.specialNeeds || 'None'}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">{t("Date of Birth & Age", "Tarehe ya Kuzaliwa")}:</span>
                      <p className="text-slate-800 font-medium">{student.dob || 'Date of birth not recorded'}{studentAge !== undefined ? ` (${studentAge} years)` : ''}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ATTENDANCE & CONDUCT */}
          {activeTab === 'attendance' && (
            <div className="space-y-6 animate-in fade-in duration-200 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-center">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Overall Attendance", "Mahudhurio")}</span>
                  <p className="text-2xl font-black text-emerald-800 font-mono mt-1">{attendanceSummary.attendanceRate}%</p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Days Present", "Siku Alizohudhuria")}</span>
                  <p className="text-2xl font-black text-slate-900 font-mono mt-1">{attendanceSummary.daysPresent}</p>
                </div>
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Excused Absences", "Uduru wa Ruhusa")}</span>
                  <p className="text-2xl font-black text-amber-800 font-mono mt-1">{attendanceSummary.daysExcused}</p>
                </div>
                <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Unexcused Absences", "Kutohudhuria")}</span>
                  <p className="text-2xl font-black text-rose-800 font-mono mt-1">{attendanceSummary.daysAbsent}</p>
                </div>
              </div>

              {/* Conduct & Extracurricular */}
              <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <h4 className="font-bold text-slate-900 text-sm">
                  {t("Discipline, Leadership & Extracurricular Activities", "Nidhamu, Uongozi na Michezo")}
                </h4>
                <div className="flex items-center space-x-2">
                  <span className="text-slate-600">{t("Conduct Grade:", "Daraja la Tabia:")}</span>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 font-bold rounded">
                    {student.conductGrade === 'Pending' ? 'Not assessed' : `Grade ${student.conductGrade}`}
                  </span>
                </div>
                <div>
                  <span className="text-slate-600 font-medium">{t("Roles & Clubs:", "Nafasi za Uongozi:")}</span>
                  <div className="flex flex-wrap gap-2 mt-1.5">
                    {(student.extracurricular || []).map((ex, i) => (
                      <span key={i} className="px-3 py-1 bg-white border border-slate-300 rounded-full font-semibold text-slate-800">
                        ⭐ {ex}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200">
                  <span className="text-slate-600 font-medium">{t("Academic Master Remarks:", "Maoni ya Mwalimu Mkuu wa Taaluma:")}</span>
                  <p className="italic text-slate-700 mt-1 bg-white p-3 rounded-lg border border-slate-200">
                    "{student.headmasterRemarks}"
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: FEES & GEPG */}
          {!isTeacher && activeTab === 'finance' && (
            <div className="space-y-6 animate-in fade-in duration-200 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Total Annual Invoiced", "Jumla ya Ada")}</span>
                  <p className="text-xl font-black text-slate-900 font-mono mt-1">
                    TZS {(student.totalFeesInvoiced ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Total Amount Paid", "Kiasi Kilicholipwa")}</span>
                  <p className="text-xl font-black text-emerald-800 font-mono mt-1">
                    TZS {(student.totalFeesPaid ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
                  <span className="text-slate-500 font-semibold">{t("Balance Due", "Baki")}</span>
                  <p className="text-xl font-black text-blue-900 font-mono mt-1">
                    TZS {(student.balanceDue ?? 0).toLocaleString()} ({student.feeStatus || 'Cleared'})
                  </p>
                </div>
              </div>

              <section className="overflow-hidden rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 p-4">
                  <div>
                    <h4 className="font-bold text-slate-900">{t('Invoices and installments', 'Ankara na awamu za malipo')}</h4>
                    <p className="mt-1 text-slate-500">
                      {isPortalUser
                        ? t('Review your invoices and continue to the school payment portal for outstanding fees.', 'Angalia ankara zako na uendelee kwenye mfumo wa malipo wa shule kwa ada zinazodaiwa.')
                        : t('Record cash, bank, or mobile payments against an outstanding invoice.', 'Rekodi malipo ya taslimu, benki au simu kwenye ankara inayodaiwa.')}
                    </p>
                  </div>
                  {canRecordPayment && studentInvoices.length === 0 && (
                    <button
                      type="button"
                      onClick={() => navigateTo('invoicing')}
                      className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white"
                    >
                      {t('Open invoicing', 'Fungua ankara')}
                    </button>
                  )}
                </div>
                {studentInvoices.length === 0 ? (
                  <p className="p-5 text-center text-slate-500">
                    {t(
                      'No invoice has been created yet. Confirm the student is active and a mandatory fee with a positive amount matches this class and category.',
                      'Bado hakuna ankara. Hakikisha mwanafunzi yuko hai na ada ya lazima yenye kiasi kinachozidi sifuri inalingana na darasa na kundi hili.'
                    )}
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {studentInvoices.map(invoice => (
                      <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                        <div>
                          <p className="font-bold text-slate-900">{invoice.invoiceNumber} · {invoice.term}</p>
                          <p className="mt-1 text-slate-600">
                            {t('Invoiced', 'Imetozwa')}: TZS {invoice.amountTzs.toLocaleString()}
                            {' · '}{t('Paid', 'Imelipwa')}: TZS {invoice.paidAmountTzs.toLocaleString()}
                            {' · '}{t('Due', 'Baki')}: TZS {invoice.balanceTzs.toLocaleString()}
                          </p>
                        </div>
                        {canRecordPayment && invoice.balanceTzs > 0 ? (
                          <button
                            type="button"
                            onClick={() => openPaymentForm(invoice)}
                            className="rounded-lg bg-emerald-100 px-3 py-2 font-bold text-emerald-800 hover:bg-emerald-200"
                          >
                            {t('Record payment', 'Rekodi malipo')}
                          </button>
                        ) : isPortalUser && invoice.balanceTzs > 0 ? (
                          <button
                            type="button"
                            onClick={() => navigateTo('invoicing_payments')}
                            className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white hover:bg-emerald-600"
                          >
                            {t('Open payment portal', 'Fungua mfumo wa malipo')}
                          </button>
                        ) : (
                          <span className={`rounded-full px-2.5 py-1 font-bold ${
                            invoice.balanceTzs === 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {invoice.balanceTzs === 0 ? t('Paid', 'Imelipwa') : invoice.status}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* GePG Control No Card */}
              <div className="p-5 bg-gradient-to-r from-emerald-950 to-slate-900 rounded-2xl text-white flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
                    GePG connection status
                  </span>
                  <h4 className="text-xl font-black font-mono tracking-widest text-emerald-300 mt-1">
                    {student.gepgControlNumber || 'Not connected'}
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    A live control number and payment channels require an authorized GePG integration.
                  </p>
                </div>

                <button
                  onClick={() => latestVerifiedTransaction && setActiveReceipt(latestVerifiedTransaction)}
                  disabled={!latestVerifiedTransaction}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-md transition-colors flex items-center space-x-1.5 shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FileText className="w-4 h-4" />
                  <span>{latestVerifiedTransaction ? t("View Recorded Receipt", "Tazama Stakabadhi") : t("No Verified Receipt", "Hakuna Stakabadhi")}</span>
                </button>
              </div>

              {/* Transactions History */}
              <div>
                <h4 className="font-bold text-slate-800 text-sm mb-3">
                  {t("Payment History & Reconciled Receipts", "Historia ya Malipo")}
                </h4>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                        <th className="p-3">Receipt No</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Channel</th>
                        <th className="p-3">Reference</th>
                        <th className="p-3 text-right">Amount (TZS)</th>
                        <th className="p-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentTransactions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="p-4 text-center text-slate-400">
                            {t("No transaction history recorded yet.", "Hakuna kumbukumbu za malipo bado.")}
                          </td>
                        </tr>
                      ) : (
                        studentTransactions.map((txn) => (
                          <tr key={txn.id} className="hover:bg-slate-50/50">
                            <td className="p-3 font-mono font-bold text-slate-900">{txn.receiptNumber}</td>
                            <td className="p-3 text-slate-600">{txn.date}</td>
                            <td className="p-3 font-semibold text-slate-800">{txn.paymentMethod}</td>
                            <td className="p-3 font-mono text-slate-500">{txn.transactionReference}</td>
                            <td className="p-3 text-right font-mono font-bold text-emerald-700">
                              TZS {(txn.amountTzs ?? 0).toLocaleString()}
                            </td>
                            <td className="p-3 text-center">
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">
                                {txn.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {canRecordPayment && selectedPaymentInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-800 shadow-2xl">
            <div className="border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">{t('Record student payment', 'Rekodi malipo ya mwanafunzi')}</h3>
              <p className="mt-1 text-slate-500">
                {selectedPaymentInvoice.invoiceNumber} · {t('Balance', 'Baki')}: TZS {selectedPaymentInvoice.balanceTzs.toLocaleString()}
              </p>
            </div>
            <form onSubmit={handleRecordStudentPayment} className="space-y-3">
              <label className="block font-semibold text-slate-700">
                {t('Amount (TZS)', 'Kiasi (TZS)')}
                <input
                  type="number"
                  min="1"
                  max={selectedPaymentInvoice.balanceTzs}
                  step="1"
                  required
                  value={paymentAmount}
                  onChange={event => setPaymentAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 font-mono text-slate-900"
                />
              </label>
              <label className="block font-semibold text-slate-700">
                {t('Payment method', 'Njia ya malipo')}
                <select
                  value={paymentMethod}
                  onChange={event => setPaymentMethod(event.target.value as typeof paymentMethod)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900"
                >
                  <option value="Cash">{t('Cash', 'Taslimu')}</option>
                  <option value="Bank Transfer">{t('Bank transfer', 'Benki')}</option>
                  <option value="Mobile Money">{t('Mobile money', 'Pesa kwa simu')}</option>
                </select>
              </label>
              <label className="block font-semibold text-slate-700">
                {t('Payment reference (optional)', 'Namba ya muamala (si lazima)')}
                <input
                  value={paymentReference}
                  onChange={event => setPaymentReference(event.target.value)}
                  maxLength={120}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block font-semibold text-slate-700">
                  {t('Payer name', 'Jina la mlipaji')}
                  <input value={payerName} onChange={event => setPayerName(event.target.value)} maxLength={120}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900" />
                </label>
                <label className="block font-semibold text-slate-700">
                  {t('Payer phone', 'Simu ya mlipaji')}
                  <input value={payerPhone} onChange={event => setPayerPhone(event.target.value)} maxLength={40}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 p-2 text-slate-900" />
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={() => setPaymentInvoiceId('')}
                  className="rounded-lg bg-slate-100 px-3.5 py-1.5 font-semibold text-slate-700">
                  {t('Cancel', 'Ghairi')}
                </button>
                <button type="submit" disabled={isRecordingPayment}
                  className="rounded-lg bg-emerald-700 px-4 py-1.5 font-bold text-white disabled:opacity-50">
                  {isRecordingPayment ? t('Saving…', 'Inahifadhi…') : t('Save and issue receipt', 'Hifadhi na toa risiti')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SMS Modal */}
      <SendSmsModal
        student={student}
        isOpen={showSmsModal && !isPortalUser}
        onClose={() => setShowSmsModal(false)}
      />
    </div>
  );
};
