// Final-test teacher statistic — mock rows, shape mirror doltech
//   useEmployeeStatisticPagedUserFinalTestQuery('TEACHER').content
//   (ListFinalTestEmployeeStatistic + useTableColumn consume):
//   user{userId,name,email,firstLoginAt} · lastActiveAt · lastRedisSync ·
//   noAssignedSkill{WaitingForMark,InMarking,Marked,StudentSubmitted,MarkedForOther}
//   (+Overall tương ứng, +MarkedByOther) · totalAvgTimeMarkedSkill (giây) ·
//   totalSkillLateMoreThan3Days.
// Cùng file: pool teacher cho modal 'Chọn teacher mới' (assign marker — port
// ChangeAssignedTeacherModalContent, GET /course-appsheet/:subClassKey/skills/teachers).
import type { FinalTestSkillName } from './final-test-shared.js';

export interface FinalTestTeacherStatisticRow {
  userId: string;
  name: string;
  email: string;
  firstLoginAt?: string;
  lastActiveAt?: string;
  noAssignedSkillWaitingForMark: number;
  noAssignedSkillOverallWaitingForMark: number;
  noAssignedSkillInMarking: number;
  noAssignedSkillOverallInMarking: number;
  noAssignedSkillMarked: number;
  noAssignedSkillOverallMarked: number;
  noAssignedSkillMarkedByOther: number;
  noAssignedSkillOverallMarkedByOther: number;
  noAssignedSkillStudentSubmitted: number;
  noAssignedSkillOverallStudentSubmitted: number;
  noSkillMarkedForOther: number;
  noSkillOverallMarkedForOther: number;
  /** Giây — 'TIME TRẢ TB'. */
  totalAvgTimeMarkedSkill: number;
  totalSkillLateMoreThan3Days: number;
}

export const FINAL_TEST_TEACHER_STATISTIC: FinalTestTeacherStatisticRow[] = [
  {
    userId: 'gv-01',
    name: 'Nguyễn Thị Hải',
    email: 'hai.nguyen@example.com',
    firstLoginAt: '2024-03-11T02:00:00.000Z',
    lastActiveAt: '2026-10-31T02:15:00.000Z',
    noAssignedSkillWaitingForMark: 3,
    noAssignedSkillOverallWaitingForMark: 1,
    noAssignedSkillInMarking: 2,
    noAssignedSkillOverallInMarking: 0,
    noAssignedSkillMarked: 14,
    noAssignedSkillOverallMarked: 4,
    noAssignedSkillMarkedByOther: 2,
    noAssignedSkillOverallMarkedByOther: 1,
    noAssignedSkillStudentSubmitted: 19,
    noAssignedSkillOverallStudentSubmitted: 5,
    noSkillMarkedForOther: 3,
    noSkillOverallMarkedForOther: 1,
    totalAvgTimeMarkedSkill: 26 * 3600 + 12 * 60,
    totalSkillLateMoreThan3Days: 2,
  },
  {
    userId: 'gv-02',
    name: 'Trần Văn Đức',
    email: 'duc.tran@example.com',
    firstLoginAt: '2024-07-02T01:30:00.000Z',
    lastActiveAt: '2026-10-30T12:40:00.000Z',
    noAssignedSkillWaitingForMark: 5,
    noAssignedSkillOverallWaitingForMark: 2,
    noAssignedSkillInMarking: 1,
    noAssignedSkillOverallInMarking: 1,
    noAssignedSkillMarked: 9,
    noAssignedSkillOverallMarked: 2,
    noAssignedSkillMarkedByOther: 0,
    noAssignedSkillOverallMarkedByOther: 0,
    noAssignedSkillStudentSubmitted: 15,
    noAssignedSkillOverallStudentSubmitted: 4,
    noSkillMarkedForOther: 1,
    noSkillOverallMarkedForOther: 0,
    totalAvgTimeMarkedSkill: 31 * 3600 + 45 * 60,
    totalSkillLateMoreThan3Days: 3,
  },
  {
    userId: 'gv-03',
    name: 'Lê Thu Hà',
    email: 'ha.le@example.com',
    firstLoginAt: '2025-01-20T03:00:00.000Z',
    lastActiveAt: '2026-10-30T08:05:00.000Z',
    noAssignedSkillWaitingForMark: 1,
    noAssignedSkillOverallWaitingForMark: 0,
    noAssignedSkillInMarking: 0,
    noAssignedSkillOverallInMarking: 0,
    noAssignedSkillMarked: 21,
    noAssignedSkillOverallMarked: 6,
    noAssignedSkillMarkedByOther: 4,
    noAssignedSkillOverallMarkedByOther: 2,
    noAssignedSkillStudentSubmitted: 26,
    noAssignedSkillOverallStudentSubmitted: 8,
    noSkillMarkedForOther: 0,
    noSkillOverallMarkedForOther: 0,
    totalAvgTimeMarkedSkill: 19 * 3600 + 30 * 60,
    totalSkillLateMoreThan3Days: 0,
  },
  {
    userId: 'gv-04',
    name: 'Phạm Minh Tuấn',
    email: 'tuan.pham@example.com',
    firstLoginAt: '2025-09-15T09:20:00.000Z',
    lastActiveAt: '2026-10-29T14:22:00.000Z',
    noAssignedSkillWaitingForMark: 2,
    noAssignedSkillOverallWaitingForMark: 1,
    noAssignedSkillInMarking: 1,
    noAssignedSkillOverallInMarking: 0,
    noAssignedSkillMarked: 6,
    noAssignedSkillOverallMarked: 1,
    noAssignedSkillMarkedByOther: 1,
    noAssignedSkillOverallMarkedByOther: 0,
    noAssignedSkillStudentSubmitted: 10,
    noAssignedSkillOverallStudentSubmitted: 2,
    noSkillMarkedForOther: 2,
    noSkillOverallMarkedForOther: 0,
    totalAvgTimeMarkedSkill: 38 * 3600,
    totalSkillLateMoreThan3Days: 4,
  },
];

/** lastRedisSync — meta 'Last updated / Expired after' (top-right actions). */
export const FINAL_TEST_STATISTIC_LAST_REDIS_SYNC = '2026-10-31T03:05:00.000Z';

// ─── Teacher pool cho modal 'Chọn teacher mới' (assign marker) ────────────────

export interface TeacherSkillCandidate {
  teacherId: string;
  skillNames: FinalTestSkillName[];
  teacherInfo: { name: string; email: string; firstLoginAt?: string };
}

export const TEACHER_SKILL_CANDIDATES: TeacherSkillCandidate[] = [
  {
    teacherId: 'gv-01',
    skillNames: ['WRITING', 'SPEAKING', 'OVERALL'],
    teacherInfo: { name: 'Nguyễn Thị Hải', email: 'hai.nguyen@example.com' },
  },
  {
    teacherId: 'gv-02',
    skillNames: ['WRITING', 'OVERALL'],
    teacherInfo: { name: 'Trần Văn Đức', email: 'duc.tran@example.com' },
  },
  {
    teacherId: 'gv-03',
    skillNames: ['SPEAKING', 'OVERALL'],
    teacherInfo: { name: 'Lê Thu Hà', email: 'ha.le@example.com' },
  },
  {
    teacherId: 'gv-04',
    skillNames: ['WRITING', 'SPEAKING'],
    teacherInfo: { name: 'Phạm Minh Tuấn', email: 'tuan.pham@example.com' },
  },
];
