// Course mgmt + supply-class + course-detail mock — port 1:1 doltech shapes:
//   center-director/course-management/listing/shared/api/cd-course-management.api
//   (getCenterDirectorCourseManagementPaged content)
//   center-director/course-management/listing/shared/courseManagementListingColumnShared
//   (cột listing: Course name · Status & progress · Study type · Course date · Nơi học ·
//    Publish status · Syllabus Check · Teacher check · Last modified)
//   course-app-sheet/center-director/detail/pages/AppSheetCourseOverview +
//   shared-components/BlockCourseBasicInfo (labels 'Thông tin chung'/'Nơi học'/
//   'Thời gian học'/'Giờ học'/'Số học viên'/'Number of practices'/'Number of assignments')
//   ui/TableExpectedStudent (cột 'HỌC VIÊN' · 'COURSE LẺ' · 'Đã email' · 'STATUS')
//   listing/supply-class/useListingSupplyClassColumn (10 cột dạy thay)

// ─── Course listing (course-mgmt 4 tab: all/in-progress/upcoming/completed) ───

export type CourseStatus = 'IN_PROGRESS' | 'UPCOMING' | 'COMPLETED';
export type PublishStatus = 'PUBLISHED' | 'UNPUBLISHED';
export type TeacherCheckStatus = 'DONE' | 'NOT_YET';

