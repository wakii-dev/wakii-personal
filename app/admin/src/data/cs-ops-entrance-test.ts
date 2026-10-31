// CS-ops entrance-test dashboard — mock, port shape 1:1 doltech
//   getEntranceOverall / getEntranceTimeToFinishTest / getEntranceTaEcOverall
//   (libs/domains/entrance-test/.../entrance-manager/lib/summarize/overall —
//   OverallSummarizeComponent + TableUserActivityLast3Days consume).
import type { AssignmentPerson } from './assignment-types.js';

export interface EntranceTestOverallStats {
  /** BoxStatisticTrend 'Tổng số bài chờ chấm'. */
  totalWaitingForMark: number;
  /** 'Tổng số bài mới nộp hôm qua'. */
  totalSubmittedYesterday: number;
  /** 'Tổng số bài đang chấm'. */
  totalInMarkingTest: number;
  /** 'Tổng số bài bị hệ thống gỡ'. */
  totalTakenBySystem: number;
  /** Giây — 'Thời gian trả bài trung bình' (convertSecondsToHourAndMin). */
  averageTimeFinishTest: number;
  /** Giây — trung bình kỳ trước (getPercentChange → trendText). */
  averageTimeFinishTestBefore: number;
}

export const ENTRANCE_TEST_OVERALL: EntranceTestOverallStats = {
  totalWaitingForMark: 26,
  totalSubmittedYesterday: 14,
  totalInMarkingTest: 9,
  totalTakenBySystem: 3,
  averageTimeFinishTest: 26 * 3600 + 24 * 60,
  averageTimeFinishTestBefore: 31 * 3600 + 40 * 60,
};

/** TableUserActivityLast3Days item — {name, lastActive, picture}. */
export interface EntranceActivityItem {
  userId: string;
  name: string;
  picture?: string;
  /** ISO — hiển thị fromNow (TableUserActivityLast3Days moment.fromNow). */
  lastActive: string;
  owner: AssignmentPerson;
}

export const ENTRANCE_TM_TA_ACTIVITY: EntranceActivityItem[] = [
  {
    userId: 'ta-01',
    name: 'TA Ngọc Hà',
    lastActive: '2026-10-31T02:30:00.000Z',
    owner: { id: 'ta-01', name: 'TA Ngọc Hà', email: 'ngoc.ha@dolenglish.vn' },
  },
  {
    userId: 'ta-02',
    name: 'TA Quang Linh',
    lastActive: '2026-10-30T10:05:00.000Z',
    owner: { id: 'ta-02', name: 'TA Quang Linh', email: 'quang.linh@dolenglish.vn' },
  },
  {
    userId: 'tm-01',
    name: 'TM Hải Yến',
    lastActive: '2026-10-29T07:45:00.000Z',
    owner: { id: 'tm-01', name: 'TM Hải Yến', email: 'hai.yen@dolenglish.vn' },
  },
];

export const ENTRANCE_EC_ACTIVITY: EntranceActivityItem[] = [
  {
    userId: 'ec-01',
    name: 'EC Minh Thư',
    lastActive: '2026-10-31T01:12:00.000Z',
    owner: { id: 'ec-01', name: 'EC Minh Thư', email: 'minh.thu@dolenglish.vn' },
  },
  {
    userId: 'ec-02',
    name: 'EC Thanh Tùng',
    lastActive: '2026-10-28T04:20:00.000Z',
    owner: { id: 'ec-02', name: 'EC Thanh Tùng', email: 'thanh.tung@dolenglish.vn' },
  },
];
