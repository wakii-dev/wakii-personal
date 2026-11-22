// Entrance marking queue — mock data port 1:1 doltech entrance-test-v2
// (test-marker: waiting-for-mark · marking · marked — statuses + labels tiếng Việt
// giữ nguyên từ EntranceTestStatusOptions / EntranceTestMarkerStatusOptions,
// libs/domains/entrance-test/src/features/data-entry/constants.ts).
// Shape row mirror AdminUserEntranceTestByStatus record: contact (CellContentEntranceTestDealID)
// · company (CellCompany — CompanyEnum) · entranceTest (program/level/duration — CellStrapiCMS)
// · submittedAt / markedAt / markedBy / remarkRequestedBy (extra columns từng page).
// Wakii chưa có entrance service — mock tĩnh, pages consume như data thật.
import type { MarkingCompany } from './marking-company.js';

export type EntranceMarkingStatus =
  | 'SUBMITTED'
  | 'TAKEN_BY_SYSTEM'
  | 'IN_MARKING'
  | 'DONE'
  | 'CS_PLAN_TO_SEND_TO_STUDENT'
  | 'CS_SENT_TO_STUDENT'
  | 'CS_SENT_TO_STUDENT_LATE';

export interface EntranceMarkerPerson {
  id: string;
  name: string;
  email: string;
}

export interface EntranceContact {
  contactId: string;
  firstName: string;
  lastName: string;
  phone?: string;
  email: string;
}

export interface EntranceTestInfo {
  name: string;
  program: string;
  level: string;
  durationInSeconds: number;
}

/** Phần bài cần chấm theo skill (drawer 'Chấm tiếp' — chấm theo part/skill). */
export interface EntranceMarkingPart {
  skill: 'WRITING' | 'SPEAKING';
  part: string;
  /** band GV chấm (0–9, step 0.5) — null khi chưa chấm. */
  band: number | null;
  note?: string;
}

export interface EntranceMarkingRow {
  id: string;
  contact: EntranceContact;
  company: MarkingCompany;
  entranceTest: EntranceTestInfo;
  mode: 'ONLINE' | 'OFFLINE';
  status: EntranceMarkingStatus;
  createdAt: string;
  dueDate?: string;
  submittedAt?: string;
  takenAt?: string;
  /** CellStatusEntranceTestStatusAndProgress — progress 'a/b sections'. */
  progress: { totalSkill: number; submittedSkillCount: number };
  inChargeUser?: EntranceMarkerPerson;
  markedBy?: EntranceMarkerPerson;
  markedAt?: string;
  remarkRequestedBy?: EntranceMarkerPerson;
  parts: EntranceMarkingPart[];
}

// ─── Status vocabulary — port EntranceTestStatusOptions (subset test-marker) ─────────

export interface EntranceStatusOption {
  label: string;
  labelOffline?: string;
  value: EntranceMarkingStatus;
  color: 'gray' | 'blue' | 'yellow' | 'red' | 'green';
}

export const ENTRANCE_STATUS_OPTIONS: EntranceStatusOption[] = [
  { label: 'Chờ chấm', value: 'SUBMITTED', color: 'blue' },
  { label: 'Đang chấm', value: 'IN_MARKING', color: 'blue' },
  { label: 'Đã hết hạn', value: 'DONE', color: 'green' },
  { label: 'Hẹn trả lại', value: 'CS_PLAN_TO_SEND_TO_STUDENT', color: 'yellow' },
  { label: 'Đã trả đúng hạn', value: 'CS_SENT_TO_STUDENT', color: 'green' },
  { label: 'Đã trả trễ hạn', value: 'CS_SENT_TO_STUDENT_LATE', color: 'red' },
];

