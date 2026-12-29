import React, { useMemo, useState } from 'react';
import { CalendarDays, Download, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { SchoolCalendarEvent } from '../../types';
import {
  normalizeSpreadsheetHeader,
  normalizeSpreadsheetDate,
  SCHOOL_CALENDAR_CATEGORIES,
  validateSchoolCalendarEvent
} from '../../lib/schoolPlanning';

const emptyForm = {
  title: '',
  category: 'School Event' as SchoolCalendarEvent['category'],
  startDate: '',
  endDate: '',
  description: ''
};

const normalizeCategory = (value: unknown): SchoolCalendarEvent['category'] | null => {
  const category = String(value ?? '').trim().toLocaleLowerCase();
  return SCHOOL_CALENDAR_CATEGORIES.find(option => option.toLocaleLowerCase() === category) || null;
};

export const SchoolCalendarScreen: React.FC = () => {
  const {
    addNotification,
    currentUser,
    deleteSchoolCalendarEvent,
    saveSchoolCalendarEvents,
    schoolCalendarEvents,
    t
  } = useApp();
  const canManage = ['owner', 'admin', 'academic_master'].includes(currentUser?.role || '');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const years = useMemo(() => {
    const knownYears = schoolCalendarEvents.flatMap(event => [
      Number(event.startDate.slice(0, 4)),
      Number(event.endDate.slice(0, 4))
    ]).filter(Number.isFinite);
    return [...new Set([new Date().getFullYear(), ...knownYears])].sort((a, b) => b - a);
  }, [schoolCalendarEvents]);
  const visibleEvents = useMemo(() => schoolCalendarEvents
    .filter(event => event.startDate <= `${selectedYear}-12-31` && event.endDate >= `${selectedYear}-01-01`)
    .sort((left, right) => left.startDate.localeCompare(right.startDate) || left.title.localeCompare(right.title)),
  [schoolCalendarEvents, selectedYear]);

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId('');
  };

  const submitEvent = async (event: React.FormEvent) => {
    event.preventDefault();
    const calendarEvent: SchoolCalendarEvent = {
      ...form,
      title: form.title.trim(),
      description: form.description.trim(),
      id: editingId || `calendar_${globalThis.crypto.randomUUID()}`
    };
    const validationError = validateSchoolCalendarEvent(calendarEvent);
    if (validationError) {
      addNotification({ title: 'Calendar event not saved', message: validationError, type: 'warning' });
      return;
    }

    setIsSaving(true);
    try {
      await saveSchoolCalendarEvents([calendarEvent]);
      addNotification({ title: 'Calendar event saved', message: `${calendarEvent.title} was added to the school calendar.`, type: 'success' });
      setSelectedYear(Number(calendarEvent.startDate.slice(0, 4)));
      resetForm();
    } catch (error) {
      addNotification({
        title: 'Calendar event not saved',
        message: error instanceof Error ? error.message : 'The calendar event could not be saved.',
        type: 'error'
      });
    } finally {
      setIsSaving(false);
    }
  };

  const editEvent = (event: SchoolCalendarEvent) => {
    setForm({
      title: event.title,
      category: event.category,
      startDate: event.startDate,
      endDate: event.endDate,
      description: event.description
    });
    setEditingId(event.id);
  };

  const removeEvent = async (event: SchoolCalendarEvent) => {
    try {
      await deleteSchoolCalendarEvent(event.id);
      if (editingId === event.id) resetForm();
      addNotification({ title: 'Calendar event deleted', message: `${event.title} was removed.`, type: 'success' });
    } catch (error) {
      addNotification({
        title: 'Calendar event not deleted',
        message: error instanceof Error ? error.message : 'The calendar event could not be deleted.',
        type: 'error'
      });
    }
  };

  const downloadTemplate = async () => {
    try {
      const { default: ExcelJS } = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('School Calendar');
      sheet.addRow(['Title', 'Category', 'Start Date', 'End Date', 'Description']);
      sheet.getRow(1).font = { bold: true };
      sheet.addRow(['First day of term', 'Term', `${selectedYear}-01-15`, `${selectedYear}-01-15`, '']);
      sheet.columns = [{ width: 30 }, { width: 18 }, { width: 16 }, { width: 16 }, { width: 48 }];
      sheet.autoFilter = 'A1:E1';
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `school-calendar-${selectedYear}-template.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      addNotification({
        title: 'Template not created',
        message: error instanceof Error ? error.message : 'The school calendar template could not be created.',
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
      const requiredHeaders = [['title'], ['category', 'type'], ['startdate', 'start'], ['enddate', 'end']];
      if (requiredHeaders.some(names => !names.some(name => headerIndexes.has(name)))) {
        throw new Error('Include Title, Category, Start Date, and End Date columns.');
      }

      const imported: SchoolCalendarEvent[] = [];
      const rowErrors: string[] = [];
      for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
        const titleValue = getCell(rowNumber, ['title']);
        const categoryValue = getCell(rowNumber, ['category', 'type']);
        const startValue = getCell(rowNumber, ['startdate', 'start']);
        const endValue = getCell(rowNumber, ['enddate', 'end']);
        const descriptionValue = getCell(rowNumber, ['description', 'details']);
        if ([titleValue, categoryValue, startValue, endValue, descriptionValue]
          .every(value => value === undefined || value === null || String(value).trim() === '')) continue;

        const calendarEvent: SchoolCalendarEvent = {
          id: `calendar_${globalThis.crypto.randomUUID()}`,
          title: String(titleValue ?? '').trim(),
          category: normalizeCategory(categoryValue) || 'Other',
          startDate: normalizeSpreadsheetDate(startValue),
          endDate: normalizeSpreadsheetDate(endValue),
          description: String(descriptionValue ?? '').trim()
        };
        const validationError = !normalizeCategory(categoryValue)
          ? `Category must be one of: ${SCHOOL_CALENDAR_CATEGORIES.join(', ')}.`
          : validateSchoolCalendarEvent(calendarEvent);
        if (validationError) {
          rowErrors.push(`Row ${rowNumber}: ${validationError}`);
          continue;
        }
        imported.push(calendarEvent);
      }

      if (!imported.length || rowErrors.length) {
        throw new Error(rowErrors.length
          ? `${rowErrors.slice(0, 5).join(' ')}${rowErrors.length > 5 ? ` And ${rowErrors.length - 5} more row error(s).` : ''}`
          : 'The worksheet contains no calendar events.');
      }
      await saveSchoolCalendarEvents(imported);
      addNotification({ title: 'Calendar imported', message: `${imported.length} events were imported.`, type: 'success' });
    } catch (error) {
      addNotification({
        title: 'Calendar upload failed',
        message: error instanceof Error ? error.message : 'Use the school calendar .xlsx template and correct any invalid rows.',
        type: 'error'
      });
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-xl font-black text-slate-900">{t('School Calendar', 'Kalenda ya Shule')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('Publish term dates, holidays, examinations, meetings, and school events for the year.', 'Weka tarehe za mihula, likizo, mitihani, mikutano na matukio ya shule kwa mwaka.')}</p>
        </div>
        <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-3 lg:w-auto">
          <label className="flex min-h-10 min-w-0 items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
            Calendar year
            <select value={selectedYear} onChange={event => setSelectedYear(Number(event.target.value))} className="bg-transparent font-bold outline-none">
              {years.map(year => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          {canManage && <>
            <button type="button" onClick={() => void downloadTemplate()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700">
              <Download className="h-4 w-4" /> Excel template
            </button>
            <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
              <Upload className="h-4 w-4" /> Upload .xlsx
              <input type="file" accept=".xlsx" onChange={importSpreadsheet} className="hidden" />
            </label>
          </>}
        </div>
      </header>

      {canManage && (
        <form onSubmit={submitEvent} className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">
          <h2 className="text-sm font-bold text-slate-800 sm:col-span-2 xl:col-span-4">{editingId ? 'Edit calendar event' : 'Add a calendar event'}</h2>
          <label className="block text-xs font-semibold leading-5 text-slate-600">Event title
            <input required value={form.title} onChange={event => setForm(previous => ({ ...previous, title: event.target.value }))} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold leading-5 text-slate-600">Category
            <select value={form.category} onChange={event => setForm(previous => ({ ...previous, category: event.target.value as SchoolCalendarEvent['category'] }))} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              {SCHOOL_CALENDAR_CATEGORIES.map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>
          <label className="block text-xs font-semibold leading-5 text-slate-600">Start date
            <input required type="date" value={form.startDate} onChange={event => setForm(previous => ({ ...previous, startDate: event.target.value, endDate: previous.endDate || event.target.value }))} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold leading-5 text-slate-600">End date
            <input required type="date" value={form.endDate} onChange={event => setForm(previous => ({ ...previous, endDate: event.target.value }))} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block text-xs font-semibold leading-5 text-slate-600 sm:col-span-2 xl:col-span-3">Description
            <input value={form.description} onChange={event => setForm(previous => ({ ...previous, description: event.target.value }))} className="mt-1.5 min-h-10 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-1">
            <button type="submit" disabled={isSaving} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              <Plus className="h-4 w-4" /> {isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Add event'}
            </button>
            {editingId && <button type="button" onClick={resetForm} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Cancel</button>}
          </div>
        </form>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-4">
          <CalendarDays className="h-4 w-4 text-emerald-700" />
          <h2 className="text-sm font-bold text-slate-800">{selectedYear} school calendar</h2>
          {!visibleEvents.length && <span className="text-xs text-slate-500">No events have been added for this year.</span>}
        </div>
        {visibleEvents.length > 0 && (
          <div className="divide-y divide-slate-100">
            {visibleEvents.map(event => (
              <article key={event.id} className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-slate-800">{event.title}</h3>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">{event.category}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {event.startDate}{event.endDate !== event.startDate ? ` – ${event.endDate}` : ''}
                  </p>
                  {event.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{event.description}</p>}
                </div>
                {canManage && <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => editEvent(event)} title="Edit event" className="rounded p-1 text-slate-600 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => void removeEvent(event)} title="Delete event" className="rounded p-1 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                </div>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
