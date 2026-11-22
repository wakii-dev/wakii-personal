// Referral-ops program management (chương trình giới thiệu + nhóm người dùng) —
// mock data, port shape 1:1 doltech listing chương trình:
//   program: { id, name, status (UPCOMING|ONGOING|ENDED|EARLY_ENDED), type
//     (PUBLIC|SPECIAL_GROUP), specialGroupName, period {from, to}, discountAmount,
//     rewardAmount, eligibleDay, personalCodeExpiredDay, totalPersonalCodeIssued,
//     totalPersonalCodeCreated, totalPersonalCodePaid, totalGeneralCodePaid,
//     createdAt, createdBy, lastModifiedAt, lastModifiedBy }
//   userGroup: { id, name, totalUser, appliedProgram, createdAt, createdBy,
//     lastModifiedAt, lastModifiedBy }
import type { ProgramStatus, ProgramType } from './referral-ops-constants.js';

export interface ReferralProgram {
  id: string;
  name: string;
  status: ProgramStatus;
  type: ProgramType;
  specialGroupName?: string;
  period: { from: string; to: string };
  discountAmount: number;
  rewardAmount: number;
  /** 'thời gian chờ trả thưởng' (ngày). */
  eligibleDay: number;
  /** 'HSD của mã cá nhân' (ngày). */
  personalCodeExpiredDay: number;
  totalPersonalCodeIssued: number;
  totalPersonalCodeCreated: number;
  totalPersonalCodePaid: number;
  totalGeneralCodePaid: number;
  createdAt: string;
  createdBy: string;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const REFERRAL_PROGRAMS: ReferralProgram[] = [
  {
    id: 'pg-6001',
    name: 'Referral Thu Đông 2026',
    status: 'ONGOING',
    type: 'PUBLIC',
    period: { from: '2026-10-01T00:00:00.000Z', to: '2026-12-31T23:59:59.000Z' },
    discountAmount: 500_000,
    rewardAmount: 1_000_000,
    eligibleDay: 30,
    personalCodeExpiredDay: 60,
    totalPersonalCodeIssued: 420,
    totalPersonalCodeCreated: 156,
    totalPersonalCodePaid: 34,
    totalGeneralCodePaid: 12,
    createdAt: '2026-09-20T02:00:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-10-18T06:30:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
  {
    id: 'pg-6002',
    name: 'Referral ĐH Hoa Sen — Nhóm GV liên kết',
    status: 'ONGOING',
    type: 'SPECIAL_GROUP',
    specialGroupName: 'Nhóm giáo viên ĐH Hoa Sen',
    period: { from: '2026-09-15T00:00:00.000Z', to: '2026-11-15T23:59:59.000Z' },
    discountAmount: 1_000_000,
    rewardAmount: 2_000_000,
    eligibleDay: 45,
    personalCodeExpiredDay: 90,
    totalPersonalCodeIssued: 85,
    totalPersonalCodeCreated: 40,
    totalPersonalCodePaid: 18,
    totalGeneralCodePaid: 3,
    createdAt: '2026-09-01T03:30:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-10-10T01:45:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
  {
    id: 'pg-6003',
    name: 'Referral Hè 2026 — KOL TikTok',
    status: 'ENDED',
    type: 'SPECIAL_GROUP',
    specialGroupName: 'KOL TikTok học tiếng Anh',
    period: { from: '2026-06-01T00:00:00.000Z', to: '2026-08-31T23:59:59.000Z' },
    discountAmount: 300_000,
    rewardAmount: 1_500_000,
    eligibleDay: 30,
    personalCodeExpiredDay: 45,
    totalPersonalCodeIssued: 230,
    totalPersonalCodeCreated: 190,
    totalPersonalCodePaid: 121,
    totalGeneralCodePaid: 46,
    createdAt: '2026-05-15T04:00:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-08-31T23:00:00.000Z',
    lastModifiedBy: 'System',
  },
  {
    id: 'pg-6004',
    name: 'Referral Xuân 2027 — Công khai',
    status: 'UPCOMING',
    type: 'PUBLIC',
    period: { from: '2027-01-05T00:00:00.000Z', to: '2027-03-31T23:59:59.000Z' },
    discountAmount: 500_000,
    rewardAmount: 1_200_000,
    eligibleDay: 30,
    personalCodeExpiredDay: 60,
    totalPersonalCodeIssued: 0,
    totalPersonalCodeCreated: 0,
    totalPersonalCodePaid: 0,
    totalGeneralCodePaid: 0,
    createdAt: '2026-10-20T07:00:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-10-22T02:10:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
];

export interface ReferralUserGroup {
  id: string;
  name: string;
  totalUser: number;
  /** Chương trình đặc biệt đang áp dụng (name) — null nếu chưa áp dụng. */
  appliedProgram?: string;
  createdAt: string;
  createdBy: string;
  lastModifiedAt: string;
  lastModifiedBy: string;
}

export const REFERRAL_USER_GROUPS: ReferralUserGroup[] = [
  {
    id: 'ug-7001',
    name: 'Nhóm giáo viên ĐH Hoa Sen',
    totalUser: 34,
    appliedProgram: 'Referral ĐH Hoa Sen — Nhóm GV liên kết',
    createdAt: '2026-08-28T02:30:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-10-02T05:15:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
  {
    id: 'ug-7002',
    name: 'KOL TikTok học tiếng Anh',
    totalUser: 18,
    createdAt: '2026-09-05T06:00:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-09-05T06:00:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
  {
    id: 'ug-7003',
    name: 'Phụ huynh HV DOL Q.Hai Bà Trưng',
    totalUser: 76,
    createdAt: '2026-09-22T01:45:00.000Z',
    createdBy: 'Admin Referral',
    lastModifiedAt: '2026-10-12T08:20:00.000Z',
    lastModifiedBy: 'Admin Referral',
  },
];