export interface CenterCourseRow {
  subClassKey: string;
  opCourseKey: string;
  courseName: string;
  classType: 'NORMAL' | 'ROLLING';
  status: CourseStatus;
  skill: string;
  subClassNumber: number;
  startDate: string;
  endDate: string;
  studyType: 'Online' | 'Offline';
  center: string;
  room: string;
  publishStatus: PublishStatus;
  syllabusCheck: boolean;
  teacherCheck: TeacherCheckStatus;
  csInCharge: string;
  passedSessionCount: number;
  noOfSessions: number;
  studentCount: number;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const CENTER_COURSES: CenterCourseRow[] = [
  {
    subClassKey: 'ielts60-t35-1900',
    opCourseKey: 'IEL60.1',
    courseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
    classType: 'NORMAL',
    status: 'IN_PROGRESS',
    skill: 'Writing & Speaking',
    subClassNumber: 1,
    startDate: '01/10/2026',
    endDate: '20/12/2026',
    studyType: 'Online',
    center: 'Zoom',
    room: 'Zoom',
    publishStatus: 'PUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'DONE',
    csInCharge: 'CS Thu Hà',
    passedSessionCount: 8,
    noOfSessions: 24,
    studentCount: 12,
    lastModifiedAt: '28/10/2026 09:24',
    lastModifiedBy: 'GV Hoàng Nam',
  },
  {
    subClassKey: 'ielts70-rolling',
    opCourseKey: 'IEL70.2',
    courseName: 'IELTS 7.0 Cấp Tốc — Rolling',
    classType: 'ROLLING',
    status: 'IN_PROGRESS',
    skill: 'Writing',
    subClassNumber: 2,
    startDate: '05/10/2026',
    endDate: '30/11/2026',
    studyType: 'Offline',
    center: 'Cơ sở 1',
    room: 'A301',
    publishStatus: 'PUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'NOT_YET',
    csInCharge: 'CS Thu Hà',
    passedSessionCount: 4,
    noOfSessions: 16,
    studentCount: 8,
    lastModifiedAt: '27/10/2026 15:02',
    lastModifiedBy: 'GV Minh Trang',
  },
  {
    subClassKey: 'toeic500-t7-1400',
    opCourseKey: 'TOE500.3',
    courseName: 'TOEIC 500 Cấp Tốc — T7 14:00',
    classType: 'NORMAL',
    status: 'IN_PROGRESS',
    skill: 'Full 2 skills',
    subClassNumber: 3,
    startDate: '12/10/2026',
    endDate: '10/01/2027',
    studyType: 'Offline',
    center: 'Cơ sở 2',
    room: 'A205',
    publishStatus: 'UNPUBLISHED',
    syllabusCheck: false,
    teacherCheck: 'NOT_YET',
    csInCharge: 'CS Phạm D',
    passedSessionCount: 2,
    noOfSessions: 20,
    studentCount: 15,
    lastModifiedAt: '26/10/2026 11:47',
    lastModifiedBy: 'GV Quang Linh',
  },
  {
    subClassKey: 'ielts50-t35-1930',
    opCourseKey: 'IEL50.4',
    courseName: 'IELTS 5.0 Khởi Động — T3&T5 19:30',
    classType: 'NORMAL',
    status: 'UPCOMING',
    skill: 'Full 4 skills',
    subClassNumber: 4,
    startDate: '05/11/2026',
    endDate: '20/02/2027',
    studyType: 'Online',
    center: 'Zoom',
    room: 'Zoom',
    publishStatus: 'UNPUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'NOT_YET',
    csInCharge: 'CS Thu Hà',
    passedSessionCount: 0,
    noOfSessions: 24,
    studentCount: 10,
    lastModifiedAt: '25/10/2026 18:30',
    lastModifiedBy: 'CS Thu Hà',
  },
  {
    subClassKey: 'sw100-cn-0900',
    opCourseKey: 'SW100.5',
    courseName: 'S/W Communication — CN 09:00',
    classType: 'NORMAL',
    status: 'UPCOMING',
    skill: 'Speaking',
    subClassNumber: 5,
    startDate: '08/11/2026',
    endDate: '15/01/2027',
    studyType: 'Offline',
    center: 'Cơ sở 1',
    room: 'B102',
    publishStatus: 'PUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'DONE',
    csInCharge: 'CS Phạm D',
    passedSessionCount: 0,
    noOfSessions: 12,
    studentCount: 9,
    lastModifiedAt: '24/10/2026 10:12',
    lastModifiedBy: 'CS Phạm D',
  },
  {
    subClassKey: 'ielts60-cn-1400',
    opCourseKey: 'IEL60.6',
    courseName: 'IELTS 6.0 Sơ Cấp — CN 14:00',
    classType: 'NORMAL',
    status: 'COMPLETED',
    skill: 'Writing & Speaking',
    subClassNumber: 6,
    startDate: '01/06/2026',
    endDate: '20/09/2026',
    studyType: 'Offline',
    center: 'Cơ sở 1',
    room: 'B102',
    publishStatus: 'PUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'DONE',
    csInCharge: 'CS Thu Hà',
    passedSessionCount: 24,
    noOfSessions: 24,
    studentCount: 11,
    lastModifiedAt: '21/09/2026 16:40',
    lastModifiedBy: 'GV Hoàng Nam',
  },
  {
    subClassKey: 'toeic700-t24-1800',
    opCourseKey: 'TOE700.7',
    courseName: 'TOEIC 700 Đề Cương — T2&T4 18:00',
    classType: 'NORMAL',
    status: 'COMPLETED',
    skill: 'Full 2 skills',
    subClassNumber: 7,
    startDate: '15/05/2026',
    endDate: '30/08/2026',
    studyType: 'Online',
    center: 'Zoom',
    room: 'Zoom',
    publishStatus: 'PUBLISHED',
    syllabusCheck: true,
    teacherCheck: 'DONE',
    csInCharge: 'CS Phạm D',
    passedSessionCount: 20,
    noOfSessions: 20,
    studentCount: 14,
    lastModifiedAt: '31/08/2026 08:05',
    lastModifiedBy: 'GV Minh Trang',
  },
];

// ─── Course detail (AppSheetCourseOverview + BlockCourseBasicInfo port) ───────

export interface CourseDetailStudent {
  registrationKey: string;
  fullName: string;
  email: string;
  hsObjectId: string;
  /** Cột 'COURSE LẺ' — chỉ khóa rolling. */
  subClassWithCourseStatus?: 'STUDYING' | 'WAITING';
  isSentEmail: boolean;
  /** REGISTRATION_STATUS_CONTENT doltech — label hiển thị sẵn. */
  status: string;
}

export interface CourseDetailSession {
  sessionNumber: number;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  status: 'DONE' | 'UPCOMING';
  attendanceCount: number;
}

export interface CourseTeacherSkill {
  name: string;
  email: string;
  skills: string[];
}

export interface CenterCourseDetail {
  subClassKey: string;
  correctCourseName: string;
  classType: 'NORMAL' | 'ROLLING';
  group: 'IELTS' | 'TOEIC';
  status: CourseStatus;
  subClassNumber: number;
  program: 'IELTS' | 'TOEIC';
  level: string;
  center: string;
  room: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  skillName: string;
  studentCount: number;
  daysOfWeek: string[];
  practiceCount: number;
  assignmentCount: number;
  linkZoom?: string;
  teachers: CourseTeacherSkill[];
  csInCharge: { name: string; email: string };
  students: CourseDetailStudent[];
  sessions: CourseDetailSession[];
  teacherNotes: Array<{
    id: string;
    sessionNumber: number;
    date: string;
    type: 'ATTITUDE' | 'PERFORMANCE';
    studentName: string;
    note: string;
  }>;
}

export const CENTER_COURSE_DETAILS: Record<string, CenterCourseDetail> = {
  'ielts60-t35-1900': {
    subClassKey: 'ielts60-t35-1900',
    correctCourseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
    classType: 'NORMAL',
    group: 'IELTS',
    status: 'IN_PROGRESS',
    subClassNumber: 1,
    program: 'IELTS',
    level: 'IELTS 6.0',
    center: 'Zoom',
    room: 'Zoom',
    startDate: '01/10/2026',
    endDate: '20/12/2026',
    startTime: '19:00',
    endTime: '21:00',
    skillName: 'Writing, Speaking',
    studentCount: 12,
    daysOfWeek: ['Thứ 3', 'Thứ 5'],
    practiceCount: 6,
    assignmentCount: 8,
    linkZoom: 'https://zoom.us/j/ielts60-t35',
    teachers: [
      { name: 'GV Hoàng Nam', email: 'hoang.nam@doltech.vn', skills: ['Writing', 'Speaking'] },
    ],
    csInCharge: { name: 'CS Thu Hà', email: 'thu.ha@doltech.vn' },
    students: [
      { registrationKey: 'reg-01', fullName: 'Nguyễn Văn An', email: 'an.nguyen@example.com', hsObjectId: 'HS-10241', isSentEmail: true, status: 'Bình thường' },
      { registrationKey: 'reg-02', fullName: 'Trần Thị Bích', email: 'bich.tran@example.com', hsObjectId: 'HS-10242', isSentEmail: true, status: 'Bình thường' },
      { registrationKey: 'reg-03', fullName: 'Phạm Thị D', email: 'd.pham@example.com', hsObjectId: 'HS-10243', isSentEmail: false, status: 'Bảo lưu' },
      { registrationKey: 'reg-04', fullName: 'Lê Văn C', email: 'c.le@example.com', hsObjectId: 'HS-10244', isSentEmail: true, status: 'Học song song' },
    ],
    sessions: [
      { sessionNumber: 8, date: '27/10/2026', startTime: '19:00', endTime: '21:00', room: 'Zoom', status: 'DONE', attendanceCount: 10 },
      { sessionNumber: 9, date: '29/10/2026', startTime: '19:00', endTime: '21:00', room: 'Zoom', status: 'DONE', attendanceCount: 12 },
      { sessionNumber: 10, date: '03/11/2026', startTime: '19:00', endTime: '21:00', room: 'Zoom', status: 'UPCOMING', attendanceCount: 0 },
      { sessionNumber: 11, date: '05/11/2026', startTime: '19:00', endTime: '21:00', room: 'Zoom', status: 'UPCOMING', attendanceCount: 0 },
    ],
    teacherNotes: [
      { id: 'note-01', sessionNumber: 9, date: '29/10/2026', type: 'ATTITUDE', studentName: 'Phạm Thị D', note: 'Bảo lưu 1 tuần, nhắc nộp bài week 4 khi quay lại.' },
      { id: 'note-02', sessionNumber: 9, date: '29/10/2026', type: 'PERFORMANCE', studentName: 'Nguyễn Văn An', note: 'Writing task 2 đạt band 6.5 — cần luyện coherence.' },
    ],
  },
  'toeic500-t7-1400': {
    subClassKey: 'toeic500-t7-1400',
    correctCourseName: 'TOEIC 500 Cấp Tốc — T7 14:00',
    classType: 'NORMAL',
    group: 'TOEIC',
    status: 'IN_PROGRESS',
    subClassNumber: 3,
    program: 'TOEIC',
    level: 'TOEIC 500',
    center: 'Cơ sở 2',
    room: 'A205',
    startDate: '12/10/2026',
    endDate: '10/01/2027',
    startTime: '14:00',
    endTime: '16:00',
    skillName: 'Full 2 skills',
    studentCount: 15,
    daysOfWeek: ['Thứ 7'],
    practiceCount: 4,
    assignmentCount: 6,
    teachers: [
      { name: 'GV Minh Trang', email: 'minh.trang@doltech.vn', skills: ['Listening'] },
      { name: 'GV Quang Linh', email: 'quang.linh@doltech.vn', skills: ['Reading'] },
    ],
    csInCharge: { name: 'CS Phạm D', email: 'pham.d@doltech.vn' },
    students: [
      { registrationKey: 'reg-11', fullName: 'Đinh Văn E', email: 'e.dinh@example.com', hsObjectId: 'HS-10311', isSentEmail: true, status: 'Bình thường' },
      { registrationKey: 'reg-12', fullName: 'Bùi Thu Hà', email: 'ha.bui@example.com', hsObjectId: 'HS-10312', isSentEmail: false, status: 'Bình thường' },
    ],
    sessions: [
      { sessionNumber: 2, date: '25/10/2026', startTime: '14:00', endTime: '16:00', room: 'A205', status: 'DONE', attendanceCount: 14 },
      { sessionNumber: 3, date: '01/11/2026', startTime: '14:00', endTime: '16:00', room: 'A205', status: 'UPCOMING', attendanceCount: 0 },
    ],
    teacherNotes: [
      { id: 'note-11', sessionNumber: 2, date: '25/10/2026', type: 'PERFORMANCE', studentName: 'Đinh Văn E', note: 'Part 3-4 còn yếu — giao thêm bài nghe ở nhà.' },
    ],
  },
};

// ─── Supply class — Quản lý dạy thay (10 cột doltech) ─────────────────────────

export interface SupplyClassRow {
  key: string;
  subClassKey: string;
  /** Cột 'Actual Syllabus code' (TableCellContentBuoiHocDate). */
  actualSyllabusCode: string;
  classCodeName: string;
  classType: 'NORMAL' | 'cuốn chiếu';
  subClassId: string;
  sessionStatus: 'STUDYING' | 'UPCOMING' | 'COMPLETED';
  noOfSessions: number;
  passedSessionCount: number;
  sessionNumber: number;
  date: string;
  sessionType: 'MAIN' | 'SUPPLY' | 'EXTRA';
  /** Cột 'Điểm danh' — text hiển thị sẵn (CellContentAttendanceStatus). */
  attendance: string;
  teacherProjected: { name: string; email: string };
  supplyTeacher: { name: string; email: string } | null;
  /** Cột 'Checking' — CellContentCheckingBatThuong (actual). */
  checking: 'BẤT THƯỜNG' | 'BÌNH THƯỜNG' | null;
  projectedActualCheck: string;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const CENTER_SUPPLY_CLASS_ROWS: SupplyClassRow[] = [
  {
    key: 'sch-0814',
    subClassKey: 'toeic500-t7-1400',
    actualSyllabusCode: 'U3-L2 Vocabulary',
    classCodeName: 'TOEIC 500 Cấp Tốc — T7 14:00',
    classType: 'NORMAL',
    subClassId: '3.1',
    sessionStatus: 'STUDYING',
    noOfSessions: 20,
    passedSessionCount: 8,
    sessionNumber: 8,
    date: '13/11/2026',
    sessionType: 'SUPPLY',
    attendance: '12/15 điểm danh',
    teacherProjected: { name: 'GV Quang Linh', email: 'quang.linh@doltech.vn' },
    supplyTeacher: { name: 'GV Minh Trang', email: 'minh.trang@doltech.vn' },
    checking: 'BÌNH THƯỜNG',
    projectedActualCheck: 'Đúng theo projected',
    lastModifiedAt: '13/11/2026 16:02',
    lastModifiedBy: 'GV Minh Trang',
  },
  {
    key: 'sch-1031',
    subClassKey: 'ielts70-rolling',
    actualSyllabusCode: 'U5-HW Writing Task 1',
    classCodeName: 'IELTS 7.0 Cấp Tốc — Rolling',
    classType: 'cuốn chiếu',
    subClassId: '2.1',
    sessionStatus: 'STUDYING',
    noOfSessions: 16,
    passedSessionCount: 4,
    sessionNumber: 5,
    date: '14/11/2026',
    sessionType: 'MAIN',
    attendance: '6/8 điểm danh',
    teacherProjected: { name: 'GV Minh Trang', email: 'minh.trang@doltech.vn' },
    supplyTeacher: null,
    checking: 'BẤT THƯỜNG',
    projectedActualCheck: 'Sai GV điểm danh — cần check lại',
    lastModifiedAt: '14/11/2026 21:10',
    lastModifiedBy: 'GV Minh Trang',
  },
  {
    key: 'sch-1040',
    subClassKey: 'ielts60-cn-1400',
    actualSyllabusCode: 'U8-L1 Speaking Part 2',
    classCodeName: 'IELTS 6.0 Sơ Cấp — CN 14:00',
    classType: 'NORMAL',
    subClassId: '6.1',
    sessionStatus: 'COMPLETED',
    noOfSessions: 24,
    passedSessionCount: 12,
    sessionNumber: 13,
    date: '15/11/2026',
    sessionType: 'SUPPLY',
    attendance: '9/11 điểm danh',
    teacherProjected: { name: 'GV Hoàng Nam', email: 'hoang.nam@doltech.vn' },
    supplyTeacher: { name: 'GV Quang Linh', email: 'quang.linh@doltech.vn' },
    checking: 'BÌNH THƯỜNG',
    projectedActualCheck: 'Đúng theo projected',
    lastModifiedAt: '15/11/2026 17:45',
    lastModifiedBy: 'GV Quang Linh',
  },
  {
    key: 'sch-1026',
    subClassKey: 'ielts60-t35-1900',
    actualSyllabusCode: 'U4-L3 Grammar',
    classCodeName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
    classType: 'NORMAL',
    subClassId: '1.1',
    sessionStatus: 'STUDYING',
    noOfSessions: 24,
    passedSessionCount: 9,
    sessionNumber: 10,
    date: '17/11/2026',
    sessionType: 'EXTRA',
    attendance: 'Chưa điểm danh',
    teacherProjected: { name: 'GV Hoàng Nam', email: 'hoang.nam@doltech.vn' },
    supplyTeacher: null,
    checking: null,
    projectedActualCheck: 'Chưa có dữ liệu actual',
    lastModifiedAt: '16/11/2026 09:30',
    lastModifiedBy: 'CS Thu Hà',
  },
];
