import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  LoaderCircle,
  Printer,
  Users,
  WalletCards,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getStudentClearanceStatus,
  listPublishedAssessmentPeriods,
  reviewStudentProgression,
  type StudentClearanceStatus,
  type StudentProgressionReview
} from '../../lib/studentProgression';
import type { Student } from '../../types';

const formatTzs = (amount: number) => `TZS ${amount.toLocaleString()}`;

export const StudentProgressionScreen: React.FC = () => {
  const {
    currentUser,
    school,
    students,
    staff,
    examRecords,
    libraryLoans,
    updateStudents,
    addAuditLog,
    addNotification
  } = useApp();
  const [activeTab, setActiveTab] = useState<'promotion' | 'clearance'>('promotion');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [clearanceStudentId, setClearanceStudentId] = useState<string | null>(null);

  const periods = useMemo(() => listPublishedAssessmentPeriods(examRecords), [examRecords]);
  useEffect(() => {
    if (!periods.some(period => period.key === selectedPeriodKey)) {
      setSelectedPeriodKey(periods[0]?.key || '');
    }
  }, [periods, selectedPeriodKey]);

  const selectedPeriod = periods.find(period => period.key === selectedPeriodKey);
  const reviews = useMemo(() => selectedPeriod
    ? reviewStudentProgression(students, examRecords, staff, school.classLevels || [], selectedPeriod)
    : [], [students, examRecords, staff, school.classLevels, selectedPeriod]);
  const eligibleReviews = reviews.filter(review =>
    review.outcome === 'Promote' || review.outcome === 'Graduate'
  );
  const graduatingStudents = useMemo(
    () => students.filter(student => student.status === 'Graduated'),
    [students]
  );
  const clearanceRows = useMemo(() => graduatingStudents.map(student => ({
    student,
    status: getStudentClearanceStatus(student, libraryLoans)
  })), [graduatingStudents, libraryLoans]);
  const selectedClearance = clearanceRows.find(row => row.student.id === clearanceStudentId);

  const confirmPromotions = async () => {
    if (!selectedPeriod || !eligibleReviews.length || saving) return;
    setSaving(true);
    const completedAt = new Date().toISOString();
    try {
      await updateStudents(eligibleReviews.map(review => {
        const action = review.outcome === 'Graduate' ? 'Graduated' as const : 'Promoted' as const;
        const historyEntry = {
          sourceYear: selectedPeriod.year,
          targetYear: selectedPeriod.year + 1,
          fromClass: review.student.classLevel,
          toClass: review.nextClass,
          action,
          examType: selectedPeriod.examType,
          term: selectedPeriod.term,
          averageScore: review.averageScore || 0,
          completedAt,
          completedBy: currentUser?.name || currentUser?.email || 'School administrator'
        };

        return {
          id: review.student.id,
          data: {
            classLevel: review.nextClass || review.student.classLevel,
            ...(action === 'Graduated' ? { status: 'Graduated' as const } : {}),
            progressionHistory: [...(review.student.progressionHistory || []), historyEntry]
          }
        };
      }));
      const promotedCount = eligibleReviews.filter(review => review.outcome === 'Promote').length;
      const graduatedCount = eligibleReviews.filter(review => review.outcome === 'Graduate').length;
      addAuditLog(
        'Student progression confirmed',
        `${promotedCount} students promoted and ${graduatedCount} students graduated using ${selectedPeriod.examType}, ${selectedPeriod.term} ${selectedPeriod.year}.`
      );
      addNotification({
        title: 'Student progression saved',
        message: `${promotedCount} promoted; ${graduatedCount} graduated into academic year ${selectedPeriod.year + 1}.`,
        type: 'success'
      });
    } catch (error) {
      addNotification({
        title: 'Progression could not be saved',
        message: error instanceof Error ? error.message : 'The student records were not updated. Please try again.',
        type: 'error'
      });
    } finally {
      setSaving(false);
    }
  };

  const renderReviewRow = (review: StudentProgressionReview) => {
    const eligible = review.outcome === 'Promote' || review.outcome === 'Graduate';
    const statusClass = eligible
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : review.outcome === 'Hold'
        ? 'bg-amber-50 text-amber-800 border-amber-200'
        : 'bg-slate-100 text-slate-600 border-slate-200';
    const label = review.outcome === 'Promote'
      ? `Promote to ${review.nextClass}`
      : review.outcome === 'Graduate'
        ? 'Graduate'
        : review.outcome;
    const notes = [
      ...review.missingSubjects.map(subject => `Missing ${subject}`),
      ...review.failedSubjects.map(subject => `${subject.subject}: ${subject.score}/100`),
      ...(review.reason ? [review.reason] : [])
    ];

    return (
      <tr key={review.student.id} className="border-t border-slate-100 align-top">
        <td className="px-4 py-3">
          <p className="font-semibold text-slate-900">{review.student.firstName} {review.student.lastName}</p>
          <p className="text-[11px] text-slate-500">{review.student.admissionNumber}</p>
        </td>
        <td className="px-4 py-3 text-slate-700">{review.student.classLevel}{review.student.stream ? ` • ${review.student.stream}` : ''}</td>
        <td className="px-4 py-3 text-right font-mono text-slate-700">
          {review.averageScore === undefined ? '—' : `${review.averageScore.toFixed(1)}%`}
        </td>
        <td className="px-4 py-3">
          <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass}`}>{label}</span>
          {notes.length > 0 && <p className="mt-1 max-w-sm text-[11px] text-slate-500">{notes.join(' • ')}</p>}
        </td>
      </tr>
    );
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">Academic administration</p>
          <h1 className="mt-1 text-2xl font-black text-slate-900">Promotions & graduation clearance</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Review published results before moving students into the next academic year. Every required subject must score at least 30/100.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
          <Users className="h-4 w-4" />
          Staff-only access
        </div>
      </header>

      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('promotion')}
          className={`border-b-2 px-3 py-2.5 text-sm font-bold ${activeTab === 'promotion' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500'}`}
        >
          Promotion review
        </button>
        <button
          onClick={() => setActiveTab('clearance')}
          className={`border-b-2 px-3 py-2.5 text-sm font-bold ${activeTab === 'clearance' ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-500'}`}
        >
          Graduation clearance ({graduatingStudents.length})
        </button>
      </div>

      {activeTab === 'promotion' ? (
        <section className="space-y-5">
          <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
            <label className="block text-xs font-bold text-slate-700">
              Published results to use
              <select
                value={selectedPeriodKey}
                onChange={event => setSelectedPeriodKey(event.target.value)}
                disabled={!periods.length}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm font-semibold text-slate-900"
              >
                {!periods.length && <option value="">No published results available</option>}
                {periods.map(period => (
                  <option key={period.key} value={period.key}>
                    {period.examType} • {period.term} • {period.year}
                  </option>
                ))}
              </select>
              <span className="mt-1 block font-normal text-slate-500">
                Select the school’s final complete assessment for the year. Draft marks are not used.
              </span>
            </label>
            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Target academic year</p>
              <p className="mt-0.5 font-black text-slate-900">{selectedPeriod ? selectedPeriod.year + 1 : '—'}</p>
            </div>
          </div>

          {selectedPeriod && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <SummaryCard label="Students reviewed" value={reviews.length} icon={<Users className="h-4 w-4" />} />
                <SummaryCard label="Ready to advance" value={eligibleReviews.length} icon={<CheckCircle2 className="h-4 w-4" />} />
                <SummaryCard label="Held for marks / results" value={reviews.length - eligibleReviews.length} icon={<AlertCircle className="h-4 w-4" />} />
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-bold text-slate-900">Promotion preview</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Missing marks and any subject below 30/100 keep the student in their current class.
                    </p>
                  </div>
                  <button
                    onClick={confirmPromotions}
                    disabled={!eligibleReviews.length || saving}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    {saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                    Confirm {eligibleReviews.length} eligible
                  </button>
                </div>
                {reviews.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-xs">
                      <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3">Current class</th>
                          <th className="px-4 py-3 text-right">Average</th>
                          <th className="px-4 py-3">Review result</th>
                        </tr>
                      </thead>
                      <tbody>{reviews.map(renderReviewRow)}</tbody>
                    </table>
                  </div>
                ) : (
                  <p className="p-8 text-center text-sm text-slate-500">No active students are available for review.</p>
                )}
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            Clearance is calculated from each graduate’s current fee balance and unreturned library loans. The status updates when school records change.
          </div>
          {clearanceRows.length ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Graduate</th>
                      <th className="px-4 py-3">Fees</th>
                      <th className="px-4 py-3">Library</th>
                      <th className="px-4 py-3">Overall</th>
                      <th className="px-4 py-3">Form</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clearanceRows.map(({ student, status }) => (
                      <tr key={student.id} className="border-t border-slate-100">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{student.firstName} {student.lastName}</p>
                          <p className="text-[11px] text-slate-500">{student.admissionNumber} • {student.classLevel}</p>
                        </td>
                        <td className="px-4 py-3">
                          {status.feeBalance === 0
                            ? <StatusBadge clear label="Cleared" />
                            : <StatusBadge label={`${formatTzs(status.feeBalance)} due`} />}
                        </td>
                        <td className="px-4 py-3">
                          {status.activeLoans.length === 0
                            ? <StatusBadge clear label="Returned" />
                            : <StatusBadge label={`${status.activeLoans.length} item(s) outstanding`} />}
                          {status.libraryFines > 0 && <p className="mt-1 text-[10px] text-red-700">{formatTzs(status.libraryFines)} fine</p>}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge clear={status.cleared} label={status.cleared ? 'Cleared' : 'Outstanding'} />
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => setClearanceStudentId(student.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-bold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" /> View / print
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <GraduationCap className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 font-bold text-slate-800">No graduated students yet</p>
              <p className="mt-1 text-sm text-slate-500">Graduated students will appear here with their live fee and library clearance status.</p>
            </div>
          )}
        </section>
      )}

      {selectedClearance && (
        <ClearanceModal
          student={selectedClearance.student}
          status={selectedClearance.status}
          schoolName={school.name}
          schoolLogo={school.logoUrl}
          onClose={() => setClearanceStudentId(null)}
        />
      )}
    </div>
  );
};

const SummaryCard: React.FC<{ label: string; value: number; icon: React.ReactNode }> = ({ label, value, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">{icon}</span>
    <div>
      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="text-xl font-black text-slate-900">{value}</p>
    </div>
  </div>
);

const StatusBadge: React.FC<{ label: string; clear?: boolean }> = ({ label, clear = false }) => (
  <span className={`inline-flex rounded-full border px-2 py-1 text-[10px] font-bold ${
    clear ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'
  }`}>
    {label}
  </span>
);

const ClearanceModal: React.FC<{
  student: Student;
  status: StudentClearanceStatus;
  schoolName: string;
  schoolLogo?: string;
  onClose: () => void;
}> = ({ student, status, schoolName, schoolLogo, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
    <div className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="font-bold text-slate-900">Graduation clearance status</h2>
        <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close clearance form">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="print-area mx-auto max-w-2xl space-y-5 p-6">
        <header className="flex items-center gap-4 border-b-2 border-slate-800 pb-4">
          {schoolLogo && <img src={schoolLogo} alt={`${schoolName} logo`} className="h-14 w-14 object-contain" />}
          <div className="flex-1 text-center">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{schoolName}</p>
            <h1 className="mt-1 text-xl font-black text-slate-900">Student Graduation Clearance</h1>
            <p className="mt-1 text-xs text-slate-600">System-generated status report</p>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 text-sm">
          <Identity label="Student name" value={`${student.firstName} ${student.middleName || ''} ${student.lastName}`.replace(/\s+/g, ' ').trim()} />
          <Identity label="Admission number" value={student.admissionNumber} />
          <Identity label="Graduating class" value={student.classLevel} />
          <Identity label="Student status" value={student.status} />
        </section>

        <section className="space-y-3">
          <h2 className="font-bold text-slate-900">Clearance checks</h2>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <WalletCards className="h-4 w-4 text-slate-500" />
              <span className="text-sm font-semibold">School fees</span>
            </div>
            <span className={`text-sm font-bold ${status.feeBalance ? 'text-amber-800' : 'text-emerald-800'}`}>
              {status.feeBalance ? `${formatTzs(status.feeBalance)} outstanding` : 'Cleared'}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-slate-500" />
                <span className="text-sm font-semibold">Library</span>
              </div>
              <span className={`text-sm font-bold ${status.activeLoans.length ? 'text-amber-800' : 'text-emerald-800'}`}>
                {status.activeLoans.length ? `${status.activeLoans.length} item(s) outstanding` : 'Cleared'}
              </span>
            </div>
            {status.activeLoans.length > 0 && (
              <ul className="mt-3 space-y-2 border-t border-slate-100 pt-3">
                {status.activeLoans.map(loan => (
                  <li key={loan.id} className="flex justify-between gap-3 text-xs text-slate-700">
                    <span>{loan.bookTitle} • due {loan.dueAt}</span>
                    <span className="shrink-0 font-semibold">{loan.fineTzs ? formatTzs(loan.fineTzs) : 'No fine'}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <div className={`rounded-xl border p-4 text-center ${
          status.cleared ? 'border-emerald-300 bg-emerald-50' : 'border-amber-300 bg-amber-50'
        }`}>
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600">Overall clearance</p>
          <p className={`mt-1 text-xl font-black ${status.cleared ? 'text-emerald-800' : 'text-amber-800'}`}>
            {status.cleared ? 'CLEARED' : 'OUTSTANDING'}
          </p>
        </div>
        <p className="text-[10px] text-slate-500">
          Generated {new Date().toLocaleString()}. This report reflects the school’s current fee and library records and is for internal school use.
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 p-4">
        <button onClick={onClose} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700">Close</button>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
          <Printer className="h-4 w-4" /> Print / save PDF
        </button>
      </div>
    </div>
  </div>
);

const Identity: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-lg bg-slate-50 p-3">
    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
    <p className="mt-1 font-semibold text-slate-900">{value || '—'}</p>
  </div>
);
