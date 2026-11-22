// CS-ops Daily Task — mock data, port shape 1:1 doltech query/section consume:
//   getManagedByMeSessionNeedAttendancePaged (SectionBuoiCanDiemDanh — attendance GV)
//   getSessionsPaged                          (SectionDiemDanhTheoBuoi — attendance HV)
//   getStudentAbsentNeedContactPaged          (SectionHVVangCanLienHe — gọi vắng/gọi vàng)
//   SectionMissingFeedbackForm / SectionMissingEntranceForm listing
//   SectionAllRedFlag / SectionRedFlagGVTaoThem listing
//   SectionHVCanXepHocBu (XepBuBinhThuong) listing
// Wakii chưa có LMS service — mock tĩnh, UI consume như data thật (pattern
// data/assignment-*.ts). Reuse AssignmentPerson/Student/CourseRef (assignment-types).
import type {
  AssignmentCourseRef,
  AssignmentPerson,
  AssignmentStudent,
} from './assignment-types.js';

// ─── Shared people (CS phụ trách / teacher) ─────────────────────────────────────────

export const CS_LAN_PHUONG: AssignmentPerson = {
  id: 'cs-01',
  name: 'CS Lan Phương',
  email: 'lan.phuong@dolenglish.vn',
};

export const CS_THU_HA: AssignmentPerson = {
  id: 'cs-02',
  name: 'CS Thu Hà',
  email: 'thu.ha@dolenglish.vn',
};

export const CS_QUANG_LINH: AssignmentPerson = {
  id: 'cs-03',
  name: 'CS Quang Linh',
  email: 'quang.linh@dolenglish.vn',
};

export const GV_HOANG_NAM: AssignmentPerson = {
  id: 'teacher-002',
  name: 'GV Hoàng Nam',
  email: 'hoang.nam@dolenglish.vn',
};

export const GV_MINH_TUAN: AssignmentPerson = {
  id: 'teacher-004',
  name: 'GV Minh Tuấn',
  email: 'minh.tuan@dolenglish.vn',
};

export const GV_THANH_HANG: AssignmentPerson = {
  id: 'teacher-005',
  name: 'GV Thanh Hằng',
  email: 'thanh.hang@dolenglish.vn',
};

/** Course ref dùng chung — courseName = correctCourseName (label CellCourseInfo). */
function courseRef(
  subClassKey: string,
  correctCourseName: string,
  subClassNumber: number,
  correctedCourseStatus: AssignmentCourseRef['correctedCourseStatus'],
  classType: AssignmentCourseRef['classType'] = 'NORMAL',
  rollingSkill?: string,
): AssignmentCourseRef {
  return {
    subClassKey,
    correctCourseName,
    opCourseKey: `op_${subClassKey.split('-')[0]}`,
    classType,
    subClassNumber,
    rollingSkill,
    correctedCourseStatus,
  };
}

export const COURSE_IELTS60 = courseRef('ielts60-t35-1900', 'IELTS 6.0 Sơ Cấp — T3&T5 19:00', 12, 'IN_PROGRESS');
export const COURSE_TOEIC500 = courseRef('toeic500-t7-1400', 'TOEIC 500 Cấp Tốc — T7 14:00', 8, 'IN_PROGRESS');
export const COURSE_IELTS70 = courseRef('ielts70-t46-1800', 'IELTS 7.0 Cấp Tốc — T4&T6 18:00', 10, 'IN_PROGRESS');
export const COURSE_SPEAKING_LE = courseRef('spk-le-02', 'IELTS Speaking Lẻ .2 - S', 2, 'IN_PROGRESS', 'ROLLING', 'S1');

// ─── Tab Attendance GV — buổi cần điểm danh (getManagedByMeSessionNeedAttendancePaged)

/** CellCourseAttendance status — labels port: 'Đã điểm danh trễ'/'Trễ điểm danh'/
 *  'Chưa điểm danh'/'Đã điểm danh'/'Chưa diễn ra'. */
export type AttendanceCheckStatus =
  | 'LATE_BUT_COMPLETED'
  | 'LATE'
  | 'NOT_COMPLETED'
  | 'COMPLETED'
  | 'UPCOMING';

export interface AttendanceGvSession {
  id: string;
  subClassKey: string;
  scheduleDataKey: string;
  sessionNumber: number;
  /** ISO — cột NGÀY/BUỔI. */
  date: string;
  startTime: string;
  endTime: string;
  course: AssignmentCourseRef;
  syllabusCode: string;
  syllabusCodeDescription: string;
  projectedTeacher?: AssignmentPerson | null;
  supplyTeacher?: AssignmentPerson | null;
  status: AttendanceCheckStatus;
  attendanceCheckAt?: string;
  /** Giây đã qua hạn — sub 'Đã qua Xh' (LATE/NOT_COMPLETED). */
  expiredTimeDiffInSeconds: number;
  csInCharge: AssignmentPerson;
}

