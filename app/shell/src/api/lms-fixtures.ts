// lms-fixtures.ts — FIXTURE LMS DASHBOARD (doltech parity port).
// ⚠️ DAY-1 FALLBACK: LMS service chưa tồn tại ở wakii. Khi `fetchLmsDashboard`
// (api/lms.ts) fail — 404/501/mạng chết — UI rơi về dữ liệu này để demo đầy đủ.
// Shapes mirror 1:1 response của các API doltech my-classes (statistic +
// course-management + student-management) theo đúng fields mà widgets tiêu thụ.
// Khi LMS service land: xoá từng phần khi endpoint thật trả field tương ứng.
import type { LmsDashboardData } from './lms';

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