/** TAKEN_BY_SYSTEM — CellStatus hardcode 'Bị system gỡ' red100 (không nằm options). */
export function entranceStatusOf(row: EntranceMarkingRow): EntranceStatusOption {
  if (row.status === 'TAKEN_BY_SYSTEM') {
    return { label: 'Bị system gỡ', value: 'TAKEN_BY_SYSTEM', color: 'red' };
  }
  return ENTRANCE_STATUS_OPTIONS.find((o) => o.value === row.status) ?? ENTRANCE_STATUS_OPTIONS[0];
}

// ─── People + programs/levels (CellStrapiCMS mock — cascade filter Program → Level) ──

export const EC_MINH_THU: EntranceMarkerPerson = {
  id: 'ec-01',
  name: 'EC Minh Thư',
  email: 'thu.minh@example.com',
};
export const EC_THANH_TRUC: EntranceMarkerPerson = {
  id: 'ec-02',
  name: 'EC Thanh Trúc',
  email: 'truc.thanh@example.com',
};
export const TA_NGOC_HA: EntranceMarkerPerson = {
  id: 'ta-01',
  name: 'TA Ngọc Hà',
  email: 'ha.ngoc@example.com',
};
export const TA_QUANG_LINH: EntranceMarkerPerson = {
  id: 'ta-02',
  name: 'TA Quang Linh',
  email: 'linh.quang@example.com',
};

export const ENTRANCE_PROGRAMS = ['IELTS', 'TOEIC', 'SAT'] as const;

export const ENTRANCE_LEVELS_BY_PROGRAM: Record<string, string[]> = {
  IELTS: ['IELTS 4.0 - 5.0', 'IELTS 5.0 - 6.5', 'IELTS 6.5+'],
  TOEIC: ['TOEIC 350 - 500', 'TOEIC 500+'],
  SAT: ['SAT Foundation', 'SAT Advanced'],
};

const WRITING_PARTS: EntranceMarkingPart[] = [
  { skill: 'WRITING', part: 'Writing Task 1', band: null },
  { skill: 'WRITING', part: 'Writing Task 2', band: null },
];

// ─── Queue 1 — Đang chờ chấm (waiting-for-mark: SUBMITTED + TAKEN_BY_SYSTEM) ─────────

const WAITING_ROWS: EntranceMarkingRow[] = [
  {
    id: 'uet-7101',
    contact: {
      contactId: 'CT-10231',
      firstName: 'Nguyễn',
      lastName: 'Văn An',
      phone: '0901234567',
      email: 'an.nguyen@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
      program: 'IELTS',
      level: 'IELTS 5.0 - 6.5',
      durationInSeconds: 5400,
    },
    mode: 'ONLINE',
    status: 'SUBMITTED',
    createdAt: '2026-10-24T08:00:00.000Z',
    dueDate: '2026-11-04T16:00:00.000Z',
    submittedAt: '2026-10-30T02:15:00.000Z',
    progress: { totalSkill: 4, submittedSkillCount: 4 },
    inChargeUser: EC_MINH_THU,
    parts: [...WRITING_PARTS, { skill: 'SPEAKING', part: 'Speaking Part 1&2&3', band: null }],
  },
  {
    id: 'uet-7102',
    contact: {
      contactId: 'CT-10232',
      firstName: 'Trần',
      lastName: 'Thị Bích',
      phone: '0901234568',
      email: 'bich.tran@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'Entrance Test IELTS 4.0-5.0 — Writing & Speaking',
      program: 'IELTS',
      level: 'IELTS 4.0 - 5.0',
      durationInSeconds: 3600,
    },
    mode: 'ONLINE',
    status: 'SUBMITTED',
    createdAt: '2026-10-25T09:30:00.000Z',
    dueDate: '2026-11-05T16:00:00.000Z',
    submittedAt: '2026-10-29T18:40:00.000Z',
    progress: { totalSkill: 2, submittedSkillCount: 2 },
    inChargeUser: EC_THANH_TRUC,
    parts: [...WRITING_PARTS],
  },
  {
    id: 'uet-7103',
    contact: {
      contactId: 'CT-10233',
      firstName: 'Lê',
      lastName: 'Văn C',
      phone: '0901234569',
      email: 'c.le@example.com',
    },
    company: 'UEF',
    entranceTest: {
      name: 'UEF Placement Test — Full 4 skills',
      program: 'IELTS',
      level: 'IELTS 5.0 - 6.5',
      durationInSeconds: 5400,
    },
    mode: 'OFFLINE',
    status: 'SUBMITTED',
    createdAt: '2026-10-26T10:00:00.000Z',
    submittedAt: '2026-10-28T14:05:00.000Z',
    progress: { totalSkill: 4, submittedSkillCount: 4 },
    inChargeUser: EC_MINH_THU,
    parts: [...WRITING_PARTS, { skill: 'SPEAKING', part: 'Speaking Part 1&2&3', band: null }],
  },
  {
    id: 'uet-7104',
    contact: {
      contactId: 'CT-10234',
      firstName: 'Phạm',
      lastName: 'Thị D',
      email: 'd.pham@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'SAT Diagnostic Test — Full Test',
      program: 'SAT',
      level: 'SAT Foundation',
      durationInSeconds: 8040,
    },
    mode: 'ONLINE',
    status: 'TAKEN_BY_SYSTEM',
    createdAt: '2026-10-20T07:00:00.000Z',
    dueDate: '2026-10-27T16:00:00.000Z',
    submittedAt: '2026-10-26T21:30:00.000Z',
    takenAt: '2026-10-27T09:00:00.000Z',
    progress: { totalSkill: 2, submittedSkillCount: 1 },
    inChargeUser: EC_THANH_TRUC,
    parts: [...WRITING_PARTS],
  },
];

