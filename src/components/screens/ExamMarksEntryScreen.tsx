import React, { useEffect, useMemo, useState } from 'react';
import { 
  FileSpreadsheet, 
  Save, 
  Send, 
  CheckCircle2, 
  Sparkles,
  Search,
  Users,
  BarChart3,
  Upload,
  Download
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getSchoolClassLevelOptions,
  getTeacherAssignmentScope,
  getTeacherSubjectOptions,
  getTeacherSubjectsForClass,
  isTeachingUser,
  matchesAssignedClass,
  matchesClassAssignment,
  matchesTeachingSubject,
  getSchoolClassOptions
} from '../../lib/teacherAssignments';
import { buildAssessmentChoices, getAcademicTerms } from '../../lib/schoolSettings';
import { getExamSubmissionId } from '../../lib/examReview';
import { getTanzaniaCombinationSubjects, isTanzaniaCombinationSubject } from '../../lib/tanzaniaEducation';
import { getTanzaniaSubjects } from '../../data/tanzaniaSubjects';
import type { ExamRecord, Student } from '../../types';

const ALL_SUBJECTS_OPTION = '__ALL_SUBJECTS__';

const getSubjectName = (subject: string): string => subject.split(' (')[0].trim();

const studentTakesSubject = (student: Student, subjectName: string): boolean => {
  if (student.subjectScope !== 'Combination' || !student.combination) return true;
  const combinationSubjects = getTanzaniaCombinationSubjects(student.combination);
  if (!combinationSubjects.length) {
    return !student.subjects.length || student.subjects.some(subject =>
      subject.subjectName.trim().toLowerCase() === subjectName.trim().toLowerCase()
    );
  }
  return isTanzaniaCombinationSubject(student.combination, subjectName);
};

interface MarkRow {
  studentId: string;
  studentName: string;
  admissionNo: string;
    continuousAssessment: number; // /30
    finalExamScore: number; // /70
  total: number; // /100
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  points: number;
  remarks: string;
  subjectScores: Record<string, number | null>;
  subjectContinuousAssessment: Record<string, number | null>;
  subjectFinalExamScores: Record<string, number | null>;
}

interface MarkSaveResult {
  complete: boolean;
  saved: number;
  total: number;
}

