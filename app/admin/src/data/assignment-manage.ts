// Mock manage tables — tab 'Quản lý theo course' + 'Quản lý deadline' + 'Quản lý TA'.
// Shapes mirror doltech API payload từng query:
//   getCourseAssignmentStatistic (by-course/useTableColumns.tsx)
//   getCourseAssignmentManageByDeadline (by-deadline/hooks/useTableColumns.tsx)
//   getTaAssignmentSummarize (manage-ta/useTableColumns.tsx)
import type {
  AssignmentByDeadline,
  AssignmentDisplayType,
  CourseAssignmentStatistic,
  DeadlineStatus,
  TaAssignmentSummary,
  TaMarkStatistic,
} from './assignment-types.js';
import {
  COURSE_IELTS60,
  COURSE_IELTS60_COMPLETED,
  COURSE_IELTS70_ROLLING,
  COURSE_TOEIC500,
  MOCK_TEACHERS,
} from './assignment-corrections.js';

// ─── Quản lý theo course (4 khóa — W/S counters theo đúng công thức doltech) ─────────

const taLan = { id: 'ta-01', name: 'TA Lan Anh', email: 'lan.anh@doltech.vn' };
const taDuc = { id: 'ta-02', name: 'TA Minh Đức', email: 'minh.duc@doltech.vn' };

export const MOCK_COURSE_ASSIGNMENT_STATISTIC: CourseAssignmentStatistic[] = [
  {
    id: 'cs-01',
    courseInfo: {
      ...COURSE_IELTS60,
      studentCount: 12,
      startDate: '2026-10-01T00:00:00.000Z',
      openCloseInfo: {
        total: { totalWritingCount: 8, totalSpeakingCount: 6 },
        opening: { totalWritingCount: 5, totalSpeakingCount: 4 },
      },
    },
    teachers: [MOCK_TEACHERS[0]],
    submitted: { totalWriting: 42, totalSpeaking: 30 },
    sentToStudent: { totalWriting: 36, totalSpeaking: 27 },
    lateMoreThan5Days: { totalWriting: 3, totalSpeaking: 1 },
    general: { avgStudentRating: 8.4 },
  },
  {
    id: 'cs-02',
    courseInfo: {
      ...COURSE_IELTS70_ROLLING,
      studentCount: 8,
      startDate: '2026-10-01T00:00:00.000Z',
      openCloseInfo: {
        total: { totalWritingCount: 10, totalSpeakingCount: 9 },
        opening: { totalWritingCount: 6, totalSpeakingCount: 6 },
      },
    },
    teachers: [MOCK_TEACHERS[1], MOCK_TEACHERS[2]],
    submitted: { totalWriting: 38, totalSpeaking: 33 },
    sentToStudent: { totalWriting: 30, totalSpeaking: 29 },
    lateMoreThan5Days: { totalWriting: 5, totalSpeaking: 2 },
    general: { avgStudentRating: 7.8 },
  },
  {
    id: 'cs-03',
    courseInfo: {
      ...COURSE_TOEIC500,
      studentCount: 15,
      startDate: '2026-10-01T00:00:00.000Z',
      openCloseInfo: {
        total: { totalWritingCount: 4, totalSpeakingCount: 8 },
        opening: { totalWritingCount: 2, totalSpeakingCount: 5 },
      },
    },
    teachers: [MOCK_TEACHERS[0]],
    submitted: { totalWriting: 24, totalSpeaking: 51 },
    sentToStudent: { totalWriting: 20, totalSpeaking: 44 },
    lateMoreThan5Days: { totalWriting: 0, totalSpeaking: 4 },
    general: { avgStudentRating: 8.1 },
  },
  {
    id: 'cs-04',
    courseInfo: {
      ...COURSE_IELTS60_COMPLETED,
      studentCount: 10,
      startDate: '2026-09-01T00:00:00.000Z',
      openCloseInfo: {
        total: { totalWritingCount: 0, totalSpeakingCount: 0 },
        opening: { totalWritingCount: 0, totalSpeakingCount: 0 },
      },
    },
    teachers: [MOCK_TEACHERS[2]],
    submitted: { totalWriting: 0, totalSpeaking: 0 },
    sentToStudent: { totalWriting: 0, totalSpeaking: 0 },
    lateMoreThan5Days: { totalWriting: 0, totalSpeaking: 0 },
    general: { avgStudentRating: undefined },
  },
];

// ─── Quản lý deadline (5 assignment — OPENING/CLOSED mix) ────────────────────────────

const deadline = (
  id: string,
  courseInfo: AssignmentByDeadline['courseInfo'],
  name: string,
  assignmentType: AssignmentDisplayType,
  status: DeadlineStatus,
  openedAt: string,
  closedAt: string,
  assignedTeacherIndex: number,
  stats: AssignmentByDeadline['stats'],
  pendingApprovalCount: number,
): AssignmentByDeadline => ({
  id,
  courseInfo,
  name,
  assignmentType,
  status,
  openedAt,
  closedAt,
  assignedTeacher: MOCK_TEACHERS[assignedTeacherIndex],
  stats,
  pendingApprovalCount,
});

