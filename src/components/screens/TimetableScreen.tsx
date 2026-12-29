import React, { useMemo, useState } from 'react';
import { Calendar, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SchoolWeekday, TimetableEntry } from '../../types';
import {
  findTimetableConflict,
  normalizeSpreadsheetHeader,
  normalizeSpreadsheetTime,
  SCHOOL_WEEKDAYS,
  validateTimetableEntry
} from '../../lib/schoolPlanning';
import { getSchoolClassLevelOptions } from '../../lib/teacherAssignments';

const emptyForm = {
  day: 'Monday' as SchoolWeekday,
  startTime: '08:00',
  endTime: '08:40',
  classLevel: '',
  subject: '',
  teacherName: '',
  room: ''
};

export const TimetableScreen: React.FC = () => {
  const {
    addNotification,
    currentUser,
    deleteTimetableEntry,
    saveTimetableEntries,
    school,
    selectedStudent,
    students,
    t,
    timetableEntries
  } = useApp();
  const canManage = ['owner', 'admin', 'academic_master'].includes(currentUser?.role || '');
  const isStudentView = currentUser?.role === 'student' || currentUser?.role === 'parent';
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const classOptions = useMemo(() => getSchoolClassLevelOptions(
    school,
    students.map(student => student.classLevel).filter((classLevel): classLevel is string => typeof classLevel === 'string')
  ), [school, students]);
  const visibleEntries = useMemo(() => timetableEntries
    .filter(entry => entry
      && typeof entry.id === 'string'
      && typeof entry.day === 'string'
      && typeof entry.startTime === 'string'
      && typeof entry.endTime === 'string'
      && typeof entry.classLevel === 'string'
      && typeof entry.subject === 'string'
      && typeof entry.teacherName === 'string'
      && (typeof entry.room === 'string' || entry.room == null))
    .filter(entry => !isStudentView
      || (typeof selectedStudent?.classLevel === 'string'
        && entry.classLevel.trim().toLocaleLowerCase() === selectedStudent.classLevel.trim().toLocaleLowerCase()))
    .sort((left, right) => SCHOOL_WEEKDAYS.indexOf(left.day) - SCHOOL_WEEKDAYS.indexOf(right.day)
      || left.startTime.localeCompare(right.startTime)
      || left.classLevel.localeCompare(right.classLevel)), [isStudentView, selectedStudent?.classLevel, timetableEntries]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId('');
  };

  const submitEntry = async (event: React.FormEvent) => {
    event.preventDefault();
    const entry: TimetableEntry = {
      ...form,
      classLevel: form.classLevel.trim(),
      subject: form.subject.trim(),
      teacherName: form.teacherName.trim(),
      room: form.room.trim(),
      id: editingId || `timetable_${globalThis.crypto.randomUUID()}`
    };
    const validationError = validateTimetableEntry(entry);
    const conflict = validationError ? null : findTimetableConflict(entry, timetableEntries);
    if (validationError || conflict) {
      addNotification({ title: 'Timetable entry not saved', message: validationError || conflict || 'Check the entry details.', type: 'warning' });
      return;
    }

    setIsSaving(true);
    try {
      await saveTimetableEntries([entry]);
      addNotification({ title: 'Timetable saved', message: `${entry.classLevel} - ${entry.subject} was saved.`, type: 'success' });
      resetForm();
    } catch (error) {
      addNotification({
        title: 'Timetable entry not saved',
        message: error instanceof Error ? error.message : 'The timetable entry could not be saved.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const editEntry = (entry: TimetableEntry) => {
    setForm({
      day: entry.day,
      startTime: entry.startTime,
      endTime: entry.endTime,
      classLevel: entry.classLevel,
      subject: entry.subject,
      teacherName: entry.teacherName,
      room: entry.room
    });
    setEditingId(entry.id);
  };

  const removeEntry = async (entry: TimetableEntry) => {
    try {
      await deleteTimetableEntry(entry.id);
      if (editingId === entry.id) resetForm();
      addNotification({ title: 'Timetable entry deleted', message: `${entry.classLevel} - ${entry.subject} was removed.`, type: 'success' });
    } catch (error) {
      addNotification({
        title: 'Timetable entry not deleted',
        message: error instanceof Error ? error.message : 'The timetable entry could not be deleted.',
        type: 'error'
      });
    }
  };

  const downloadTemplate = async () => {
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Class Timetable');
      sheet.addRow(['Day', 'Start Time', 'End Time', 'Class', 'Subject', 'Teacher', 'Room']);
      sheet.getRow(1).font = { bold: true };
      sheet.addRow(['Monday', '08:00', '08:40', 'Form 1', 'Mathematics', 'Teacher Name', 'Room 1']);
      sheet.columns = [
        { width: 16 }, { width: 14 }, { width: 14 }, { width: 18 },
        { width: 24 }, { width: 24 }, { width: 18 }
      ];
      sheet.autoFilter = 'A1:G1';
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'school-timetable-template.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      addNotification({
        title: 'Template not created',
        message: error instanceof Error ? error.message : 'The timetable template could not be created.',
        type: 'error'
      });
    }
  };

  const importSpreadsheet = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !canManage) return;
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error('The spreadsheet has no worksheet.');

      const headerValues = (sheet.getRow(1).values as unknown[]).slice(1);
      const headerIndexes = new Map(headerValues.map((value, index) => [normalizeSpreadsheetHeader(value), index + 1]));
      const getCell = (rowNumber: number, names: string[]) => {
        const index = names.map(normalizeSpreadsheetHeader).map(name => headerIndexes.get(name)).find(value => value !== undefined);
        return index === undefined ? undefined : sheet.getRow(rowNumber).getCell(index).value;
      };
      const requiredHeaders = [
        ['day'], ['starttime'], ['endtime'], ['class', 'classlevel'], ['subject'], ['teacher', 'teachername']
      ];
      if (requiredHeaders.some(names => !names.some(name => headerIndexes.has(name)))) {
        throw new Error('Include Day, Start Time, End Time, Class, Subject, and Teacher columns.');
      }

      const imported: TimetableEntry[] = [];
      const rowErrors: string[] = [];
      for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
        const dayValue = getCell(rowNumber, ['day']);
        const startValue = getCell(rowNumber, ['starttime']);
        const endValue = getCell(rowNumber, ['endtime']);
        const classValue = getCell(rowNumber, ['class', 'classlevel']);
        const subjectValue = getCell(rowNumber, ['subject']);
        const teacherValue = getCell(rowNumber, ['teacher', 'teachername']);
        const roomValue = getCell(rowNumber, ['room']);
        if ([dayValue, startValue, endValue, classValue, subjectValue, teacherValue, roomValue]
          .every(value => value === undefined || value === null || String(value).trim() === '')) continue;

        const day = String(dayValue ?? '').trim();
        const entry: TimetableEntry = {
          id: `timetable_${globalThis.crypto.randomUUID()}`,
          day: day as SchoolWeekday,
          startTime: normalizeSpreadsheetTime(startValue),
          endTime: normalizeSpreadsheetTime(endValue),
          classLevel: String(classValue ?? '').trim(),
          subject: String(subjectValue ?? '').trim(),
          teacherName: String(teacherValue ?? '').trim(),
          room: String(roomValue ?? '').trim()
        };
        const validationError = validateTimetableEntry(entry);
        const conflict = validationError ? null : findTimetableConflict(entry, [...timetableEntries, ...imported]);
        if (validationError || conflict) {
          rowErrors.push(`Row ${rowNumber}: ${validationError || conflict}`);
          continue;
        }
        imported.push(entry);
      }

      if (!imported.length || rowErrors.length) {
        throw new Error(rowErrors.length
          ? `${rowErrors.slice(0, 5).join(' ')}${rowErrors.length > 5 ? ` And ${rowErrors.length - 5} more row error(s).` : ''}`
          : 'The worksheet contains no timetable rows.');
      }
      await saveTimetableEntries(imported);
      addNotification({ title: 'Timetable imported', message: `${imported.length} timetable entries were imported.`, type: 'success' });
    } catch (error) {
      addNotification({
        title: 'Timetable upload failed',
        message: error instanceof Error ? error.message : 'Use the timetable .xlsx template and correct any invalid rows.',
        type: 'error'
      });
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900">{t('Class Timetable', 'Ratiba ya Madarasa')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('Plan class lessons and teacher assignments for every day of the week.', 'Panga vipindi vya madarasa na walimu kwa kila siku ya wiki.')}</p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void downloadTemplate()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              <Download className="h-4 w-4" /> Excel template
            </button>
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
              <Upload className="h-4 w-4" /> Upload .xlsx
              <input type="file" accept=".xlsx" onChange={importSpreadsheet} className="hidden" />
            </label>
          </div>
        )}
      </header>

      {canManage && (
        <form onSubmit={submitEntry} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
          <h2 className="md:col-span-4 text-sm font-bold text-slate-800">{editingId ? 'Edit lesson' : 'Add a lesson'}</h2>
          <label className="text-xs font-semibold text-slate-600">Day
            <select value={form.day} onChange={event => setForm(previous => ({ ...previous, day: event.target.value as SchoolWeekday }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm">
              {SCHOOL_WEEKDAYS.map(day => <option key={day} value={day}>{day}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">Start time
            <input type="time" required value={form.startTime} onChange={event => setForm(previous => ({ ...previous, startTime: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-600">End time
            <input type="time" required value={form.endTime} onChange={event => setForm(previous => ({ ...previous, endTime: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-600">Class
            <input list="school-class-options" required value={form.classLevel} onChange={event => setForm(previous => ({ ...previous, classLevel: event.target.value }))} placeholder="Form 1" className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
            <datalist id="school-class-options">{classOptions.map(className => <option key={className} value={className} />)}</datalist>
          </label>
          <label className="text-xs font-semibold text-slate-600">Subject
            <input required value={form.subject} onChange={event => setForm(previous => ({ ...previous, subject: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-600">Teacher
            <input required value={form.teacherName} onChange={event => setForm(previous => ({ ...previous, teacherName: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
          <label className="text-xs font-semibold text-slate-600">Room (optional)
            <input value={form.room} onChange={event => setForm(previous => ({ ...previous, room: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              <Plus className="h-4 w-4" /> {isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Add lesson'}
            </button>
            {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Cancel</button>}
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <Calendar className="h-4 w-4 text-emerald-700" />
          <h2 className="text-sm font-bold text-slate-800">{isStudentView && selectedStudent ? `${selectedStudent.classLevel} timetable` : 'Weekly schedule'}</h2>
          {!visibleEntries.length && <span className="text-xs text-slate-500">No lessons have been scheduled.</span>}
        </div>
        {visibleEntries.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr><th className="px-4 py-3">Day</th><th className="px-4 py-3">Time</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Teacher</th><th className="px-4 py-3">Room</th>{canManage && <th className="px-4 py-3">Actions</th>}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleEntries.map(entry => (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 font-semibold text-slate-800">{entry.day}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.startTime}–{entry.endTime}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.classLevel}</td>
                    <td className="px-4 py-3 font-medium text-slate-800">{entry.subject}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.teacherName}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.room || '—'}</td>
                    {canManage && <td className="px-4 py-3"><div className="flex gap-2">
                      <button type="button" onClick={() => editEntry(entry)} title="Edit lesson" className="rounded p-1 text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => void removeEntry(entry)} title="Delete lesson" className="rounded p-1 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                    </div></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
