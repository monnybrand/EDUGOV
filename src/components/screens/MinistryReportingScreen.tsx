import React, { useState } from 'react';
import { 
  Building2, 
  ShieldCheck, 
  FileCheck, 
  Download, 
  RefreshCw, 
  CheckCircle2, 
  AlertCircle, 
  ExternalLink,
  Sparkles,
  Award
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const MinistryReportingScreen: React.FC = () => {
  const { school, students, staff, transactions, t, addNotification } = useApp();

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime] = useState('Not connected');
  const teacherStudentRatio = students.length
    ? `1 : ${(students.length / Math.max(staff.length, 1)).toFixed(1)}`
    : 'No students';
  const registrationNumber = school.registrationNumber || school.regNumber || 'Not registered';
  const nectaCentreNumber = school.nectaCentreNo || 'Not provided';
  const complianceLabel = school.status === 'Active' && registrationNumber !== 'Not registered'
    ? 'School profile active'
    : 'Profile incomplete';

  const handleSync = () => {
    addNotification({
      title: 'National sync not configured',
      message: 'Connect an authorized MoEST/NECTA integration endpoint before submitting data.',
      type: 'warning'
    });
  };

  const reports = [
    {
      title: 'NECTA CSEE Form 4 Candidate Registration Roll',
      agency: 'National Examinations Council of Tanzania (NECTA)',
      code: 'NECTA-CSEE'
    },
    {
      title: 'Annual Basic Education Statistics (BEMIS/EMIS Census)',
      agency: 'Ministry of Education, Science & Technology (MoEST)',
      code: 'EMIS-CENSUS'
    },
    {
      title: 'School Fee Remittance Summary',
      agency: 'School finance office',
      code: 'SCHOOL-FEE-REMITTANCE'
    },
    {
      title: 'Teachers Service Commission (TSC) Staffing Audit',
      agency: 'Teachers Service Commission (TSC)',
      code: 'TSC-STAFF-AUDIT'
    }
  ];

  const reportRows = (title: string): string[][] => {
    if (title.startsWith('NECTA')) {
      return [['Admission Number', 'Full Name', 'Candidate Index', 'National ID', 'Class', 'Stream'], ...students
        .filter(student => student.classLevel === 'Form 4')
        .map(student => [student.admissionNumber, `${student.firstName} ${student.middleName} ${student.lastName}`.trim(), student.nectaCandidateIndex, student.nationalIdNumber || '', student.classLevel, student.stream])];
    }
    if (title.startsWith('Annual')) {
      return [['Admission Number', 'First Name', 'Middle Name', 'Last Name', 'Gender', 'Date of Birth', 'Class', 'Stream', 'Region', 'Category'], ...students
        .map(student => [student.admissionNumber, student.firstName, student.middleName, student.lastName, student.gender, student.dob, student.classLevel, student.stream, student.region, student.category])];
    }
    if (title.startsWith('School Fee')) {
      return [['Receipt Number', 'Student', 'Amount TZS', 'Channel', 'Date', 'Status'], ...transactions
        .map(transaction => [transaction.receiptNumber, transaction.studentName, String(transaction.amountTzs), transaction.paymentMethod, transaction.date, transaction.status])];
    }
    return [['TSC Number', 'Full Name', 'Role', 'Qualification', 'Subjects', 'Status'], ...staff
      .map(member => [member.tscNumber, member.fullName, member.role, member.qualification, member.teachingSubjects.join('; '), member.status])];
  };

  const downloadReport = (title: string, code: string) => {
    const rows = reportRows(title);
    const csv = rows.map(row => row.map(value => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${code.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addNotification({ title: 'Report exported', message: `${rows.length - 1} local records exported as CSV.`, type: 'success' });
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <Building2 className="w-4 h-4" />
            <span>{school.name || 'School'} • Statutory Reports & Compliance</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Education Reporting & Submission Preparation", "Ripoti za Elimu na Maandalizi ya Mawasilisho")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Prepare local statutory reports for review and export. National submission endpoints are not configured.", "Andaa na pakua ripoti za shule. Miunganisho ya kutuma taarifa serikalini haijawekwa.")}
          </p>
        </div>

        <button
          onClick={handleSync}
          disabled={isSyncing}
          className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? t("Syncing with MoEST...", "Inasawazisha...") : t("Sync National EMIS", "Sawazisha na Wizara")}</span>
        </button>
      </div>

      {/* Compliance Overview Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-850 to-emerald-950 text-white p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-base font-bold">School Profile Status: {complianceLabel}</h3>
              <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 text-[10px] font-black rounded-full uppercase">
                {school.status || 'Pending'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Registration No: <span className="font-mono font-bold text-emerald-300">{registrationNumber}</span> • NECTA Centre: <span className="font-mono font-bold text-emerald-300">{nectaCentreNumber}</span>
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              National database connection: <span className="font-mono text-amber-300">{lastSyncTime}</span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3 text-center text-xs">
          <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">Teacher:Student</span>
            <p className="text-base font-bold text-emerald-400 font-mono">{teacherStudentRatio}</p>
          </div>
          <div className="p-3 bg-slate-800/80 rounded-xl border border-slate-700">
            <span className="text-[10px] text-slate-400 uppercase font-semibold">NECTA Centre</span>
            <p className="text-base font-bold text-emerald-400 font-mono">{nectaCentreNumber === 'Not provided' ? 'Pending' : 'Recorded'}</p>
          </div>
        </div>
      </div>

      {/* Statutory Filings Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200">
          <h3 className="font-bold text-slate-900 text-sm">
            {t("Government Regulatory Filings & Submissions", "Nyaraka na Ripoti za Serikali")}
          </h3>
        </div>

        <div className="divide-y divide-slate-100 text-xs">
          {(reports || []).map((rep, idx) => {
            const count = reportRows(rep.title).length - 1;
            return (
            <div key={idx} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition-colors">
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <FileCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="font-bold text-slate-900 text-sm">{rep.title}</span>
                  <span className="px-2 py-0.5 bg-slate-100 text-slate-700 font-bold rounded text-[10px]">
                    Local data
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Authority: <strong className="text-slate-700">{rep.agency}</strong> • Filing Code: <span className="font-mono">{rep.code}</span>
                </p>
                <p className="text-[11px] text-slate-400">
                  {count} local records • Not submitted
                </p>
              </div>

              <div className="flex items-center space-x-2 shrink-0">
                <button
                  onClick={() => downloadReport(rep.title, rep.code)}
                  className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl font-semibold shadow-xs flex items-center space-x-1.5 transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-slate-500" />
                  <span>Download CSV</span>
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