export const MOCK_ASSIGNMENT_BY_DEADLINE: AssignmentByDeadline[] = [
  deadline(
    'dl-01',
    COURSE_IELTS60,
    'Writing Task 2 — Opinion Essay',
    'WRITING_TASK_2',
    'OPENING',
    '2026-10-20T00:00:00.000Z',
    '2026-11-05T23:59:00.000Z',
    0,
    { total: 12, totalSubmitted: 9, totalMarkedApproved: 6 },
    2,
  ),
  deadline(
    'dl-02',
    COURSE_IELTS60,
    'Speaking Part 1 — Introduction',
    'SPEAKING_PART_1',
    'OPENING',
    '2026-10-22T00:00:00.000Z',
    '2026-11-10T23:59:00.000Z',
    0,
    { total: 12, totalSubmitted: 7, totalMarkedApproved: 4 },
    1,
  ),
  deadline(
    'dl-03',
    COURSE_IELTS70_ROLLING,
    'Writing Task 1 Academic — Line Graph',
    'WRITING_TASK_1',
    'CLOSED',
    '2026-09-25T00:00:00.000Z',
    '2026-10-10T23:59:00.000Z',
    1,
    { total: 8, totalSubmitted: 8, totalMarkedApproved: 5 },
    0,
  ),
  deadline(
    'dl-04',
    COURSE_TOEIC500,
    'Build A Sentence — Unit 8',
    'SENTENCE_AND_PARAGRAPH_BUILDING',
    'CLOSED',
    '2026-09-28T00:00:00.000Z',
    '2026-10-12T23:59:00.000Z',
    2,
    { total: 15, totalSubmitted: 13, totalMarkedApproved: 13 },
    0,
  ),
  deadline(
    'dl-05',
    COURSE_TOEIC500,
    'Speaking Part 2 — Describe a Person',
    'SPEAKING_PART_2',
    'OPENING',
    '2026-10-25T00:00:00.000Z',
    '2026-11-12T23:59:00.000Z',
    2,
    { total: 15, totalSubmitted: 5, totalMarkedApproved: 3 },
    2,
  ),
];

// ─── Quản lý TA (4 TA — Mark statistic B/W1/W2 + S1/S2/S3) ───────────────────────────

const markStat = (
  total: number,
  b: number,
  w1: number,
  w2: number,
  s1: number,
  s2: number,
  s3: number,
): TaMarkStatistic => ({
  total,
  writingBuildASentenceCount: b,
  writingTask1Count: w1,
  writingTask2Count: w2,
  speakingPart1Count: s1,
  speakingPart2Count: s2,
  speakingPart3Count: s3,
});

export const MOCK_TA_SUMMARIES: TaAssignmentSummary[] = [
  {
    id: 'ta-sum-01',
    userId: 'ta-01',
    userInfo: taLan,
    lastActivityAt: '2026-10-31T09:00:00.000Z',
    approved: { total: 48 },
    sentToStudentLowLevel: markStat(21, 3, 8, 6, 2, 1, 1),
    sentToStudentHighLevel: markStat(27, 0, 9, 12, 3, 2, 1),
    general: { avgTimeSentToStudentInSeconds: 5_200, avgStudentRating: 8.6 },
  },
  {
    id: 'ta-sum-02',
    userId: 'ta-02',
    userInfo: taDuc,
    lastActivityAt: '2026-10-31T08:15:00.000Z',
    approved: { total: 35 },
    sentToStudentLowLevel: markStat(15, 6, 4, 3, 1, 1, 0),
    sentToStudentHighLevel: markStat(20, 0, 7, 9, 2, 2, 0),
    general: { avgTimeSentToStudentInSeconds: 9_800, avgStudentRating: 7.4 },
  },
  {
    id: 'ta-sum-03',
    userId: 'ta-03',
    userInfo: { id: 'ta-03', name: 'TA Ngọc Hà', email: 'ngoc.ha@doltech.vn' },
    lastActivityAt: '2026-10-31T09:20:00.000Z',
    approved: { total: 52 },
    sentToStudentLowLevel: markStat(18, 2, 7, 7, 1, 1, 0),
    sentToStudentHighLevel: markStat(34, 0, 12, 16, 3, 2, 1),
    general: { avgTimeSentToStudentInSeconds: 3_900, avgStudentRating: 9.1 },
  },
  {
    id: 'ta-sum-04',
    userId: 'ta-04',
    userInfo: { id: 'ta-04', name: 'TA Quang Linh', email: 'quang.linh@doltech.vn' },
    lastActivityAt: '2026-10-28T15:45:00.000Z',
    approved: { total: 0 },
    sentToStudentLowLevel: markStat(0, 0, 0, 0, 0, 0, 0),
    sentToStudentHighLevel: markStat(0, 0, 0, 0, 0, 0, 0),
    general: { avgTimeSentToStudentInSeconds: undefined, avgStudentRating: undefined },
  },
];
