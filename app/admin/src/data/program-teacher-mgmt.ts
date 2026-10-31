// Program Director — teacher reward/penalty + course review mock, port 1:1 shapes:
//   teacher-management/shared/apis/bonus-management-api (getTeacherBonusListing content
//   — cột: teacher · khóa normal/rolling đã dạy · khóa normal/rolling đã đánh giá ·
//   tổng bonus)
//   teacher-penalty/listing/hooks/useTeacherPenaltyListingTableColumns (assn chưa/đã
//   duyệt trễ >5 ngày · final chưa/đã chấm trễ >3 ngày · note chưa/đã điền trễ ·
//   tổng tiền phạt · discount · tiền phạt sau discount)
//   course-review/listing/hooks/useCourseReviewAllListingTableColumns (Course · teacher ·
//   Status · Hạng mức · AD/AM duyệt · Extra bonus · Ghi chú · Bonus)
// Label map port từ teacher-management/shared/utils/constants.ts (RANK_DISPLAY_TEXT,
// AM_REVIEW_TEXT) + TableCellContentCourseAssessmentStatus (Chưa/Đang/Đã đánh giá).

export interface TeacherRewardRow {
  teacherUserId: string;
  name: string;
  email: string;
  totalNormalCourse: number;
  totalRollingCourse: number;
  totalNormalCourseHaveBonus: number;
  totalRollingCourseHaveBonus: number;
  totalAmount: number;
}

export const PD_TEACHER_REWARDS: TeacherRewardRow[] = [
  {
    teacherUserId: 'tu-001',
    name: 'GV Hoàng Nam',
    email: 'hoang.nam@doltech.vn',
    totalNormalCourse: 6,
    totalRollingCourse: 2,
    totalNormalCourseHaveBonus: 5,
    totalRollingCourseHaveBonus: 2,
    totalAmount: 3_450_000,
  },
  {
    teacherUserId: 'tu-002',
    name: 'GV Minh Trang',
    email: 'minh.trang@doltech.vn',
    totalNormalCourse: 5,
    totalRollingCourse: 1,
    totalNormalCourseHaveBonus: 4,
    totalRollingCourseHaveBonus: 1,
    totalAmount: 2_150_000,
  },
  {
    teacherUserId: 'tu-003',
    name: 'GV Quang Linh',
    email: 'quang.linh@doltech.vn',
    totalNormalCourse: 3,
    totalRollingCourse: 0,
    totalNormalCourseHaveBonus: 3,
    totalRollingCourseHaveBonus: 0,
    totalAmount: 1_100_000,
  },
  {
    teacherUserId: 'tu-004',
    name: 'GV Thanh Trúc',
    email: 'thanh.truc@doltech.vn',
    totalNormalCourse: 2,
    totalRollingCourse: 1,
    totalNormalCourseHaveBonus: 1,
    totalRollingCourseHaveBonus: 0,
    totalAmount: 450_000,
  },
];

// ─── Teacher penalty (tiền phạt giáo viên) ────────────────────────────────────

export interface PenaltyStatistic {
  total: number;
  totalAmount: number;
}

export interface TeacherPenaltyRow {
  teacherUserId: string;
  name: string;
  email: string;
  assignmentUnapprovedLate: PenaltyStatistic;
  assignmentApprovedLate: PenaltyStatistic;
  finalTestUnmarkedLate: PenaltyStatistic;
  finalTestMarkedLate: PenaltyStatistic;
  studentNoteNotFilledLate: PenaltyStatistic;
  studentNoteFilledLate: PenaltyStatistic;
  totalAmount: number;
  deductedAmount: number;
  haveDiscountApplied: boolean;
  grandAmount: number;
}

export const PD_TEACHER_PENALTIES: TeacherPenaltyRow[] = [
  {
    teacherUserId: 'tu-001',
    name: 'GV Hoàng Nam',
    email: 'hoang.nam@doltech.vn',
    assignmentUnapprovedLate: { total: 4, totalAmount: 400_000 },
    assignmentApprovedLate: { total: 2, totalAmount: 200_000 },
    finalTestUnmarkedLate: { total: 3, totalAmount: 600_000 },
    finalTestMarkedLate: { total: 1, totalAmount: 200_000 },
    studentNoteNotFilledLate: { total: 5, totalAmount: 250_000 },
    studentNoteFilledLate: { total: 2, totalAmount: 100_000 },
    totalAmount: 1_750_000,
    deductedAmount: 300_000,
    haveDiscountApplied: true,
    grandAmount: 1_450_000,
  },
  {
    teacherUserId: 'tu-002',
    name: 'GV Minh Trang',
    email: 'minh.trang@doltech.vn',
    assignmentUnapprovedLate: { total: 1, totalAmount: 100_000 },
    assignmentApprovedLate: { total: 0, totalAmount: 0 },
    finalTestUnmarkedLate: { total: 2, totalAmount: 400_000 },
    finalTestMarkedLate: { total: 0, totalAmount: 0 },
    studentNoteNotFilledLate: { total: 2, totalAmount: 100_000 },
    studentNoteFilledLate: { total: 1, totalAmount: 50_000 },
    totalAmount: 650_000,
    deductedAmount: 0,
    haveDiscountApplied: false,
    grandAmount: 650_000,
  },
  {
    teacherUserId: 'tu-003',
    name: 'GV Quang Linh',
    email: 'quang.linh@doltech.vn',
    assignmentUnapprovedLate: { total: 0, totalAmount: 0 },
    assignmentApprovedLate: { total: 0, totalAmount: 0 },
    finalTestUnmarkedLate: { total: 1, totalAmount: 200_000 },
    finalTestMarkedLate: { total: 2, totalAmount: 400_000 },
    studentNoteNotFilledLate: { total: 0, totalAmount: 0 },
    studentNoteFilledLate: { total: 3, totalAmount: 150_000 },
    totalAmount: 750_000,
    deductedAmount: 250_000,
    haveDiscountApplied: true,
    grandAmount: 500_000,
  },
];