export const ATTENDANCE_GV_SESSIONS: AttendanceGvSession[] = [
  {
    id: 'gv-7001',
    subClassKey: COURSE_IELTS60.subClassKey,
    scheduleDataKey: 'sch-1024',
    sessionNumber: 8,
    date: '2026-10-27T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    course: COURSE_IELTS60,
    syllabusCode: 'W2-OPINION-ESSAY',
    syllabusCodeDescription: 'Writing Task 2 — Opinion Essay',
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    status: 'LATE',
    expiredTimeDiffInSeconds: 172_800,
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'gv-7002',
    subClassKey: COURSE_TOEIC500.subClassKey,
    scheduleDataKey: 'sch-0811',
    sessionNumber: 12,
    date: '2026-10-28T07:00:00.000Z',
    startTime: '14:00',
    endTime: '16:00',
    course: COURSE_TOEIC500,
    syllabusCode: 'L-PART3-SHORT-TALK',
    syllabusCodeDescription: 'Listening Part 3 — Short Talks',
    projectedTeacher: GV_MINH_TUAN,
    supplyTeacher: null,
    status: 'NOT_COMPLETED',
    expiredTimeDiffInSeconds: 259_200,
    csInCharge: CS_THU_HA,
  },
  {
    id: 'gv-7003',
    subClassKey: COURSE_IELTS70.subClassKey,
    scheduleDataKey: 'sch-1102',
    sessionNumber: 5,
    date: '2026-10-29T11:00:00.000Z',
    startTime: '18:00',
    endTime: '20:00',
    course: COURSE_IELTS70,
    syllabusCode: 'S2-CUE-CARD',
    syllabusCodeDescription: 'Speaking Part 2 — Cue Card',
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: GV_HOANG_NAM,
    status: 'LATE_BUT_COMPLETED',
    attendanceCheckAt: '2026-10-30T03:12:00.000Z',
    expiredTimeDiffInSeconds: 86_400,
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'gv-7004',
    subClassKey: COURSE_SPEAKING_LE.subClassKey,
    scheduleDataKey: 'sch-0955',
    sessionNumber: 3,
    date: '2026-10-30T10:00:00.000Z',
    startTime: '17:00',
    endTime: '18:30',
    course: COURSE_SPEAKING_LE,
    syllabusCode: 'S1-INTRO-HOBBY',
    syllabusCodeDescription: 'Speaking Part 1 — Introduction & Hobby',
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: null,
    status: 'COMPLETED',
    attendanceCheckAt: '2026-10-30T10:05:00.000Z',
    expiredTimeDiffInSeconds: 0,
    csInCharge: CS_QUANG_LINH,
  },
  {
    id: 'gv-7005',
    subClassKey: COURSE_IELTS60.subClassKey,
    scheduleDataKey: 'sch-1025',
    sessionNumber: 9,
    date: '2026-11-03T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    course: COURSE_IELTS60,
    syllabusCode: 'R-TFNG',
    syllabusCodeDescription: 'Reading — True/False/Not Given',
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    status: 'UPCOMING',
    expiredTimeDiffInSeconds: 0,
    csInCharge: CS_LAN_PHUONG,
  },
];

// ─── Tab Attendance HV — danh sách buổi học (getSessionsPaged) ───────────────────────

export interface AttendanceHvSession {
  id: string;
  subClassKey: string;
  scheduleDataKey: string;
  sessionNumber: number;
  date: string;
  startTime: string;
  endTime: string;
  center: string;
  room: string;
  /** 'Online' | 'Offline' — CellScheduleOverview prefix. */
  sessionType: string;
  course: AssignmentCourseRef;
  syllabusCode: string;
  syllabusCodeDescription: string;
  projectedTeacher?: AssignmentPerson | null;
  supplyTeacher?: AssignmentPerson | null;
  haveCheckAttendance: boolean;
  attendanceCheckAt?: string;
  expiredTimeDiffInSeconds: number;
  /** Cột HỌC BÙ — 'N HV'. */
  noStudentMakeUpSession: number;
  noStudentAbsent: number;
  noStudentRedFlag: number;
  totalStudents: number;
  csInCharge: AssignmentPerson;
  /** syllabusCode 'cancel' → row mờ (AttendanceOpacityWrapper doltech). */
  syllabusCancelled?: boolean;
}

