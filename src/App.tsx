/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { apiFetch } from './lib/api';
import { supabase } from './lib/supabase';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { ProductTour } from './components/layout/ProductTour';
const LoginScreen = lazy(() => import('./components/screens/LoginScreen').then(module => ({ default: module.LoginScreen })));
const SchoolRegistrationScreen = lazy(() => import('./components/screens/SchoolRegistrationScreen').then(module => ({ default: module.SchoolRegistrationScreen })));
const CustomerSupportScreen = lazy(() => import('./components/screens/CustomerSupportScreen').then(module => ({ default: module.CustomerSupportScreen })));
const SystemOwnerScreen = lazy(() => import('./components/screens/SystemOwnerScreen').then(module => ({ default: module.SystemOwnerScreen })));
const SubscriptionScreen = lazy(() => import('./components/screens/SubscriptionScreen').then(module => ({ default: module.SubscriptionScreen })));
const SchoolSetupScreen = lazy(() => import('./components/screens/SchoolSetupScreen').then(module => ({ default: module.SchoolSetupScreen })));
const DashboardScreen = lazy(() => import('./components/screens/DashboardScreen').then(module => ({ default: module.DashboardScreen })));
const StudentDirectoryScreen = lazy(() => import('./components/screens/StudentDirectoryScreen').then(module => ({ default: module.StudentDirectoryScreen })));
const StudentProfileScreen = lazy(() => import('./components/screens/StudentProfileScreen').then(module => ({ default: module.StudentProfileScreen })));
const RegisterStudentScreen = lazy(() => import('./components/screens/RegisterStudentScreen').then(module => ({ default: module.RegisterStudentScreen })));
const AcademicPerformanceScreen = lazy(() => import('./components/screens/AcademicPerformanceScreen').then(module => ({ default: module.AcademicPerformanceScreen })));
const StudentProgressionScreen = lazy(() => import('./components/screens/StudentProgressionScreen').then(module => ({ default: module.StudentProgressionScreen })));
const ExamMarksEntryScreen = lazy(() => import('./components/screens/ExamMarksEntryScreen').then(module => ({ default: module.ExamMarksEntryScreen })));
const AcademicMarksReviewScreen = lazy(() => import('./components/screens/AcademicMarksReviewScreen').then(module => ({ default: module.AcademicMarksReviewScreen })));
const AttendanceTrackingScreen = lazy(() => import('./components/screens/AttendanceTrackingScreen').then(module => ({ default: module.AttendanceTrackingScreen })));
const FinanceOverviewScreen = lazy(() => import('./components/screens/FinanceOverviewScreen').then(module => ({ default: module.FinanceOverviewScreen })));
const FeeStructureScreen = lazy(() => import('./components/screens/FeeStructureScreen').then(module => ({ default: module.FeeStructureScreen })));
const InvoicingScreen = lazy(() => import('./components/screens/InvoicingScreen').then(module => ({ default: module.InvoicingScreen })));
const MinistryReportingScreen = lazy(() => import('./components/screens/MinistryReportingScreen').then(module => ({ default: module.MinistryReportingScreen })));
const StaffManagementScreen = lazy(() => import('./components/screens/StaffManagementScreen').then(module => ({ default: module.StaffManagementScreen })));
const PaymentSettingsScreen = lazy(() => import('./components/screens/PaymentSettingsScreen').then(module => ({ default: module.PaymentSettingsScreen })));
const SecurityAuditScreen = lazy(() => import('./components/screens/SecurityAuditScreen').then(module => ({ default: module.SecurityAuditScreen })));
const LibraryScreen = lazy(() => import('./components/screens/LibraryScreen').then(module => ({ default: module.LibraryScreen })));
const TimetableScreen = lazy(() => import('./components/screens/TimetableScreen').then(module => ({ default: module.TimetableScreen })));
const SchoolCalendarScreen = lazy(() => import('./components/screens/SchoolCalendarScreen').then(module => ({ default: module.SchoolCalendarScreen })));
import { ReceiptModal } from './components/modals/ReceiptModal';
import { ReportCardModal } from './components/modals/ReportCardModal';
import { X, CheckCircle2, AlertCircle, Info } from 'lucide-react';

