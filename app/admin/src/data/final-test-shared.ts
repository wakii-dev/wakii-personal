// Final-test marking console — types + status maps + helpers, port 1:1 doltech:
//   libs/ui/src/lib/final-test/constant/student-final-test-constants.ts
//     (FinalTestSkillProgressStatus + FINAL_TEST_MARKED/SENT_BACK_STATUSES)
//   libs/modules/.../final-test/shared/table-cell/* (row data contract)
//   libs/ui/src/lib/final-test/components/TestProgressButtons.tsx
//     (mapSubmitStatus / mapMarkingStatus + statusHavePen)
//   libs/ui/src/lib/final-test/components/DoTestProgressStatus.tsx (màu theo status)
//   libs/modules/.../final-test/teacher-final-test-constants.ts (filter options)
//   libs/utils/src/lib/{date,number}.ts (secondsToShortTimeString / secondsToHm /
//     getChangePercentage / formatDate DATE_TIME_FORMAT_6)
// Màu: KHÔNG hardcode — UI resolve qua token map ở sections/final-test/shared.tsx.

// ─── Skill + status (port FinalTestSkillProgressStatus) ──────────────────────

export type FinalTestSkillName = 'LISTENING' | 'READING' | 'WRITING' | 'SPEAKING' | 'OVERALL';

export type FinalTestSkillStatus =
  | 'NOT_OPEN'
  | 'NOT_STARTED_YET'
  | 'NOT_STARTED_INPUT'
  | 'IN_PROGRESS'
  | 'DO_INPUT'
  | 'END_INPUT'
  | 'SUBMITTED'
  | 'WAITING_FOR_AI_MARKING'
  | 'WAITING_FOR_AI_GET_ALL_PARTS'
  | 'IN_MARKING'
  | 'IN_MARKING_BACK'
  | 'END_MARKING'
  | 'MARKED'
  | 'STUDENT_SEEN'
  | 'SUBMITTED_DROP'
  | 'EXPIRED'
  | 'BLANK'
  | 'WAITING_FOR_SENT_BACK'
  | 'SENT_TO_STUDENT_BACK'
  | 'SENT_TO_STUDENT'
  | 'REQUEST_RE_SUBMIT';

/** doltech FINAL_TEST_MARKED_STATUSES — tab 'Bài đã chấm lớp của tôi'. */
export const FINAL_TEST_MARKED_STATUSES: FinalTestSkillStatus[] = [
  'END_MARKING',
  'MARKED',
  'STUDENT_SEEN',
  'SENT_TO_STUDENT',
  'SENT_TO_STUDENT_BACK',
];

/** doltech FINAL_TEST_SENT_BACK_STATUSES — tab 'Bài học viên bị trả lại'. */
export const FINAL_TEST_SENT_BACK_STATUSES: FinalTestSkillStatus[] = [
  'REQUEST_RE_SUBMIT',
  'WAITING_FOR_SENT_BACK',
  'SENT_TO_STUDENT_BACK',
];

// ─── Progress status keys (visual) — port mapSubmitStatus / mapMarkingStatus ──

export type ProgressStatusKey =
  | 'chua-mo'
  | 'chua-lam'
  | 'dang-lam'
  | 'da-lam'
  | 'dang-nhap'
  | 'chua-nhap'
  | 'nop-thieu'
  | 'het-hang'
  | 'bo-giay-trang'
  | 'cho-ai-cham'
  | 'nop-lai';

export const SUBMIT_STATUS_KEY: Record<FinalTestSkillStatus, ProgressStatusKey> = {
  NOT_OPEN: 'chua-mo',
  NOT_STARTED_YET: 'chua-lam',
  NOT_STARTED_INPUT: 'chua-nhap',
  IN_PROGRESS: 'dang-lam',
  DO_INPUT: 'dang-nhap',
  END_INPUT: 'dang-nhap',
  SUBMITTED: 'da-lam',
  IN_MARKING: 'da-lam',
  IN_MARKING_BACK: 'da-lam',
  END_MARKING: 'da-lam',
  MARKED: 'da-lam',
  STUDENT_SEEN: 'da-lam',
  SUBMITTED_DROP: 'nop-thieu',
  EXPIRED: 'het-hang',
  BLANK: 'da-lam',
  WAITING_FOR_SENT_BACK: 'da-lam',
  SENT_TO_STUDENT_BACK: 'da-lam',
  WAITING_FOR_AI_MARKING: 'cho-ai-cham',
  WAITING_FOR_AI_GET_ALL_PARTS: 'cho-ai-cham',
  SENT_TO_STUDENT: 'da-lam',
  REQUEST_RE_SUBMIT: 'nop-lai',
};