export const ATTENDANCE_HV_SESSIONS: AttendanceHvSession[] = [
  {
    id: 'hv-8001',
    subClassKey: COURSE_IELTS60.subClassKey,
    scheduleDataKey: 'sch-1024',
    sessionNumber: 8,
    date: '2026-10-27T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'Online — Zoom 305',
    sessionType: 'Online',
    course: COURSE_IELTS60,
    syllabusCode: 'W2-OPINION-ESSAY',
    syllabusCodeDescription: 'Writing Task 2 — Opinion Essay',
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    haveCheckAttendance: true,
    attendanceCheckAt: '2026-10-27T11:36:00.000Z',
    expiredTimeDiffInSeconds: 0,
    noStudentMakeUpSession: 2,
    noStudentAbsent: 3,
    noStudentRedFlag: 1,
    totalStudents: 12,
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'hv-8002',
    subClassKey: COURSE_TOEIC500.subClassKey,
    scheduleDataKey: 'sch-0811',
    sessionNumber: 12,
    date: '2026-10-28T07:00:00.000Z',
    startTime: '14:00',
    endTime: '16:00',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'A-204',
    sessionType: 'Offline',
    course: COURSE_TOEIC500,
    syllabusCode: 'L-PART3-SHORT-TALK',
    syllabusCodeDescription: 'Listening Part 3 — Short Talks',
    projectedTeacher: GV_MINH_TUAN,
    supplyTeacher: null,
    haveCheckAttendance: false,
    expiredTimeDiffInSeconds: 259_200,
    noStudentMakeUpSession: 0,
    noStudentAbsent: 1,
    noStudentRedFlag: 0,
    totalStudents: 8,
    csInCharge: CS_THU_HA,
  },
  {
    id: 'hv-8003',
    subClassKey: COURSE_IELTS70.subClassKey,
    scheduleDataKey: 'sch-1102',
    sessionNumber: 5,
    date: '2026-10-29T11:00:00.000Z',
    startTime: '18:00',
    endTime: '20:00',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'Online — Zoom 128',
    sessionType: 'Online',
    course: COURSE_IELTS70,
    syllabusCode: 'S2-CUE-CARD',
    syllabusCodeDescription: 'Speaking Part 2 — Cue Card',
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: GV_HOANG_NAM,
    haveCheckAttendance: true,
    attendanceCheckAt: '2026-10-30T03:12:00.000Z',
    expiredTimeDiffInSeconds: 86_400,
    noStudentMakeUpSession: 1,
    noStudentAbsent: 2,
    noStudentRedFlag: 2,
    totalStudents: 10,
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'hv-8004',
    subClassKey: COURSE_SPEAKING_LE.subClassKey,
    scheduleDataKey: 'sch-0955',
    sessionNumber: 3,
    date: '2026-10-30T10:00:00.000Z',
    startTime: '17:00',
    endTime: '18:30',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'Online — Zoom 072',
    sessionType: 'Online',
    course: COURSE_SPEAKING_LE,
    syllabusCode: 'S1-INTRO-HOBBY',
    syllabusCodeDescription: 'Speaking Part 1 — Introduction & Hobby',
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: null,
    haveCheckAttendance: true,
    attendanceCheckAt: '2026-10-30T10:05:00.000Z',
    expiredTimeDiffInSeconds: 0,
    noStudentMakeUpSession: 0,
    noStudentAbsent: 0,
    noStudentRedFlag: 0,
    totalStudents: 2,
    csInCharge: CS_QUANG_LINH,
  },
  {
    id: 'hv-8005',
    subClassKey: COURSE_IELTS60.subClassKey,
    scheduleDataKey: 'sch-1026',
    sessionNumber: 9,
    date: '2026-11-03T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'Online — Zoom 305',
    sessionType: 'Online',
    course: COURSE_IELTS60,
    syllabusCode: 'R-TFNG',
    syllabusCodeDescription: 'Reading — True/False/Not Given',
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    haveCheckAttendance: false,
    expiredTimeDiffInSeconds: 0,
    noStudentMakeUpSession: 3,
    noStudentAbsent: 0,
    noStudentRedFlag: 0,
    totalStudents: 12,
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'hv-8006',
    subClassKey: COURSE_TOEIC500.subClassKey,
    scheduleDataKey: 'sch-0810',
    sessionNumber: 11,
    date: '2026-10-21T07:00:00.000Z',
    startTime: '14:00',
    endTime: '16:00',
    center: 'DOL IELTS Đinh Tiên Hoàng',
    room: 'A-204',
    sessionType: 'Offline',
    course: COURSE_TOEIC500,
    syllabusCode: 'cancel',
    syllabusCodeDescription: 'Buổi nghỉ lễ — tổng hợp lớp',
    projectedTeacher: GV_MINH_TUAN,
    supplyTeacher: null,
    haveCheckAttendance: false,
    expiredTimeDiffInSeconds: 0,
    noStudentMakeUpSession: 0,
    noStudentAbsent: 0,
    noStudentRedFlag: 0,
    totalStudents: 8,
    csInCharge: CS_THU_HA,
    syllabusCancelled: true,
  },
];

