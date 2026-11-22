// API layer LMS của shell — port từ doltech my-classes (lms-student dashboard).
//
// ⚠️ CONTRACT CHỜ: LMS service CHƯA tồn tại ở wakii (chưa có lms-svc/openapi).
// Endpoint dưới đây là dự kiến hợp đồng tương lai — GET /api/lms/v1/dashboard
// trả aggregate mà doltech ghép từ nhiều API (statistic + in-progress courses +
// reminder + recent attendance, xem libs/domains/lms-student my-classes-api).
// Khi service land: giữ nguyên shape LmsDashboardData (UI không đổi), đổi path
// nếu gateway quyết định khác.
//
// FALLBACK DAY-1 (nhiệm vụ WEAVER): fetch fail → FIXTURE_LMS_DASHBOARD
// (lms-fixtures.ts) — UI demo đầy đủ hôm nay, swap sang live khi service có.
// UI render GIỐNG HỆT từ 2 nguồn (một shape duy nhất + cờ `source` cho devtools).
//
// JWT + error envelope do fe-shared ApiClient lo — mirror exam-api.ts
// (timeoutFetch bind lazy cho vi.stubGlobal trong unit test).
import { useQuery } from '@tanstack/react-query';
import { ApiClient } from '@wakii/fe-shared';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { timeoutFetch } from '../api';
import { FIXTURE_COURSE_DETAIL, FIXTURE_LMS_DASHBOARD } from './lms-fixtures';

const LMS_TIMEOUT_MS = 10_000;

export const lmsApi = new ApiClient({
  baseUrl: __API_BASE_URL__,
  tokenStorage: authTokenStorage,
  fetchImpl: timeoutFetch(LMS_TIMEOUT_MS),
});

// ─── Types — mirror doltech response shapes (fields widgets tiêu thụ) ─────────

export interface LmsExistingCourseCheck {
  existingUpComingCourse: boolean;
  existingInProgressCourse: boolean;
  existingCompletedCourse: boolean;
}

export interface LmsCourseStatistic {
  totalCourse: number;
  presentAttendancePercentage: number;
  completedPracticePercentage: number;
  completedAssignmentPercentage: number;
}

export interface LmsCompletedCoursesStatistics {
  totalCourse: number;
  totalPresentAttendance: number;
  totalCompletedPractice: number;
  totalCompletedAssignment: number;
}

export interface LmsDashboardStatistic {
  upcomingCourseCount: number;
  inProgressCoursesStatistics: LmsCourseStatistic;
  completedCoursesStatistics: LmsCompletedCoursesStatistics;
}

export interface LmsUserProfile {
  contact: {
    fullName: string;
    email: string;
    avatarUrl: string;
    placeHolderAvatarUrl: string;
  };
  studentAvatarInfo: { path: string };
  completedStatistic: { progressPercentage: number };
}

export interface LmsScheduleSession {
  sessionStatus: 'UPCOMING' | 'COMPLETED';
  sessionType: 'CANCEL' | 'EXTRA' | 'STANDARD';
}

/** Một khóa đang học — mirror CourseCardStudentViewInProgressClassSmallCard props source. */
export interface LmsStudentCourse {
  course: {
    subClassKey: string;
    classType: 'ROLLING' | 'NORMAL';
    opDataCourseInfo: {
      program: 'IELTS' | 'TOEIC' | 'SAT';
      level: string;
      group: 'offline' | 'online';
      center?: string;
      classDate: string[];
    };
  };
  personalizedCourseInfo: { courseName: string };
  registrationInfo: {
    key?: string;
    status: string;
    date?: string;
    readOnlyRegistrationStatus?: boolean;
  };
  publishStatus: 'PUBLISHED' | 'INCOMPLETE' | 'NO_PUBLISH';
  nextSchedule?: {
    date?: string;
    startTime?: string;
    endTime?: string;
    room?: string;
    center?: string;
    syllabusCodeProjected?: string;
  };
  scheduleData: LmsScheduleSession[];
  courseStatistic: {
    totalSession: number;
    totalPassedStandardSession: number;
    totalPassedExtraSession: number;
    passedSessionPercentage: number;
  };
}

export interface LmsUnsubmittedFeedbackCourse {
  program: string;
  level: string;
  classType: string;
  opCourseKey: string;
  subClassKey: string;
  teacherEmail: string;
  group: string;
  skill?: string;
  skillNames: string[];
}

