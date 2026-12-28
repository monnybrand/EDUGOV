import type { AttendanceRecord } from '../types';

export interface StudentAttendanceSummary {
  attendanceRate: number;
  daysPresent: number;
  daysExcused: number;
  daysAbsent: number;
}

export const summarizeStudentAttendance = (
  records: readonly AttendanceRecord[]
): StudentAttendanceSummary => {
  const statusesByDate = new Map<string, Set<AttendanceRecord['status']>>();
  records.forEach(record => {
    if (!record.date) return;
    const statuses = statusesByDate.get(record.date) || new Set<AttendanceRecord['status']>();
    statuses.add(record.status);
    statusesByDate.set(record.date, statuses);
  });

  let daysPresent = 0;
  let daysExcused = 0;
  let daysAbsent = 0;

  statusesByDate.forEach(statuses => {
    if (statuses.has('Present') || statuses.has('Dispensary')) {
      daysPresent += 1;
    } else if (statuses.has('Excused')) {
      daysExcused += 1;
    } else if (statuses.has('Absent')) {
      daysAbsent += 1;
    }
  });

  const markedDays = daysPresent + daysExcused + daysAbsent;
  return {
    attendanceRate: markedDays ? Math.round((daysPresent / markedDays) * 1000) / 10 : 0,
    daysPresent,
    daysExcused,
    daysAbsent
  };
};