export const MARKING_STATUS_KEY: Record<FinalTestSkillStatus, ProgressStatusKey> = {
  NOT_OPEN: 'chua-mo',
  NOT_STARTED_YET: 'chua-lam',
  NOT_STARTED_INPUT: 'chua-nhap',
  IN_PROGRESS: 'dang-lam',
  DO_INPUT: 'dang-nhap',
  END_INPUT: 'dang-nhap',
  SUBMITTED: 'chua-mo',
  IN_MARKING: 'dang-lam',
  IN_MARKING_BACK: 'dang-lam',
  END_MARKING: 'da-lam',
  MARKED: 'da-lam',
  STUDENT_SEEN: 'da-lam',
  SUBMITTED_DROP: 'nop-thieu',
  EXPIRED: 'het-hang',
  BLANK: 'bo-giay-trang',
  WAITING_FOR_SENT_BACK: 'dang-lam',
  SENT_TO_STUDENT_BACK: 'da-lam',
  WAITING_FOR_AI_MARKING: 'cho-ai-cham',
  WAITING_FOR_AI_GET_ALL_PARTS: 'cho-ai-cham',
  SENT_TO_STUDENT: 'da-lam',
  REQUEST_RE_SUBMIT: 'nop-lai',
};

/** Label tiếng Việt từng progress key (popover DETAIL + tooltip skill chip). */
export const PROGRESS_STATUS_LABEL: Record<ProgressStatusKey, string> = {
  'chua-mo': 'Chưa mở',
  'chua-lam': 'Chưa làm',
  'dang-lam': 'Đang làm',
  'da-lam': 'Đã làm',
  'dang-nhap': 'Đang nhập',
  'chua-nhap': 'Chưa nhập',
  'nop-thieu': 'Nộp thiếu',
  'het-hang': 'Hết hạn',
  'bo-giay-trang': 'Bỏ giấy trắng',
  'cho-ai-cham': 'Chờ AI chấm',
  'nop-lai': 'Yêu cầu nộp lại',
};

/** doltech statusHavePen — status này render icon variant "có bút" (red dot). */
export const STATUS_HAVE_PEN: FinalTestSkillStatus[] = [
  'SUBMITTED',
  'IN_MARKING',
  'IN_MARKING_BACK',
  'END_MARKING',
  'MARKED',
  'WAITING_FOR_SENT_BACK',
  'SENT_TO_STUDENT_BACK',
  'SENT_TO_STUDENT',
  'BLANK',
];

// ─── Row data contract (mirror doltech getTeacherUserFinalTestListing content) ─

export interface FinalTestStudent {
  fullName: string;
  email: string;
  hsObjectId: string;
  phone?: string;
}

export interface FinalTestCourseInfo {
  classCode: string;
  courseName: string;
  /** course key — subClassId = subClassKey trừ đi key (CellCourseSheetFinalTestCourseInfo). */
  key: string;
  subClassId: string;
  classType: 'NORMAL' | 'ROLLING';
  level: string;
  startDate: string;
  endDate: string;
  status: 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';
}

export interface FinalTestInfo {
  name: string;
  level: string;
  skillCount: number;
  /** Giây — cell TEST hiển thị qua formatSecondToMinutes. */
  durationInSeconds: number;
}

export interface AssignedTeacher {
  id: string;
  name: string;
  email: string;
  skills: FinalTestSkillName[];
}

export interface FinalTestOpenSkill {
  skillName: FinalTestSkillName;
  status: FinalTestSkillStatus;
  /** Trạng thái phía chấm bài — MARKING_MODE ưu tiên cột này. */
  markingStatus?: FinalTestSkillStatus;
  markedAt?: string | null;
  inReSubmitMode?: boolean;
  confirmLeaveBlank?: boolean;
  teacherInfo?: { name: string } | null;
}

/** Một dòng bảng user-final-test — hợp đồng duy nhất cho 4 queue. */
export interface UserFinalTestRow {
  id: string;
  student: FinalTestStudent;
  course: FinalTestCourseInfo;
  finalTest: FinalTestInfo;
  mode: 'ONLINE' | 'OFFLINE';
  status: FinalTestSkillStatus;
  /** ISO — 'Due date' trong cell TEST STATUS. */
  deadline?: string;
  skillNames: FinalTestSkillName[];
  openSkills: FinalTestOpenSkill[];
  /** ISO — cột 'AI chấm xong' (waiting-for-mark). */
  markingCompletedByAIAtAndOverallAt?: string;
  /** ISO — cột 'NGÀY NHẬN CHẤM' (in-marking). */
  markingStartedAt?: string;
  /** ISO — cột 'NGÀY GỬI HV' (marked; fallback openSkills[].markedAt). */
  markedAt?: string;
  assignedTeachers: AssignedTeacher[];
  progressStatistic?: { isAllSubmitted: boolean };
}

