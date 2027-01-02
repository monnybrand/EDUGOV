import React, { useState } from 'react';
import { 
  Users, 
  Search, 
  Filter, 
  UserPlus, 
  Download, 
  MessageSquare, 
  FileText, 
  Eye, 
  CheckCircle2, 
  AlertCircle, 
  Clock,
  Sparkles
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Student } from '../../types';
import { SendSmsModal } from '../modals/SendSmsModal';
import { hasSchoolEntitlement } from '../../lib/packages';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, matchesTeacherScope } from '../../lib/teacherAssignments';

export const StudentDirectoryScreen: React.FC = () => {
  const { 
    students, 
    studentPageInfo,
    loadMoreStudents,
    school,
    navigateTo, 
    setSelectedStudentId, 
    setActiveReportCardStudent, 
    currentUser,
    staff,
    isScreenAllowed,
    t 
  } = useApp();
  const smsEnabled = hasSchoolEntitlement(school, school.createdAt, 'sms');
  const isTeacher = currentUser?.role === 'teacher';
  const assignmentScope = getTeacherAssignmentScope(
    currentUser,
    staff,
    getSchoolClassLevelOptions(school, students.map(student => student.classLevel))
  );
  const visibleStudents = isTeacher
    ? students.filter(student => matchesTeacherScope(student, assignmentScope))
    : students;
  const visibleClassLevels = Array.from(new Set(visibleStudents.map(student => student.classLevel)));

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedForm, setSelectedForm] = useState<string>('All');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedFeeStatus, setSelectedFeeStatus] = useState<string>('All');
  const [smsStudent, setSmsStudent] = useState<Student | null>(null);

  const filteredStudents = (visibleStudents || []).filter(student => {
    if (!student) return false;
    const fullName = `${student.firstName || ''} ${student.middleName || ''} ${student.lastName || ''}`.toLowerCase();
    const matchesSearch = 
      fullName.includes(searchTerm.toLowerCase()) ||
      (student.admissionNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (!isTeacher && (student.nationalIdNumber || '').includes(searchTerm));

    const matchesForm = selectedForm === 'All' || student.classLevel === selectedForm;
    const matchesCategory = selectedCategory === 'All' || student.category === selectedCategory;
    const matchesFee = selectedFeeStatus === 'All' || student.feeStatus === selectedFeeStatus;

    return matchesSearch && matchesForm && matchesCategory && matchesFee;
  });

  const exportCSV = () => {
    const headers = isTeacher
      ? 'Admission Number,Full Name,Class,Stream,GPA,Division,Attendance\n'
      : 'Admission Number,Full Name,Class,Stream,National ID,GPA,Division,Fee Status\n';
    const rows = filteredStudents.map(student => isTeacher
      ? `"${student.admissionNumber}","${student.firstName} ${student.lastName}","${student.classLevel}","${student.stream}",${student.currentGpa},"${student.projectedDivision}",${student.attendanceRate ?? 100}`
      : `"${student.admissionNumber}","${student.firstName} ${student.lastName}","${student.classLevel}","${student.stream}","${student.nationalIdNumber || ''}",${student.currentGpa},"${student.projectedDivision}","${student.feeStatus}"`
    ).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Shots_Academy_Students_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header and Add Student CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Users className="w-4 h-4" />
            <span>{school.name || 'School'} • {isTeacher ? 'Assigned Classes' : 'Student Registry'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {isTeacher ? t("My Students", "Wanafunzi Wangu") : t("Student Directory", "Orodha ya Wanafunzi")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {isTeacher
              ? t('Students in your assigned classes.', 'Wanafunzi katika madarasa uliyopewa.')
              : t("Comprehensive student dossiers, academic indices, attendance rates, and fee balances.", "Taarifa zote za wanafunzi, matokeo, mahudhurio na ada.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={exportCSV}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center space-x-1.5"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>{t("Export CSV", "Pakua CSV")}</span>
          </button>
          {isScreenAllowed('register_student', currentUser?.role) && <button
            id="btn-register-student-cta"
            onClick={() => navigateTo('register_student')}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t("Register New Student", "Sajili Mwanafunzi Mpya")}</span>
          </button>}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {/* Search */}
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t("Search by name or registration number...", "Tafuta jina au namba ya usajili...")}
              className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-xs"
            />
          </div>

          {/* Form Filter */}
          <div>
            <select
              value={selectedForm}
              onChange={(e) => setSelectedForm(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-emerald-500 text-xs"
            >
              <option value="All">{t("All Classes (Forms)", "Madarasa Yote")}</option>
              {visibleClassLevels.map(classLevel => (
                <option key={classLevel} value={classLevel}>{classLevel}</option>
              ))}
            </select>
          </div>

          {/* Boarding vs Day */}
          {!isTeacher && <div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-emerald-500 text-xs"
            >
              <option value="All">{t("All Categories", "Makazi Yote")}</option>
              <option value="Boarder">Boarder (Hostel)</option>
              <option value="Day Scholar">Day Scholar (Kutwa)</option>
            </select>
          </div>}

          {/* Fee Status */}
          {!isTeacher && <div>
            <select
              value={selectedFeeStatus}
              onChange={(e) => setSelectedFeeStatus(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-emerald-500 text-xs"
            >
              <option value="All">{t("All Fee Statuses", "Hali Zote za Ada")}</option>
              <option value="Cleared">Cleared (100%)</option>
              <option value="Partial">Partial Payment</option>
              <option value="Arrears">Arrears / Overdue</option>
            </select>
          </div>}
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 font-medium">
          <span>
            {t("Showing", "Inaonyesha")} <strong className="text-slate-900">{filteredStudents.length}</strong>
            {!isTeacher && studentPageInfo.hasMore && ` ${t('of', 'kati ya')} ${studentPageInfo.total}`}
            {' '}{isTeacher ? t('assigned students', 'wanafunzi uliopangiwa') : t("enrolled students", "wanafunzi waliosajiliwa")}
          </span>
          <span className="font-mono text-[11px] text-slate-500">Local student records</span>
        </div>
      </div>

      {/* Students Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">{t("Student & Bio", "Mwanafunzi")}</th>
                <th className="py-3 px-4">{t("Class & Stream", "Darasa")}</th>
                <th className="py-3 px-4">{isTeacher ? t('Admission Number', 'Namba ya Usajili') : t("Admission & National ID", "Usajili na Kitambulisho")}</th>
                <th className="py-3 px-4 text-center">{t("Academic Stand", "Matokeo")}</th>
                <th className="py-3 px-4 text-center">{t("Attendance", "Mahudhurio")}</th>
                {!isTeacher && <th className="py-3 px-4">{t("Fee Status (TZS)", "Hali ya Ada")}</th>}
                <th className="py-3 px-4 text-right">{t("Quick Actions", "Vitendo")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(filteredStudents || []).length === 0 ? (
                <tr>
                  <td colSpan={isTeacher ? 6 : 7} className="p-8 text-center text-slate-400 text-xs">
                    {isTeacher && !assignmentScope.assignedClasses.length
                      ? t('No classes are assigned to your teacher profile. Contact your school administrator.', 'Hakuna darasa lililopangwa kwenye wasifu wako. Wasiliana na msimamizi wa shule.')
                      : isTeacher && !visibleStudents.length
                        ? t('No enrolled students match your assigned classes. Ask the administrator to check class and stream placement.', 'Hakuna wanafunzi walioandikishwa wanaolingana na madarasa uliyopewa. Mwombe msimamizi akague madarasa na mikondo.')
                      : t("No students found matching current filters.", "Hakuna mwanafunzi anayelingana na vigezo.")}
                  </td>
                </tr>
              ) : (
                (filteredStudents || []).map((student) => (
                  <tr 
                    key={student.id} 
                    className="hover:bg-slate-50/80 transition-colors group cursor-pointer"
                    onClick={() => {
                      setSelectedStudentId(student.id);
                      navigateTo('student_profile', student.id);
                    }}
                  >
                    {/* Student particulars & photo */}
                    <td className="py-3 px-4">
                      <div className="flex items-center space-x-3">
                        <img
                          src={student.avatar}
                          alt={student.firstName}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 shrink-0"
                        />
                        <div>
                          <div className="flex items-center space-x-1.5">
                            <span className="font-bold text-slate-900 text-xs">
                              {student.firstName} {student.middleName} {student.lastName}
                            </span>
                            {student.rankInClass === 1 && (
                              <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.2 rounded font-mono">
                                #1 Top
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 font-mono">{student.admissionNumber}</p>
                          <span className="text-[10px] text-slate-400">{student.category}</span>
                        </div>
                      </div>
                    </td>

                    {/* Class & Stream */}
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{student.classLevel}</p>
                      <p className="text-slate-500 text-[11px]">{student.stream}</p>
                    </td>

                    {/* Admission and National ID */}
                    <td className="py-3 px-4 font-mono">
                      <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {student.admissionNumber}
                      </span>
                      {!isTeacher && <p className="text-[10px] text-slate-400 mt-0.5">National ID: {student.nationalIdNumber || 'Not provided'}</p>}
                    </td>

                    {/* Academic Performance */}
                    <td className="py-3 px-4 text-center">
                      <span className={`inline-block px-2 py-0.5 rounded font-bold text-[11px] ${
                        student.projectedDivision === 'Division I' ? 'bg-emerald-100 text-emerald-800' :
                        student.projectedDivision === 'Division II' ? 'bg-blue-100 text-blue-800' :
                        student.projectedDivision === 'Division III' ? 'bg-amber-100 text-amber-800' :
                        student.projectedDivision === 'Division IV' ? 'bg-orange-100 text-orange-800' :
                        student.projectedDivision === 'Division 0' ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {student.projectedDivision}
                      </span>
                      <p className="text-[10px] text-slate-500 font-semibold mt-0.5">
                        GPA {(student.currentGpa ?? 0).toFixed(2)} • {student.projectedPoints ?? 0} Pts
                      </p>
                    </td>

                    {/* Attendance */}
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-slate-900 font-mono">{student.attendanceRate ?? 100}%</span>
                      <div className="w-16 bg-slate-200 h-1.5 rounded-full mx-auto mt-1 overflow-hidden">
                        <div 
                          className={`h-full rounded-full ${(student.attendanceRate ?? 100) >= 95 ? 'bg-emerald-600' : 'bg-amber-500'}`}
                          style={{ width: `${student.attendanceRate ?? 100}%` }}
                        />
                      </div>
                    </td>

                    {/* Fee Status */}
                    {!isTeacher && <td className="py-3 px-4">
                      <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        student.feeStatus === 'Cleared' ? 'bg-emerald-100 text-emerald-800' :
                        student.feeStatus === 'Partial' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                      }`}>
                        <span>{student.feeStatus}</span>
                      </span>
                      <p className="font-mono text-[11px] text-slate-600 mt-0.5">
                        {(student.balanceDue ?? 0) === 0 ? 'TZS 0 Due' : `Bal: TZS ${(student.balanceDue ?? 0).toLocaleString()}`}
                      </p>
                    </td>}

                    {/* Actions */}
                    <td className="py-3 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-end space-x-1.5">
                        <button
                          onClick={() => {
                            setSelectedStudentId(student.id);
                            navigateTo('student_profile', student.id);
                          }}
                          className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                          title="View Dossier / Wasifu"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {smsEnabled && !isTeacher && <button
                          onClick={() => setSmsStudent(student)}
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Send Parent SMS"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>}
                        <button
                          onClick={() => setActiveReportCardStudent(student)}
                          className="p-1.5 text-slate-500 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                          title="Terminal Report Card"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {studentPageInfo.hasMore && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => void loadMoreStudents()}
            disabled={studentPageInfo.loading}
            className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-bold"
          >
            {studentPageInfo.loading ? t('Loading students…', 'Inapakia wanafunzi…') : t('Load next 100 students', 'Pakia wanafunzi 100 wanaofuata')}
          </button>
        </div>
      )}

      {/* SMS Modal */}
      <SendSmsModal
        student={smsStudent}
        isOpen={Boolean(smsStudent)}
        onClose={() => setSmsStudent(null)}
      />
    </div>
  );
};
