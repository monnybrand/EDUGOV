import React, { useRef } from 'react';
import { X, Printer, Award, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getStudentAcademicResults } from '../../lib/examReview';

export const ReportCardModal: React.FC = () => {
  const { activeReportCardStudent, setActiveReportCardStudent, school, examRecords, t } = useApp();
  const printRef = useRef<HTMLDivElement>(null);

  if (!activeReportCardStudent) return null;

  const student = activeReportCardStudent;
  const academicResults = getStudentAcademicResults(student, examRecords);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white text-slate-900 rounded-2xl max-w-3xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 border border-slate-200 my-6">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center space-x-2">
            <Award className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base tracking-wide">
              {t("Terminal Report Preview", "Hakiki Ripoti ya Muhula")}
            </h3>
          </div>
          <button 
            onClick={() => setActiveReportCardStudent(null)}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Report Card Document */}
        <div ref={printRef} className="print-area p-6 sm:p-10 space-y-6">
          {/* Header */}
          <div className="text-center border-b-2 border-slate-900 pb-4">
            {school.logoUrl && (
              <img src={school.logoUrl} alt={`${school.name || 'School'} logo`} className="w-16 h-16 object-contain mx-auto mb-2" />
            )}
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
              JAMHURI YA MUUNGANO WA TANZANIA • WIZARA YA ELIMU, SAYANSI NA TEKNOLOJIA
            </p>
            <h1 className="text-2xl font-black uppercase text-slate-900 mt-1 tracking-tight">{school.name}</h1>
            <p className="text-xs text-slate-600 font-medium">{school.postalAddress} • {school.region}</p>
            <p className="text-xs text-emerald-800 font-mono font-bold mt-0.5">
              EXAMINATION CENTRE: {school.examinationCentreNo || 'Not provided'} | REGISTRATION: {school.regNumber}
            </p>
            <div className="mt-3 inline-block px-4 py-1 bg-slate-900 text-white text-xs font-bold rounded uppercase tracking-wider">
              {t("STUDENT ACADEMIC & PROGRESS REPORT — LOCAL PREVIEW", "TAARIFA YA MAENDELEO YA MWANAFUNZI — HAKIKI YA NDANI")}
            </div>
          </div>

          {/* Student Dossier Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <span className="text-slate-500">{t("Student Name", "Jina la Mwanafunzi")}:</span>
              <p className="font-bold text-slate-900 text-sm">{student.firstName} {student.middleName} {student.lastName}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Admission / Registration", "Usajili")}:</span>
              <p className="font-mono font-bold text-emerald-800">{student.admissionNumber}</p>
              <p className="font-mono text-[10px] text-slate-500">National ID: {student.nationalIdNumber || 'Not provided'}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Class & Stream", "Darasa na Mkondo")}:</span>
              <p className="font-bold text-slate-900">{student.classLevel} ({student.stream})</p>
              <p className="text-[10px] text-slate-500">{student.category}</p>
            </div>
            <div>
              <span className="text-slate-500">{t("Class Rank & GPA", "Nafasi Darasani & GPA")}:</span>
              <p className="font-black text-emerald-700 text-sm">
                Rank #{student.rankInClass} <span className="text-xs text-slate-500 font-normal">of {student.totalStudentsInClass}</span>
              </p>
              <p className="text-[11px] font-bold text-slate-700">GPA: {academicResults.currentGpa.toFixed(2)} / 4.00</p>
              <p className="text-[10px] text-slate-500">
                Average: {academicResults.averageScore === null ? 'Pending' : `${academicResults.averageScore.toFixed(1)}%`}
              </p>
            </div>
          </div>

          {/* Subject Marks Table */}
          <div>
            <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider mb-2">
              {t("Subject Performance & School Grading (A: 75-100, B: 65-74, C: 45-64, D: 30-44, F: 0-29)", "Matokeo ya Masomo kwa Viwango vya Shule")}
            </h4>
            <div className="border border-slate-300 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300">
                    <th className="p-2.5">Code</th>
                    <th className="p-2.5">{t("Subject", "Somo")}</th>
                    <th className="p-2.5 text-center">{t("Score %", "Alama %")}</th>
                    <th className="p-2.5 text-center">{t("Grade", "Daraja")}</th>
                    <th className="p-2.5 text-center">{t("Points", "Pointi")}</th>
                    <th className="p-2.5">{t("Teacher Remarks", "Maoni ya Mwalimu")}</th>
                    <th className="p-2.5">{t("Teacher", "Mwalimu")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {academicResults.subjects.map((sub, idx) => (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                      <td className="p-2 font-mono font-semibold text-slate-600">{sub.subjectCode}</td>
                      <td className="p-2 font-bold text-slate-900">
                        {sub.subjectName} {sub.subjectNameSw && <span className="text-[10px] text-slate-500 font-normal italic">({sub.subjectNameSw})</span>}
                      </td>
                      <td className="p-2 text-center font-bold text-slate-900">{sub.score === null ? 'Pending' : `${sub.score}%`}</td>
                      <td className="p-2 text-center">
                        <span className={`inline-block w-6 py-0.5 rounded font-black text-xs text-center ${
                          sub.grade === 'A' ? 'bg-emerald-100 text-emerald-800' :
                          sub.grade === 'B' ? 'bg-blue-100 text-blue-800' :
                          sub.grade === 'C' ? 'bg-amber-100 text-amber-800' :
                          sub.grade === null ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-800'
                        }`}>
                          {sub.grade || '—'}
                        </span>
                      </td>
                      <td className="p-2 text-center font-mono font-bold text-slate-800">{sub.points ?? '—'}</td>
                      <td className="p-2 text-slate-700 italic text-[11px]">{sub.remarks}</td>
                      <td className="p-2 text-slate-500 text-[11px]">{sub.teacherName}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Division Summary & Non-Academic Record */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-xl">
              <span className="text-emerald-800 font-bold uppercase text-[10px] tracking-wider">
                {t("Projected Division", "Makadirio ya Daraja")}
              </span>
              <p className="text-xl font-black text-emerald-950 mt-1">{academicResults.projectedDivision}</p>
              <p className="text-xs text-emerald-800 font-bold mt-0.5">
                {academicResults.projectedDivision === 'Not Applicable'
                  ? 'Division is calculated for Form 4 and Form 6 examination classes.'
                  : student.classLevel === 'Form 6'
                    ? `ACSEE estimate: ${academicResults.projectedPoints} points (best 3 principal subjects)`
                    : `CSEE estimate: ${academicResults.projectedPoints} points (best 7 subjects)`}
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                {t("Attendance & Conduct", "Mahudhurio na Tabia")}
              </span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                Attendance: <span className="text-emerald-700">{student.attendanceRate}%</span> ({student.daysPresent} days)
              </p>
              <p className="text-xs text-slate-700 font-medium mt-0.5">
                Conduct Grade: <span className="font-bold text-slate-900">{student.conductGrade} (Exemplary)</span>
              </p>
            </div>

            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl">
              <span className="text-slate-500 font-bold uppercase text-[10px] tracking-wider">
                {t("Fee Clearance Status", "Hali ya Ada")}
              </span>
              <p className="text-sm font-bold text-emerald-700 mt-1">
                {student.feeStatus === 'Cleared' ? '100% Cleared (TZS 0 Due)' : `Balance: TZS ${(student.balanceDue ?? 0).toLocaleString()}`}
              </p>
              <p className="text-[10px] text-slate-500 font-mono mt-0.5">GePG Control: {student.gepgControlNumber}</p>
            </div>
          </div>

          {/* Remarks & Signatures */}
          <div className="border-t border-slate-300 pt-4 space-y-4 text-xs">
            <div>
              <p className="font-bold text-slate-800">{t("Headmaster's General Remarks", "Maoni ya Mkuu wa Shule")}:</p>
              <p className="text-slate-700 italic bg-slate-50 p-2.5 rounded-lg border border-slate-200 mt-1">
                "{student.headmasterRemarks}"
              </p>
            </div>

            <div className="grid grid-cols-2 gap-8 pt-4">
              <div className="text-center border-t border-slate-400 pt-2">
                <p className="font-bold text-slate-800">Madam Grace Lyimo</p>
                <p className="text-[10px] text-slate-500">Academic Master / Mkuu wa Taaluma</p>
              </div>
              <div className="text-center border-t border-slate-400 pt-2">
                <p className="font-bold text-slate-800">{school.headOfSchool}</p>
                <p className="text-[10px] text-slate-500">Head of School / Mkuu wa Shule (Signature Required)</p>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-100 px-6 py-4 border-t border-slate-200 flex items-center justify-end space-x-3">
          <button 
            onClick={() => setActiveReportCardStudent(null)}
            className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors"
          >
            {t("Close", "Funga")}
          </button>
          <button 
            onClick={handlePrint}
            className="flex items-center space-x-1.5 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>{t("Print Report Card", "Chapa Ripoti")}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