export interface LmsReminder {
  submittedEntranceForm?: boolean;
  unSubmittedFeedbackCourse?: LmsUnsubmittedFeedbackCourse | null;
}

export interface LmsRecentAttendance {
  attendanceStatus: 'PRESENT' | 'ABSENT';
  sessionNumber: number;
  program: string;
  level: string;
  date: string;
  subClassKey?: string;
  syllabusCode?: string;
  skillNames?: string[];
  subClassNumber?: number;
}

/** Aggregate dashboard — duy nhất shape UI tiêu thụ (live hay fixture như nhau). */
export interface LmsDashboardData {
  existingCourseCheck: LmsExistingCourseCheck;
  statistic: LmsDashboardStatistic;
  userProfile: LmsUserProfile;
  inProgressCourseData: LmsStudentCourse[];
  reminder: LmsReminder;
  studentRecentAttendance: LmsRecentAttendance[];
}

/** Nguồn dữ liệu — 'live' khi LMS service trả OK, 'fixture' khi fetch fail. */
export type LmsDashboardSource = 'live' | 'fixture';

export interface LmsDashboard {
  data: LmsDashboardData;
  source: LmsDashboardSource;
  isPending: boolean;
}

// ─── Fetchers (hợp đồng tương lai — xem header) ───────────────────────────────

export function fetchLmsDashboard(): Promise<LmsDashboardData> {
  return lmsApi.get<LmsDashboardData>('/api/lms/v1/dashboard');
}

// ─── Hook — live-first, fixture fallback ──────────────────────────────────────

/**
 * useLmsDashboard — GỌI endpoint thật trước; lỗi bất kỳ (LMS chưa có = 404/501,
 * gateway chết, mạng) → FIXTURE_LMS_DASHBOARD. `source` cho biết dữ liệu đang
 * đến từ đâu (devtools + test), UI không phân biệt 2 nguồn.
 */
export function useLmsDashboard(): LmsDashboard {
  const query = useQuery({
    queryKey: ['lms-dashboard'],
    queryFn: fetchLmsDashboard,
    retry: false,
    staleTime: 60_000,
  });

  if (query.isPending) {
    return { data: FIXTURE_LMS_DASHBOARD, source: 'fixture', isPending: true };
  }
  if (query.isError || !query.data) {
    return { data: FIXTURE_LMS_DASHBOARD, source: 'fixture', isPending: false };
  }
  return { data: query.data, source: 'live', isPending: false };
}

// ─── Course detail (trang chi tiết khóa học) ──────────────────────────────────
//
// Port doltech lms-student course-detail shell: menu + overview tiêu thụ
// getCourseAppSheetGeneralInfo (courseInfo) + getCourseOverviewSyllabus
// (syllabus). Wakii gộp thành MỘT endpoint hợp đồng tương lai
// GET /api/lms/v1/courses/:courseId/detail — cùng pattern fallback như dashboard.

/** SyllabusResourceType doltech (libs/ui syllabus Card/SyllabusFile) — drives menu điều kiện. */
export const LMS_SYLLABUS_RESOURCE_TYPES = [
  'ASSIGNMENT',
  'EXERCISE',
  'VOCAB_SET',
  'DICTATION',
  'ONLINE_TEST',
  'SAMPLE',
  'AI_MOCK_TEST',
  'SAT_FULL_TEST',
  'SAT_SECTION_TEST',
  'SAT_MODULE_TEST',
  'SAT_MODULE_TEST_MINI',
  'ROADMAP',
  'MATERIAL',
  'TOEIC_FULL_TEST',
  'TOEIC_SKILL_TEST',
  'TOEIC_PRACTICE_TEST',
  'SAT_TEST',
  'TOEIC_ASSIGNMENT',
  'TOEIC_PRACTICE_TEST_MINI',
  'TOEIC_TEST',
  'MENTAL_MODEL',
  'VIRTUAL_EXAM',
] as const;

export type LmsSyllabusResourceType = (typeof LMS_SYLLABUS_RESOURCE_TYPES)[number];

/** Trạng thái 1 tuần syllabus — syllabusIconMapper getSyllabusHomeworkItem doltech. */
export type LmsSyllabusWeekStatus = 'NOT_OPEN' | 'DONE' | 'SUBMITTED' | 'IN_PROGRESS';

/** Một tuần syllabus (syllabus.weeks[i] / syllabusWeekMenus[i] doltech). */
export interface LmsSyllabusWeek {
  key: string;
  name: string;
  status?: LmsSyllabusWeekStatus;
}

