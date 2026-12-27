import React, { useMemo, useState } from 'react';
import { Download, CheckCircle2, XCircle, ClipboardCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { getExamSubmissionId } from '../../lib/examReview';
import type { ExamRecord } from '../../types';

interface ExamSubmission {
  id: string;
  records: ExamRecord[];
}

export const AcademicMarksReviewScreen: React.FC = () => {
  const { examRecords, currentUser, reviewExamSubmission, addNotification, t } = useApp();
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [activeSubmission, setActiveSubmission] = useState('');

  const submissions = useMemo(() => {
    const groups = new Map<string, ExamRecord[]>();
    examRecords.filter(record => record.status === 'Pending Approval').forEach(record => {
      const id = record.submissionId
        || getExamSubmissionId(record, record.submittedById || record.enteredBy);
      groups.set(id, [...(groups.get(id) || []), record]);
    });
    return [...groups.entries()]
      .map(([id, records]) => ({ id, records }))
      .sort((first, second) =>
        second.records[0].updatedAt.localeCompare(first.records[0].updatedAt)
      );
  }, [examRecords]);

  const downloadSubmission = async (submission: ExamSubmission) => {
    try {
      const { default: ExcelJS } = await import('exceljs');
      const first = submission.records[0];
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet(t('Submitted Marks', 'Alama Zilizowasilishwa'));
      sheet.addRows([
        [t('School', 'Shule'), currentUser?.schoolName || t('School', 'Shule')],
        [t('Class', 'Darasa'), `${first.classLevel} ${first.stream}`.trim()],
        [t('Subject', 'Somo'), first.subjectName],
        [t('Assessment', 'Tathmini'), `${first.examType} • ${first.term} ${first.year}`],
        [t('Teacher', 'Mwalimu'), first.enteredBy],
        [t('Submitted', 'Imewasilishwa'), first.updatedAt]
      ]);
      sheet.columns = [
        { key: 'admissionNumber', width: 20 },
        { key: 'studentName', width: 28 },
        { key: 'continuousAssessment', width: 14 },
        { key: 'finalExamScore', width: 18 },
        { key: 'totalScore', width: 15 },
        { key: 'grade', width: 10 },
        { key: 'teacherRemarks', width: 42 }
      ];
      sheet.addRow([
        t('Admission No', 'Namba ya Usajili'), t('Student Name', 'Jina la Mwanafunzi'),
        'CA (/30)', t('Final Exam (/70)', 'Mtihani wa Mwisho (/70)'),
        t('Total (/100)', 'Jumla (/100)'), t('Grade', 'Daraja'), t('Teacher Remarks', 'Maoni ya Mwalimu')
      ]).font = { bold: true };
      sheet.addRows(submission.records.map(record => ({
        admissionNumber: record.admissionNumber,
        studentName: record.studentName,
        continuousAssessment: record.continuousAssessment,
        finalExamScore: record.finalExamScore,
        totalScore: record.totalScore,
        grade: record.grade,
        teacherRemarks: record.teacherRemarks
      })));
      sheet.views = [{ state: 'frozen', ySplit: 7 }];
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${first.classLevel}-${first.subjectName}-${first.term}-${first.year}-submitted-marks.xlsx`
        .replace(/[^a-zA-Z0-9._-]+/g, '-');
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      addNotification({
        title: t('Download failed', 'Upakuaji umeshindikana'),
        message: error instanceof Error ? error.message : t('The submitted marks sheet could not be generated.', 'Karatasi ya alama zilizowasilishwa haikuweza kutengenezwa.'),
        type: 'alert'
      });
    }
  };

  const handleReview = async (submission: ExamSubmission, decision: 'approve' | 'reject') => {
    const notes = reviewNotes[submission.id]?.trim() || '';
    if (decision === 'reject' && !notes) {
      addNotification({
        title: t('Review reason required', 'Sababu ya ukaguzi inahitajika'),
        message: t('Enter feedback so the teacher knows what needs correcting.', 'Weka maoni ili mwalimu ajue nini kinahitaji kurekebishwa.'),
        type: 'warning'
      });
      return;
    }
    setActiveSubmission(submission.id);
    try {
      await reviewExamSubmission(submission.id, decision, notes);
    } finally {
      setActiveSubmission('');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <header>
        <div className="mb-1 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
          <ClipboardCheck className="h-4 w-4" />
          <span>{currentUser?.schoolName || t('School', 'Shule')} • {t('Academic review', 'Ukaguzi wa kitaaluma')}</span>
        </div>
        <h1 className="text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
          {t('Teacher Mark Submissions', 'Mawasilisho ya Alama za Walimu')}
        </h1>
        <p className="mt-1 text-xs text-slate-500">
          {t('Review each class and subject submission. Approval publishes marks to academic records; rejection returns them to the teacher with your feedback.', 'Kagua kila darasa na somo. Kuidhinisha kunachapisha alama; kukataa kunamrudishia mwalimu maoni yako.')}
        </p>
      </header>

      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm text-indigo-950">
        <strong>{submissions.length}</strong>{' '}
        {t('submission groups awaiting approval', 'makundi ya alama yanayosubiri idhini')}
      </div>

      {submissions.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          {t('There are no teacher mark submissions to review.', 'Hakuna mawasilisho ya alama za walimu yanayosubiri ukaguzi.')}
        </div>
      ) : submissions.map(submission => {
        const first = submission.records[0];
        return (
          <section key={submission.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold text-slate-900">
                  {first.classLevel} {first.stream} • {first.subjectName}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {first.examType} • {first.term} {first.year} • {submission.records.length} {t('students', 'wanafunzi')} • {first.enteredBy}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void downloadSubmission(submission)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-4 w-4" />
                {t('Download marks', 'Pakua alama')}
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-white text-[10px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="p-3">{t('Admission No.', 'Namba ya Usajili')}</th>
                    <th className="p-3">{t('Student', 'Mwanafunzi')}</th>
                    <th className="p-3 text-center">CA /30</th>
                    <th className="p-3 text-center">{t('Exam /70', 'Mtihani /70')}</th>
                    <th className="p-3 text-center">{t('Total /100', 'Jumla /100')}</th>
                    <th className="p-3">{t('Grade', 'Daraja')}</th>
                    <th className="p-3">{t('Teacher remarks', 'Maoni ya mwalimu')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {submission.records.map(record => (
                    <tr key={record.id}>
                      <td className="p-3 font-mono text-slate-600">{record.admissionNumber}</td>
                      <td className="p-3 font-semibold text-slate-900">{record.studentName}</td>
                      <td className="p-3 text-center">{record.continuousAssessment}</td>
                      <td className="p-3 text-center">{record.finalExamScore}</td>
                      <td className="p-3 text-center font-bold">{record.totalScore}</td>
                      <td className="p-3 text-center font-bold">{record.grade}</td>
                      <td className="p-3 text-slate-600">{record.teacherRemarks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-200 p-4 sm:flex-row sm:items-end">
              <label className="min-w-0 flex-1 text-xs font-semibold text-slate-700">
                {t('Review feedback (required if returning)', 'Maoni ya ukaguzi (yanahitajika ukirudisha)')}
                <textarea
                  value={reviewNotes[submission.id] || ''}
                  onChange={event => setReviewNotes(previous => ({ ...previous, [submission.id]: event.target.value }))}
                  maxLength={1000}
                  rows={2}
                  className="mt-1 block w-full rounded-lg border border-slate-300 p-2 font-normal"
                />
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={Boolean(activeSubmission)}
                  onClick={() => void handleReview(submission, 'reject')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" />
                  {activeSubmission === submission.id ? t('Saving…', 'Inahifadhi…') : t('Return to teacher', 'Rudisha kwa mwalimu')}
                </button>
                <button
                  type="button"
                  disabled={Boolean(activeSubmission)}
                  onClick={() => void handleReview(submission, 'approve')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {activeSubmission === submission.id ? t('Saving…', 'Inahifadhi…') : t('Approve & publish', 'Idhinisha na uchapishe')}
                </button>
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
};