const AppContent: React.FC = () => {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);
  const { 
    activeScreen, 
    activeReceipt, 
    setActiveReceipt, 
    activeReportCardStudent, 
    setActiveReportCardStudent,
    notifications,
    dismissNotification,
    currentUser,
    isScreenAllowed,
    getDefaultScreenForRole,
    navigateTo,
    t,
    school,
    authInitializing
  } = useApp();

  React.useEffect(() => {
    document.title = school.name ? `${school.name} • TSMS` : 'TSMS — Tanzania Schools Management System';
  }, [school.name]);

  React.useEffect(() => {
    if (!currentUser || !supabase) return;
    let lastReportAt = 0;
    const reportClientError = (message: string) => {
      if (!message.trim() || Date.now() - lastReportAt < 5000) return;
      lastReportAt = Date.now();
      void apiFetch('/api/system-errors/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: message.slice(0, 2000), screen: activeScreen })
      }).then(response => {
        if (!response.ok) console.warn('TSMS could not submit a client error report.', response.status);
      }).catch(() => {
        console.warn('TSMS could not reach the client error reporting endpoint.');
      });
    };
    const handleError = (event: ErrorEvent) => {
      if (event.message) reportClientError(event.message);
    };
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      reportClientError(reason instanceof Error ? reason.message : typeof reason === 'string' ? reason : 'Unhandled promise rejection.');
    };
    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [activeScreen, currentUser]);

  // Screen router
  const renderScreen = () => {
    // Check role permission
    if (currentUser && !isScreenAllowed(activeScreen, currentUser.role)) {
      const defaultScreen = getDefaultScreenForRole(currentUser.role);
      return (
        <div className="p-6 max-w-2xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl shadow-sm text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              {t("Access Restricted to this Section", "Huna Ruhusa ya Kuona Sehemu Hii")}
            </h2>
            <p className="text-xs text-slate-600">
              {t(
                `Your account role (${currentUser.roleTitle || currentUser.role}) is not authorized to access this module. Please contact the school administrator if you require elevated permissions.`,
                `Wadhifa wako (${currentUser.roleTitle || currentUser.role}) hauna ruhusa ya kuingia kwenye eneo hili. Wasiliana na msimamizi wa shule iwapo unahitaji ruhusa ya ziada.`
              )}
            </p>
          </div>
          <div className="pt-2">
            <button
              onClick={() => navigateTo(defaultScreen)}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer"
            >
              {t("Return to Authorized Workspace", "Rudi Kwenye Eneo Lako la Kazi")}
            </button>
          </div>
        </div>
      );
    }

    switch (activeScreen) {
      case 'login':
        return <LoginScreen />;
      case 'school_registration':
        return <SchoolRegistrationScreen />;
      case 'customer_support':
        return <CustomerSupportScreen />;
      case 'system_owner':
        return <SystemOwnerScreen />;
      case 'subscription':
        return <SubscriptionScreen />;
      case 'payment_settings':
        return <PaymentSettingsScreen />;
      case 'security_audit':
        return <SecurityAuditScreen />;
      case 'school_setup':
        return <SchoolSetupScreen />;
      case 'dashboard':
        return <DashboardScreen />;
      case 'student_directory':
        return <StudentDirectoryScreen />;
      case 'student_profile':
        return <StudentProfileScreen />;
      case 'register_student':
        return <RegisterStudentScreen />;
      case 'academic_performance':
        return <AcademicPerformanceScreen />;
      case 'student_progression':
        return <StudentProgressionScreen />;
      case 'exam_marks_entry':
        return <ExamMarksEntryScreen />;
      case 'academic_marks_review':
        return <AcademicMarksReviewScreen />;
      case 'attendance_tracking':
        return <AttendanceTrackingScreen />;
      case 'class_timetable':
        return <TimetableScreen />;
      case 'school_calendar':
        return <SchoolCalendarScreen />;
      case 'finance_overview':
        return <FinanceOverviewScreen />;
      case 'fee_structure':
        return <FeeStructureScreen />;
      case 'invoicing':
      case 'invoicing_payments':
        return <InvoicingScreen />;
      case 'ministry_reporting':
        return <MinistryReportingScreen />;
      case 'staff_management':
        return <StaffManagementScreen />;
      case 'library':
        return <LibraryScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  const renderScreenWithFallback = () => (
    <React.Suspense
      fallback={
        <div className="flex min-h-48 items-center justify-center text-sm text-slate-500" role="status">
          {t('Loading section...', 'Inapakia sehemu...')}
        </div>
      }
    >
      {renderScreen()}
    </React.Suspense>
  );

  if (authInitializing) {
    return (
      <main className="h-screen h-[100dvh] flex items-center justify-center bg-slate-950 text-white">
        <div className="flex items-center gap-3 text-sm font-semibold">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-emerald-300 border-t-transparent" />
          {t('Restoring your secure session...', 'Inarejesha kipindi chako salama...')}
        </div>
      </main>
    );
  }

  // Full-bleed portal screens without internal school sidebar
  if (activeScreen === 'login' || activeScreen === 'school_registration' || activeScreen === 'customer_support' || activeScreen === 'system_owner') {
    return (
      <div className="h-screen h-[100dvh] bg-slate-100 font-sans antialiased text-slate-900 overflow-y-auto custom-scrollbar">
        {renderScreenWithFallback()}
        <ToastNotifications notifications={notifications} dismissNotification={dismissNotification} />
      </div>
    );
  }

  return (
    <div className="h-screen h-[100dvh] bg-slate-100 flex flex-col font-sans antialiased text-slate-900 overflow-hidden">
      {/* Top Navbar - Fixed at top */}
      <Navbar onToggleSidebar={() => setIsMobileSidebarOpen(prev => !prev)} />

      <div className="flex flex-1 min-h-0 relative overflow-hidden">
        {/* Left Navigation Sidebar - Scrolls on its own independently */}
        <Sidebar 
          isOpen={isMobileSidebarOpen} 
          onCloseMobile={() => setIsMobileSidebarOpen(false)} 
        />

        {/* Main Content Area - Scrolls on its own independently */}
        <main className="flex-1 h-full min-w-0 overflow-y-auto overscroll-contain custom-scrollbar pb-16">
          {renderScreenWithFallback()}
        </main>
      </div>

      {/* Global Modals */}
      <ReceiptModal
        transaction={activeReceipt}
        isOpen={Boolean(activeReceipt)}
        onClose={() => setActiveReceipt(null)}
      />

      <ReportCardModal
        student={activeReportCardStudent}
        isOpen={Boolean(activeReportCardStudent)}
        onClose={() => setActiveReportCardStudent(null)}
      />

      {/* Toast Notifications */}
      <ToastNotifications notifications={notifications} dismissNotification={dismissNotification} />
    </div>
  );
};

const ToastNotifications: React.FC<{
  notifications: any[];
  dismissNotification: (id: string) => void;
}> = ({ notifications, dismissNotification }) => {
  if (!notifications || notifications.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {(notifications || []).map((n) => (
        <div
          key={n.id}
          className={`pointer-events-auto p-3.5 rounded-xl shadow-lg border flex items-start space-x-3 animate-in slide-in-from-bottom-3 duration-200 ${
            n.type === 'success' ? 'bg-emerald-950 text-white border-emerald-800' :
            n.type === 'warning' ? 'bg-amber-950 text-white border-amber-800' : 'bg-slate-900 text-white border-slate-800'
          }`}
        >
          {n.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          ) : n.type === 'warning' ? (
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
          )}

          <div className="flex-1 text-xs">
            <h4 className="font-bold">{n.title}</h4>
            <p className="text-slate-300 text-[11px] mt-0.5">{n.message}</p>
          </div>

          <button
            onClick={() => dismissNotification(n.id)}
            className="text-slate-400 hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <>
        <AppContent />
        <ProductTour />
      </>
    </AppProvider>
  );
}
