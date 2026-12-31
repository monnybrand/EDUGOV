import React from 'react';
import { 
  LayoutDashboard, 
  Users, 
  UserCheck, 
  UserPlus, 
  Award, 
  FileSpreadsheet, 
  CalendarCheck, 
  Calendar,
  CalendarDays,
  DollarSign, 
  Layers, 
  ReceiptText, 
  Building2, 
  Landmark, 
  GraduationCap, 
  LogIn, 
  ChevronRight,
  ShieldCheck,
  Briefcase,
  X,
  CreditCard,
  LifeBuoy
  ,School
  ,BookOpen
  ,ArrowRightLeft
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScreenId } from '../../types';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope } from '../../lib/teacherAssignments';

interface SidebarProps {
  isOpen?: boolean;
  onCloseMobile?: () => void;
}

interface NavSection {
  title: string;
  titleSw: string;
  items: {
    id: ScreenId;
    label: string;
    labelSw: string;
    icon: React.ElementType;
    badge?: string;
    studentSpecific?: boolean;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onCloseMobile }) => {
  const { 
    activeScreen, 
    navigateTo, 
    t, 
    school, 
    staff,
    selectedStudent, 
    currentUser, 
    isScreenAllowed,
    logout 
  } = useApp();

  const isParentOrStudent = currentUser?.role === 'parent' || currentUser?.role === 'student';

  const navSections: NavSection[] = isParentOrStudent ? [
    {
      title: currentUser?.role === 'parent' ? "Parent & Guardian Portal" : "Student / Child Portal",
      titleSw: currentUser?.role === 'parent' ? "Tovuti ya Mzazi / Mlezi" : "Tovuti ya Mwanafunzi",
      items: [
        { 
          id: 'student_profile', 
          label: currentUser?.role === 'parent' ? `1. Child Dashboard: ${selectedStudent?.firstName || 'Amina'}` : `1. My Dashboard: ${selectedStudent?.firstName || 'Amina'}`, 
          labelSw: currentUser?.role === 'parent' ? `1. Wasifu wa Mtoto: ${selectedStudent?.firstName || 'Amina'}` : `1. Wasifu Wangu: ${selectedStudent?.firstName || 'Amina'}`, 
          icon: UserCheck, 
          studentSpecific: true,
          badge: 'Profile'
        },
        { 
          id: 'academic_performance', 
          label: '2. Academic Performance',
          labelSw: '2. Matokeo ya Masomo',
          icon: Award 
        },
        { 
          id: 'invoicing_payments', 
          label: '3. Fees & GePG Payment Portal', 
          labelSw: '3. Ada na Malipo ya GePG', 
          icon: ReceiptText, 
          badge: 'GePG' 
        },
        { 
          id: 'attendance_tracking', 
          label: '4. Attendance & Conduct', 
          labelSw: '4. Mahudhurio na Tabia', 
          icon: CalendarCheck 
        },
        { id: 'class_timetable', label: '5. Class Timetable', labelSw: '5. Ratiba ya Madarasa', icon: Calendar },
        { id: 'school_calendar', label: '6. School Calendar', labelSw: '6. Kalenda ya Shule', icon: CalendarDays }
      ]
    }
  ] : currentUser?.role === 'teacher' ? [
    {
      title: 'Teacher Portal',
      titleSw: 'Tovuti ya Mwalimu',
      items: [
        { id: 'dashboard', label: 'Teacher Dashboard', labelSw: 'Dashibodi ya Mwalimu', icon: LayoutDashboard },
        { id: 'exam_marks_entry', label: 'Enter Exam Marks', labelSw: 'Ingiza Alama za Mitihani', icon: FileSpreadsheet },
        { id: 'attendance_tracking', label: 'Class Attendance', labelSw: 'Mahudhurio ya Darasa', icon: CalendarCheck },
        { id: 'student_directory', label: 'My Students', labelSw: 'Wanafunzi Wangu', icon: Users },
        { id: 'academic_performance', label: 'Class Results', labelSw: 'Matokeo ya Darasa', icon: Award },
        { id: 'class_timetable', label: 'My Timetable', labelSw: 'Ratiba Yangu', icon: Calendar },
        { id: 'school_calendar', label: 'School Calendar', labelSw: 'Kalenda ya Shule', icon: CalendarDays }
      ]
    }
  ] : currentUser?.role === 'academic_master' ? [
    {
      title: 'Academic Master Portal',
      titleSw: 'Tovuti ya Mkuu wa Taaluma',
      items: [
        { id: 'dashboard', label: 'Academic Master Dashboard', labelSw: 'Dashibodi ya Mkuu wa Taaluma', icon: LayoutDashboard },
        { id: 'academic_marks_review', label: 'Review Teacher Marks', labelSw: 'Kagua Alama za Walimu', icon: FileSpreadsheet },
        { id: 'academic_performance', label: 'Academic Performance', labelSw: 'Matokeo ya Taaluma', icon: Award },
        { id: 'class_timetable', label: 'Class Timetable', labelSw: 'Ratiba ya Madarasa', icon: Calendar },
        { id: 'school_calendar', label: 'School Calendar', labelSw: 'Kalenda ya Shule', icon: CalendarDays }
      ]
    }
  ] : [
    {
      title: "Main Portals",
      titleSw: "Tovuti Kuu",
      items: [
        { id: 'login', label: '1. Login - TSMS Tanzania', labelSw: '1. Kuingia - TSMS Tanzania', icon: LogIn },
        { id: 'school_registration', label: '2. School Registration (MoEST)', labelSw: '2. Usajili wa Shule (Wizara)', icon: Landmark, badge: 'Gov' },
        { id: 'system_owner', label: '3. System Owner / Developer', labelSw: '3. Mmiliki wa Mfumo / Developer', icon: ShieldCheck, badge: 'Owner' }
      ]
    },
    {
      title: "School Administration",
      titleSw: "Utawala wa Shule",
      items: [
        { id: 'dashboard', label: '3. Admin Dashboard', labelSw: '3. Dashibodi Kuu', icon: LayoutDashboard },
        { id: 'subscription', label: '4. TSMS Subscription', labelSw: '4. Usajili wa TSMS', icon: CreditCard },
        { id: 'school_setup', label: '5. School & Academic Settings', labelSw: '5. Mipangilio ya Shule na Taaluma', icon: School },
        { id: 'payment_settings', label: '5. Payment Gateway Settings', labelSw: '5. Mipangilio ya Malipo', icon: CreditCard },
        { id: 'student_directory', label: '4. Student Directory', labelSw: '4. Orodha ya Wanafunzi', icon: Users },
        { id: 'student_profile', label: `5. Student Profile: ${selectedStudent ? selectedStudent.firstName : 'Amina'}`, labelSw: `5. Wasifu: ${selectedStudent ? selectedStudent.firstName : 'Amina'}`, icon: UserCheck, studentSpecific: true },
        { id: 'register_student', label: '6. Register New Student', labelSw: '6. Sajili Mwanafunzi Mpya', icon: UserPlus }
        ,{ id: 'library', label: 'Library', labelSw: 'Maktaba', icon: BookOpen }
      ]
    },
    {
      title: "Academics",
      titleSw: "Taaluma",
      items: [
        { id: 'academic_performance', label: '7. Academic Dashboard', labelSw: '7. Matokeo na Uwezo', icon: Award },
        { id: 'student_progression', label: 'Promotions & Graduation Clearance', labelSw: 'Uhamisho wa Madarasa na Uhakiki wa Mahafali', icon: ArrowRightLeft },
        { id: 'exam_marks_entry', label: '8. Exam Marks Entry', labelSw: '8. Ingiza Alama za Mitihani', icon: FileSpreadsheet, badge: 'Live' },
        { id: 'attendance_tracking', label: '9. Daily Attendance', labelSw: '9. Mahudhurio ya Kila Siku', icon: CalendarCheck }
      ]
    },
    {
      title: "School Planning",
      titleSw: "Mipango ya Shule",
      items: [
        { id: 'class_timetable', label: 'Class Timetable', labelSw: 'Ratiba ya Madarasa', icon: Calendar },
        { id: 'school_calendar', label: 'School Calendar', labelSw: 'Kalenda ya Shule', icon: CalendarDays }
      ]
    },
    {
      title: "Finance & GePG",
      titleSw: "Fedha na Malipo",
      items: [
        { id: 'finance_overview', label: '10. Finance Overview', labelSw: '10. Muhtasari wa Mapato', icon: DollarSign },
        { id: 'fee_structure', label: '11. Fee Structure Config', labelSw: '11. Muundo wa Ada', icon: Layers },
        { id: 'invoicing_payments', label: '12. Invoicing & GePG Payments', labelSw: '12. Ankara & Malipo GePG', icon: ReceiptText, badge: 'GePG' }
      ]
    },
    {
      title: "Governance & Personnel",
      titleSw: "Uongozi na Watumishi",
      items: [
        { id: 'ministry_reporting', label: '13. Regulatory Reporting', labelSw: '13. Ripoti za Udhibiti', icon: ShieldCheck },
        { id: 'staff_management', label: '14. Teachers & Staff', labelSw: '14. Walimu & Wafanyakazi', icon: Briefcase },
        { id: 'security_audit', label: '15. Security & Audit', labelSw: '15. Usalama na Ukaguzi', icon: ShieldCheck }
      ]
    }
  ];

  const teachingScope = getTeacherAssignmentScope(currentUser, staff, getSchoolClassLevelOptions(school));
  if (currentUser?.role === 'academic_master'
    && ((teachingScope.assignedClasses.length && teachingScope.teachingSubjects.length)
      || teachingScope.classTeacherClasses.length)) {
    const teacherDutyItems: NavSection['items'] = [];
    if (teachingScope.assignedClasses.length && teachingScope.teachingSubjects.length) {
      teacherDutyItems.push({
        id: 'exam_marks_entry',
        label: 'Enter Exam Marks',
        labelSw: 'Ingiza Alama za Mitihani',
        icon: FileSpreadsheet
      });
    }
    teacherDutyItems.push(
      { id: 'attendance_tracking', label: 'Class Attendance', labelSw: 'Mahudhurio ya Darasa', icon: CalendarCheck },
      { id: 'student_directory', label: 'My Students', labelSw: 'Wanafunzi Wangu', icon: Users },
      { id: 'academic_performance', label: 'Class Results', labelSw: 'Matokeo ya Darasa', icon: Award }
    );
    navSections.push({
      title: 'Teacher Duties',
      titleSw: 'Majukumu ya Ualimu',
      items: teacherDutyItems
    });
  }

  navSections.push({
    title: 'Help',
    titleSw: 'Msaada',
    items: [{ id: 'customer_support', label: 'Customer Support', labelSw: 'Msaada kwa Wateja', icon: LifeBuoy }]
  });

  // Filter sections and items strictly based on the current user's role
  const visibleNavSections = (navSections || [])
    .map(section => ({
      ...section,
      items: (section?.items || []).filter(item => {
        // If user is already logged in, don't show the login screen link in regular nav list
        if (item?.id === 'login' && currentUser) return false;
        return isScreenAllowed(item?.id, currentUser?.role);
      })
    }))
    .filter(section => (section?.items || []).length > 0);

  const getRoleBadge = () => {
    if (!currentUser) return null;
    const role = currentUser.role;
    switch (role) {
      case 'teacher':
        return { label: 'Teacher Portal (Taaluma)', color: 'bg-purple-950/80 text-purple-300 border-purple-800' };
      case 'academic_master':
        return { label: 'Academic Master (Taaluma)', color: 'bg-indigo-950/80 text-indigo-300 border-indigo-800' };
      case 'owner':
        return { label: 'School Administrator', color: 'bg-indigo-950/80 text-indigo-300 border-indigo-800' };
      case 'system_owner':
        return { label: 'System Owner / Developer', color: 'bg-indigo-950/80 text-indigo-300 border-indigo-800' };
      case 'bursar':
        return { label: 'Accounts & GePG (Fedha)', color: 'bg-amber-950/80 text-amber-300 border-amber-800' };
      case 'receptionist':
        return { label: 'Admissions & Desk', color: 'bg-blue-950/80 text-blue-300 border-blue-800' };
      case 'librarian':
        return { label: 'Library Services', color: 'bg-teal-950/80 text-teal-300 border-teal-800' };
      case 'inspector':
        return { label: 'MoEST Quality Assurer', color: 'bg-teal-950/80 text-teal-300 border-teal-800' };
      case 'parent':
        return { label: 'Parent / Guardian Portal', color: 'bg-emerald-950/80 text-emerald-300 border-emerald-800' };
      case 'student':
        return { label: 'Student Portal (Mwanafunzi)', color: 'bg-cyan-950/80 text-cyan-300 border-cyan-800' };
      default:
        return { label: 'Administrator (Mkuu)', color: 'bg-emerald-950/80 text-emerald-300 border-emerald-800' };
    }
  };

  const roleBadge = getRoleBadge();

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div 
          onClick={() => onCloseMobile?.()} 
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-30 lg:hidden transition-opacity" 
        />
      )}

      {/* Sidebar container - Scrolls on its own independently */}
      <aside 
        className={`fixed lg:static top-0 bottom-0 left-0 z-40 w-72 h-full bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transition-transform duration-300 ease-in-out overflow-hidden select-none ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Top School Card Banner - Fixed at top of sidebar */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/40 shrink-0 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3 min-w-0">
              {school.logoUrl
                ? <img src={school.logoUrl} alt={`${school.name || 'School'} logo`} className="w-10 h-10 rounded-xl bg-white object-contain p-1 border border-emerald-500/30 shrink-0" />
                : (
                  <div className="w-10 h-10 rounded-xl bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-black text-sm shadow-inner shrink-0">
                    <GraduationCap className="w-6 h-6 text-emerald-400" />
                  </div>
                )}
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-white leading-tight truncate">{school.name}</h2>
                <p className="text-[11px] text-emerald-400 font-mono font-medium">Registration: {school.regNumber || 'Pending'}</p>
                <p className="text-[10px] text-slate-400 truncate">{school.region}, Tanzania</p>
              </div>
            </div>
            {/* Mobile close button */}
            <button 
              onClick={() => onCloseMobile?.()}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 lg:hidden shrink-0 transition-colors"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Active User Role Indicator */}
          {currentUser && roleBadge && (
            <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
              <div className="flex items-center space-x-2 min-w-0">
                <img 
                  src={currentUser.avatar} 
                  alt={currentUser.name} 
                  className="w-5 h-5 rounded-full object-cover ring-1 ring-slate-700 shrink-0" 
                />
                <span className="font-medium text-slate-200 truncate max-w-[120px]">
                  {currentUser.name.split(' ')[0]}
                </span>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${roleBadge.color} shrink-0`}>
                {roleBadge.label}
              </span>
            </div>
          )}
        </div>

        {/* Navigation List - Scrolls on its own with dedicated custom scrollbar */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-6 custom-scrollbar-dark">
          {visibleNavSections.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400 space-y-2">
              <p>{t("No navigation items available for your role.", "Hakuna kurasa zilizoruhusiwa kwa wadhifa wako.")}</p>
              <button
                onClick={() => logout()}
                className="text-xs text-emerald-400 hover:underline font-semibold"
              >
                {t("Log in with another role", "Ingia kwa wadhifa mwingine")}
              </button>
            </div>
          ) : (
            visibleNavSections.map((section, idx) => (
              <div key={idx} className="space-y-1">
                <h3 className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  {t(section.title, section.titleSw)}
                </h3>
                <div className="space-y-0.5 mt-1">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeScreen === item.id;

                    return (
                      <button
                        key={item.id}
                        id={`nav-item-${item.id}`}
                        onClick={() => {
                          navigateTo(item.id);
                          onCloseMobile?.();
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all group ${
                          isActive
                            ? 'bg-emerald-600 text-white shadow-sm font-semibold'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center space-x-2.5 min-w-0 pr-1">
                          <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400 group-hover:text-emerald-400'}`} />
                          <span className="truncate text-left">{t(item.label, item.labelSw)}</span>
                        </div>
                        
                        <div className="flex items-center space-x-1.5 shrink-0">
                          {item.badge && (
                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase ${
                              isActive 
                                ? 'bg-emerald-700 text-emerald-100' 
                                : item.badge === 'Live' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            }`}>
                              {item.badge}
                            </span>
                          )}
                          <ChevronRight className={`w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity ${isActive ? 'opacity-100' : 'text-slate-500'}`} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Quick Footer info - Fixed at bottom of sidebar */}
        <div className="p-3 border-t border-slate-800 bg-slate-950/60 text-[11px] text-slate-400 shrink-0 space-y-2">
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-500 font-mono">TSMS v3.8</span>
            <span className="text-emerald-400 font-medium">School System Active</span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-slate-400 truncate">
              {currentUser ? currentUser.roleTitle : 'Guest / Login'}
            </span>
            {currentUser && (
              <button 
                onClick={() => logout()}
                className="text-[10px] text-emerald-400 hover:text-emerald-300 font-medium hover:underline cursor-pointer"
              >
                {t("Switch Role", "Badili Wadhifa")}
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};