// ─── Tab Gọi vàng — HV vắng cần liên hệ (getStudentAbsentNeedContactPaged) ───────────

export type GoiVangCallStatus =
  | 'CALL_FAILED'
  | 'CALL_SUCCESS'
  | 'DAY_OFF'
  | 'MARK_ATTENDANCE_PRESENT'
  | 'ARCHIVED';

/** useGoiVangFilterOptions GOI_VANG_STATUS_OPTIONS — label giữ nguyên doltech. */
export const GOI_VANG_STATUS_OPTIONS = [
  { label: 'Không liên hệ được', value: 'CALL_FAILED' },
  { label: 'Đã liên hệ thành công', value: 'CALL_SUCCESS' },
  { label: 'Không cần đi học', value: 'DAY_OFF' },
  { label: 'Điểm danh sai', value: 'MARK_ATTENDANCE_PRESENT' },
  { label: 'Archived', value: 'ARCHIVED' },
] as const;

export interface GoiVangAbsenceNote {
  noteFromCS?: string;
  /** Thời điểm CS action — Status 'Đã làm' + Deadline 'Đúng hạn/Trễ Xh'. */
  actionAt?: string;
  archived?: boolean;
  archivedAt?: string;
  cscallSuccess?: boolean;
  csmarkPresentOnline?: boolean;
  /** sms/email — CellSendSmsStatus sent. */
  sentEmailByAutomation?: boolean;
}

