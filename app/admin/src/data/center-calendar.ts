// Calendar mock — port 1:1 doltech libs/modules/src/lib/center-director/calendar/:
//   constants.ts (CalendarRangeTimeEnum + CALENDAR_RANGE_TIME_OPTIONS + SCHEDULE_TIME —
//   giữ nguyên đủ 32 slot thời gian), utils.ts (generateDateList + isExistingSchedule*),
//   apis/cm-cd-calendar-apis (shape getTeacherScheduleByRangeTime: TeacherSchedule[]
//   { teacher, schedules[] }).
// Mock lịch neo tháng hiện tại (day = ngày trong tháng) — test chỉ assert bố cục +
// hành vi toggle ngày, KHÔNG assert label phụ thuộc đồng hồ.

export const CALENDAR_RANGE_TIME = {
  TODAY: 'TODAY',
  THIS_WEEK: 'THIS_WEEK',
  THIS_MONTH: 'THIS_MONTH',
  NEXT_MONTH: 'NEXT_MONTH',
  LAST_MONTH: 'LAST_MONTH',
  TWO_MONTHS_AGO: 'TWO_MONTHS_AGO',
  THREE_MONTHS_AGO: 'THREE_MONTHS_AGO',
} as const;

export type CalendarRangeTime = (typeof CALENDAR_RANGE_TIME)[keyof typeof CALENDAR_RANGE_TIME];

export const CALENDAR_RANGE_TIME_OPTIONS: ReadonlyArray<{ key: CalendarRangeTime; value: string }> =
  [
    { key: 'TODAY', value: 'From today' },
    { key: 'THIS_WEEK', value: 'From this week' },
    { key: 'THIS_MONTH', value: 'This month' },
    { key: 'NEXT_MONTH', value: 'Next month' },
    { key: 'LAST_MONTH', value: 'Last month' },
    { key: 'TWO_MONTHS_AGO', value: '2 months ago' },
    { key: 'THREE_MONTHS_AGO', value: '3 months ago' },
  ];

export const SCHEDULE_TIME: ReadonlyArray<{ startTime: string; endTime: string }> = [
  { startTime: '08:00', endTime: '10:00' },
  { startTime: '09:00', endTime: '12:00' },
  { startTime: '09:00', endTime: '11:00' },
  { startTime: '09:30', endTime: '11:30' },
  { startTime: '10:00', endTime: '12:00' },
  { startTime: '10:00', endTime: '11:30' },
  { startTime: '13:00', endTime: '16:00' },
  { startTime: '13:00', endTime: '15:00' },
  { startTime: '13:30', endTime: '16:30' },
  { startTime: '13:30', endTime: '15:30' },
  { startTime: '13:45', endTime: '16:45' },
  { startTime: '14:00', endTime: '17:00' },
  { startTime: '14:00', endTime: '15:30' },
  { startTime: '14:00', endTime: '16:00' },
  { startTime: '14:00', endTime: '18:00' },
  { startTime: '14:30', endTime: '17:30' },
  { startTime: '15:30', endTime: '17:30' },
  { startTime: '16:00', endTime: '19:00' },
  { startTime: '16:00', endTime: '18:00' },
  { startTime: '17:00', endTime: '19:00' },
  { startTime: '17:30', endTime: '18:30' },
  { startTime: '17:30', endTime: '19:30' },
  { startTime: '18:00', endTime: '20:00' },
  { startTime: '18:00', endTime: '21:00' },
  { startTime: '19:00', endTime: '21:00' },
  { startTime: '19:30', endTime: '21:00' },
  { startTime: '19:30', endTime: '20:30' },
  { startTime: '19:30', endTime: '21:30' },
  { startTime: '19:30', endTime: '22:30' },
  { startTime: '19:45', endTime: '21:45' },
  { startTime: '20:00', endTime: '22:00' },
  { startTime: '21:00', endTime: '23:00' },
];

// ─── Schedule shape (getTeacherScheduleByRangeTime response) ─────────────────

export interface CalendarSchedule {
  day: number;
  startTime: string;
  endTime: string;
  courseName: string;
  courseKey: string;
  subClassId: string;
  sessionNumber: number;
  room: string;
  program: 'IELTS' | 'TOEIC' | 'S/W';
  /** Supply lesson — dạy thay (tag đỏ doltech). */
  supplyLesson?: boolean;
  scheduleDataKey: string;
  subClassKey: string;
}

