import React, { useEffect, useState } from 'react';
import { 
  CalendarCheck, 
  Check, 
  X, 
  Clock, 
  Send, 
  Users, 
  CheckCircle2, 
  AlertCircle, 
  PhoneCall,
  Sparkles,
  HeartPulse
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, isTeachingUser, matchesTeacherScope } from '../../lib/teacherAssignments';
import { apiFetch } from '../../lib/api';
import { summarizeStudentAttendance } from '../../lib/attendance';
import { formatSmsProviderError } from '../../lib/smsProviderUi';

export const AttendanceTrackingScreen: React.FC = () => {
  const { students, staff, school, currentUser, attendanceRecords, t, addNotification, markAttendance } = useApp();
  const isStudentPortalUser = currentUser?.role === 'student' || currentUser?.role === 'parent';

  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSession, setSelectedSession] = useState<'Morning Assembly' | 'Afternoon Class'>('Morning Assembly');

  const [attendanceMap, setAttendanceMap] = useState<Record<string, 'Present' | 'Absent' | 'Excused' | 'Dispensary'>>({});

  const [smsDispatched, setSmsDispatched] = useState(false);

  const classMatch = selectedClass.match(/^((?:Form|Standard) \d+)\s*(.*)$/);
  const assignmentScope = getTeacherAssignmentScope(
    currentUser,
    staff,
    getSchoolClassLevelOptions(school, students.map(student => student.classLevel))
  );
  const isTeachingAccount = isTeachingUser(currentUser, staff);
  const visibleStudents = isTeachingAccount
    ? students.filter(student => matchesTeacherScope(student, assignmentScope))
    : students;
  const classOptions = Array.from(new Set(
    visibleStudents.map(student => `${student.classLevel} ${student.stream}`.trim())
  ));
  useEffect(() => {
    if (isTeachingAccount && !classOptions.includes(selectedClass)) {
      setSelectedClass(classOptions[0] || '');
    }
  }, [classOptions, isTeachingAccount, selectedClass]);
  const selectedClassStudents = selectedClass ? visibleStudents.filter(student =>
    `${student.classLevel} ${student.stream}`.trim().replace(/\s+/g, ' ').toLowerCase()
      === selectedClass.trim().replace(/\s+/g, ' ').toLowerCase()
  ) : [];

  useEffect(() => {
    const savedRecords = attendanceRecords.filter(record =>
      record.date === selectedDate &&
      record.classLevel === (classMatch?.[1] || '') &&
      record.stream === (classMatch?.[2] || '') &&
      record.session === selectedSession
    );
    const savedStatus = Object.fromEntries(savedRecords.map(record => [record.studentId, record.status]));
    const nextStatus: typeof attendanceMap = {};
    selectedClassStudents.forEach(student => {
      const saved = savedStatus[student.id];
      if (saved) nextStatus[student.id] = saved;
    });
    setAttendanceMap(nextStatus);
  }, [attendanceRecords, selectedDate, selectedClass, selectedSession, students]);

  const handleStatusChange = (studentId: string, status: 'Present' | 'Absent' | 'Excused' | 'Dispensary') => {
    setAttendanceMap(prev => ({ ...prev, [studentId]: status }));
  };

  const handleMarkAll = (status: 'Present' | 'Absent') => {
    const updated: Record<string, 'Present' | 'Absent' | 'Excused' | 'Dispensary'> = {};
    selectedClassStudents.forEach(s => {
      if (s?.id) updated[s.id] = status;
    });
    setAttendanceMap(updated);
  };

  const markedCount = selectedClassStudents.filter(student => Boolean(attendanceMap[student.id])).length;
  const presentCount = selectedClassStudents.filter(student => attendanceMap[student.id] === 'Present').length;
  const absentCount = selectedClassStudents.filter(student => attendanceMap[student.id] === 'Absent').length;
  const excusedCount = selectedClassStudents.filter(student => attendanceMap[student.id] === 'Excused').length;
  const sickCount = selectedClassStudents.filter(student => attendanceMap[student.id] === 'Dispensary').length;
  const totalCount = selectedClassStudents.length || 1;
  const attendanceRate = markedCount ? ((presentCount / markedCount) * 100).toFixed(1) : '0.0';

  const handleSaveAttendance = () => {
    const unmarkedCount = selectedClassStudents.length - markedCount;
    if (unmarkedCount > 0) {
      addNotification({ title: 'Attendance incomplete', message: `Mark all students before saving. ${unmarkedCount} remain unmarked.`, type: 'warning' });
      return;
    }
    markAttendance(selectedClassStudents.map(student => ({
      id: `${selectedDate}:${selectedClass}:${selectedSession}:${student.id}`,
      date: selectedDate,
      classLevel: classMatch?.[1] || student.classLevel,
      stream: classMatch?.[2] || student.stream,
      session: selectedSession,
      studentId: student.id,
      studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
      admissionNumber: student.admissionNumber,
      status: attendanceMap[student.id],
      smsSentToParent: false,
      markedBy: currentUser?.name || 'School Administrator'
    })));
    addNotification({ title: 'Attendance Saved', message: `Roll call logged for ${selectedClass} on ${selectedDate}.`, type: 'success' });
  };

  const handleDispatchAbsenteeSms = async () => {
    if (selectedClassStudents.some(student => !attendanceMap[student.id])) {
      addNotification({ title: 'Attendance incomplete', message: 'Mark every student before sending absence notices.', type: 'warning' });
      return;
    }
    const absentStudents = selectedClassStudents.filter(student => attendanceMap[student.id] === 'Absent' && student.guardianPhone);
    if (absentStudents.length === 0) return;

    try {
      const response = await apiFetch('/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schoolId: currentUser?.schoolId,
          contacts: absentStudents.map(student => student.guardianPhone).join(','),
          message: `${school.name}: Your child was marked absent on ${selectedDate} (${selectedClass}, ${selectedSession}). Please contact the school if this is incorrect.`
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(formatSmsProviderError(result, 'SMS service unavailable.'));
      const partial = result.status === 'partial';
      const acceptedRecipients = result.acceptedRecipients ?? result.totalRecipients ?? absentStudents.length;

      markAttendance(selectedClassStudents.map(student => ({
        id: `${selectedDate}:${selectedClass}:${selectedSession}:${student.id}`,
        date: selectedDate,
        classLevel: classMatch?.[1] || student.classLevel,
        stream: classMatch?.[2] || student.stream,
        session: selectedSession,
        studentId: student.id,
        studentName: `${student.firstName} ${student.middleName} ${student.lastName}`.trim(),
        admissionNumber: student.admissionNumber,
        status: attendanceMap[student.id] || 'Present',
        smsSentToParent: !partial && absentStudents.some(absent => absent.id === student.id),
        markedBy: currentUser?.name || 'School Administrator'
      })));
      setSmsDispatched(true);
      addNotification({
        title: partial ? 'Attendance SMS partially sent' : 'Attendance SMS queued',
        message: partial
          ? `${acceptedRecipients} accepted; ${result.failedRecipients ?? 0} failed. Check provider history before retrying.`
          : `${result.totalRecipients ?? absentStudents.length} guardian messages queued via the SMS provider.`,
        type: partial ? 'warning' : 'success'
      });
      setTimeout(() => setSmsDispatched(false), 3000);
    } catch (error) {
      addNotification({
        title: 'Attendance SMS not sent',
        message: error instanceof Error ? error.message : 'SMS service unavailable.',
        type: 'error'
      });
    }
  };

  if (isStudentPortalUser) {
    const portalStudent = students.find(student => student.id === currentUser?.studentId);
    const personalRecords = attendanceRecords
      .filter(record => record.studentId === currentUser?.studentId)
      .sort((left, right) => right.date.localeCompare(left.date) || right.session.localeCompare(left.session));
    const summary = summarizeStudentAttendance(personalRecords);

    return (
      <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6 lg:p-8">
        <header>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
            <CalendarCheck className="h-4 w-4" />
            <span>{school.name || 'School'} • Student Portal</span>
          </div>
          <h1 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">
            {t('My Attendance & Conduct', 'Mahudhurio na Tabia Yangu')}
          </h1>
          {portalStudent && (
            <p className="mt-1 text-sm text-slate-600">
              {portalStudent.firstName} {portalStudent.middleName} {portalStudent.lastName}
              {' • '}{portalStudent.classLevel} {portalStudent.stream}
            </p>
          )}
        </header>

        {!portalStudent && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
            This portal account is not linked to a student record. Please contact the school administrator.
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
          {[
            { label: t('Attendance rate', 'Kiwango cha mahudhurio'), value: `${summary.attendanceRate}%` },
            { label: t('Days present', 'Siku alizohudhuria'), value: summary.daysPresent },
            { label: t('Excused absences', 'Kutohudhuria kwa ruhusa'), value: summary.daysExcused },
            { label: t('Unexcused absences', 'Kutohudhuria bila ruhusa'), value: summary.daysAbsent }
          ].map(item => (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">{item.label}</p>
              <p className="mt-1 text-2xl font-black text-slate-900">{item.value}</p>
            </div>
          ))}
        </section>

        {portalStudent && (
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-bold text-slate-900">{t('Conduct & activities', 'Tabia na shughuli')}</h2>
            <p className="text-sm text-slate-700">
              {t('Conduct grade:', 'Daraja la tabia:')} {' '}
              <span className="font-semibold">
                {portalStudent.conductGrade === 'Pending' ? t('Not assessed', 'Bado haijapimwa') : portalStudent.conductGrade}
              </span>
            </p>
            <p className="text-sm text-slate-700">
              {t('Leadership & clubs:', 'Uongozi na vilabu:')} {' '}
              {portalStudent.extracurricular?.length
                ? portalStudent.extracurricular.join(', ')
                : t('No activities recorded', 'Hakuna shughuli zilizorekodiwa')}
            </p>
            {portalStudent.headmasterRemarks && (
              <p className="border-t border-slate-100 pt-3 text-sm text-slate-600">
                {t('School remarks:', 'Maoni ya shule:')} {portalStudent.headmasterRemarks}
              </p>
            )}
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 p-4">
            <h2 className="font-bold text-slate-900">{t('Attendance history', 'Historia ya mahudhurio')}</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="p-3">{t('Date', 'Tarehe')}</th>
                  <th className="p-3">{t('Class', 'Darasa')}</th>
                  <th className="p-3">{t('Session', 'Kipindi')}</th>
                  <th className="p-3">{t('Status', 'Hali')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {personalRecords.length ? personalRecords.map(record => (
                  <tr key={record.id}>
                    <td className="p-3">{record.date}</td>
                    <td className="p-3">{record.classLevel} {record.stream}</td>
                    <td className="p-3">{record.session}</td>
                    <td className="p-3 font-semibold">{record.status}</td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      {t('No attendance records have been published yet.', 'Bado hakuna rekodi za mahudhurio zilizowekwa.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <CalendarCheck className="w-4 h-4" />
            <span>{school.name || 'School'} • Daily Roll Call</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Daily Student Attendance Register", "Daftari la Mahudhurio ya Kila Siku")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Morning and afternoon session roll call with instantaneous guardian absentee SMS broadcasting.", "Chukua mahudhurio na kutuma SMS za taarifa kwa wazazi papo hapo.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          {absentCount > 0 && (
            <button
              onClick={handleDispatchAbsenteeSms}
              disabled={smsDispatched}
              className="px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5"
            >
              <Send className="w-4 h-4" />
              <span>
                {smsDispatched ? t("SMS Dispatched!", "SMS Zimetumwa!") : `${t("SMS Absentees", "Tuma SMS")} (${absentCount})`}
              </span>
            </button>
          )}
          <button
            onClick={handleSaveAttendance}
            disabled={!selectedClassStudents.length || markedCount !== selectedClassStudents.length}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{t("Save Attendance", "Hifadhi Mahudhurio")}</span>
          </button>
        </div>
      </div>

      {/* Control Bar & Stats Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Controls (7 Cols) */}
        <div className="lg:col-span-7 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 mb-1">{t("Roll Call Date", "Tarehe")}</label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">{t("Class & Stream", "Darasa")}</label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value)}
              disabled={classOptions.length === 0}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
            >
              <option value="">{classOptions.length ? 'Select a class' : 'No classes configured'}</option>
              {classOptions.map(className => <option key={className} value={className}>{className}</option>)}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 mb-1">{t("Session", "Muda")}</label>
            <select
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value as any)}
              className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:outline-none focus:border-emerald-500"
            >
              <option value="Morning Assembly">Morning Assembly (07:30 AM)</option>
              <option value="Afternoon Class">Afternoon Session (02:00 PM)</option>
            </select>
          </div>
        </div>

        {/* Live Attendance Metric Pillbox (5 Cols) */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-4 rounded-2xl border border-slate-800 shadow-xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider">
              {t("Today's Rate", "Kiwango cha Leo")}
            </span>
            <p className="text-2xl font-black font-mono text-emerald-300">{attendanceRate}%</p>
              <p className="text-[11px] text-slate-400">{markedCount}/{selectedClassStudents.length} marked • {selectedClass}</p>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="px-2 py-1 bg-emerald-950/80 border border-emerald-700/60 rounded-lg">
              <span className="text-[10px] text-emerald-400 font-bold">Present</span>
              <p className="font-mono font-bold text-white text-sm">{presentCount}</p>
            </div>
            <div className="px-2 py-1 bg-rose-950/80 border border-rose-700/60 rounded-lg">
              <span className="text-[10px] text-rose-400 font-bold">Absent</span>
              <p className="font-mono font-bold text-white text-sm">{absentCount}</p>
            </div>
            <div className="px-2 py-1 bg-amber-950/80 border border-amber-700/60 rounded-lg">
              <span className="text-[10px] text-amber-400 font-bold">Excused</span>
              <p className="font-mono font-bold text-white text-sm">{excusedCount + sickCount}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Batch Action Toolbar */}
      <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
        <div className="flex items-center space-x-2">
          <span className="font-semibold text-slate-600">{t("Quick Batch Action:", "Chagua kwa Pamoja:")}</span>
          <button
            onClick={() => handleMarkAll('Present')}
            className="px-2.5 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold rounded-lg transition-colors"
          >
            {t("Mark All Present", "Wote Wapo")}
          </button>
          <button
            onClick={() => handleMarkAll('Absent')}
            className="px-2.5 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-medium rounded-lg transition-colors"
          >
            {t("Clear All", "Futa Yote")}
          </button>
        </div>

        <span className="text-[11px] text-slate-500 font-mono">
          Roll Call Officer: <strong>Madam Grace Lyimo</strong>
        </span>
      </div>

      {/* Student Attendance List */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="divide-y divide-slate-100 text-xs">
          {isTeachingAccount && classOptions.length === 0 && (
            <div className="p-5 text-sm text-amber-800 bg-amber-50">
              No assigned class roster is available. Ask a school administrator to assign you to a class and ensure its students are registered.
            </div>
          )}
          {selectedClassStudents.map((std, idx) => {
            const currentStatus = attendanceMap[std.id] || 'Present';

            return (
              <div key={std.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                <div className="flex items-center space-x-3">
                  <span className="font-mono text-slate-400 w-5">{idx + 1}.</span>
                  <img src={std.avatar} alt={std.firstName} loading="lazy" decoding="async" className="w-10 h-10 rounded-full object-cover ring-1 ring-slate-200 shrink-0" />
                  <div>
                    <p className="font-bold text-slate-900 text-sm">{std.firstName} {std.middleName} {std.lastName}</p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {std.admissionNumber} • {std.category} • Parent: {std.guardianName} ({std.guardianPhone})
                    </p>
                  </div>
                </div>

                {/* Status Toggle Buttons */}
                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    onClick={() => handleStatusChange(std.id, 'Present')}
                    className={`px-3 py-1.5 rounded-xl font-bold flex items-center space-x-1 transition-all ${
                      currentStatus === 'Present'
                        ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t("Present", "Yupo")}</span>
                  </button>

                  <button
                    onClick={() => handleStatusChange(std.id, 'Absent')}
                    className={`px-3 py-1.5 rounded-xl font-bold flex items-center space-x-1 transition-all ${
                      currentStatus === 'Absent'
                        ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t("Absent", "Hayupo")}</span>
                  </button>

                  <button
                    onClick={() => handleStatusChange(std.id, 'Excused')}
                    className={`px-2.5 py-1.5 rounded-xl font-semibold flex items-center space-x-1 transition-all ${
                      currentStatus === 'Excused'
                        ? 'bg-amber-500 text-white shadow-sm ring-2 ring-amber-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{t("Excused", "Ruhusa")}</span>
                  </button>

                  <button
                    onClick={() => handleStatusChange(std.id, 'Dispensary')}
                    className={`px-2.5 py-1.5 rounded-xl font-semibold flex items-center space-x-1 transition-all ${
                      currentStatus === 'Dispensary'
                        ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-300'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                    }`}
                  >
                    <HeartPulse className="w-3.5 h-3.5" />
                    <span>{t("Dispensary", "Zahanati")}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