// ─── Course review (Đánh giá khóa học) ────────────────────────────────────────

export type CourseReviewStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
export type CourseReviewRank = 'JUNIOR' | 'GOOD' | 'VERY_GOOD' | 'LINEAR_GOOD';
export type CourseReviewAmReview = 'PERCENT_50' | 'PERCENT_75' | 'PERCENT_100';

/** RANK_DISPLAY_TEXT — port nguyên bản shared/utils/constants.ts. */
export const RANK_DISPLAY_TEXT: Record<CourseReviewRank, string> = {
  JUNIOR: 'Junior → 2tr/1 khóa',
  GOOD: 'Good → 0k',
  VERY_GOOD: 'Very good → 250k/skill',
  LINEAR_GOOD: 'Linear good → 500k/skill',
};

/** AM_REVIEW_TEXT — port nguyên bản. */
export const AM_REVIEW_TEXT: Record<CourseReviewAmReview, string> = {
  PERCENT_50: '50%',
  PERCENT_75: '75%',
  PERCENT_100: '100%',
};

/** TableCellContentCourseAssessmentStatus — status text + màu token. */
export const REVIEW_STATUS_LABEL: Record<CourseReviewStatus, string> = {
  NOT_STARTED: 'Chưa đánh giá',
  IN_PROGRESS: 'Đang đánh giá',
  COMPLETED: 'Đã đánh giá',
};

export const REVIEW_STATUS_COLOR: Record<CourseReviewStatus, string> = {
  NOT_STARTED: 'gray100',
  IN_PROGRESS: 'blue100',
  COMPLETED: 'green100',
};

export interface CourseReviewRow {
  courseReviewId: string;
  subClassKey: string;
  courseName: string;
  opCourseKey: string;
  classType: 'NORMAL' | 'ROLLING';
  subClassNumber: number;
  teacherName: string;
  teacherEmail: string;
  status: CourseReviewStatus;
  rank: CourseReviewRank;
  amReview: CourseReviewAmReview;
  additionAmount: number;
  note: string;
  bonusAmount: number;
}

export const PD_COURSE_REVIEWS: CourseReviewRow[] = [
  {
    courseReviewId: 'cr-101',
    subClassKey: 'ielts60-t35-1900',
    courseName: 'IELTS 6.0 Sơ Cấp — T3&T5 19:00',
    opCourseKey: 'IEL60.1',
    classType: 'NORMAL',
    subClassNumber: 1,
    teacherName: 'GV Hoàng Nam',
    teacherEmail: 'hoang.nam@doltech.vn',
    status: 'COMPLETED',
    rank: 'VERY_GOOD',
    amReview: 'PERCENT_100',
    additionAmount: 500_000,
    note: 'Điểm danh đúng hạn, note HV đầy đủ — duyệt full bonus.',
    bonusAmount: 750_000,
  },
  {
    courseReviewId: 'cr-102',
    subClassKey: 'ielts70-rolling',
    courseName: 'IELTS 7.0 Cấp Tốc — Rolling',
    opCourseKey: 'IEL70.2',
    classType: 'ROLLING',
    subClassNumber: 2,
    teacherName: 'GV Minh Trang',
    teacherEmail: 'minh.trang@doltech.vn',
    status: 'IN_PROGRESS',
    rank: 'GOOD',
    amReview: 'PERCENT_75',
    additionAmount: 0,
    note: 'Chưa chốt bonus skill Speaking.',
    bonusAmount: 250_000,
  },
  {
    courseReviewId: 'cr-103',
    subClassKey: 'toeic500-t7-1400',
    courseName: 'TOEIC 500 Cấp Tốc — T7 14:00',
    opCourseKey: 'TOE500.3',
    classType: 'NORMAL',
    subClassNumber: 3,
    teacherName: 'GV Minh Trang',
    teacherEmail: 'minh.trang@doltech.vn',
    status: 'NOT_STARTED',
    rank: 'GOOD',
    amReview: 'PERCENT_50',
    additionAmount: 0,
    note: '',
    bonusAmount: 0,
  },
  {
    courseReviewId: 'cr-104',
    subClassKey: 'ielts60-cn-1400',
    courseName: 'IELTS 6.0 Sơ Cấp — CN 14:00',
    opCourseKey: 'IEL60.6',
    classType: 'NORMAL',
    subClassNumber: 6,
    teacherName: 'GV Quang Linh',
    teacherEmail: 'quang.linh@doltech.vn',
    status: 'COMPLETED',
    rank: 'LINEAR_GOOD',
    amReview: 'PERCENT_100',
    additionAmount: 1_000_000,
    note: 'Course completed đúng tiến độ — linear good.',
    bonusAmount: 1_250_000,
  },
];

/** formatVnd — ColumnBonusAmount doltech hiển thị '3.450.000' (vi-VN grouping). */
export function formatVnd(amount: number): string {
  return amount.toLocaleString('vi-VN');
}
