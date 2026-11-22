// lms-fixtures.ts — FIXTURE LMS DASHBOARD (doltech parity port).
// ⚠️ DAY-1 FALLBACK: LMS service chưa tồn tại ở wakii. Khi `fetchLmsDashboard`
// (api/lms.ts) fail — 404/501/mạng chết — UI rơi về dữ liệu này để demo đầy đủ.
// Shapes mirror 1:1 response của các API doltech my-classes (statistic +
// course-management + student-management) theo đúng fields mà widgets tiêu thụ.
// Khi LMS service land: xoá từng phần khi endpoint thật trả field tương ứng.
import type { LmsCourseDetail, LmsDashboardData } from './lms';

/**
 * FIXTURE_LMS_DASHBOARD — bản chiếu màn hình "Lms Student Dashboard Home" của
 * doltech: 1 khóa đang học (IELTS 5.0 · S1), 1 khóa sắp diễn ra, 1 khóa hoàn
 * thành, entrance form chưa nộp + 1 feedback chưa điền, 2 buổi học gần đây.
 */
export const FIXTURE_LMS_DASHBOARD: LmsDashboardData = {
  existingCourseCheck: {
    existingUpComingCourse: true,
    existingInProgressCourse: true,
    existingCompletedCourse: true,
  },
  statistic: {
    upcomingCourseCount: 1,
    inProgressCoursesStatistics: {
      totalCourse: 1,
      presentAttendancePercentage: 92,
      completedPracticePercentage: 64,
      completedAssignmentPercentage: 78,
    },
    completedCoursesStatistics: {
      totalCourse: 1,
      totalPresentAttendance: 27,
      totalCompletedPractice: 145,
      totalCompletedAssignment: 32,
    },
  },
  userProfile: {
    contact: {
      fullName: 'Nguyễn Văn A',
      email: 'nguyen.van.a@demo.local',
      avatarUrl: '',
      placeHolderAvatarUrl: '',
    },
    studentAvatarInfo: { path: '' },
    completedStatistic: { progressPercentage: 60 },
  },
  inProgressCourseData: [
    {
      course: {
        subClassKey: 'ielts-5.0-s1-hn-08',
        classType: 'NORMAL',
        opDataCourseInfo: {
          program: 'IELTS',
          level: '5.0',
          group: 'offline',
          center: 'S1',
          classDate: ['MONDAY', 'WEDNESDAY', 'FRIDAY'],
        },
      },
      personalizedCourseInfo: { courseName: 'IELTS 5.0 S1 (Thường)' },
      registrationInfo: {
        key: 'reg-2026-001',
        // doltech RegistrationStatusEnum — giá trị tiếng Việt thường (card so khớp trực tiếp)
        status: 'bình thường',
        date: '2026-09-01',
        readOnlyRegistrationStatus: false,
      },
      publishStatus: 'PUBLISHED',
      nextSchedule: {
        date: '2026-11-02',
        startTime: '19:00',
        endTime: '21:00',
        room: '301',
        center: 'S1',
        syllabusCodeProjected: 'IELTS_5_0_S1_STD',
      },
      scheduleData: [
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'EXTRA' },
        { sessionStatus: 'COMPLETED', sessionType: 'CANCEL' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'COMPLETED', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
        { sessionStatus: 'UPCOMING', sessionType: 'STANDARD' },
      ],
      courseStatistic: {
        totalSession: 27,
        totalPassedStandardSession: 11,
        totalPassedExtraSession: 1,
        passedSessionPercentage: 44,
      },
    },
  ],
  reminder: {
    submittedEntranceForm: false,
    unSubmittedFeedbackCourse: {
      program: 'IELTS',
      classType: 'NORMAL',
      level: '4.0',
      opCourseKey: 'ielts-4.0',
      subClassKey: 'ielts-4.0-s1-hn-03',
      teacherEmail: 'teacher@dol.edu.vn',
      group: 'offline',
      skillNames: ['Speaking', 'Listening'],
    },
  },
  studentRecentAttendance: [
    {
      attendanceStatus: 'PRESENT',
      sessionNumber: 11,
      program: 'IELTS',
      level: '5.0',
      date: '2026-10-28',
      subClassKey: 'ielts-5.0-s1-hn-08',
      syllabusCode: 'IELTS_5_0_S1_STD',
      skillNames: ['Speaking', 'Listening'],
      subClassNumber: 1,
    },
    {
      attendanceStatus: 'ABSENT',
      sessionNumber: 10,
      program: 'IELTS',
      level: '5.0',
      date: '2026-10-25',
      subClassKey: 'ielts-5.0-s1-hn-08',
      syllabusCode: 'IELTS_5_0_S1_STD',
      skillNames: ['Writing'],
      subClassNumber: 1,
    },
  ],
};