// ─── Queue 2 — Bài đang chấm của tôi (marking: IN_MARKING, markedBy = tôi) ───────────

const IN_MARKING_ROWS: EntranceMarkingRow[] = [
  {
    id: 'uet-7201',
    contact: {
      contactId: 'CT-10301',
      firstName: 'Đỗ',
      lastName: 'Thanh Trúc',
      phone: '0902234567',
      email: 'truc.do@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
      program: 'IELTS',
      level: 'IELTS 5.0 - 6.5',
      durationInSeconds: 5400,
    },
    mode: 'ONLINE',
    status: 'IN_MARKING',
    createdAt: '2026-10-22T08:00:00.000Z',
    dueDate: '2026-11-01T16:00:00.000Z',
    submittedAt: '2026-10-28T10:20:00.000Z',
    progress: { totalSkill: 4, submittedSkillCount: 4 },
    inChargeUser: EC_MINH_THU,
    markedBy: TA_NGOC_HA,
    parts: [
      { skill: 'WRITING', part: 'Writing Task 1', band: 6.0 },
      { skill: 'WRITING', part: 'Writing Task 2', band: null },
      { skill: 'SPEAKING', part: 'Speaking Part 1&2&3', band: null },
    ],
  },
  {
    id: 'uet-7202',
    contact: {
      contactId: 'CT-10302',
      firstName: 'Vũ',
      lastName: 'Ngọc Mai',
      email: 'mai.vu@example.com',
    },
    company: 'UEF',
    entranceTest: {
      name: 'UEF Placement Test — Writing only',
      program: 'TOEIC',
      level: 'TOEIC 350 - 500',
      durationInSeconds: 2700,
    },
    mode: 'OFFLINE',
    status: 'IN_MARKING',
    createdAt: '2026-10-23T09:00:00.000Z',
    submittedAt: '2026-10-27T15:45:00.000Z',
    progress: { totalSkill: 1, submittedSkillCount: 1 },
    inChargeUser: EC_THANH_TRUC,
    markedBy: TA_NGOC_HA,
    parts: [{ skill: 'WRITING', part: 'Writing Task 2', band: null }],
  },
];

// ─── Queue 3 — Đã chấm xong của tôi (marked: DONE + CS_SENT_*) ───────────────────────

