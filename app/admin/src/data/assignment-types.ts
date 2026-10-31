// Assignment correction console — types + label maps + filter options.
// Port 1:1 doltech spec (labels tiếng Việt giữ nguyên):
//   libs/modules/src/lib/course/assignment/ta/utils/TAContants.ts
//     (AssignmentStatus · ASSIGNMENT_STATUS_FILTER_OPTIONS · ASSIGNMENT_TYPE_FILTER_OPTIONS)
//   libs/utils/src/lib/assignment/constants.ts (AssignmentTeacherRatingEnum · RATING_CONTENT_MAPPING)
//   ta/component/listing/base/CellAssignmentCourseInfo.tsx (course status label/color)
//   manage/by-deadline/columns/CellAssignmentStatus.tsx (Đang làm / Hết hạn)
//   ui/lib/shared/components/LMSMyClass/getAssignmentTypeNameAndIcon.tsx (type → tên hiển thị)

// ─── Status vocabulary (doltech AssignmentStatus + AssignmentCorrectionStatusEnum) ──

export type AssignmentCorrectionStatus =
  | 'WAITING_FOR_AI_MARKING'
  | 'PENDING'
  | 'MARKING'
  | 'MARKED'
  | 'IN_APPROVING'
  | 'APPROVED'
  | 'REMOVED'
  | 'WAITING_FOR_RESUBMITTED'
  | 'STUDENT_RATED'
  | 'STUDENT_SEEN';

/** Filter 'Status' tab All — doltech ASSIGNMENT_STATUS_FILTER_OPTIONS (label giữ nguyên). */
export const ASSIGNMENT_STATUS_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { value: 'WAITING_FOR_AI_MARKING', label: 'Chờ AI chấm' },
  { value: 'MARKING', label: 'Đang chấm' },
  { value: 'MARKED', label: 'Chờ duyệt' },
  { value: 'IN_APPROVING', label: 'Đang duyệt' },
  { value: 'APPROVED', label: 'Đã gửi HV' },
] as const;

/** Status filter tab Quản lý deadline — doltech by-deadline/hooks/useFilterOption. */
export const DEADLINE_STATUS_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { value: 'OPENING', label: 'Đang mở' },
  { value: 'CLOSED', label: 'Hết hạn' },
] as const;

/** Doltech waiting-for-approve query status[] + only=MY_COURSE — filter tab 'Bài chờ duyệt'. */
export const WAITING_FOR_APPROVE_STATUSES: readonly AssignmentCorrectionStatus[] = [
  'MARKED',
  'WAITING_FOR_AI_MARKING',
  'PENDING',
  'IN_APPROVING',
  'MARKING',
];

// ─── Assignment type (doltech WritingTaskEnum/SpeakingTaskEnum + display names) ──────

export type AssignmentDisplayType =
  | 'WRITING_TASK_1'
  | 'WRITING_TASK_1_GENERAL'
  | 'WRITING_TASK_2'
  | 'SENTENCE_AND_PARAGRAPH_BUILDING'
  | 'SPEAKING_PART_1'
  | 'SPEAKING_PART_2'
  | 'SPEAKING_PART_3';

/** Filter 'Type' — doltech ASSIGNMENT_TYPE_FILTER_OPTIONS (subset type dùng trong mock). */
export const ASSIGNMENT_TYPE_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { value: 'WRITING_TASK_1', label: 'Writing Task 1 Academic' },
  { value: 'WRITING_TASK_1_GENERAL', label: 'Writing Task 1 General - Letter' },
  { value: 'WRITING_TASK_2', label: 'Writing Task 2 Academic / Paragraph' },
  { value: 'SENTENCE_AND_PARAGRAPH_BUILDING', label: 'Build A Sentence' },
  { value: 'SPEAKING_PART_1', label: 'Speaking Part 1' },
  { value: 'SPEAKING_PART_2', label: 'Speaking Part 2' },
  { value: 'SPEAKING_PART_3', label: 'Speaking Part 3' },
] as const;

