import React from 'react';
import { 
  Users, 
  UserCheck, 
  DollarSign, 
  Award, 
  CalendarCheck, 
  TrendingUp, 
  ArrowUpRight, 
  AlertTriangle, 
  CheckCircle2, 
  Sparkles, 
  ArrowRight,
  ShieldCheck,
  FileSpreadsheet,
  ReceiptText,
  UserPlus,
  Landmark,
  Clock
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  PieChart, 
  Pie, 
  Cell, 
  LineChart, 
  Line 
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, matchesTeacherScope } from '../../lib/teacherAssignments';
import type { ScreenId } from '../../types';

export const DashboardScreen: React.FC = () => {
  const { 
    school, 
    students, 
    staff, 
    transactions, 
    examRecords,
    navigateTo, 
    t, 
    setSelectedStudentId,
    currentUser,
    isScreenAllowed
  } = useApp();

  if (currentUser?.role === 'teacher') {
    const assignmentScope = getTeacherAssignmentScope(
      currentUser,
      staff,
      getSchoolClassLevelOptions(school, students.map(student => student.classLevel))
    );
    const assignedStudents = students.filter(student =>
      matchesTeacherScope(student, assignmentScope)
    );

    return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <section className="rounded-2xl border border-purple-200 bg-gradient-to-r from-purple-950 to-slate-900 p-6 text-white shadow-xl">
          <p className="text-xs font-bold uppercase tracking-wider text-purple-300">{school.name} • Teacher Portal</p>
          <h1 className="mt-2 text-2xl font-black">{t('Teacher Dashboard', 'Dashibodi ya Mwalimu')}</h1>
          <p className="mt-1 text-sm text-slate-300">{t(`Welcome, ${currentUser.name}.`, `Karibu, ${currentUser.name}.`)}</p>
        </section>

        {(!assignmentScope.assignedClasses.length || !assignmentScope.teachingSubjects.length) && (
          <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-bold">Your teaching assignments are not complete.</p>
            <p className="mt-1 text-xs">Ask your school administrator to assign your subjects and classes to your staff profile.</p>
          </section>
        )}
        {assignmentScope.assignedClasses.length > 0 && assignedStudents.length === 0 && (
          <section role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-bold">{t('No students are currently matched to your assigned classes.', 'Hakuna wanafunzi wanaolingana na madarasa uliyopewa kwa sasa.')}</p>
            <p className="mt-1 text-xs">{t('Ask the administrator to verify student class and stream placement and your teacher assignments.', 'Mwombe msimamizi akague darasa na mkondo wa wanafunzi pamoja na mgao wako wa kazi.')}</p>
          </section>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { label: 'Assigned classes', value: assignmentScope.assignedClasses.length, icon: Users },
            { label: 'Teaching subjects', value: assignmentScope.teachingSubjects.length, icon: Award },
            { label: 'Students in my classes', value: assignedStudents.length, icon: UserCheck }
          ].map(card => {
            const Icon = card.icon;
            return (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-slate-500">
                  {card.label}<Icon className="h-5 w-5 text-purple-700" />
                </div>
                <p className="mt-3 text-3xl font-black text-slate-900">{card.value}</p>
              </div>
            );
          })}
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-bold text-slate-900">{t('Teaching assignments', 'Majukumu ya Ualimu')}</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">{t('Classes', 'Madarasa')}</p>
              <p className="mt-1 text-sm text-slate-800">{assignmentScope.assignedClasses.join(', ') || t('None assigned', 'Hakuna darasa lililopangwa')}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">{t('Subjects', 'Masomo')}</p>
              <p className="mt-1 text-sm text-slate-800">{assignmentScope.teachingSubjects.join(', ') || t('None assigned', 'Hakuna somo lililopangwa')}</p>
            </div>
          </div>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { id: 'exam_marks_entry', label: t('Enter exam marks', 'Ingiza alama'), icon: FileSpreadsheet },
            { id: 'attendance_tracking', label: t('Class attendance', 'Mahudhurio ya darasa'), icon: CalendarCheck },
            { id: 'student_directory', label: t('My students', 'Wanafunzi wangu'), icon: Users },
            { id: 'academic_performance', label: t('Class results', 'Matokeo ya darasa'), icon: Award }
          ].filter(action => isScreenAllowed(action.id as ScreenId, currentUser.role)).map(action => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                onClick={() => navigateTo(action.id as 'exam_marks_entry' | 'attendance_tracking' | 'student_directory' | 'academic_performance')}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left text-sm font-semibold text-slate-800 hover:border-purple-400 hover:bg-purple-50"
              >
                <Icon className="h-5 w-5 text-purple-700" />
                {action.label}
              </button>
            );
          })}
        </section>
      </div>
    );
  }

  if (currentUser?.role === 'academic_master') {
    const assignmentScope = getTeacherAssignmentScope(currentUser, staff);
    const pendingSubmissions = new Set(
      examRecords
        .filter(record => record.status === 'Pending Approval')
        .map(record => record.submissionId || `${record.year}|${record.term}|${record.examType}|${record.classLevel}|${record.stream}|${record.subjectName}|${record.submittedById || record.enteredBy}`)
    );
    return (
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <section className="rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-950 to-slate-900 p-6 text-white shadow-xl">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-300">{school.name} • Academic Master Portal</p>
          <h1 className="mt-2 text-2xl font-black">{t('Academic Master Dashboard', 'Dashibodi ya Mkuu wa Taaluma')}</h1>
          <p className="mt-1 text-sm text-slate-300">{t(`Welcome, ${currentUser.name}.`, `Karibu, ${currentUser.name}.`)}</p>
        </section>
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">{t('Submissions awaiting review', 'Mawasilisho yanayosubiri ukaguzi')}</p>
          <p className="mt-2 text-3xl font-black text-slate-900">{pendingSubmissions.size}</p>
          <button
            type="button"
            onClick={() => navigateTo('academic_marks_review')}
            className="mt-4 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-600"
          >
            {t('Open marks review queue', 'Fungua foleni ya ukaguzi wa alama')}
          </button>
        </section>
        {assignmentScope.assignedClasses.length > 0 && assignmentScope.teachingSubjects.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">{t('Your teaching assignments', 'Majukumu yako ya ualimu')}</h2>
            <p className="mt-1 text-xs text-slate-600">
              {assignmentScope.assignedClasses.join(', ')} · {assignmentScope.teachingSubjects.join(', ')}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {[
                { id: 'exam_marks_entry', label: t('Enter marks', 'Ingiza alama'), icon: FileSpreadsheet },
                { id: 'attendance_tracking', label: t('Take attendance', 'Weka mahudhurio'), icon: CalendarCheck },
                { id: 'academic_performance', label: t('View class results', 'Angalia matokeo'), icon: Award }
              ].filter(action => isScreenAllowed(action.id as ScreenId, currentUser.role)).map(action => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={() => navigateTo(action.id as ScreenId)}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-800 hover:border-indigo-400 hover:bg-indigo-50"
                  >
                    <Icon className="h-4 w-4 text-indigo-700" />
                    {action.label}
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    );
  }

  const totalFeesInvoiced = students.reduce((acc, s) => acc + (s.totalFeesInvoiced || 0), 0);
  const totalFeesPaid = students.reduce((acc, s) => acc + (s.totalFeesPaid || 0), 0);
  const feeCollectionRate = ((totalFeesPaid / (totalFeesInvoiced || 1)) * 100).toFixed(1);
  const formFourStudents = students.filter(student => student.classLevel === 'Form 4');
  const attendanceAverage = students.length
    ? (students.reduce((sum, student) => sum + (student.attendanceRate || 0), 0) / students.length).toFixed(1)
    : '0.0';

  const divisionData = [
    { name: 'Division I', count: formFourStudents.filter(student => student.projectedDivision === 'Division I').length, color: '#059669' },
    { name: 'Division II', count: formFourStudents.filter(student => student.projectedDivision === 'Division II').length, color: '#0284c7' },
    { name: 'Division III', count: formFourStudents.filter(student => student.projectedDivision === 'Division III').length, color: '#d97706' },
    { name: 'Division IV', count: formFourStudents.filter(student => student.projectedDivision === 'Division IV').length, color: '#dc2626' },
    { name: 'Division 0', count: formFourStudents.filter(student => student.projectedDivision === 'Division 0').length, color: '#64748b' }
  ];

  const monthlyCollections = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - 5 + index);
    const amount = transactions.reduce((sum, transaction) => {
      const transactionDate = new Date(transaction.date.replace(' ', 'T'));
      return transactionDate.getFullYear() === date.getFullYear() && transactionDate.getMonth() === date.getMonth()
        ? sum + transaction.amountTzs
        : sum;
    }, 0);
    return { month: date.toLocaleString('en', { month: 'short' }), amount: Math.round(amount / 100000) / 10 };
  });
  const topCandidate = [...formFourStudents].sort((first, second) => second.currentGpa - first.currentGpa)[0];
  const divisionPercent = (division: string) => formFourStudents.length
    ? `${((divisionData.find(item => item.name === division)?.count || 0) / formFourStudents.length * 100).toFixed(1)}%`
    : '0.0%';
  const totalCollectedTransactions = transactions.reduce((sum, transaction) => sum + transaction.amountTzs, 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* School Header Banner */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-white shadow-xl flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-xs font-mono font-bold">
            </span>
            <span className="text-xs text-slate-400 font-medium">{school.level}</span>
            <span className="text-xs text-slate-500">•</span>
            <span className="text-xs text-emerald-400 font-medium">{school.region}, Tanzania</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            {school.name}
          </h1>
          <p className="text-xs text-slate-400 font-serif italic">
            "{school.motto}"
          </p>
        </div>

        {/* Quick actions row */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            id="btn-dash-register-student"
            onClick={() => navigateTo('register_student')}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors flex items-center space-x-1.5 shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t("New Admission", "Sajili Mwanafunzi")}</span>
          </button>
          <button
            id="btn-dash-marks"
            onClick={() => navigateTo('exam_marks_entry')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center space-x-1.5"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span>{t("Marks Entry", "Weka Alama")}</span>
          </button>
          <button
            id="btn-dash-gepg"
            onClick={() => navigateTo('invoicing_payments')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center space-x-1.5"
          >
            <ReceiptText className="w-4 h-4 text-blue-400" />
            <span>{t("GePG Invoicing", "Ankara GePG")}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Grid (4 Core High Level Metrics) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Students */}
        <div 
          onClick={() => navigateTo('student_directory')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t("Total Enrolled", "Wanafunzi Wote")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {students.length.toLocaleString()}
            </p>
            <div className="flex items-center space-x-1.5 mt-1 text-[11px] text-emerald-600 font-semibold">
              <span>{staff.length} staff records</span>
              <span className="text-slate-400">•</span>
              <span>{students.filter(student => student.gender === 'Female').length} girls / {students.filter(student => student.gender === 'Male').length} boys</span>
            </div>
          </div>
        </div>

        {/* Daily Attendance */}
        <div 
          onClick={() => navigateTo('attendance_tracking')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t("Today's Attendance", "Mahudhurio Leo")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <CalendarCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {attendanceAverage}%
            </p>
            <div className="flex items-center space-x-1.5 mt-1 text-[11px] text-blue-600 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Average recorded attendance</span>
            </div>
          </div>
        </div>

        {/* Fee Collection */}
        <div 
          onClick={() => navigateTo('finance_overview')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t("Fee Collection (TZS)", "Mapato ya Ada (TZS)")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <DollarSign className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-slate-900 font-mono">
              {feeCollectionRate}%
            </p>
            <div className="flex items-center space-x-1 mt-1 text-[11px] text-slate-600">
              <span className="font-bold text-emerald-700">TZS {totalFeesPaid.toLocaleString()}</span>
              <span>/ TZS {totalFeesInvoiced.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Academic Target Performance */}
        <div 
          onClick={() => navigateTo('academic_performance')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-emerald-500 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              {t("Academic Forecast", "Makadirio ya Taaluma")}
            </span>
            <div className="w-9 h-9 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center group-hover:scale-110 transition-transform">
              <Award className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3">
            <p className="text-2xl sm:text-3xl font-black text-purple-900 font-mono">
              {formFourStudents.length ? `${(formFourStudents.filter(student => ['Division I', 'Division II', 'Division III'].includes(student.projectedDivision)).length / formFourStudents.length * 100).toFixed(1)}%` : '0.0%'}
            </p>
            <div className="flex items-center space-x-1.5 mt-1 text-[11px] text-purple-700 font-semibold">
              <span>{formFourStudents.length} Form 4 records</span>
            </div>
          </div>
        </div>
      </div>

      {/* Featured Spotlight: Star Student Amina Juma (Screen 5 Quick Hero Link) */}
      {topCandidate && <div className="bg-gradient-to-r from-emerald-900 to-slate-900 rounded-2xl p-6 text-white border border-emerald-700/50 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="relative">
            <img
              src={topCandidate.avatar}
              alt={`${topCandidate.firstName} ${topCandidate.lastName}`}
              className="w-16 h-16 rounded-2xl object-cover ring-2 ring-emerald-400 shadow-md"
            />
            <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-slate-950 font-black text-[10px] px-1.5 py-0.5 rounded-full">
              #{topCandidate.rankInClass}
            </span>
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                {t("Top Candidate Spotlight", "Mwanafunzi Bora wa Kidato cha 4")}
              </span>
              <span className="text-[10px] px-2 py-0.5 bg-emerald-950 text-emerald-300 border border-emerald-700 rounded-full font-mono">
                {topCandidate.projectedDivision} • {topCandidate.projectedPoints} Points
              </span>
            </div>
            <h3 className="text-xl font-bold text-white mt-0.5">{topCandidate.firstName} {topCandidate.middleName} {topCandidate.lastName}</h3>
            <p className="text-xs text-slate-300">
              {topCandidate.classLevel} {topCandidate.stream} • Admission: <span className="font-mono text-emerald-300">{topCandidate.admissionNumber}</span> • GPA: {topCandidate.currentGpa.toFixed(2)}
            </p>
          </div>
        </div>

        <button
          id="btn-view-amina-profile"
          onClick={() => {
            setSelectedStudentId(topCandidate.id);
            navigateTo('student_profile', topCandidate.id);
          }}
          className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-md transition-all flex items-center space-x-1.5 shrink-0"
        >
          <span>{t("View Full Student Profile Dossier", "Fungua Wasifu Kamili")}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>}

      {/* Visual Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Academic Division Breakdown */}
        <div className="lg:col-span-6 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                {t("Projected Academic Divisions", "Makadirio ya Madaraja ya Taaluma")}
              </h3>
              <p className="text-xs text-slate-500">{t("Based on published assessment results and continuous assessment", "Kulingana na matokeo ya mitihani iliyotangazwa na tathmini endelevu")}</p>
            </div>
            <button 
              onClick={() => navigateTo('academic_performance')}
              className="text-xs text-emerald-700 hover:underline font-semibold flex items-center space-x-0.5"
            >
              <span>{t("Full Report", "Ripoti Kamili")}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={divisionData} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="name" type="category" tick={{ fontSize: 11, fontWeight: 600 }} />
                <Tooltip 
                  formatter={(val: any) => [`${val} Students`, 'Candidate Count']}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                  {divisionData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-4 gap-2 pt-3 border-t border-slate-100 text-center text-xs">
            <div className="p-2 bg-emerald-50 rounded-lg">
              <span className="text-[10px] text-emerald-700 font-bold">DIV I (7-17 pts)</span>
              <p className="font-black text-emerald-900 text-sm">{divisionPercent('Division I')}</p>
            </div>
            <div className="p-2 bg-blue-50 rounded-lg">
              <span className="text-[10px] text-blue-700 font-bold">DIV II (18-21)</span>
              <p className="font-black text-blue-900 text-sm">{divisionPercent('Division II')}</p>
            </div>
            <div className="p-2 bg-amber-50 rounded-lg">
              <span className="text-[10px] text-amber-700 font-bold">DIV III (22-25)</span>
              <p className="font-black text-amber-900 text-sm">{divisionPercent('Division III')}</p>
            </div>
            <div className="p-2 bg-rose-50 rounded-lg">
              <span className="text-[10px] text-rose-700 font-bold">DIV IV / 0</span>
              <p className="font-black text-rose-900 text-sm">{divisionPercent('Division IV') + ' / ' + divisionPercent('Division 0')}</p>
            </div>
          </div>
        </div>

        {/* Monthly Fee Collection Trend (Right 6 Cols) */}
        <div className="lg:col-span-6 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                {t("Fee Collection Trend (Millions TZS)", "Mwenendo wa Mapato ya Ada (Milioni TZS)")}
              </h3>
              <p className="text-xs text-slate-500">{t("GePG, M-Pesa, CRDB & Airtel Money reconciliation", "Makusanyo kupitia mifumo yote")}</p>
            </div>
            <button 
              onClick={() => navigateTo('finance_overview')}
              className="text-xs text-emerald-700 hover:underline font-semibold flex items-center space-x-0.5"
            >
              <span>{t("Finance Hub", "Fedha")}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyCollections} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(val) => `${val}M`} />
                <Tooltip 
                  formatter={(val: any) => [`TZS ${val} Million`, 'Total Collected']}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Line type="monotone" dataKey="amount" stroke="#059669" strokeWidth={3} dot={{ r: 5, fill: '#059669' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs mt-3">
            <span className="text-slate-600">{t("Total GePG Reconciled (YTD):", "Jumla ya GePG:")}</span>
            <span className="font-bold text-slate-900 font-mono text-sm">TZS {totalCollectedTransactions.toLocaleString()}</span>
          </div>
        </div>
      </div>

      {/* Lower Row: Recent Activity Log + Quick Navigation Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Transactions & Actions (7 Cols) */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
              {t("Recent GePG Transactions & Payments", "Miamala ya Hivi Karibuni ya GePG")}
            </h3>
            <button 
              onClick={() => navigateTo('invoicing_payments')}
              className="text-xs text-emerald-700 hover:underline font-semibold"
            >
              {t("View All Transactions", "Tazama Yote")}
            </button>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            {(transactions || []).slice(0, 4).map((txn) => (
              <div key={txn.id} className="py-3 flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-xs">
                    TZ
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{txn.studentName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {txn.paymentMethod} • Ref: {txn.transactionReference}
                    </p>
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-mono font-bold text-emerald-700 text-sm">
                    +TZS {(txn.amountTzs ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[10px] text-slate-400">{txn.date}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Navigation Matrix (5 Cols) */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-emerald-400 font-bold text-xs uppercase tracking-wider mb-2">
              <Sparkles className="w-4 h-4" />
              <span>{t("Direct Module Access", "Njia za Mkato")}</span>
            </div>
            <h3 className="text-base font-bold text-white mb-4">
              {t(`${school.name || 'School'} Management Suite`, `Mfumo wa Usimamizi wa ${school.name || 'Shule'}`)}
            </h3>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: 'student_directory', label: 'Student Directory', icon: Users },
                { id: 'academic_performance', label: 'Academic Rankings', icon: Award },
                { id: 'exam_marks_entry', label: 'Marks Entry Grid', icon: FileSpreadsheet },
                { id: 'attendance_tracking', label: 'Daily Attendance', icon: CalendarCheck },
                { id: 'fee_structure', label: 'Fee Structure', icon: DollarSign },
                { id: 'ministry_reporting', label: 'Regulatory Reporting', icon: ShieldCheck }
              ].map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.id}
                    onClick={() => navigateTo(mod.id as any)}
                    className="p-3 bg-slate-800/80 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500 rounded-xl text-left transition-colors flex items-center space-x-2 text-slate-200 hover:text-white"
                  >
                    <Icon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-semibold truncate text-[11px]">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
            <span className="font-mono">Local data view</span>
            <span className="text-amber-300 font-bold">External compliance not verified</span>
          </div>
        </div>
      </div>
    </div>
  );
};
