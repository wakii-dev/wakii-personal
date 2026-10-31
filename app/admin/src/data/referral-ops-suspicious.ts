// Referral-ops suspicious activity (hành vi đáng ngờ) — mock data, port shape 1:1
// doltech getAdminReferralSuspiciousActivityListing:
//   record: { id, user { name, phone, email, picture }, type (behavior), note
//     ('Chi tiết hành vi'), createdAt, status (NOT_STARTED|COMPLETED),
//     resolveAction { actionAt, byUser, reason }, relateReferrerUsers }
// Hai listing doltech: by-ec (user là EC) · by-user (user là người dùng thường).
import type { ResolveSuspiciousStatus, SuspiciousBehaviorType } from './referral-ops-constants.js';

export interface SuspiciousPerson {
  name: string;
  phone: string;
  email: string;
}

export interface SuspiciousRelateUser {
  name: string;
  phone: string;
  /** Người giới thiệu tương ứng relate referrer. */
  referrerName: string;
}

export interface ReferralSuspiciousActivity {
  id: string;
  user: SuspiciousPerson;
  type: SuspiciousBehaviorType;
  note: string;
  createdAt: string;
  status: ResolveSuspiciousStatus;
  resolveAction?: { actionAt: string; byUser: string; reason?: string };
  relateReferrerUsers: SuspiciousRelateUser[];
}

/** Tab 'Theo người dùng' (suspicious_activity_by_user). */
export const SUSPICIOUS_BY_USER: ReferralSuspiciousActivity[] = [
  {
    id: 'sa-9001',
    user: { name: 'Nguyễn Hồng Lan', phone: '0903123456', email: 'hong.lan@gmail.com' },
    type: 'PAYMENT_ACCOUNT_SHARED',
    note: '4 học viên đăng ký từ mã của Lan dùng chung 1 số tài khoản Vietcombank 0071000886668',
    createdAt: '2026-10-26T03:30:00.000Z',
    status: 'NOT_STARTED',
    relateReferrerUsers: [
      { name: 'Trần Gia Bảo', phone: '0350111222', referrerName: 'Nguyễn Hồng Lan' },
      { name: 'Ngô Khánh Linh', phone: '0350333444', referrerName: 'Nguyễn Hồng Lan' },
      { name: 'Đặng Quốc Huy', phone: '0350555666', referrerName: 'Nguyễn Hồng Lan' },
    ],
  },
  {
    id: 'sa-9002',
    user: { name: 'Vũ Ngọc Mai', phone: '0978333444', email: 'ngoc.mai@gmail.com' },
    type: 'CODE_USED_UNDER_HOUR',
    note: 'Mã cá nhân MAIREF20 được dùng sau 40 phút kể từ lúc tạo',
    createdAt: '2026-10-25T08:10:00.000Z',
    status: 'COMPLETED',
    resolveAction: {
      actionAt: '2026-10-26T02:40:00.000Z',
      byUser: 'Admin Referral',
      reason: 'Xác nhận hợp lệ — Mai và người được giới thiệu học cùng trung tâm',
    },
    relateReferrerUsers: [{ name: 'Lý Thanh Hà', phone: '0388999000', referrerName: 'Vũ Ngọc Mai' }],
  },
  {
    id: 'sa-9003',
    user: { name: 'Bùi Anh Tuấn', phone: '0398555666', email: 'anh.tuan@gmail.com' },
    type: 'PAYMENT_ACCOUNT_SHARED',
    note: '3 học viên khai cùng số tài khoản MB Bank với người giới thiệu',
    createdAt: '2026-10-27T01:15:00.000Z',
    status: 'NOT_STARTED',
    relateReferrerUsers: [
      { name: 'Phạm Thu Thảo', phone: '0378123456', referrerName: 'Bùi Anh Tuấn' },
      { name: 'Hoàng Minh Sơn', phone: '0378678901', referrerName: 'Bùi Anh Tuấn' },
    ],
  },
];

/** Tab 'Theo EC' (suspicious_activity_by_ec) — user là EC mở mã chung. */
export const SUSPICIOUS_BY_EC: ReferralSuspiciousActivity[] = [
  {
    id: 'sa-9101',
    user: { name: 'EC Minh Thư', phone: '0909123456', email: 'minh.thu@dolenglish.vn' },
    type: 'CODE_USED_UNDER_HOUR',
    note: 'Mã chung ECREAD10 cấp cho EC Minh Thư được dùng sau 55 phút',
    createdAt: '2026-10-26T07:45:00.000Z',
    status: 'NOT_STARTED',
    relateReferrerUsers: [{ name: 'Nguyễn Tiến Dũng', phone: '0364222333', referrerName: 'EC Minh Thư' }],
  },
  {
    id: 'sa-9102',
    user: { name: 'EC Quốc Bảo', phone: '0909678678', email: 'quoc.bao@dolenglish.vn' },
    type: 'PAYMENT_ACCOUNT_SHARED',
    note: '2 học viên đăng ký qua EC Quốc Bảo khai chung tài khoản nhận thưởng',
    createdAt: '2026-10-24T02:20:00.000Z',
    status: 'COMPLETED',
    resolveAction: {
      actionAt: '2026-10-25T04:05:00.000Z',
      byUser: 'Admin Referral',
      reason: 'Hai học viên là anh chị em — duyệt trả thưởng bình thường',
    },
    relateReferrerUsers: [
      { name: 'Đỗ Hải Nam', phone: '0399000111', referrerName: 'EC Quốc Bảo' },
      { name: 'Đỗ Hải Yến', phone: '0399000222', referrerName: 'EC Quốc Bảo' },
    ],
  },
];