/** getAssignmentTypeNameAndIcon — text mapping (wakii không có bộ SystemV2 icons). */
export const ASSIGNMENT_TYPE_NAME: Record<AssignmentDisplayType, string> = {
  WRITING_TASK_1: 'Writing Task 1 Academic',
  WRITING_TASK_1_GENERAL: 'Writing Task 1 General ',
  WRITING_TASK_2: 'Writing Task 2 Academic',
  SENTENCE_AND_PARAGRAPH_BUILDING: 'Build A Sentence/ Paragraph',
  SPEAKING_PART_1: 'Speaking part 1',
  SPEAKING_PART_2: 'Speaking part 2',
  SPEAKING_PART_3: 'Speaking part 3',
};

// ─── Rating (doltech AssignmentTeacherRatingEnum + RATING_CONTENT_MAPPING) ───────────

export type AssignmentRating = 'MARK_7' | 'MARK_8' | 'MARK_9' | 'MARK_10';

export const RATING_CONTENT_MAPPING: Record<AssignmentRating, string> = {
  MARK_7: '7 Điểm',
  MARK_8: '8 Điểm',
  MARK_9: '9 Điểm',
  MARK_10: '10 Điểm',
};

/** assignmentRatingToValue port — 'MARK_8' → 8 (7 = đỏ trong cell Student rating). */
export function assignmentRatingToValue(rating?: AssignmentRating | null): number | null {
  if (!rating) {
    return null;
  }
  return Number(rating.replace('MARK_', ''));
}

// ─── Course (doltech CourseStatusEnum + classType) ───────────────────────────────────

export type CourseStatus = 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';
export type CourseClassType = 'ROLLING' | 'NORMAL';

/** CellAssignmentCourseInfo.getStatusColorAndLabel — label giữ nguyên tiếng Anh. */
export const COURSE_STATUS_LABEL: Record<CourseStatus, string> = {
  UPCOMING: 'Upcoming',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
};

/** CellAssignmentStatus (by-deadline) — Đang làm (blue) / Hết hạn (red). */
export type DeadlineStatus = 'OPENING' | 'CLOSED';
export const DEADLINE_STATUS_LABEL: Record<DeadlineStatus, string> = {
  OPENING: 'Đang làm',
  CLOSED: 'Hết hạn',
};

// ─── People / course refs (shape chung các cell) ─────────────────────────────────────

