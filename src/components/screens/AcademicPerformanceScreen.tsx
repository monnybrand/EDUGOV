import React, { useEffect, useMemo, useState } from 'react';
import { 
  Award, 
  TrendingUp, 
  BookOpen, 
  Users, 
  Download, 
  FileSpreadsheet, 
  ArrowUpRight, 
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  Filter
} from 'lucide-react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip, 
  Legend, 
  PieChart, 
  Pie, 
  Cell 
} from 'recharts';
import { useApp } from '../../context/AppContext';
import { ROLE_PERMISSIONS } from '../../lib/roles';
import { buildAssessmentChoices, getAcademicTerms } from '../../lib/schoolSettings';
import { getSchoolClassLevelOptions, getTeacherAssignmentScope, getTeacherClassLevels, isTeachingUser, matchesTeacherScope } from '../../lib/teacherAssignments';
import { calculateTanzaniaDivision } from '../../lib/examReview';

export const AcademicPerformanceScreen: React.FC = () => {
  const {
    students,
    school,
    examRecords,
    staff,
    navigateTo,
    setSelectedStudentId,
    currentUser,
    isScreenAllowed,
    t
  } = useApp();
  const academicTerms = getAcademicTerms(school.academicTerms);
  const assessmentChoices = useMemo(() => buildAssessmentChoices(academicTerms), [academicTerms]);
  const [selectedForm, setSelectedForm] = useState<string>('');
  const [selectedExam, setSelectedExam] = useState<string>('');
  const selectedAssessment = assessmentChoices.find(choice => choice.key === selectedExam);
  const assignmentScope = getTeacherAssignmentScope(
    currentUser,
    staff,
    getSchoolClassLevelOptions(school, students.map(student => student.classLevel))
  );
  const isTeachingAccount = isTeachingUser(currentUser, staff);
  const visibleStudents = useMemo(
    () => isTeachingAccount
      ? students.filter(student => matchesTeacherScope(student, assignmentScope))
      : students,
    [assignmentScope.assignedClasses, assignmentScope.classTeacherClasses, isTeachingAccount, students]
  );
  const classOptions = useMemo(
    () => Array.from(new Set([
      ...visibleStudents.map(student => student.classLevel),
      ...(isTeachingAccount
        ? [
            ...getTeacherClassLevels(assignmentScope.assignedClasses, school.classLevels),
            ...getTeacherClassLevels(assignmentScope.classTeacherClasses, school.classLevels)
          ]
        : [])
    ])),
    [assignmentScope.assignedClasses, assignmentScope.classTeacherClasses, isTeachingAccount, school.classLevels, visibleStudents]
  );

  useEffect(() => {
    if (!assessmentChoices.some(choice => choice.key === selectedExam)) {
      setSelectedExam(assessmentChoices[0]?.key || '');
    }
  }, [assessmentChoices, selectedExam]);
  useEffect(() => {
    if (isTeachingAccount && !classOptions.includes(selectedForm)) {
      setSelectedForm(classOptions[0] || '');
    }
  }, [classOptions, isTeachingAccount, selectedForm]);

  const canEnterExamMarksByRole = currentUser
    ? ROLE_PERMISSIONS[currentUser.role].includes('exam_marks_entry') || isTeachingAccount
    : false;
  const canEnterExamMarks = canEnterExamMarksByRole
    && isScreenAllowed('exam_marks_entry', currentUser?.role);
  const canSeeExamPlanNotice = currentUser?.role === 'owner' || currentUser?.role === 'admin';
  const cohort = selectedForm ? visibleStudents.filter(student => student.classLevel === selectedForm) : [];
  const selectedYear = selectedAssessment?.year || new Date().getFullYear();
  const selectedExamKind = selectedAssessment?.examType || assessmentChoices[0]?.examType;
  const assessmentRecords = examRecords.filter(record =>
    record.year === selectedYear
    && record.examType === selectedExamKind
    && (!selectedAssessment || record.term === selectedAssessment.term)
    && record.status === 'Published'
  );
  const getSubjectScores = (studentId: string, subjectName: string) => {
    const savedScores = assessmentRecords.filter(record => record.studentId === studentId && record.subjectName === subjectName);
    if (savedScores.length) return savedScores.map(record => record.totalScore);
    const student = cohort.find(item => item.id === studentId);
    return student?.subjects.filter(subject => subject.subjectName === subjectName).map(subject => subject.score) || [];
  };
  const getProjectedDivision = (studentId: string, fallback: string) => {
    const records = assessmentRecords.filter(record => record.studentId === studentId);
    if (!records.length) return fallback;
    const classLevel = cohort.find(student => student.id === studentId)?.classLevel || selectedForm;
    return calculateTanzaniaDivision(classLevel, records.map(record => ({
      subjectName: record.subjectName,
      score: record.totalScore,
      points: record.points
    }))).division;
  };

  const subjectColors = ['#059669', '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#d97706', '#ec4899', '#f59e0b', '#f97316'];
  const subjects = Array.from(new Set([
    ...cohort.flatMap(student => student.subjects.map(subject => subject.subjectName)),
    ...assessmentRecords.map(record => record.subjectName)
  ]));
  const subjectAverages = subjects.map((subject, index) => {
    const scores = cohort.flatMap(student => getSubjectScores(student.id, subject));
    return {
      subject,
      avg: scores.length ? Number((scores.reduce((sum, score) => sum + score, 0) / scores.length).toFixed(1)) : 0,
      passRate: scores.length ? Math.round(scores.filter(score => score >= 30).length / scores.length * 100) : 0,
      color: subjectColors[index % subjectColors.length]
    };
  });

  const divisionColors: Record<string, string> = {
    'Division I': '#059669',
    'Division II': '#0284c7',
    'Division III': '#d97706',
    'Division IV': '#dc2626',
    'Division 0': '#64748b'
  };
  const divisionPieData = Object.entries(divisionColors).map(([division, color]) => {
    const count = cohort.filter(student => getProjectedDivision(student.id, student.projectedDivision) === division).length;
    return {
      name: division,
      value: cohort.length ? Number((count / cohort.length * 100).toFixed(1)) : 0,
      count,
      color
    };
  });

  const topStudents = [...cohort].sort((a, b) => (b?.currentGpa ?? 0) - (a?.currentGpa ?? 0));
  const assessmentCount = assessmentRecords.filter(record => cohort.some(student => student.id === record.studentId)).length;
  const cohortAverage = cohort.length ? (cohort.reduce((sum, student) => sum + student.currentGpa, 0) / cohort.length).toFixed(2) : '0.00';
  const divisionOneTwoRate = cohort.length
    ? (cohort.filter(student => ['Division I', 'Division II'].includes(student.projectedDivision)).length / cohort.length * 100).toFixed(1)
    : '0.0';

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Award className="w-4 h-4" />
            <span>{school.name || 'School'} • Academic Council</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Academic Performance Dashboard", "Uchambuzi wa Matokeo ya Taaluma")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Continuous assessment benchmarks, subject pass-rates, and National Examination Council standards.", "Viwango vya ufaulu wa mitihani ya kitaifa.")}
          </p>
        </div>

        {canEnterExamMarksByRole && (
          <div className="flex flex-col items-start sm:items-end gap-1">
            <button
              type="button"
              onClick={() => navigateTo('exam_marks_entry')}
              disabled={!canEnterExamMarks}
              aria-describedby={!canEnterExamMarks && canSeeExamPlanNotice ? 'exam-marks-plan-notice' : undefined}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 ${
                canEnterExamMarks
                  ? 'bg-emerald-700 hover:bg-emerald-600 text-white'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed shadow-none'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{t("Input Exam Marks", "Weka Alama")}</span>
            </button>
            {!canEnterExamMarks && canSeeExamPlanNotice && (
              <p id="exam-marks-plan-notice" className="text-[11px] text-slate-500">
                {t(
                  "Exam entry is available on Growth and Enterprise plans.",
                  "Kuingiza alama kunapatikana kwenye vifurushi vya Growth na Enterprise."
                )}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Filter Ribbon */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="font-semibold text-slate-600 mr-2">{t("Class Level:", "Darasa:")}</label>
            <select
              value={selectedForm}
              onChange={(e) => setSelectedForm(e.target.value)}
              className="p-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none"
            >
              <option value="">{classOptions.length ? 'Select a class' : 'No assigned students'}</option>
              {classOptions.map(level => <option key={level} value={level}>{level}</option>)}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-600 mr-2">{t("Exam Assessment:", "Mtihani:")}</label>
            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              className="p-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-semibold focus:outline-none"
            >
              <option value="">Select assessment</option>
              {assessmentChoices.map(choice => (
                <option key={choice.key} value={choice.key}>{choice.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="px-3 py-1 bg-emerald-50 text-emerald-800 rounded-lg font-bold font-mono text-xs border border-emerald-200">
          Pass Target: 100%
        </div>
      </div>

      {isTeachingAccount && (!assignmentScope.assignedClasses.length || (selectedForm && !cohort.length)) && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">
            {!assignmentScope.assignedClasses.length
              ? t('No classes are assigned to your teacher profile.', 'Hakuna darasa lililopangwa kwenye wasifu wako wa ualimu.')
              : t('No students are currently enrolled in this assigned class.', 'Hakuna wanafunzi walioandikishwa kwenye darasa hili ulilopewa kwa sasa.')}
          </p>
          <p className="mt-1 text-xs">
            {t('Ask the school administrator to verify your assignments and the students’ class and stream records.', 'Mwombe msimamizi wa shule akague mgao wako na taarifa za darasa na mkondo wa wanafunzi.')}
          </p>
        </div>
      )}

      {/* Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Subject Averages Bar Chart (7 Cols) */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
                {t("Subject Average Scores (% Scale)", "Wastani wa Masomo (% Scale)")}
              </h3>
              <p className="text-xs text-slate-500">{selectedForm} • {selectedAssessment?.label || 'No assessment'} • {assessmentCount ? `${assessmentCount} saved marks` : `${cohort.length} profile records`}</p>
            </div>
            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md">
              {subjectAverages.length ? `Top: ${[...subjectAverages].sort((a, b) => b.avg - a.avg)[0].subject}` : 'No subject results'}
            </span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={subjectAverages} margin={{ top: 10, right: 10, left: -20, bottom: 20 }}>
                <XAxis dataKey="subject" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" />
                <YAxis domain={[50, 100]} tick={{ fontSize: 11 }} />
                <Tooltip 
                  formatter={(val: any) => [`${val}% Average`, 'Subject Score']}
                  contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                />
                <Bar dataKey="avg" radius={[6, 6, 0, 0]}>
                  {subjectAverages.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-center text-xs">
            <div className="p-2 bg-slate-50 rounded-lg">
              <span className="text-[10px] text-slate-500 font-medium">Cohort GPA</span>
              <p className="text-sm font-black text-slate-900">{cohortAverage} / 5.00</p>
            </div>
            <div className="p-2 bg-emerald-50 rounded-lg">
              <span className="text-[10px] text-emerald-700 font-medium">High Achievement Rate</span>
              <p className="text-sm font-black text-emerald-900">{divisionOneTwoRate}% Div I-II</p>
            </div>
            <div className="p-2 bg-blue-50 rounded-lg">
              <span className="text-[10px] text-blue-700 font-medium">Science Practical Mean</span>
              <p className="text-sm font-black text-blue-900">{subjectAverages.length ? `${subjectAverages.reduce((sum, subject) => sum + subject.avg, 0) / subjectAverages.length | 0}%` : '0%'}</p>
            </div>
          </div>
        </div>

        {/* Division Distribution Pie (5 Cols) */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide mb-1">
              {t("Projected Division Ratios", "Uwiano wa Madaraja")}
            </h3>
            <p className="text-xs text-slate-500 mb-2">
              {t("Division distribution for the selected cohort", "Mchanganuo wa madaraja kwa kundi lililochaguliwa")}
            </p>

            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={divisionPieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="count"
                  >
                    {divisionPieData.map((entry, index) => (
                      <Cell key={`pie-cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(val: any, name: any) => [`${val} Students`, name]}
                    contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '8px', fontSize: '12px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            {divisionPieData.map((div, i) => (
              <div key={i} className="flex items-center justify-between p-1.5 rounded-md hover:bg-slate-50">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: div.color }}></span>
                  <span className="font-semibold text-slate-700">{div.name}</span>
                </div>
                <span className="font-bold text-slate-900 font-mono">{div.count} ({div.value}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top 5 Best Performers Leaderboard Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-sm">
              {t(`${selectedForm} Top Academic Merit List`, "Orodha ya Wanafunzi Bora")}
            </h3>
          </div>
          <span className="text-xs text-slate-500 font-mono">Academic Master Certified</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-white text-slate-600 font-bold border-b border-slate-200 text-[11px] uppercase tracking-wider">
                <th className="p-3">Rank</th>
                <th className="p-3">Student Name</th>
                <th className="p-3">Admission Number</th>
                <th className="p-3">Stream</th>
                <th className="p-3 text-center">GPA</th>
                <th className="p-3 text-center">Projected Points</th>
                <th className="p-3 text-center">Division</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {topStudents.map((std, idx) => (
                <tr 
                  key={std.id}
                  onClick={() => {
                    setSelectedStudentId(std.id);
                    navigateTo('student_profile', std.id);
                  }}
                  className="hover:bg-emerald-50/50 cursor-pointer transition-colors"
                >
                  <td className="p-3">
                    <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-black text-xs ${
                      idx === 0 ? 'bg-amber-100 text-amber-900 border border-amber-300' :
                      idx === 1 ? 'bg-slate-200 text-slate-800' :
                      idx === 2 ? 'bg-orange-100 text-orange-900' : 'bg-slate-100 text-slate-700'
                    }`}>
                      #{idx + 1}
                    </span>
                  </td>
                  <td className="p-3 font-bold text-slate-900 flex items-center space-x-2.5">
                    <img src={std.avatar} alt={std.firstName} loading="lazy" decoding="async" className="w-8 h-8 rounded-full object-cover" />
                    <span>{std.firstName} {std.middleName} {std.lastName}</span>
                  </td>
                  <td className="p-3 font-mono font-bold text-emerald-800">{std.admissionNumber}</td>
                  <td className="p-3 text-slate-600 font-medium">{std.stream}</td>
                  <td className="p-3 text-center font-bold text-slate-900 font-mono">{(std.currentGpa ?? 0).toFixed(2)}</td>
                  <td className="p-3 text-center font-mono font-bold text-emerald-700">{std.projectedPoints ?? 0} Pts</td>
                  <td className="p-3 text-center">
                    <span className="px-2.5 py-0.5 rounded-full font-bold text-[10px] bg-emerald-100 text-emerald-800">
                      {std.projectedDivision}
                    </span>
                  </td>
                  <td className="p-3 text-right text-emerald-700 font-bold hover:underline">
                    View &rarr;
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