const MARKED_ROWS: EntranceMarkingRow[] = [
  {
    id: 'uet-7301',
    contact: {
      contactId: 'CT-10401',
      firstName: 'Hoàng',
      lastName: 'Thị Khanh',
      phone: '0903234567',
      email: 'khanh.hoang@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'Entrance Test IELTS 5.0-6.5 — Full 4 skills',
      program: 'IELTS',
      level: 'IELTS 5.0 - 6.5',
      durationInSeconds: 5400,
    },
    mode: 'ONLINE',
    status: 'CS_SENT_TO_STUDENT',
    createdAt: '2026-10-14T08:00:00.000Z',
    submittedAt: '2026-10-18T09:10:00.000Z',
    progress: { totalSkill: 4, submittedSkillCount: 4 },
    inChargeUser: EC_MINH_THU,
    markedBy: TA_NGOC_HA,
    markedAt: '2026-10-20T14:30:00.000Z',
    parts: [
      { skill: 'WRITING', part: 'Writing Task 1', band: 6.5, note: 'Task achievement tốt.' },
      { skill: 'WRITING', part: 'Writing Task 2', band: 6.0, note: 'Cần mở rộng ý ở body 2.' },
      { skill: 'SPEAKING', part: 'Speaking Part 1&2&3', band: 6.5 },
    ],
  },
  {
    id: 'uet-7302',
    contact: {
      contactId: 'CT-10402',
      firstName: 'Bùi',
      lastName: 'Văn Long',
      email: 'long.bui@example.com',
    },
    company: 'DOL_ENGLISH',
    entranceTest: {
      name: 'Entrance Test IELTS 4.0-5.0 — Writing & Speaking',
      program: 'IELTS',
      level: 'IELTS 4.0 - 5.0',
      durationInSeconds: 3600,
    },
    mode: 'ONLINE',
    status: 'DONE',
    createdAt: '2026-10-15T08:00:00.000Z',
    submittedAt: '2026-10-19T11:00:00.000Z',
    progress: { totalSkill: 2, submittedSkillCount: 2 },
    inChargeUser: EC_THANH_TRUC,
    markedBy: TA_NGOC_HA,
    markedAt: '2026-10-21T16:00:00.000Z',
    remarkRequestedBy: EC_THANH_TRUC,
    parts: [
      { skill: 'WRITING', part: 'Writing Task 1', band: 4.5 },
      { skill: 'WRITING', part: 'Writing Task 2', band: 5.0, note: 'Đủ ý, ngữ pháp còn lỗi cơ bản.' },
    ],
  },
  {
    id: 'uet-7303',
    contact: {
      contactId: 'CT-10403',
      firstName: 'Ngô',
      lastName: 'Quang Huy',
      phone: '0904234567',
      email: 'huy.ngo@example.com',
    },
    company: 'UEF',
    entranceTest: {
      name: 'UEF Placement Test — Full 4 skills',
      program: 'IELTS',
      level: 'IELTS 5.0 - 6.5',
      durationInSeconds: 5400,
    },
    mode: 'OFFLINE',
    status: 'CS_PLAN_TO_SEND_TO_STUDENT',
    createdAt: '2026-10-12T08:00:00.000Z',
    submittedAt: '2026-10-16T10:00:00.000Z',
    progress: { totalSkill: 4, submittedSkillCount: 4 },
    inChargeUser: EC_MINH_THU,
    markedBy: TA_QUANG_LINH,
    markedAt: '2026-10-19T09:20:00.000Z',
    parts: [
      { skill: 'WRITING', part: 'Writing Task 2', band: 6.0 },
      { skill: 'SPEAKING', part: 'Speaking Part 1&2&3', band: 5.5 },
    ],
  },
];

/** Rows cho 1 queue — UI export cả bộ để test/standalone dùng chung. */
export const ENTRANCE_QUEUE_ROWS: EntranceMarkingRow[] = [
  ...WAITING_ROWS,
  ...IN_MARKING_ROWS,
  ...MARKED_ROWS,
];