export interface TeacherScheduleRow {
  teacher: {
    id: string;
    name: string;
    email: string;
    scheduleCount: number;
  };
  schedules: CalendarSchedule[];
}

/** Ngày "neo" trong mock — mồng 5..20 tháng hiện tại, không phụ thuộc ngày chạy test. */
export const CALENDAR_TEACHER_SCHEDULES: TeacherScheduleRow[] = [
  {
    teacher: { id: 'gv-001', name: 'GV Hoàng Nam', email: 'hoang.nam@doltech.vn', scheduleCount: 6 },
    schedules: [
      { day: 5, startTime: '18:00', endTime: '20:00', courseName: 'IELTS 6.0 Sơ Cấp', courseKey: 'IEL60', subClassId: 'T3&T5 19:00', sessionNumber: 8, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1024', subClassKey: 'ielts60-t35-1900' },
      { day: 7, startTime: '18:00', endTime: '20:00', courseName: 'IELTS 6.0 Sơ Cấp', courseKey: 'IEL60', subClassId: 'T3&T5 19:00', sessionNumber: 9, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1026', subClassKey: 'ielts60-t35-1900' },
      { day: 12, startTime: '09:00', endTime: '11:00', courseName: 'IELTS 7.0 Cấp Tốc', courseKey: 'IEL70', subClassId: 'Sáng T7', sessionNumber: 4, room: 'A301', program: 'IELTS', scheduleDataKey: 'sch-1031', subClassKey: 'ielts70-t7-morning' },
      { day: 14, startTime: '19:00', endTime: '21:00', courseName: 'IELTS Writing Bootcamp', courseKey: 'IELWB', subClassId: 'T2&T4 19:00', sessionNumber: 11, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1035', subClassKey: 'ielts-wb-t24-1900' },
      { day: 19, startTime: '13:00', endTime: '15:00', courseName: 'IELTS 6.0 Sơ Cấp', courseKey: 'IEL60', subClassId: 'CN 14:00', sessionNumber: 12, room: 'B102', program: 'IELTS', scheduleDataKey: 'sch-1040', subClassKey: 'ielts60-cn-1400' },
      { day: 19, startTime: '19:00', endTime: '21:00', courseName: 'IELTS Speaking Club', courseKey: 'IELSC', subClassId: 'T5 19:00', sessionNumber: 6, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1041', subClassKey: 'ielts-sc-t5-1900' },
    ],
  },
  {
    teacher: { id: 'gv-002', name: 'GV Minh Trang', email: 'minh.trang@doltech.vn', scheduleCount: 4 },
    schedules: [
      { day: 6, startTime: '14:00', endTime: '16:00', courseName: 'TOEIC 500 Cấp Tốc', courseKey: 'TOE500', subClassId: 'T7 14:00', sessionNumber: 7, room: 'A205', program: 'TOEIC', scheduleDataKey: 'sch-0812', subClassKey: 'toeic500-t7-1400' },
      { day: 8, startTime: '18:00', endTime: '21:00', courseName: 'TOEIC 700 Đề Cương', courseKey: 'TOE700', subClassId: 'T2&T4 18:00', sessionNumber: 3, room: 'Zoom', program: 'TOEIC', scheduleDataKey: 'sch-0820', subClassKey: 'toeic700-t24-1800' },
      { day: 13, startTime: '14:00', endTime: '16:00', courseName: 'TOEIC 500 Cấp Tốc', courseKey: 'TOE500', subClassId: 'T7 14:00', sessionNumber: 8, room: 'A205', program: 'TOEIC', supplyLesson: true, scheduleDataKey: 'sch-0814', subClassKey: 'toeic500-t7-1400' },
      { day: 20, startTime: '09:00', endTime: '11:00', courseName: 'S/W Communication', courseKey: 'SW100', subClassId: 'CN 09:00', sessionNumber: 9, room: 'Zoom', program: 'S/W', scheduleDataKey: 'sch-0901', subClassKey: 'sw100-cn-0900' },
    ],
  },
  {
    teacher: { id: 'gv-003', name: 'GV Quang Linh', email: 'quang.linh@doltech.vn', scheduleCount: 3 },
    schedules: [
      { day: 5, startTime: '19:30', endTime: '21:30', courseName: 'IELTS 5.0 Khởi Động', courseKey: 'IEL50', subClassId: 'T3&T5 19:30', sessionNumber: 2, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1102', subClassKey: 'ielts50-t35-1930' },
      { day: 12, startTime: '19:30', endTime: '21:30', courseName: 'IELTS 5.0 Khởi Động', courseKey: 'IEL50', subClassId: 'T3&T5 19:30', sessionNumber: 3, room: 'Zoom', program: 'IELTS', scheduleDataKey: 'sch-1103', subClassKey: 'ielts50-t35-1930' },
      { day: 15, startTime: '17:30', endTime: '19:30', courseName: 'IELTS Grammar Intensive', courseKey: 'IELGR', subClassId: 'T6 17:30', sessionNumber: 5, room: 'A108', program: 'IELTS', scheduleDataKey: 'sch-1110', subClassKey: 'ielts-gr-t6-1730' },
    ],
  },
];

// ─── utils.ts port ────────────────────────────────────────────────────────────

/** generateDateList — port nguyên bản doltech (mốc today theo máy chạy). */
export function generateDateList(range: CalendarRangeTime): Date[] {
  const now = new Date();
  const dateList: Date[] = [];
  const pushRange = (from: Date, to: Date) => {
    for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) {
      dateList.push(new Date(d));
    }
  };
  switch (range) {
    case 'TODAY':
      pushRange(new Date(now), new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7));
      break;
    case 'THIS_WEEK': {
      const start = new Date(now);
      start.setDate(now.getDate() - now.getDay() + 1);
      const end = new Date(now);
      end.setDate(now.getDate() - now.getDay() + 7);
      pushRange(start, end);
      break;
    }
    case 'THIS_MONTH':
      pushRange(
        new Date(now.getFullYear(), now.getMonth(), 1),
        new Date(now.getFullYear(), now.getMonth() + 1, 0),
      );
      break;
    case 'NEXT_MONTH':
      pushRange(
        new Date(now.getFullYear(), now.getMonth() + 1, 1),
        new Date(now.getFullYear(), now.getMonth() + 2, 0),
      );
      break;
    case 'LAST_MONTH':
      pushRange(
        new Date(now.getFullYear(), now.getMonth() - 1, 1),
        new Date(now.getFullYear(), now.getMonth(), 0),
      );
      break;
    case 'TWO_MONTHS_AGO':
      pushRange(
        new Date(now.getFullYear(), now.getMonth() - 2, 1),
        new Date(now.getFullYear(), now.getMonth() - 1, 0),
      );
      break;
    case 'THREE_MONTHS_AGO':
      pushRange(
        new Date(now.getFullYear(), now.getMonth() - 3, 1),
        new Date(now.getFullYear(), now.getMonth() - 2, 0),
      );
      break;
  }
  return dateList;
}

/** isExistingScheduleInTimeRange — port doltech utils. */
export function isExistingScheduleInTimeRange(
  teacherSchedules: TeacherScheduleRow[] | null,
  day: number,
  startTime: string,
  endTime: string,
): boolean {
  return (teacherSchedules ?? [])
    .flatMap((row) => row.schedules)
    .some((s) => s.day === day && s.startTime === startTime && s.endTime === endTime);
}

/** isExistingScheduleInDate — port doltech utils (cột day bị collapse). */
export function isExistingScheduleInDate(
  teacherSchedules: TeacherScheduleRow[] | null,
  day: number,
): boolean {
  return (teacherSchedules ?? []).flatMap((row) => row.schedules).some((s) => s.day === day);
}

/** Lấy các schedule trùng cell (day + slot) của 1 teacher. */
export function schedulesForCell(
  row: TeacherScheduleRow,
  day: number,
  startTime: string,
  endTime: string,
): CalendarSchedule[] {
  return row.schedules.filter(
    (s) => s.day === day && s.startTime === startTime && s.endTime === endTime,
  );
}

/** Số buổi học trong ngày (CalendarItemOverlayDay count). */
export function scheduleCountInDate(row: TeacherScheduleRow, day: number): number {
  return row.schedules.filter((s) => s.day === day).length;
}

const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

/** HeaderDate cell — 'T2 05/11' (doltech format ddd DD/MM). */
export function formatHeaderDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${WEEKDAY_SHORT[date.getDay()]} ${dd}/${mm}`;
}