export interface GoiVangRecord {
  id: string;
  attendanceId: string;
  subClassKey: string;
  registrationKey: string;
  student: AssignmentStudent & { phone?: string };
  date: string;
  startTime: string;
  endTime: string;
  scheduleDataKey: string;
  sessionNumber: number;
  /** Cột 'Đã vắng' — 'N buổi'. */
  totalAbsence: number;
  projectedTeacher?: AssignmentPerson | null;
  supplyTeacher?: AssignmentPerson | null;
  csInCharge: AssignmentPerson;
  csAbsentDeadlineAt?: string;
  csAbsentNote?: GoiVangAbsenceNote;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const GOI_VANG_RECORDS: GoiVangRecord[] = [
  {
    id: 'gvv-9001',
    attendanceId: 'att-4101',
    subClassKey: COURSE_IELTS60.subClassKey,
    registrationKey: 'reg-2201',
    student: {
      id: 'st-101',
      fullName: 'Nguyễn Văn An',
      name: 'Nguyễn Văn An',
      email: 'an.nguyen@example.com',
      phone: '0901 234 567',
      hubspotId: '482011',
    },
    date: '2026-10-27T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    scheduleDataKey: 'sch-1024',
    sessionNumber: 8,
    totalAbsence: 2,
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    csInCharge: CS_LAN_PHUONG,
    csAbsentDeadlineAt: '2026-11-02T03:00:00.000Z',
    lastModifiedAt: '2026-10-30T04:20:00.000Z',
    lastModifiedBy: 'CS Lan Phương',
  },
  {
    id: 'gvv-9002',
    attendanceId: 'att-4102',
    subClassKey: COURSE_TOEIC500.subClassKey,
    registrationKey: 'reg-2202',
    student: {
      id: 'st-102',
      fullName: 'Trần Thị Bích',
      name: 'Trần Thị Bích',
      email: 'bich.tran@example.com',
      phone: '0902 345 678',
      hubspotId: '482012',
    },
    date: '2026-10-28T07:00:00.000Z',
    startTime: '14:00',
    endTime: '16:00',
    scheduleDataKey: 'sch-0811',
    sessionNumber: 12,
    totalAbsence: 1,
    projectedTeacher: GV_MINH_TUAN,
    supplyTeacher: null,
    csInCharge: CS_THU_HA,
    csAbsentDeadlineAt: '2026-10-30T03:00:00.000Z',
    csAbsentNote: {
      noteFromCS: 'Đã gọi — HV xin nghỉ ốm, hẹn học bù cuối tuần.',
      actionAt: '2026-10-30T08:05:00.000Z',
      cscallSuccess: true,
      sentEmailByAutomation: true,
    },
    lastModifiedAt: '2026-10-30T08:05:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
  {
    id: 'gvv-9003',
    attendanceId: 'att-4103',
    subClassKey: COURSE_IELTS70.subClassKey,
    registrationKey: 'reg-2203',
    student: {
      id: 'st-103',
      fullName: 'Đỗ Thanh Trúc',
      name: 'Đỗ Thanh Trúc',
      email: 'truc.do@example.com',
      phone: '0903 456 789',
      hubspotId: '482013',
    },
    date: '2026-10-29T11:00:00.000Z',
    startTime: '18:00',
    endTime: '20:00',
    scheduleDataKey: 'sch-1102',
    sessionNumber: 5,
    totalAbsence: 4,
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: null,
    csInCharge: CS_LAN_PHUONG,
    csAbsentDeadlineAt: '2026-10-25T03:00:00.000Z',
    csAbsentNote: {
      noteFromCS: 'Không liên hệ được — đã gửi SMS nhắc.',
      sentEmailByAutomation: true,
    },
    lastModifiedAt: '2026-10-29T02:45:00.000Z',
    lastModifiedBy: 'CS Lan Phương',
  },
  {
    id: 'gvv-9004',
    attendanceId: 'att-4104',
    subClassKey: COURSE_IELTS60.subClassKey,
    registrationKey: 'reg-2204',
    student: {
      id: 'st-104',
      fullName: 'Phạm Thị D',
      name: 'Phạm Thị D',
      email: 'd.pham@example.com',
      phone: '0904 567 890',
      hubspotId: '482014',
    },
    date: '2026-10-26T11:30:00.000Z',
    startTime: '18:30',
    endTime: '20:30',
    scheduleDataKey: 'sch-1023',
    sessionNumber: 7,
    totalAbsence: 1,
    projectedTeacher: GV_HOANG_NAM,
    supplyTeacher: null,
    csInCharge: CS_QUANG_LINH,
    csAbsentDeadlineAt: '2026-10-28T03:00:00.000Z',
    csAbsentNote: {
      noteFromCS: 'HV điểm danh nhầm online — đã xác nhận present.',
      actionAt: '2026-10-27T09:00:00.000Z',
      csmarkPresentOnline: true,
      archived: true,
      archivedAt: '2026-10-27T09:30:00.000Z',
    },
    lastModifiedAt: '2026-10-27T09:30:00.000Z',
    lastModifiedBy: 'CS Quang Linh',
  },
  {
    id: 'gvv-9005',
    attendanceId: 'att-4105',
    subClassKey: COURSE_SPEAKING_LE.subClassKey,
    registrationKey: 'reg-2205',
    student: {
      id: 'st-105',
      fullName: 'Lê Văn C',
      name: 'Lê Văn C',
      email: 'c.le@example.com',
      phone: '0905 678 901',
      hubspotId: '482015',
    },
    date: '2026-10-30T10:00:00.000Z',
    startTime: '17:00',
    endTime: '18:30',
    scheduleDataKey: 'sch-0955',
    sessionNumber: 3,
    totalAbsence: 3,
    projectedTeacher: GV_THANH_HANG,
    supplyTeacher: null,
    csInCharge: CS_THU_HA,
    csAbsentDeadlineAt: '2026-11-05T03:00:00.000Z',
    lastModifiedAt: '2026-10-31T01:10:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
];

// ─── Tab Danh sách thiếu form — feedback + entrance ─────────────────────────────────

export interface CsRemindState {
  /** 'Gửi mail lần N' — CellFeedbackRemind (màu theo count 1/2/3). */
  reminderCount: number;
  lastEmailSentAt: string;
  noteFromCs?: string;
}

export interface MissingFeedbackRow {
  id: string;
  student: AssignmentStudent;
  contactId: string;
  course: AssignmentCourseRef;
  teachers: AssignmentPerson[];
  remind: CsRemindState;
  csInCharge: AssignmentPerson;
}

export const MISSING_FEEDBACK_ROWS: MissingFeedbackRow[] = [
  {
    id: 'mf-6001',
    student: {
      id: 'st-101',
      fullName: 'Nguyễn Văn An',
      name: 'Nguyễn Văn An',
      email: 'an.nguyen@example.com',
      hubspotId: '482011',
    },
    contactId: '482011',
    course: COURSE_IELTS60,
    teachers: [GV_HOANG_NAM],
    remind: { reminderCount: 1, lastEmailSentAt: '2026-10-29T02:00:00.000Z' },
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'mf-6002',
    student: {
      id: 'st-106',
      fullName: 'Hoàng Đức Anh',
      name: 'Hoàng Đức Anh',
      email: 'duc.anh@example.com',
      hubspotId: '482016',
    },
    contactId: '482016',
    course: COURSE_TOEIC500,
    teachers: [GV_MINH_TUAN, GV_THANH_HANG],
    remind: { reminderCount: 2, lastEmailSentAt: '2026-10-27T02:00:00.000Z' },
    csInCharge: CS_THU_HA,
  },
  {
    id: 'mf-6003',
    student: {
      id: 'st-107',
      fullName: 'Bùi Thu Hà',
      name: 'Bùi Thu Hà',
      email: 'thu.ha.hv@example.com',
      hubspotId: '482017',
    },
    contactId: '482017',
    course: COURSE_SPEAKING_LE,
    teachers: [GV_THANH_HANG],
    remind: {
      reminderCount: 3,
      lastEmailSentAt: '2026-10-24T02:00:00.000Z',
      noteFromCs: 'HV hẹn gửi form sau buổi học bù.',
    },
    csInCharge: CS_QUANG_LINH,
  },
];

export interface MissingEntranceRow {
  id: string;
  student: AssignmentStudent & { phone?: string };
  contactId: string;
  remind: CsRemindState;
  csInCharge: AssignmentPerson;
}

export const MISSING_ENTRANCE_ROWS: MissingEntranceRow[] = [
  {
    id: 'me-5001',
    student: {
      id: 'st-108',
      fullName: 'Vũ Ngọc Mai',
      name: 'Vũ Ngọc Mai',
      email: 'ngoc.mai@example.com',
      phone: '0906 789 012',
      hubspotId: '482018',
    },
    contactId: '482018',
    remind: { reminderCount: 1, lastEmailSentAt: '2026-10-30T02:00:00.000Z' },
    csInCharge: CS_LAN_PHUONG,
  },
  {
    id: 'me-5002',
    student: {
      id: 'st-109',
      fullName: 'Phan Đức Long',
      name: 'Phan Đức Long',
      email: 'duc.long@example.com',
      phone: '0907 890 123',
      hubspotId: '482019',
    },
    contactId: '482019',
    remind: {
      reminderCount: 2,
      lastEmailSentAt: '2026-10-28T02:00:00.000Z',
      noteFromCs: 'Đã nhắc PH qua Zalo — form sẽ gửi lại tuần sau.',
    },
    csInCharge: CS_THU_HA,
  },
];

// ─── Tab Red Flag — SectionAllRedFlag / SectionRedFlagGVTaoThem listing ──────────────

/** CellStatus gọi vắng family (DotStatus): 'Chưa làm'/'Đang làm'/'Đã làm'/'Archived'. */
export type RedFlagStatus = 'CHUA_LAM' | 'DANG_LAM' | 'DA_LAM' | 'ARCHIVED';

export interface RedFlagRecord {
  id: string;
  attendanceId: string;
  subClassKey: string;
  student: AssignmentStudent & { phone?: string };
  course: AssignmentCourseRef;
  /** NOTE RED FLAG — redFlagReason GV tạo thêm. */
  redFlagReason: string;
  totalRedFlag: number;
  markRedFlagAt: string;
  createdBy: AssignmentPerson;
  status: RedFlagStatus;
  /** cột 'result' — mô tả kết quả xử lý CS. */
  result?: string;
  redFlagDeadlineAt?: string;
  actionAt?: string;
  csInCharge: AssignmentPerson;
  lastModifiedAt: string;
  lastModifiedBy: string;
  /** Tab 'Mark cheating' — lọc cheating (route /admin/red-flags/mark-cheating). */
  cheating?: boolean;
}

export const RED_FLAG_RECORDS: RedFlagRecord[] = [
  {
    id: 'rf-3001',
    attendanceId: 'att-4201',
    subClassKey: COURSE_IELTS60.subClassKey,
    student: {
      id: 'st-102',
      fullName: 'Trần Thị Bích',
      name: 'Trần Thị Bích',
      email: 'bich.tran@example.com',
      phone: '0902 345 678',
      hubspotId: '482012',
    },
    course: COURSE_IELTS60,
    redFlagReason: 'Không hoàn thành bài tập trên lớp 2 buổi liên tiếp',
    totalRedFlag: 3,
    markRedFlagAt: '2026-10-28T04:00:00.000Z',
    createdBy: GV_HOANG_NAM,
    status: 'CHUA_LAM',
    redFlagDeadlineAt: '2026-11-04T03:00:00.000Z',
    csInCharge: CS_LAN_PHUONG,
    lastModifiedAt: '2026-10-28T04:00:00.000Z',
    lastModifiedBy: 'GV Hoàng Nam',
  },
  {
    id: 'rf-3002',
    attendanceId: 'att-4202',
    subClassKey: COURSE_IELTS70.subClassKey,
    student: {
      id: 'st-103',
      fullName: 'Đỗ Thanh Trúc',
      name: 'Đỗ Thanh Trúc',
      email: 'truc.do@example.com',
      phone: '0903 456 789',
      hubspotId: '482013',
    },
    course: COURSE_IELTS70,
    redFlagReason: 'Thái độ tiêu cực khi nhận nhận xét Writing',
    totalRedFlag: 2,
    markRedFlagAt: '2026-10-26T09:30:00.000Z',
    createdBy: GV_THANH_HANG,
    status: 'DANG_LAM',
    redFlagDeadlineAt: '2026-10-31T03:00:00.000Z',
    csInCharge: CS_THU_HA,
    lastModifiedAt: '2026-10-30T07:00:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
  {
    id: 'rf-3003',
    attendanceId: 'att-4203',
    subClassKey: COURSE_TOEIC500.subClassKey,
    student: {
      id: 'st-106',
      fullName: 'Hoàng Đức Anh',
      name: 'Hoàng Đức Anh',
      email: 'duc.anh@example.com',
      phone: '0906 789 012',
      hubspotId: '482016',
    },
    course: COURSE_TOEIC500,
    redFlagReason: 'Copy bài Listening của bạn cùng lớp',
    totalRedFlag: 1,
    markRedFlagAt: '2026-10-24T08:00:00.000Z',
    createdBy: GV_MINH_TUAN,
    status: 'DA_LAM',
    result: 'Đã nhắc nhở + HV viết cam kết, phụ huynh đã nhận thông báo.',
    redFlagDeadlineAt: '2026-10-29T03:00:00.000Z',
    actionAt: '2026-10-28T02:30:00.000Z',
    csInCharge: CS_QUANG_LINH,
    lastModifiedAt: '2026-10-28T02:30:00.000Z',
    lastModifiedBy: 'CS Quang Linh',
  },
  {
    id: 'rf-3004',
    attendanceId: 'att-4204',
    subClassKey: COURSE_IELTS60.subClassKey,
    student: {
      id: 'st-105',
      fullName: 'Lê Văn C',
      name: 'Lê Văn C',
      email: 'c.le@example.com',
      phone: '0905 678 901',
      hubspotId: '482015',
    },
    course: COURSE_IELTS60,
    redFlagReason: 'Thi hộ Speaking online — evidence recording',
    totalRedFlag: 4,
    markRedFlagAt: '2026-10-27T10:00:00.000Z',
    createdBy: GV_HOANG_NAM,
    status: 'DANG_LAM',
    redFlagDeadlineAt: '2026-11-01T03:00:00.000Z',
    csInCharge: CS_LAN_PHUONG,
    lastModifiedAt: '2026-10-30T09:15:00.000Z',
    lastModifiedBy: 'CS Lan Phương',
    cheating: true,
  },
  {
    id: 'rf-3005',
    attendanceId: 'att-4205',
    subClassKey: COURSE_IELTS70.subClassKey,
    student: {
      id: 'st-110',
      fullName: 'Đinh Văn E',
      name: 'Đinh Văn E',
      email: 'e.dinh@example.com',
      phone: '0908 901 234',
      hubspotId: '482020',
    },
    course: COURSE_IELTS70,
    redFlagReason: 'Nộp bài Writing trễ 3 buổi liên tiếp',
    totalRedFlag: 2,
    markRedFlagAt: '2026-10-22T06:00:00.000Z',
    createdBy: GV_THANH_HANG,
    status: 'ARCHIVED',
    result: 'Đóng red flag — HV đã ổn định sau meeting phụ huynh.',
    redFlagDeadlineAt: '2026-10-27T03:00:00.000Z',
    actionAt: '2026-10-26T08:00:00.000Z',
    csInCharge: CS_THU_HA,
    lastModifiedAt: '2026-10-26T08:00:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
];

// ─── Tab Xếp bù sau vắng — SectionHVCanXepHocBu (XepBuBinhThuong) listing ────────────

export interface XepHocBuRow {
  id: string;
  student: AssignmentStudent & { phone?: string };
  /** BUỔI VẮNG. */
  oldDate: string;
  oldSessionNumber: number;
  oldSubClassKey: string;
  oldScheduleDataKey: string;
  /** BUỔI BÙ — undefined = chưa xếp (cell '-'). */
  buDate?: string;
  buSessionNumber?: number;
  buScheduleDataKey?: string;
  course: AssignmentCourseRef;
  syllabusCode: string;
  syllabusCodeDescription: string;
  csInCharge: AssignmentPerson;
  /** CS THỰC HIỆN. */
  createdBy: AssignmentPerson;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const XEP_HOC_BU_ROWS: XepHocBuRow[] = [
  {
    id: 'xb-2001',
    student: {
      id: 'st-101',
      fullName: 'Nguyễn Văn An',
      name: 'Nguyễn Văn An',
      email: 'an.nguyen@example.com',
      phone: '0901 234 567',
      hubspotId: '482011',
    },
    oldDate: '2026-10-27T11:30:00.000Z',
    oldSessionNumber: 8,
    oldSubClassKey: COURSE_IELTS60.subClassKey,
    oldScheduleDataKey: 'sch-1024',
    buDate: '2026-11-05T11:30:00.000Z',
    buSessionNumber: 9,
    buScheduleDataKey: 'sch-1027',
    course: COURSE_IELTS60,
    syllabusCode: 'W2-OPINION-ESSAY',
    syllabusCodeDescription: 'Writing Task 2 — Opinion Essay',
    csInCharge: CS_LAN_PHUONG,
    createdBy: CS_LAN_PHUONG,
    lastModifiedAt: '2026-10-30T05:00:00.000Z',
    lastModifiedBy: 'CS Lan Phương',
  },
  {
    id: 'xb-2002',
    student: {
      id: 'st-102',
      fullName: 'Trần Thị Bích',
      name: 'Trần Thị Bích',
      email: 'bich.tran@example.com',
      phone: '0902 345 678',
      hubspotId: '482012',
    },
    oldDate: '2026-10-28T07:00:00.000Z',
    oldSessionNumber: 12,
    oldSubClassKey: COURSE_TOEIC500.subClassKey,
    oldScheduleDataKey: 'sch-0811',
    buDate: '2026-11-07T07:00:00.000Z',
    buSessionNumber: 13,
    buScheduleDataKey: 'sch-0814',
    course: COURSE_TOEIC500,
    syllabusCode: 'L-PART3-SHORT-TALK',
    syllabusCodeDescription: 'Listening Part 3 — Short Talks',
    csInCharge: CS_THU_HA,
    createdBy: CS_QUANG_LINH,
    lastModifiedAt: '2026-10-29T08:30:00.000Z',
    lastModifiedBy: 'CS Quang Linh',
  },
  {
    id: 'xb-2003',
    student: {
      id: 'st-103',
      fullName: 'Đỗ Thanh Trúc',
      name: 'Đỗ Thanh Trúc',
      email: 'truc.do@example.com',
      phone: '0903 456 789',
      hubspotId: '482013',
    },
    oldDate: '2026-10-29T11:00:00.000Z',
    oldSessionNumber: 5,
    oldSubClassKey: COURSE_IELTS70.subClassKey,
    oldScheduleDataKey: 'sch-1102',
    course: COURSE_IELTS70,
    syllabusCode: 'S2-CUE-CARD',
    syllabusCodeDescription: 'Speaking Part 2 — Cue Card',
    csInCharge: CS_LAN_PHUONG,
    createdBy: CS_THU_HA,
    lastModifiedAt: '2026-10-30T02:20:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
  {
    id: 'xb-2004',
    student: {
      id: 'st-105',
      fullName: 'Lê Văn C',
      name: 'Lê Văn C',
      email: 'c.le@example.com',
      phone: '0905 678 901',
      hubspotId: '482015',
    },
    oldDate: '2026-10-30T10:00:00.000Z',
    oldSessionNumber: 3,
    oldSubClassKey: COURSE_SPEAKING_LE.subClassKey,
    oldScheduleDataKey: 'sch-0955',
    course: COURSE_SPEAKING_LE,
    syllabusCode: 'S1-INTRO-HOBBY',
    syllabusCodeDescription: 'Speaking Part 1 — Introduction & Hobby',
    csInCharge: CS_THU_HA,
    createdBy: CS_THU_HA,
    lastModifiedAt: '2026-10-31T01:30:00.000Z',
    lastModifiedBy: 'CS Thu Hà',
  },
];