/**
 * FIXTURE_COURSE_DETAIL — trang chi tiết khóa học (course-detail shell) của
 * doltech: 1 khóa IELTS 5.0 S1 (cùng subClassKey với dashboard fixture để điều
 * hướng từ "Khóa đang học" khớp dữ liệu), syllabus 12 tuần + resource types
 * IeltsSyllabusResourceTypes doltech → menu điều kiện render đầy đủ nhánh IELTS
 * (Assignments / Online tests / Dictation / Vocabulary / Exercises / Sample W/S /
 * AI mock test / Mental model / Materials / Phòng thi ảo / Extra class…).
 */
export const FIXTURE_COURSE_DETAIL: LmsCourseDetail = {
  courseId: 'ielts-5.0-s1-hn-08',
  courseInfo: {
    correctCourseName: 'IELTS 5.0 S1 (Thường)',
    classType: 'NORMAL',
    opDataCourseInfo: {
      key: 'ielts-5.0',
      program: 'IELTS',
      level: '5.0',
      center: 'S1',
      group: 'offline',
      classDate: ['MONDAY', 'WEDNESDAY', 'FRIDAY'],
    },
    opDataSubClassId: {
      skill: 'S/L',
      skillNames: ['Speaking', 'Listening'],
      subClassNumber: 1,
      startDate: '2026-09-14',
      endDate: '2026-11-27',
      correctedCourseStatus: 'IN_PROGRESS',
      room: '301',
    },
    teachers: [
      {
        teacherInfo: {
          name: 'Nguyễn Thị B',
          email: 'nguyen.thi.b@dol.edu.vn',
          picture: '',
        },
      },
      {
        teacherInfo: {
          name: 'Lê Văn C',
          email: 'le.van.c@dol.edu.vn',
          picture: '',
        },
      },
    ],
    students: [
      { name: 'Trần Minh D', email: 'tran.minh.d@demo.local', picture: '' },
      { name: 'Phạm Thu E', email: 'pham.thu.e@demo.local', picture: '' },
      { name: 'Đặng Hoa F', email: 'dang.hoa.f@demo.local', picture: '' },
    ],
    sessionStatistic: {
      totalSession: 27,
      countStandardSessionPassed: 11,
      countExtraSessionPassed: 1,
      sessionPassedPercentage: 44,
    },
    nextSchedule: {
      date: '2026-11-02',
      startTime: '19:00',
      endTime: '21:00',
      room: '301',
      center: 'S1',
    },
    previousSchedule: {
      date: '2026-10-28',
      startTime: '19:00',
      endTime: '21:00',
      room: '301',
      center: 'S1',
    },
    // IeltsSyllabusResourceTypes doltech — driving conditional menu
    syllabusResourceTypes: [
      'ASSIGNMENT',
      'ONLINE_TEST',
      'DICTATION',
      'VOCAB_SET',
      'EXERCISE',
      'SAMPLE',
      'MATERIAL',
      'AI_MOCK_TEST',
      'MENTAL_MODEL',
      'VIRTUAL_EXAM',
    ],
    syllabusWeekMenus: [],
  },
  registrationInfo: {
    registrationStatus: 'bình thường',
    attendanceStatistic: { presentCount: 10, totalCount: 11, presentPercentage: 92 },
    recentSessionPassedAttendance: 11,
  },
  syllabus: {
    weeks: [
      { key: 'week-01', name: 'Tuần 1 · Buổi 1-2: Orientation & Vocabulary', status: 'DONE' },
      { key: 'week-02', name: 'Tuần 2 · Buổi 3-4: Present Simple & Listening Part 1', status: 'DONE' },
      { key: 'week-03', name: 'Tuần 3 · Buổi 5-6: Past Simple & Speaking Part 1', status: 'DONE' },
      { key: 'week-04', name: 'Tuần 4 · Buổi 7-8: Present Perfect & Listening Part 2', status: 'DONE' },
      { key: 'week-05', name: 'Tuần 5 · Buổi 9-10: Writing Task 1 Basics', status: 'DONE' },
      { key: 'week-06', name: 'Tuần 6 · Buổi 11-12: Speaking Part 2 & Dictation', status: 'IN_PROGRESS' },
      { key: 'week-07', name: 'Tuần 7 · Buổi 13-14: Reading Skimming & Scanning', status: 'NOT_OPEN' },
      { key: 'week-08', name: 'Tuần 8 · Buổi 15-16: Listening Part 3 & Vocabulary', status: 'NOT_OPEN' },
      { key: 'week-09', name: 'Tuần 9 · Buổi 17-18: Writing Task 2 Outline', status: 'NOT_OPEN' },
      { key: 'week-10', name: 'Tuần 10 · Buổi 19-20: Speaking Part 3 & Grammar', status: 'NOT_OPEN' },
      { key: 'week-11', name: 'Tuần 11 · Buổi 21-22: Mini Test & Review', status: 'NOT_OPEN' },
      { key: 'week-12', name: 'Tuần 12 · Buổi 23-24: Final Test & Wrap-up', status: 'NOT_OPEN' },
    ],
    totalPractice: 100,
    totalCompletePractice: 64,
    assignment: { totalResources: 18, totalDone: 14 },
  },
};