// ─── Filter options (port teacher-final-test-constants.ts) ────────────────────

export interface FilterOption {
  label: string;
  value: string | null;
}

export const FINAL_TEST_SKILL_FILTER_OPTIONS: FilterOption[] = [
  { label: 'All', value: null },
  { label: 'Reading', value: 'READING' },
  { label: 'Listening', value: 'LISTENING' },
  { label: 'Writing', value: 'WRITING' },
  { label: 'Speaking', value: 'SPEAKING' },
  { label: 'Overall', value: 'OVERALL' },
];

export const FINAL_TEST_MODE_FILTER_OPTIONS: FilterOption[] = [
  { label: 'All', value: null },
  { label: 'Online', value: 'ONLINE' },
  { label: 'Offline', value: 'OFFLINE' },
];

// ─── Queue ids ────────────────────────────────────────────────────────────────

export type FinalTestQueueId = 'waiting-for-mark' | 'in-marking' | 'marked' | 'request-re-submit';

// ─── Helpers (port doltech utils — display-only) ──────────────────────────────

/** secondsToShortTimeString — '3d 4h' / '2h 15m' / '5m 30s' (cột time-diff). */
export function secondsToShortTimeString(seconds: number): string {
  const roundSeconds = Math.round(seconds);
  const minutes = Math.floor(roundSeconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const weeks = Math.floor(days / 7);
  const months = Math.floor(weeks / 4);
  const years = Math.floor(months / 12);
  if (years > 0) {
    return `${years}y ${months % 12 > 0 ? `${months % 12}mo` : ''}`.trim();
  }
  if (months > 0) {
    return `${months}mo ${weeks % 4 > 0 ? `${weeks % 4}w` : ''}`.trim();
  }
  if (weeks > 0) {
    return `${weeks}w ${days % 7 > 0 ? `${days % 7}d` : ''}`.trim();
  }
  if (days > 0) {
    return `${days}d ${hours % 24 > 0 ? `${hours % 24}h` : ''}`.trim();
  }
  if (hours > 0) {
    return `${hours}h ${minutes % 60 > 0 ? `${minutes % 60}m` : ''}`.trim();
  }
  if (minutes > 0) {
    return `${minutes}m ${roundSeconds % 60}s`;
  }
  return `${roundSeconds}s`;
}

/** secondsToHm — '2h30m' / '0h' (overview tốc độ chấm). */
export function secondsToHm(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const hDisplay = h > 0 ? `${h}h` : '';
  const mDisplay = m > 0 ? `${m}m` : '';
  if (hDisplay === '' && mDisplay === '') {
    return '0h';
  }
  return hDisplay + mDisplay;
}

/** getChangePercentage — % chênh lệch (overview trend), làm tròn nguyên. */
export function getChangePercentage(first: number | undefined, last: number | undefined): number {
  const f = first || 0;
  const l = last || 0;
  if (f === 0 || l === 0) {
    return 0;
  }
  return Math.round(((l - f) / f) * 100);
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** formatDate DATE_TIME_FORMAT_6 — 'HH:mm, MMM DD, yyyy' (moment en locale). */
export function formatDateTime6(iso: string | undefined): string {
  if (!iso) {
    return 'N/A';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return 'N/A';
  }
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}, ${MONTHS_EN[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
}

/** formatDate DATE_FORMAT — 'DD/MM/YYYY' (cell Start/End course). */
export function formatDateDMY(value: string | undefined): string {
  return value ?? 'N/A';
}

/** getPeriodTime — time-diff '3d 4h' + cờ nên highlight (quá 1 ngày). */
export function getPeriodTime(iso: string | undefined): {
  message?: string;
  shouldHighlight?: boolean;
} {
  if (!iso) {
    return {};
  }
  const diffSeconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  const message = secondsToShortTimeString(diffSeconds);
  return diffSeconds > 86_400 ? { message, shouldHighlight: true } : { message };
}

/** formatSecondToMinutes — cell TEST 'XXm' (duration). */
export function formatSecondToMinutes(seconds: number): string {
  return String(Math.ceil(seconds / 60));
}
