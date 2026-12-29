import type { SchoolCalendarEvent, SchoolWeekday, TimetableEntry } from '../types';

export const SCHOOL_WEEKDAYS: SchoolWeekday[] = [
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'
];

export const SCHOOL_CALENDAR_CATEGORIES: SchoolCalendarEvent['category'][] = [
  'Term', 'Holiday', 'Examination', 'Meeting', 'School Event', 'Other'
];

export const normalizeSpreadsheetHeader = (value: unknown): string =>
  String(value ?? '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '');

export const isValidIsoDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

const unwrapSpreadsheetValue = (value: unknown): unknown => {
  if (value && typeof value === 'object' && 'result' in value) {
    return unwrapSpreadsheetValue((value as { result: unknown }).result);
  }
  if (Array.isArray(value)) {
    return value.map(part => part && typeof part === 'object' && 'text' in part
      ? String((part as { text: unknown }).text)
      : '').join('');
  }
  return value;
};

export const normalizeSpreadsheetTime = (input: unknown): string => {
  const value = unwrapSpreadsheetValue(input);
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.round(value * 24 * 60) % (24 * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  }
  if (typeof value !== 'string') return '';
  const match = value.trim().match(/^(\d{1,2}):([0-5]\d)(?:\s*(AM|PM))?$/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const meridiem = match[3]?.toUpperCase();
  if (hour > 23 || (meridiem && (hour < 1 || hour > 12))) return '';
  if (meridiem) hour = (hour % 12) + (meridiem === 'PM' ? 12 : 0);
  return `${String(hour).padStart(2, '0')}:${match[2]}`;
};

export const normalizeSpreadsheetDate = (input: unknown): string => {
  const value = unwrapSpreadsheetValue(input);
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value >= 1) {
    const serialDay = Math.floor(value);
    const epoch = Date.UTC(1899, 11, serialDay < 60 ? 31 : 30);
    const date = new Date(epoch + serialDay * 24 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
  }
  if (typeof value !== 'string') return '';
  const text = value.trim();
  if (isValidIsoDate(text)) return text;
  return '';
};

const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const validateTimetableEntry = (entry: TimetableEntry): string | null => {
  if (!SCHOOL_WEEKDAYS.includes(entry.day)) return 'Choose a valid day of the week.';
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.startTime)
    || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.endTime)) {
    return 'Enter start and end times in 24-hour HH:MM format.';
  }
  if (timeToMinutes(entry.startTime) >= timeToMinutes(entry.endTime)) {
    return 'The end time must be later than the start time.';
  }
  if (!entry.classLevel.trim() || !entry.subject.trim() || !entry.teacherName.trim()) {
    return 'Class, subject, and teacher are required.';
  }
  return null;
};

export const findTimetableConflict = (
  candidate: TimetableEntry,
  existing: TimetableEntry[]
): string | null => {
  const start = timeToMinutes(candidate.startTime);
  const end = timeToMinutes(candidate.endTime);
  const overlapping = existing.filter(entry => {
    if (entry.id === candidate.id || entry.day !== candidate.day) return false;
    return start < timeToMinutes(entry.endTime) && timeToMinutes(entry.startTime) < end;
  });
  const classConflict = overlapping.find(entry =>
    entry.classLevel.trim().toLocaleLowerCase() === candidate.classLevel.trim().toLocaleLowerCase());
  if (classConflict) return `${candidate.classLevel} already has a lesson during that time.`;

  const teacherConflict = overlapping.find(entry =>
    entry.teacherName.trim().toLocaleLowerCase() === candidate.teacherName.trim().toLocaleLowerCase());
  if (teacherConflict) {
    return `${candidate.teacherName} is already assigned to another class during that time.`;
  }

  const roomConflict = candidate.room.trim() && overlapping.find(entry =>
    entry.room.trim().toLocaleLowerCase() === candidate.room.trim().toLocaleLowerCase());
  if (roomConflict) {
    return `Room ${candidate.room} is already booked during that time.`;
  }
  return null;
};

export const validateSchoolCalendarEvent = (event: SchoolCalendarEvent): string | null => {
  if (!event.title.trim()) return 'Enter an event title.';
  if (!SCHOOL_CALENDAR_CATEGORIES.includes(event.category)) return 'Choose a valid event category.';
  if (!isValidIsoDate(event.startDate) || !isValidIsoDate(event.endDate)) {
    return 'Enter valid start and end dates.';
  }
  if (event.endDate < event.startDate) return 'The end date must be on or after the start date.';
  return null;
};