export interface AssignmentPerson {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export interface AssignmentStudent extends AssignmentPerson {
  /** doltech submittedBy.fullName — tên hiển thị chính. */
  fullName: string;
  hubspotId?: string;
}

export interface AssignmentCourseRef {
  subClassKey: string;
  correctCourseName: string;
  opCourseKey: string;
  classType: CourseClassType;
  subClassNumber?: number;
  /** Rolling skill — hiển thị 'Lẻ .N - WS' (viết tắt in hoa). */
  rollingSkill?: string;
  correctedCourseStatus: CourseStatus;
}

// ─── Tab Tất cả bài assignment / Bài chờ duyệt (get GetAllCorrectionAssignments) ─────

export interface AssignmentCorrection {
  id: string;
  student: AssignmentStudent;
  course: AssignmentCourseRef;
  assignmentName: string;
  assignmentType: AssignmentDisplayType;
  /** ISO — cột 'Ngày HV Nộp' (userAssignment.completedAt, sort mặc định desc). */
  submittedAt: string;
  status: AssignmentCorrectionStatus;
  /** GV được assign (openedUser). */
  teacher: AssignmentPerson;
  /** Người chấm (markingStartedBy). */
  marker?: AssignmentPerson | null;
  /** Người duyệt (inApprovingBy || approvedBy). */
  approver?: AssignmentPerson | null;
  markingCompletedAt?: string | null;
  approvedAt?: string | null;
  removedAt?: string | null;
  removedBy?: AssignmentPerson | null;
  requestResubmittedAt?: string | null;
  studentOpenMarkedAt?: string | null;
  studentRating?: AssignmentRating | null;
  studentRatingAt?: string | null;
  /** only=MY_COURSE — row thuộc queue 'Bài chờ duyệt' (lớp GV đang dạy). */
  myCourse: boolean;
}

// ─── Tab Bài trả trễ (getTeacherAssignmentMarkingStatisticPaged) ─────────────────────

export interface LateMarkingRecord {
  id: string;
  correctionId: string;
  /** Teacher bị drill-down (doltech query theo teacherId). */
  teacherId: string;
  student: AssignmentStudent;
  course: AssignmentCourseRef;
  /** Ngày HV Nộp. */
  submittedAt: string;
  /** Ngày gửi học viên. */
  approvedAt: string;
  approver: AssignmentPerson;
  timeApprovingInSeconds: number;
  marker: AssignmentPerson;
  timeMarkingInSeconds: number;
  timeSentToStudentInSeconds: number;
  /** Số ngày trễ thực tế — tab lọc >3 ngày / >5 ngày theo đây. */
  sentLateDays: number;
}

// ─── Tab Quản lý theo course (getCourseAssignmentStatistic) ──────────────────────────

export interface CourseSkillOpenClose {
  totalWritingCount: number;
  totalSpeakingCount: number;
}

export interface CourseAssignmentStatistic {
  id: string;
  courseInfo: AssignmentCourseRef & {
    studentCount: number;
    /** ISO — lọc 'Start date' (fromDate/toDate của getCourseAssignmentStatistic). */
    startDate?: string;
    openCloseInfo: { total: CourseSkillOpenClose; opening: CourseSkillOpenClose };
  };
  teachers: AssignmentPerson[];
  submitted: { totalWriting: number; totalSpeaking: number };
  sentToStudent: { totalWriting: number; totalSpeaking: number };
  lateMoreThan5Days: { totalWriting: number; totalSpeaking: number };
  general: { avgStudentRating?: number };
}

// ─── Tab Quản lý deadline (getCourseAssignmentManageByDeadline) ──────────────────────

export interface AssignmentByDeadline {
  id: string;
  courseInfo: AssignmentCourseRef;
  name: string;
  assignmentType: AssignmentDisplayType;
  status: DeadlineStatus;
  openedAt: string;
  closedAt: string;
  assignedTeacher: AssignmentPerson;
  stats: { total: number; totalSubmitted: number; totalMarkedApproved: number };
  pendingApprovalCount: number;
}

// ─── Tab Quản lý TA (getTaAssignmentSummarize) ───────────────────────────────────────

export interface TaMarkStatistic {
  total: number;
  writingBuildASentenceCount: number;
  writingTask1Count: number;
  writingTask2Count: number;
  speakingPart1Count: number;
  speakingPart2Count: number;
  speakingPart3Count: number;
}

export interface TaAssignmentSummary {
  id: string;
  userId: string;
  userInfo: AssignmentPerson;
  lastActivityAt: string;
  /** Nhận duyệt. */
  approved: { total: number };
  sentToStudentLowLevel: TaMarkStatistic;
  sentToStudentHighLevel: TaMarkStatistic;
  general: { avgTimeSentToStudentInSeconds?: number; avgStudentRating?: number };
}

/** Header 'Last updated' — lastRedisSync từ row đầu (doltech ManageAssignmentTeacher). */
export const MOCK_LAST_REDIS_SYNC_AT = '2026-10-31T09:12:00.000Z';

// ─── Tab Bài trả trễ — teacher picker + popover top student late ─────────────────────

export interface TeacherAssignmentSummary {
  id: string;
  userId: string;
  userInfo: AssignmentPerson;
  lastActivityAt: string;
  general: { avgStudentRating?: number; lateMoreThan3Days: number; lateMoreThan5Days: number };
}

export interface StudentLateItem {
  student: { fullName: string; avatarUrl?: string };
  lastSubmissionTime: string;
}