export const ExamMarksEntryScreen: React.FC = () => {
  const { students, staff, school, currentUser, examRecords, t, addNotification, saveExamRecord, saveExamRecords } = useApp();

  const academicTerms = getAcademicTerms(school.academicTerms);
  const assessmentChoices = useMemo(() => buildAssessmentChoices(academicTerms), [academicTerms]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedExamType, setSelectedExamType] = useState('');
  const [isSaved, setIsSaved] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const selectedAssessment = assessmentChoices.find(choice => choice.key === selectedExamType);
  const isTeachingAccount = isTeachingUser(currentUser, staff);

  useEffect(() => {
    if (!assessmentChoices.some(choice => choice.key === selectedExamType)) {
      setSelectedExamType(assessmentChoices[0]?.key || '');
    }
  }, [assessmentChoices, selectedExamType]);

  const teacherAssignment = isTeachingAccount
    ? staff.find(member => member.email?.trim().toLowerCase() === currentUser.email.trim().toLowerCase())
    : undefined;
  const assignmentScope = getTeacherAssignmentScope(
    currentUser,
    staff,
    getSchoolClassLevelOptions(school, students.map(student => student.classLevel))
  );
  const classTeachingSubjects = isTeachingAccount
    ? getTeacherSubjectsForClass(
        selectedClass,
        teacherAssignment?.teachingAssignments || [],
        assignmentScope.teachingSubjects
      )
    : assignmentScope.teachingSubjects;

  useEffect(() => {
    if (!isTeachingAccount) return;
    if (!assignmentScope.assignedClasses.includes(selectedClass)) {
      setSelectedClass(assignmentScope.assignedClasses[0] || '');
    }
  }, [assignmentScope.assignedClasses, isTeachingAccount, selectedClass]);
  const allClasses = useMemo(() => Array.from(new Set([
    ...getSchoolClassOptions(school),
    ...students.map(student => `${student.classLevel} ${student.stream}`.trim())
  ])), [school, students]);
  const assignedClasses = isTeachingAccount
    ? assignmentScope.assignedClasses
    : allClasses;
  const classStudents = useMemo(
    () => selectedClass
      ? students.filter(student => matchesAssignedClass(student, [selectedClass]))
      : students,
    [selectedClass, students]
  );
  const allSubjects = useMemo(() => {
    const subjectsByName = new Map<string, string>();
    const addSubject = (name: string, code = '') => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const normalizedName = cleanName.toLowerCase().replace(/\s+/g, ' ');
      if (!subjectsByName.has(normalizedName)) {
        subjectsByName.set(normalizedName, code.trim() ? `${cleanName} (${code.trim()})` : cleanName);
      }
    };

    classStudents.forEach(student => {
      (student.subjects || []).forEach(subject => addSubject(subject.subjectName, subject.subjectCode));
      getTanzaniaCombinationSubjects(student.combination || '').forEach(subject => addSubject(subject));
    });
    examRecords
      .filter(record => !selectedClass || matchesClassAssignment(record.classLevel, record.stream, [selectedClass]))
      .forEach(record => addSubject(record.subjectName, record.subjectCode));
    (school.availableSubjects?.length ? school.availableSubjects : getTanzaniaSubjects(school.level))
      .forEach(subject => addSubject(subject));
    return Array.from(subjectsByName.values());
  }, [classStudents, examRecords, school.availableSubjects, school.level, selectedClass]);
  const teacherSubjects = isTeachingAccount
    ? assignmentScope.teachingSubjects
    : allSubjects;
  const subjectOptions = isTeachingAccount
    ? getTeacherSubjectOptions(allSubjects, classTeachingSubjects)
    : [ALL_SUBJECTS_OPTION, ...allSubjects];
  const isAllSubjectEntry = !isTeachingAccount && selectedSubject === ALL_SUBJECTS_OPTION;
  const canEditSubject = Boolean(selectedAssessment && selectedSubject && selectedClass)
    && (!isAllSubjectEntry || allSubjects.length > 0) && (
    !isTeachingAccount
    || matchesTeachingSubject(selectedSubject, classTeachingSubjects)
  );
  const selectedClassMatch = selectedClass.match(/^((?:Form|Standard) \d+)\s*(.*)$/);
  const selectedAssessmentRecords = selectedAssessment
    ? examRecords.filter(record =>
        matchesClassAssignment(record.classLevel, record.stream, [selectedClass])
        && (isAllSubjectEntry || record.subjectName === getSubjectName(selectedSubject))
        && record.examType === selectedAssessment.examType
        && record.term === selectedAssessment.term
        && record.year === selectedAssessment.year
      )
    : [];
  const rejectedFeedback = selectedAssessmentRecords.find(record =>
    record.status === 'Rejected' && record.reviewNotes
  )?.reviewNotes;
  const hasPendingSubmission = selectedAssessmentRecords.some(record => record.status === 'Pending Approval');

  useEffect(() => {
    if (!subjectOptions.includes(selectedSubject)) {
      setSelectedSubject(subjectOptions[0] || '');
    }
  }, [selectedSubject, subjectOptions]);

  const calculateGrade = (total: number): { grade: 'A' | 'B' | 'C' | 'D' | 'F'; points: number } => {
    if (total >= 75) return { grade: 'A', points: 1 };
    if (total >= 65) return { grade: 'B', points: 2 };
    if (total >= 45) return { grade: 'C', points: 3 };
    if (total >= 30) return { grade: 'D', points: 4 };
    return { grade: 'F', points: 5 };
  };

  const defaultRemarks = (grade: string) => {
    if (grade === 'A') return 'Excellent mastery of concepts and practical analysis.';
    if (grade === 'B') return 'Very good performance, keep up the diligence.';
    if (grade === 'C') return 'Satisfactory; extra effort needed in kinematics proofs.';
    if (grade === 'D') return 'Borderline pass; mandatory weekend remedial recommended.';
    return 'Unsatisfactory; guardian conference required.';
  };

  const buildMarksData = (): MarkRow[] => {
    if (!selectedClass || !selectedSubject) return [];
    const subjectName = getSubjectName(selectedSubject).toLowerCase();
    const getSavedRecord = (student: Student, subject: string): ExamRecord | undefined => {
      if (!selectedAssessment) return undefined;
      const baseSubjectName = getSubjectName(subject).toLowerCase();
      return examRecords.find(record =>
        record.studentId === student.id
        && record.subjectName.trim().toLowerCase() === baseSubjectName
        && matchesClassAssignment(record.classLevel, record.stream, [selectedClass])
        && record.examType === selectedAssessment.examType
        && record.term === selectedAssessment.term
        && record.year === selectedAssessment.year
      );
    };
    return students
      .filter(student => !isTeachingAccount || matchesAssignedClass(student, assignmentScope.assignedClasses))
      .filter(student => matchesAssignedClass(student, [selectedClass]))
      .filter(student => isAllSubjectEntry || studentTakesSubject(student, subjectName))
      .map(student => {
        const subjectRecords = allSubjects.map(subject => {
          const eligibleForSubject = studentTakesSubject(student, getSubjectName(subject));
          return {
            subject,
            record: eligibleForSubject ? getSavedRecord(student, subject) : undefined
          };
        });
        const subjectScores = Object.fromEntries(subjectRecords.map(({ subject, record }) =>
          [subject, record?.totalScore ?? null]
        ));
        const subjectContinuousAssessment = Object.fromEntries(subjectRecords.map(({ subject, record }) =>
          [subject, record?.continuousAssessment ?? null]
        ));
        const subjectFinalExamScores = Object.fromEntries(subjectRecords.map(({ subject, record }) =>
          [subject, record?.finalExamScore ?? null]
        ));
        const savedRecord = isAllSubjectEntry ? undefined : getSavedRecord(student, selectedSubject);
        const savedScores = Object.values(subjectScores).filter((score): score is number => score !== null);
        const total = savedRecord?.totalScore
          ?? (isAllSubjectEntry && savedScores.length
            ? Math.round(savedScores.reduce((sum, score) => sum + score, 0) / savedScores.length)
            : 0);
        const continuousAssessment = savedRecord?.continuousAssessment ?? 0;
        const finalExamScore = savedRecord?.finalExamScore ?? 0;
        const { grade, points } = savedRecord || calculateGrade(total);

        return {
          studentId: student.id,
          studentName: `${student.firstName} ${student.lastName}`.trim(),
          admissionNo: student.admissionNumber,
          continuousAssessment,
          finalExamScore,
          total,
          grade,
          points,
          remarks: savedRecord?.teacherRemarks || defaultRemarks(grade),
          subjectScores,
          subjectContinuousAssessment,
          subjectFinalExamScores
        };
      });
  };

  const [marksData, setMarksData] = useState<MarkRow[]>(buildMarksData);

  useEffect(() => {
    setMarksData(buildMarksData());
    setIsSaved(false);
    setIsPublished(false);
    setIsSubmitted(false);
  }, [selectedSubject, selectedClass, selectedExamType, selectedAssessment, students, allSubjects]);

  const handleScoreChange = (studentId: string, field: 'continuousAssessment' | 'finalExamScore', valStr: string) => {
    if (!canEditSubject) return;
    setIsSaved(false);
    setIsPublished(false);
    setIsSubmitted(false);
    const maximum = field === 'continuousAssessment' ? 30 : 70;
    const num = Math.min(maximum, Math.max(0, parseInt(valStr) || 0));

    setMarksData(prev => {
      const updated = [...prev];
      const index = updated.findIndex(item => item.studentId === studentId);
      if (index < 0) return prev;
      const row = { ...updated[index] };
      row[field] = num;
      row.total = row.continuousAssessment + row.finalExamScore;
      row.subjectScores = { ...row.subjectScores, [selectedSubject]: row.total };
      row.subjectContinuousAssessment = {
        ...row.subjectContinuousAssessment,
        [selectedSubject]: row.continuousAssessment
      };
      row.subjectFinalExamScores = {
        ...row.subjectFinalExamScores,
        [selectedSubject]: row.finalExamScore
      };
      const { grade, points } = calculateGrade(row.total);
      row.grade = grade;
      row.points = points;
      row.remarks = defaultRemarks(grade);

      updated[index] = row;
      return updated;
    });
  };

  const handleAllSubjectScoreChange = (
    studentId: string,
    subject: string,
    field: 'continuousAssessment' | 'finalExamScore',
    value: string
  ) => {
    if (!canEditSubject) return;
    setIsSaved(false);
    setIsPublished(false);
    setIsSubmitted(false);
    const maximum = field === 'continuousAssessment' ? 30 : 70;
    const score = value.trim() === ''
      ? null
      : Math.min(maximum, Math.max(0, Number.parseInt(value, 10) || 0));
    setMarksData(previous => previous.map(row => {
      if (row.studentId !== studentId) return row;
      const scoreFields = field === 'continuousAssessment'
        ? { subjectContinuousAssessment: { ...row.subjectContinuousAssessment, [subject]: score } }
        : { subjectFinalExamScores: { ...row.subjectFinalExamScores, [subject]: score } };
      const continuousAssessment = field === 'continuousAssessment'
        ? score
        : row.subjectContinuousAssessment[subject] ?? null;
      const finalExamScore = field === 'finalExamScore'
        ? score
        : row.subjectFinalExamScores[subject] ?? null;
      const totalScore = continuousAssessment !== null && finalExamScore !== null
        ? continuousAssessment + finalExamScore
        : null;
      const subjectScores = { ...row.subjectScores, [subject]: totalScore };
      const enteredScores = Object.values(subjectScores).filter((entry): entry is number => entry !== null);
      const total = enteredScores.length
        ? Math.round(enteredScores.reduce((sum, entry) => sum + entry, 0) / enteredScores.length)
        : 0;
      const { grade, points } = calculateGrade(total);
      return { ...row, ...scoreFields, subjectScores, total, grade, points };
    }));
  };

  const handleRemarkChange = (studentId: string, text: string) => {
    if (!canEditSubject) return;
    setIsSaved(false);
    setIsSubmitted(false);
    setMarksData(prev => {
      const updated = [...prev];
      const index = updated.findIndex(item => item.studentId === studentId);
      if (index < 0) return prev;
      updated[index] = { ...updated[index], remarks: text };
      return updated;
    });
  };

  const handleAutoGenerateRemarks = () => {
    setMarksData(prev => prev.map(row => ({
      ...row,
      remarks: defaultRemarks(row.grade)
    })));
  };

  const persistMarks = async (status: 'Draft' | 'Pending Approval' | 'Published'): Promise<MarkSaveResult> => {
    if (!selectedAssessment || !canEditSubject || !marksData.length) {
      addNotification({
        title: 'Marks not saved',
        message: 'Select an assessment, class, and subject(s) with students before saving.',
        type: 'warning'
      });
      return { complete: false, saved: 0, total: marksData.length };
    }
    if (isTeachingAccount && !marksData.every(row =>
      students.find(student => student.id === row.studentId &&
        matchesAssignedClass(student, assignmentScope.assignedClasses))
    )) {
      addNotification({
        title: 'Marks not saved',
        message: 'The selected student list includes a student outside your assigned classes.',
        type: 'warning'
      });
      return { complete: false, saved: 0, total: marksData.length };
    }
    if (isAllSubjectEntry && marksData.some(row => {
      const student = students.find(item => item.id === row.studentId);
      if (!student) return false;
      return allSubjects.some(subject => {
        if (!studentTakesSubject(student, getSubjectName(subject))) return false;
        const continuousAssessment = row.subjectContinuousAssessment[subject] ?? null;
        const finalExamScore = row.subjectFinalExamScores[subject] ?? null;
        return (continuousAssessment !== null || finalExamScore !== null)
          && (continuousAssessment === null || finalExamScore === null);
      });
    })) {
      addNotification({
        title: 'Incomplete subject mark',
        message: 'Enter both the continuous assessment and final exam score for each subject you started, or clear the partial score.',
        type: 'warning'
      });
      return { complete: false, saved: 0, total: 0 };
    }
    const now = new Date().toISOString();
    const classMatch = selectedClass.match(/^((?:Form|Standard) \d+)\s*(.*)$/);
    const recordsToSave: ExamRecord[] = [];
    for (const row of marksData) {
      const student = students.find(item => item.id === row.studentId);
      if (!student) {
        addNotification({
          title: 'Marks not saved',
          message: `Student ${row.studentName} is no longer in the current school list.`,
          type: 'error'
        });
        return { complete: false, saved: 0, total: recordsToSave.length };
      }
      const rowSubjects = isAllSubjectEntry
        ? allSubjects.filter(subject =>
            (row.subjectScores[subject] ?? null) !== null
            && (row.subjectContinuousAssessment[subject] ?? null) !== null
            && (row.subjectFinalExamScores[subject] ?? null) !== null
            && studentTakesSubject(student, getSubjectName(subject))
          )
        : [selectedSubject];
      rowSubjects.forEach(subject => {
        const subjectName = getSubjectName(subject);
        const subjectCode = subject.match(/\((?:.*- )?([0-9]+)\)/)?.[1] || '';
        const total = isAllSubjectEntry ? row.subjectScores[subject] ?? 0 : row.total;
        const continuousAssessment = isAllSubjectEntry
          ? row.subjectContinuousAssessment[subject] ?? 0
          : row.continuousAssessment;
        const finalExamScore = isAllSubjectEntry
          ? row.subjectFinalExamScores[subject] ?? 0
          : row.finalExamScore;
        const { grade, points } = calculateGrade(total);
        recordsToSave.push({
          id: `${selectedAssessment.label}-${subject}-${row.studentId}`,
          studentId: row.studentId,
          studentName: row.studentName,
          admissionNumber: row.admissionNo,
          classLevel: student.classLevel,
          stream: student.stream,
          subjectCode,
          subjectName,
          examType: selectedAssessment.examType,
          term: selectedAssessment.term,
          year: selectedAssessment.year,
          continuousAssessment,
          finalExamScore,
          totalScore: total,
          grade,
          points,
          teacherRemarks: isAllSubjectEntry ? defaultRemarks(grade) : row.remarks,
          enteredBy: currentUser?.name || 'School Administrator',
          updatedAt: now,
          status,
          submittedById: currentUser?.id,
          submissionId: getExamSubmissionId({
            year: selectedAssessment.year,
            term: selectedAssessment.term,
            examType: selectedAssessment.examType,
            classLevel: classMatch?.[1] || selectedClass,
            stream: classMatch?.[2] || '',
            subjectCode,
            subjectName
          }, currentUser?.id || currentUser?.email || 'local-teacher')
        });
      });
    }
    if (!recordsToSave.length) {
      addNotification({
        title: 'Marks not saved',
        message: isAllSubjectEntry
          ? 'Enter a score for at least one subject before saving.'
          : 'There are no eligible student marks to save.',
        type: 'warning'
      });
      return { complete: false, saved: 0, total: 0 };
    }

    if (isAllSubjectEntry) return saveExamRecords(recordsToSave);

    let savedCount = 0;
    for (const examRecord of recordsToSave) {
      const saved = await saveExamRecord(examRecord);
      if (!saved) return { complete: false, saved: savedCount, total: recordsToSave.length };
      savedCount += 1;
    }
    return { complete: true, saved: savedCount, total: recordsToSave.length };
  };

  const handleSpreadsheetUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canEditSubject) return;

    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error('The spreadsheet has no worksheet.');
      const headers = (sheet.getRow(1).values as unknown[]).slice(1).map(value => String(value || ''));
      const rows = (sheet.getRows(2, Math.max(0, sheet.rowCount - 1)) || []).map(row => {
        const values = (row.values as unknown[]).slice(1);
        return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? '']));
      });
      const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
      const keys = Object.keys(rows[0] || {});
      const admissionKey = keys.find(key => ['admissionno', 'admissionnumber', 'admission'].includes(normalize(key)));
      const caKey = keys.find(key => ['ca', 'continuousassessment', 'casscore'].includes(normalize(key)));
      const examKey = keys.find(key => ['exam', 'finalexam', 'finalexamscore'].includes(normalize(key)));

      if (!admissionKey || (!caKey && !examKey)) {
        addNotification({ title: 'Upload failed', message: 'Include Admission No and CA (/30) and/or Final Exam (/70) columns.', type: 'error' });
        return;
      }

      const imported = new Map(rows.map(row => [String(row[admissionKey]).trim().toLowerCase(), row]));
      let updatedCount = 0;
      setMarksData(previous => previous.map(row => {
        const values = imported.get(row.admissionNo.trim().toLowerCase());
        if (!values) return row;
        const caValue = caKey ? Number(values[caKey]) : row.continuousAssessment;
        const examValue = examKey ? Number(values[examKey]) : row.finalExamScore;
        if (!Number.isFinite(caValue) || !Number.isFinite(examValue)) return row;
        const continuousAssessment = Math.min(30, Math.max(0, Math.round(caValue)));
        const finalExamScore = Math.min(70, Math.max(0, Math.round(examValue)));
        const total = continuousAssessment + finalExamScore;
        const { grade, points } = calculateGrade(total);
        updatedCount += 1;
        return { ...row, continuousAssessment, finalExamScore, total, grade, points, remarks: defaultRemarks(grade) };
      }));
      setIsSaved(false);
      setIsPublished(false);
      addNotification({ title: 'Marks imported', message: `${updatedCount} ${selectedSubject.split(' (')[0]} marks imported from ${file.name}.`, type: 'success' });
    } catch {
      addNotification({ title: 'Upload failed', message: 'The spreadsheet could not be read. Use .xlsx format.', type: 'error' });
    }
  };

  const downloadTemplate = async () => {
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Exam Marks');
      worksheet.columns = [
        { header: 'Admission No', key: 'admissionNo', width: 20 },
        { header: 'Student Name', key: 'studentName', width: 28 },
        { header: 'CA (/30)', key: 'continuousAssessment', width: 12 },
        { header: 'Final Exam (/70)', key: 'finalExamScore', width: 18 }
      ];
      marksData.forEach(row => worksheet.addRow({
        admissionNo: row.admissionNo,
        studentName: row.studentName,
        continuousAssessment: row.continuousAssessment,
        finalExamScore: row.finalExamScore
      }));
      worksheet.getRow(1).font = { bold: true };
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedClass}-${selectedSubject.split(' (')[0]}-marks-template.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      addNotification({ title: 'Download failed', message: 'The exam template could not be generated. Please try again.', type: 'error' });
    }
  };

  const downloadMarksSheet = async () => {
    if (!selectedAssessment || !marksData.length) {
      addNotification({ title: 'Nothing to download', message: 'Select an assigned class, subject, and assessment with students first.', type: 'warning' });
      return;
    }
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('Exam Marks');
      worksheet.columns = [
        { header: 'Admission No', key: 'admissionNo', width: 20 },
        { header: 'Student Name', key: 'studentName', width: 28 },
        { header: 'CA (/30)', key: 'continuousAssessment', width: 14 },
        { header: 'Final Exam (/70)', key: 'finalExamScore', width: 18 },
        { header: 'Total (/100)', key: 'total', width: 15 },
        { header: 'Grade', key: 'grade', width: 10 },
        { header: 'Points', key: 'points', width: 10 },
        { header: 'Teacher Remarks', key: 'remarks', width: 42 }
      ];
      worksheet.addRows(marksData.map(row => ({
        admissionNo: row.admissionNo,
        studentName: row.studentName,
        continuousAssessment: row.continuousAssessment,
        finalExamScore: row.finalExamScore,
        total: row.total,
        grade: row.grade,
        points: row.points,
        remarks: row.remarks
      })));
      worksheet.getRow(1).font = { bold: true };
      worksheet.views = [{ state: 'frozen', ySplit: 1 }];
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${selectedClass}-${selectedSubject.split(' (')[0]}-${selectedAssessment.year}-marks.xlsx`
        .replace(/[^a-zA-Z0-9._-]+/g, '-');
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      addNotification({
        title: 'Download failed',
        message: error instanceof Error ? error.message : 'The marks sheet could not be generated.',
        type: 'alert'
      });
    }
  };

  const handleSaveDraft = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const result = await persistMarks('Draft');
      if (!result.complete) {
        if (result.saved > 0) {
          addNotification({
            title: 'Marks partially saved',
            message: `${result.saved} of ${result.total} student records were saved. Retry to save the remaining records.`,
            type: 'warning'
          });
        }
        return;
      }
      setIsSaved(true);
      setIsSubmitted(false);
      setIsPublished(false);
      addNotification({
        title: 'Marks Draft Saved',
        message: `${isAllSubjectEntry ? 'All entered subject marks' : selectedSubject} saved successfully for ${selectedClass}`,
        type: 'success'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitForApproval = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const result = await persistMarks('Pending Approval');
      if (!result.complete) {
        if (result.saved > 0) {
          addNotification({
            title: 'Submission partially saved',
            message: `${result.saved} of ${result.total} student records were submitted. Retry to submit the remaining records.`,
            type: 'warning'
          });
        }
        return;
      }
      setIsSaved(true);
      setIsSubmitted(true);
      setIsPublished(false);
      addNotification({
        title: 'Marks sent for academic review',
        message: `${selectedSubject} marks for ${selectedClass} are saved and awaiting academic master approval.`,
        type: 'success'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const result = await persistMarks('Published');
      if (!result.complete) {
        if (result.saved > 0) {
          addNotification({
            title: 'Marks partially published',
            message: `${result.saved} of ${result.total} student records were published. Retry to publish the remaining records.`,
            type: 'warning'
          });
        }
        return;
      }
      setIsSaved(true);
      setIsPublished(true);
      addNotification({
        title: 'Exam Marks Published',
        message: `${isAllSubjectEntry ? 'All entered subject scores' : selectedSubject} are now reflected in student records.`,
        type: 'success'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const visibleRows = marksData.filter(row =>
    `${row.studentName} ${row.admissionNo}`.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const classTeacherClasses = teacherAssignment?.classTeacherClasses || [];
  const classTeacherRows = visibleRows.filter(row => {
    const student = students.find(item => item.id === row.studentId);
    return student && matchesAssignedClass(student, classTeacherClasses);
  });
  const classTeacherSelected = classTeacherRows.length > 0;
  const enteredSubjectScores = marksData.flatMap(row =>
    Object.values(row.subjectScores).filter((score): score is number => score !== null)
  );
  const averageScore = isAllSubjectEntry
    ? enteredSubjectScores.length
      ? Math.round(enteredSubjectScores.reduce((sum, score) => sum + score, 0) / enteredSubjectScores.length)
      : 0
    : marksData.length
      ? Math.round(marksData.reduce((sum, row) => sum + row.total, 0) / marksData.length)
      : 0;
  const passCount = isAllSubjectEntry
    ? enteredSubjectScores.filter(score => score >= 30).length
    : marksData.filter(row => row.total >= 30).length;
  const rankedStudents = [...marksData]
    .map(row => {
      const scores = Object.values(row.subjectScores)
        .filter((score): score is number => typeof score === 'number' && score > 0);
      const totalMarks = scores.reduce((sum, score) => sum + score, 0);
      return { row, average: scores.length ? Math.round(totalMarks / scores.length) : 0, subjectsCount: scores.length };
    })
    .sort((a, b) => b.average - a.average)
    .map((entry, index) => ({ ...entry, position: index + 1 }));
  const subjectLeaders = allSubjects.map(subject => {
    const leader = [...marksData]
      .filter(row => row.subjectScores[subject] !== null && row.subjectScores[subject]! > 0)
      .sort((a, b) => (b.subjectScores[subject] ?? 0) - (a.subjectScores[subject] ?? 0))[0];
    return { subject, leader, score: leader?.subjectScores[subject] ?? 0 };
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-emerald-700 font-bold text-xs uppercase tracking-wider mb-1">
            <FileSpreadsheet className="w-4 h-4" />
            <span>{school.name} • Academic Marks Register</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            {t("Exam Marks Entry", "Kuingiza Alama za Mtihani")}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {t("Enter one exam mark out of 100. Totals and grades update automatically.", "Ingiza alama moja ya mtihani kati ya 100. Jumla na daraja huhesabiwa moja kwa moja.")}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleSaveDraft}
            disabled={!canEditSubject || isSaving}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save className="w-4 h-4 text-slate-500" />
            <span>{isSaving ? t("Saving...", "Inahifadhi...") : isSaved ? t("Draft Saved", "Imehifadhiwa") : t("Save Draft", "Hifadhi")}</span>
          </button>
          {isTeachingAccount ? (
            <button
              id="btn-submit-marks-for-approval"
              onClick={handleSubmitForApproval}
              disabled={!canEditSubject || isSaving}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              <span>{isSaving ? t("Submitting...", "Inawasilisha...") : isSubmitted || hasPendingSubmission ? t("Submitted for Review", "Imewasilishwa kwa ukaguzi") : t("Submit for Approval", "Wasilisha kwa idhini")}</span>
            </button>
          ) : (
            <button
              id="btn-publish-marks"
              onClick={handlePublish}
              disabled={!canEditSubject || isSaving}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold shadow-sm transition-colors flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              <span>
                {isSaving
                  ? t("Publishing...", "Inachapisha...")
                  : isPublished
                    ? t("Published", "Yamechapishwa")
                    : isAllSubjectEntry
                      ? t("Publish All Entered Marks", "Chapisha Alama Zote Zilizoingizwa")
                      : t("Publish Marks", "Chapisha Alama")}
              </span>
            </button>
          )}
        </div>
      </div>

      {isTeachingAccount && (!teacherAssignment || !assignedClasses.length || !teacherSubjects.length) && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">{t('Teacher assignments are incomplete', 'Mgawanyo wa kazi za mwalimu haujakamilika')}</p>
          <p className="mt-1 text-xs">
            {t('Ask your school administrator to link your login email to your staff profile and assign your teaching subjects and classes.', 'Mwombe msimamizi wa shule aunganishe barua pepe yako ya kuingia na wasifu wako wa mfanyakazi na akupe masomo na madarasa.')}
          </p>
        </div>
      )}

      {isTeachingAccount && rejectedFeedback && (
        <div role="status" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-bold">{t('Academic master feedback', 'Maoni ya Mwalimu Mkuu wa Taaluma')}</p>
          <p className="mt-1 text-xs">{rejectedFeedback}</p>
        </div>
      )}

      {/* Selector Ribbon */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <label className="block font-semibold text-slate-600 mb-1">{t("Assessment / Exam Type", "Aina ya Mtihani")}</label>
          <select
            value={selectedExamType}
            onChange={(e) => setSelectedExamType(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
          >
            <option value="">Select assessment</option>
            {assessmentChoices.map(choice => (
              <option key={choice.key} value={choice.key}>{choice.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-600 mb-1">{t("Subject", "Somo")}</label>
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
          >
            <option value="">{subjectOptions.length ? 'Select subject' : 'No subjects configured'}</option>
            {subjectOptions.map(subject => (
              <option key={subject} value={subject}>
                {subject === ALL_SUBJECTS_OPTION ? t('All subjects', 'Masomo yote') : subject}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold text-slate-600 mb-1">{t("Class & Stream", "Darasa & Mkondo")}</label>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="w-full p-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
          >
            <option value="">{assignedClasses.length ? 'Select class' : 'No classes configured'}</option>
            {assignedClasses.map(className => <option key={className} value={className}>{className}</option>)}
          </select>
        </div>

        {!isAllSubjectEntry && (
          <div className="flex items-end">
            <button
              type="button"
              onClick={handleAutoGenerateRemarks}
              className="w-full p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg transition-colors flex items-center justify-center space-x-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>{t("Auto Generate Remarks", "Tunga Maoni")}</span>
            </button>
          </div>
        )}
      </div>

      {isTeachingAccount && selectedClass && selectedSubject && !marksData.length
        && assignedClasses.length > 0 && teacherSubjects.length > 0 && (
          <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-bold">{t('No students were found in this assigned class.', 'Hakuna wanafunzi waliopatikana kwenye darasa ulilopangiwa.')}</p>
            <p className="mt-1 text-xs">{t('Ask the administrator to verify student placement and your class assignment.', 'Mwombe msimamizi akague upangaji wa wanafunzi na mgao wa darasa lako.')}</p>
          </div>
        )}

      {isAllSubjectEntry && selectedClass && !allSubjects.length && (
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-bold">No subjects are configured for this class.</p>
          <p className="mt-1 text-xs">Add the class subjects in School Setup or student records before entering marks.</p>
        </div>
      )}

      {classTeacherSelected && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-emerald-50 border-b border-emerald-100">
            <p className="text-sm font-bold text-emerald-900">Results Overview</p>
            <p className="text-xs text-emerald-700 mt-0.5">All subjects are visible. Only your assigned subject, {teacherSubjects.join(', ')}, can be edited.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="p-3">Student</th>
                  {allSubjects.map(subject => <th key={subject} className="p-3 text-center whitespace-nowrap">{subject.split(' (')[0]}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classTeacherRows.map(row => (
                  <tr key={`overview-${row.studentId}`}>
                    <td className="p-3 font-semibold text-slate-900 whitespace-nowrap">{row.studentName}</td>
                    {allSubjects.map(subject => {
                      const isEditable = canEditSubject && subject === selectedSubject;
                      return (
                        <td key={`${row.studentId}-${subject}`} className="p-2 text-center">
                          {isEditable ? (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={row.subjectScores[subject] ?? 0}
                              onChange={event => {
                                const targetTotal = Math.min(100, Math.max(0, parseInt(event.target.value) || 0));
                                const caScore = marksData.find(item => item.studentId === row.studentId)?.continuousAssessment || 0;
                                handleScoreChange(row.studentId, 'finalExamScore', String(Math.max(0, targetTotal - caScore)));
                              }}
                              className="w-16 p-1.5 text-center font-mono font-bold bg-white border border-emerald-400 rounded-lg text-slate-900"
                            />
                          ) : (
                            <span className="font-mono text-slate-700">{row.subjectScores[subject] ?? 0}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-4 border-t border-slate-200 bg-slate-50">
            <div>
              <p className="text-xs font-bold text-slate-800 mb-2">Best in each subject</p>
              <div className="grid grid-cols-2 gap-2">
                {subjectLeaders.map(({ subject, leader, score }) => (
                  <div key={`leader-${subject}`} className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-[11px]">
                    <p className="text-slate-500 truncate">{subject.split(' (')[0]}</p>
                    <p className="font-bold text-slate-900 truncate">{leader?.studentName || 'No mark recorded'}</p>
                    <p className="font-mono text-emerald-700">{leader ? `${score}/100` : '-'}</p>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 mb-2">Overall student position</p>
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                {rankedStudents.slice(0, 5).map(entry => (
                  <div key={`rank-${entry.row.studentId}`} className="flex items-center justify-between px-3 py-2 border-b last:border-b-0 border-slate-100 text-[11px]">
                    <span className="font-black text-emerald-700 w-8">#{entry.position}</span>
                    <span className="font-semibold text-slate-900 flex-1 truncate">{entry.row.studentName}</span>
                    <span className="font-mono text-slate-600">{entry.average}% avg</span>
                  </div>
                ))}
                {rankedStudents.length === 0 && <p className="p-3 text-slate-500">No marks available for ranking.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {!isAllSubjectEntry && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-bold text-slate-900">Exam marks spreadsheet</p>
            <p className="text-slate-500">Upload a sheet with <strong>Admission No</strong> and <strong>Mark</strong> columns.</p>
            {!canEditSubject && <p className="text-amber-700 font-semibold mt-1">View only: this subject is assigned to another teacher.</p>}
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={downloadMarksSheet} className="px-3 py-2 border border-emerald-300 bg-emerald-50 rounded-lg text-emerald-800 font-semibold flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> {isTeachingAccount ? 'Download for review' : 'Download marks'}
            </button>
            <button type="button" onClick={downloadTemplate} className="px-3 py-2 border border-slate-300 rounded-lg text-slate-700 font-semibold flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" /> Template
            </button>
            <label className={`px-3 py-2 rounded-lg font-bold flex items-center gap-1.5 ${canEditSubject ? 'bg-emerald-700 text-white cursor-pointer' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}>
              <Upload className="w-3.5 h-3.5" /> Upload Excel
              <input type="file" accept=".xlsx" onChange={handleSpreadsheetUpload} disabled={!canEditSubject} className="hidden" />
            </label>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <Users className="w-5 h-5 text-emerald-600" />
          <div><p className="text-[11px] text-slate-500">Candidates</p><p className="text-lg font-black text-slate-900">{marksData.length}</p></div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <BarChart3 className="w-5 h-5 text-blue-600" />
          <div><p className="text-[11px] text-slate-500">Class average</p><p className="text-lg font-black text-slate-900">{averageScore}%</p></div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <div>
            <p className="text-[11px] text-slate-500">{isAllSubjectEntry ? 'Passing marks' : 'Passing students'}</p>
            <p className="text-lg font-black text-slate-900">
              {passCount}/{isAllSubjectEntry ? enteredSubjectScores.length : marksData.length}
            </p>
          </div>
        </div>
      </div>

      {isAllSubjectEntry ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <p className="font-bold text-slate-800">{selectedClass} • {selectedAssessment?.label}</p>
              <p className="text-slate-500">For each subject, enter CA /30 and final exam /70. Total and grade update automatically.</p>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={searchTerm}
                onChange={event => setSearchTerm(event.target.value)}
                placeholder="Search student"
                className="w-44 pl-8 pr-2 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <th className="p-3 sticky left-0 bg-slate-100 z-10">Student</th>
                  {allSubjects.map(subject => (
                    <th key={subject} className="p-3 text-center whitespace-nowrap">
                      {getSubjectName(subject)}
                      <span className="block text-slate-400 normal-case font-medium">CA /30 + Exam /70</span>
                    </th>
                  ))}
                  <th className="p-3 text-center whitespace-nowrap">Average</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRows.map(row => {
                  const student = students.find(item => item.id === row.studentId);
                  return (
                    <tr key={row.studentId} className="hover:bg-slate-50">
                      <td className="p-3 sticky left-0 bg-white z-10 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{row.studentName}</p>
                        <p className="font-mono text-[10px] text-slate-500">{row.admissionNo}</p>
                      </td>
                      {allSubjects.map(subject => {
                        const score = row.subjectScores[subject];
                        const continuousAssessment = row.subjectContinuousAssessment[subject];
                        const finalExamScore = row.subjectFinalExamScores[subject];
                        const eligible = Boolean(student && studentTakesSubject(student, getSubjectName(subject)));
                        if (!eligible) {
                          return <td key={`${row.studentId}-${subject}`} className="p-3 text-center text-slate-300">—</td>;
                        }
                        return (
                          <td key={`${row.studentId}-${subject}`} className="p-2 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={30}
                                value={continuousAssessment ?? ''}
                                disabled={!canEditSubject}
                                aria-label={`${row.studentName} ${getSubjectName(subject)} continuous assessment out of 30`}
                                onChange={event => handleAllSubjectScoreChange(row.studentId, subject, 'continuousAssessment', event.target.value)}
                                className="w-14 p-1.5 text-center font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                              />
                              <input
                                type="number"
                                min={0}
                                max={70}
                                value={finalExamScore ?? ''}
                                disabled={!canEditSubject}
                                aria-label={`${row.studentName} ${getSubjectName(subject)} final exam out of 70`}
                                onChange={event => handleAllSubjectScoreChange(row.studentId, subject, 'finalExamScore', event.target.value)}
                                className="w-14 p-1.5 text-center font-mono font-bold bg-white border border-slate-300 rounded-lg text-slate-900 disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </div>
                            <span className="block mt-1 text-[10px] font-bold text-slate-500">
                              {score === null ? 'CA + Exam' : `${score}/100 • ${calculateGrade(score).grade}`}
                            </span>
                          </td>
                        );
                      })}
                      <td className="p-3 text-center font-mono font-bold text-emerald-800">{row.total}%</td>
                    </tr>
                  );
                })}
                {!visibleRows.length && (
                  <tr>
                    <td colSpan={allSubjects.length + 2} className="p-6 text-center text-slate-500">
                      No students match this class and search.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="p-3 border-t border-slate-200 text-[11px] text-slate-500">
            Complete both marks for each subject before saving. Scores publish together; A-Level combination subjects are filtered automatically.
          </p>
        </div>
      ) : (
      /* Marks Spreadsheet Table */
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-2">
            <span className="font-bold text-slate-800">{selectedClass}</span>
            <span className="text-slate-400">•</span>
            <span className="font-semibold text-emerald-800">{selectedSubject}</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)} placeholder="Search candidate" className="w-44 pl-8 pr-2 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] focus:outline-none focus:border-emerald-500" />
            </div>
            <span className="font-mono text-slate-500">{visibleRows.length}/{marksData.length}</span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/70 text-slate-700 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
                <th className="p-3">#</th>
                <th className="p-3">{t("Student Name", "Jina la Mwanafunzi")}</th>
                <th className="p-3">{t("Admission No", "Namba ya Usajili")}</th>
                <th className="p-3 text-center">{t("CA (/30)", "CA (/30)")}</th>
                <th className="p-3 text-center">{t("Final Exam (/70)", "Mtihani wa Mwisho (/70)")}</th>
                <th className="p-3 text-center">{t("Total (/100)", "Jumla (/100)")}</th>
                <th className="p-3 text-center">{t("Grade", "Daraja")}</th>
                <th className="p-3 text-center">{t("Points", "Pointi")}</th>
                <th className="p-3">{t("Teacher Remarks", "Maoni ya Mwalimu")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(visibleRows || []).map((row, idx) => (
                <tr key={row.studentId} className="hover:bg-slate-50/70">
                  <td className="p-3 font-mono text-slate-400">{idx + 1}</td>
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{row.studentName}</td>
                  <td className="p-3 font-mono text-slate-500">{row.admissionNo}</td>

                  <td className="p-3 text-center">
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={row.continuousAssessment}
                      readOnly={!canEditSubject}
                      onChange={(e) => handleScoreChange(row.studentId, 'continuousAssessment', e.target.value)}
                      className={`w-20 p-1.5 text-center font-mono font-bold border rounded-lg text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none ${canEditSubject ? 'bg-slate-50 border-slate-300' : 'bg-slate-100 border-slate-200 cursor-not-allowed'}`}
                    />
                  </td>

                  <td className="p-3 text-center">
                    <input
                      type="number"
                      min={0}
                      max={70}
                      value={row.finalExamScore}
                      readOnly={!canEditSubject}
                      onChange={(e) => handleScoreChange(row.studentId, 'finalExamScore', e.target.value)}
                      className={`w-20 p-1.5 text-center font-mono font-bold border rounded-lg text-slate-900 focus:bg-white focus:ring-2 focus:ring-emerald-500 focus:outline-none ${canEditSubject ? 'bg-slate-50 border-slate-300' : 'bg-slate-100 border-slate-200 cursor-not-allowed'}`}
                    />
                  </td>

                  {/* Total */}
                  <td className="p-3 text-center font-mono font-black text-slate-900 text-sm">
                    {row.total}%
                  </td>

                  {/* Grade */}
                  <td className="p-3 text-center">
                    <span className={`inline-block w-6 py-0.5 rounded font-black text-xs text-center ${
                      row.grade === 'A' ? 'bg-emerald-100 text-emerald-800' :
                      row.grade === 'B' ? 'bg-blue-100 text-blue-800' :
                      row.grade === 'C' ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {row.grade}
                    </span>
                  </td>

                  {/* Points */}
                  <td className="p-3 text-center font-mono font-bold text-slate-700">
                    {row.points}
                  </td>

                  {/* Remarks */}
                  <td className="p-3">
                    <input
                      type="text"
                      value={row.remarks}
                      readOnly={!canEditSubject}
                      onChange={(e) => handleRemarkChange(row.studentId, e.target.value)}
                      className="w-full min-w-[200px] p-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 text-xs italic focus:bg-white focus:border-emerald-500 focus:outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}
    </div>
  );
};