/** getCourseOverviewSyllabus doltech — stats tổng hợp luyện tập/assignment. */
export interface LmsCourseSyllabus {
  weeks: LmsSyllabusWeek[];
  totalPractice: number;
  totalCompletePractice: number;
  assignment: { totalResources: number; totalDone: number };
}

/** Teacher của lớp (courseInfo.teachers[].teacherInfo doltech). */
export interface LmsCourseTeacherInfo {
  name: string;
  email: string;
  picture?: string;
}

/** Bạn học (courseInfo.students doltech — SectionOfflineCourseInfo). */
export interface LmsCourseStudentInfo {
  name: string;
  email: string;
  picture?: string;
}

export interface LmsSessionStatistic {
  totalSession: number;
  countStandardSessionPassed: number;
  countExtraSessionPassed: number;
  sessionPassedPercentage: number;
}

/** Lịch một buổi (nextSchedule/previousSchedule doltech). */
export interface LmsCourseScheduleItem {
  date?: string;
  startTime?: string;
  endTime?: string;
  room?: string;
  center?: string;
}

/** courseInfo — getCourseAppSheetGeneralInfo (fields sider + overview tiêu thụ). */
export interface LmsCourseGeneralInfo {
  correctCourseName: string;
  classType: 'ROLLING' | 'NORMAL';
  opDataCourseInfo: {
    key: string;
    program: string;
    level: string;
    center?: string;
    group: 'online' | 'offline';
    classDate?: string[];
  };
  opDataSubClassId: {
    skill?: string;
    skillNames?: string[];
    subClassNumber: number;
    startDate: string;
    endDate: string;
    correctedCourseStatus: 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';
    room?: string;
  };
  teachers: { teacherInfo: LmsCourseTeacherInfo }[];
  students: LmsCourseStudentInfo[];
  sessionStatistic: LmsSessionStatistic;
  nextSchedule?: LmsCourseScheduleItem | null;
  previousSchedule?: LmsCourseScheduleItem | null;
  /** RESOURCE TYPES driving conditional menu (syllabusResourceTypes doltech). */
  syllabusResourceTypes: LmsSyllabusResourceType[];
  /** Menu tuần fallback khi syllabus query chưa trả (syllabusWeekMenus doltech). */
  syllabusWeekMenus: LmsSyllabusWeek[];
}

/** useStudentRegistrationInfo doltech — fields header + overview tiêu thụ. */
export interface LmsCourseRegistrationInfo {
  registrationStatus?: string;
  updateStatusDate?: string;
  attendanceStatistic?: {
    presentCount: number;
    totalCount: number;
    presentPercentage: number;
  };
  recentSessionPassedAttendance?: number;
}

/** Aggregate course detail — duy nhất shape UI tiêu thụ (live hay fixture như nhau). */
export interface LmsCourseDetail {
  courseId: string;
  courseInfo: LmsCourseGeneralInfo;
  registrationInfo: LmsCourseRegistrationInfo;
  syllabus: LmsCourseSyllabus;
}

export type LmsCourseDetailSource = 'live' | 'fixture';

export interface LmsCourseDetailResult {
  data: LmsCourseDetail;
  source: LmsCourseDetailSource;
  isPending: boolean;
}

export function fetchCourseDetail(courseId: string): Promise<LmsCourseDetail> {
  return lmsApi.get<LmsCourseDetail>(`/api/lms/v1/courses/${encodeURIComponent(courseId)}/detail`);
}

/**
 * useCourseDetail — live-first, fixture fallback (same pattern useLmsDashboard):
 * lỗi bất kỳ (LMS chưa có = 404/501, gateway chết, mạng) hoặc courseId rỗng →
 * FIXTURE_COURSE_DETAIL (1 khóa IELTS đầy đủ syllabus weeks + resource types).
 */
export function useCourseDetail(courseId?: string): LmsCourseDetailResult {
  const query = useQuery({
    queryKey: ['lms-course-detail', courseId],
    queryFn: () => fetchCourseDetail(courseId as string),
    enabled: Boolean(courseId),
    retry: false,
    staleTime: 60_000,
  });

  if (!courseId || query.isPending) {
    return { data: FIXTURE_COURSE_DETAIL, source: 'fixture', isPending: Boolean(courseId) };
  }
  if (query.isError || !query.data) {
    return { data: FIXTURE_COURSE_DETAIL, source: 'fixture', isPending: false };
  }
  return { data: query.data, source: 'live', isPending: false };
}
