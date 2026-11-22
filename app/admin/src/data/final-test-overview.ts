// Final-test overview — mock stats, port shape 1:1 doltech
//   getFinalTestTeacherOverview (TaTMFinalTestOverview consume):
//     lateMoreThan3Days/4Days/7Days + avg thời gian (giây) + normalCourse/rollingCourse
//   getFinalTestTeacherActivity / getFinalTestTaTmActivity (2 bảng hoạt động 3 ngày).
// Wakii chưa có LMS service — mock tĩnh, UI consume như data thật (pattern data/dashboard.ts).

export interface FinalTestOverviewStats {
  lateMoreThan3Days: number;
  lateMoreThan4Days: number;
  lateMoreThan7Days: number;
  /** Giây — 'Thời gian nhận chấm trung bình'. */
  avgTimeToStartMarkingInSeconds: number;
  last7DayAvgTimeToStartMarkingInSeconds: number;
  /** Giây — 'Thời gian chấm trung bình'. */
  avgTimeToMarkedInSeconds: number;
  last7DayAvgTimeToMarkedInSeconds: number;
  /** Giây — 'Thời gian tổng trung bình'. */
  avgTotalTimeToMarkInSeconds: number;
  last7DayAvgTotalTimeToMarkInSeconds: number;
  normalCourse: {
    submittedCount: number;
    inMarkingCount: number;
    markedCount: number;
  };
  rollingCourse: {
    submittedCount: number;
    inMarkingCount: number;
    markedCount: number;
  };
}

export interface FinalTestActivityItem {
  userId: string;
  name: string;
  /** ISO — hiển thị 'fromNow'. */
  lastActiveAt: string;
}

export const FINAL_TEST_OVERVIEW: FinalTestOverviewStats = {
  lateMoreThan3Days: 4,
  lateMoreThan4Days: 2,
  lateMoreThan7Days: 1,
  avgTimeToStartMarkingInSeconds: 7 * 3600 + 12 * 60,
  last7DayAvgTimeToStartMarkingInSeconds: 6 * 3600 + 40 * 60,
  avgTimeToMarkedInSeconds: 26 * 3600 + 48 * 60,
  last7DayAvgTimeToMarkedInSeconds: 28 * 3600 + 5 * 60,
  avgTotalTimeToMarkInSeconds: 34 * 3600,
  last7DayAvgTotalTimeToMarkInSeconds: 31 * 3600 + 30 * 60,
  normalCourse: {
    submittedCount: 12,
    inMarkingCount: 5,
    markedCount: 38,
  },
  rollingCourse: {
    submittedCount: 9,
    inMarkingCount: 3,
    markedCount: 24,
  },
};

export const FINAL_TEST_TEACHER_ACTIVITY: FinalTestActivityItem[] = [
  { userId: 'gv-01', name: 'Nguyễn Thị Hải', lastActiveAt: '2026-10-31T02:15:00.000Z' },
  { userId: 'gv-02', name: 'Trần Văn Đức', lastActiveAt: '2026-10-30T12:40:00.000Z' },
  { userId: 'gv-03', name: 'Lê Thu Hà', lastActiveAt: '2026-10-30T08:05:00.000Z' },
  { userId: 'gv-04', name: 'Phạm Minh Tuấn', lastActiveAt: '2026-10-29T14:22:00.000Z' },
];

export const FINAL_TEST_TATM_ACTIVITY: FinalTestActivityItem[] = [
  { userId: 'ta-01', name: 'Đỗ Thị Mai', lastActiveAt: '2026-10-31T03:30:00.000Z' },
  { userId: 'ta-02', name: 'Vũ Quốc Bảo', lastActiveAt: '2026-10-30T16:10:00.000Z' },
  { userId: 'ta-03', name: 'Hoàng Lan Anh', lastActiveAt: '2026-10-29T10:55:00.000Z' },
];
