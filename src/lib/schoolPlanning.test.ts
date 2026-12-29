import assert from 'node:assert/strict';
import test from 'node:test';
import {
  findTimetableConflict,
  normalizeSpreadsheetDate,
  normalizeSpreadsheetTime,
  validateSchoolCalendarEvent,
  validateTimetableEntry
} from './schoolPlanning.ts';
import type { SchoolCalendarEvent, TimetableEntry } from '../types/index.ts';

const lesson = (overrides: Partial<TimetableEntry> = {}): TimetableEntry => ({
  id: 'lesson-1',
  day: 'Monday',
  startTime: '08:00',
  endTime: '09:00',
  classLevel: 'Form 1',
  subject: 'Mathematics',
  teacherName: 'Teacher A',
  room: 'Room 1',
  ...overrides
});

test('timetable entries require a valid interval and assigned class, subject, and teacher', () => {
  assert.equal(validateTimetableEntry(lesson()), null);
  assert.match(validateTimetableEntry(lesson({ startTime: '09:00', endTime: '09:00' })) || '', /later than/i);
  assert.match(validateTimetableEntry(lesson({ teacherName: '' })) || '', /teacher are required/i);
});

test('timetable conflict checks catch class, teacher, and room overlap but allow adjacent periods', () => {
  const existing = [lesson()];
  assert.match(findTimetableConflict(lesson({ id: 'next', startTime: '08:30', endTime: '09:30' }), existing) || '', /already has a lesson/i);
  assert.match(findTimetableConflict(lesson({ id: 'next', classLevel: 'Form 2', startTime: '08:30', endTime: '09:30' }), existing) || '', /teacher/i);
  assert.match(findTimetableConflict(lesson({ id: 'next', classLevel: 'Form 2', teacherName: 'Teacher B', startTime: '08:30', endTime: '09:30' }), existing) || '', /room/i);
  assert.equal(findTimetableConflict(lesson({ id: 'next', classLevel: 'Form 2', teacherName: 'Teacher B', room: 'Room 2', startTime: '09:00', endTime: '10:00' }), existing), null);
  assert.equal(findTimetableConflict(lesson({ id: 'next', day: 'Tuesday' }), existing), null);
});

test('Excel time and date cells normalize into supported entry values', () => {
  assert.equal(normalizeSpreadsheetTime(8 / 24), '08:00');
  assert.equal(normalizeSpreadsheetTime('1:15 PM'), '13:15');
  assert.equal(normalizeSpreadsheetTime('25:00'), '');
  assert.equal(normalizeSpreadsheetDate('2026-03-02'), '2026-03-02');
  assert.equal(normalizeSpreadsheetDate(46084), '2026-03-03');
});

test('school calendar events require a valid inclusive date range', () => {
  const event: SchoolCalendarEvent = {
    id: 'event-1',
    title: 'Term opens',
    category: 'Term',
    startDate: '2026-01-15',
    endDate: '2026-01-15',
    description: ''
  };
  assert.equal(validateSchoolCalendarEvent(event), null);
  assert.match(validateSchoolCalendarEvent({ ...event, endDate: '2026-01-14' }) || '', /on or after/i);
  assert.match(validateSchoolCalendarEvent({ ...event, startDate: '2026-02-30' }) || '', /valid start and end dates/i);
});
