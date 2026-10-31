// Referral-ops identity card (định danh) — mock data, port shape 1:1 doltech
// getUserIdentityCardWaitingForApproval / getUserIdentityCardDetail:
//   record: { id, referrerUser { name, phone, email, dob, gender, job, note,
//     relatedJobInfo, jobVerified, createdAt }, name/dob/gender trên CCCD,
//     frontImage/backImage, createdAt, status, currentAction { byUser, actionAt,
//     reason }, canCancelApproval, rejectHistories }
// Wakii chưa có referral service — mock tĩnh (pattern data/cs-ops-*.ts).
import type {
  GenderType,
  IdentityCardStatus,
  JobType,
  RejectedIdentityCardReason,
} from './referral-ops-constants.js';

export interface ReferrerUserInfo {
  name: string;
  phone: string;
  email: string;
  dob: string;
  gender: GenderType;
  job: JobType;
  /** 'lý do tham gia' — note khi đăng ký. */
  note: string;
  /** 'nghề nghiệp/công ty' — trường học/công ty kèm (relatedJobInfo). */
  relatedJobInfo: string;
  jobVerified: boolean;
  createdAt: string;
}

export interface IdentityCardActionInfo {
  byUser: string;
  actionAt: string;
  reason?: RejectedIdentityCardReason;
}

export interface ReferralIdentityCard {
  id: string;
  referrerUser: ReferrerUserInfo;
  /** Thông tin user NHẬP trên CCCD (so khớp với referrerUser khi duyệt). */
  cardName: string;
  cardDob: string;
  cardGender: GenderType;
  frontImage: string;
  backImage: string;
  createdAt: string;
  status: IdentityCardStatus;
  currentAction?: IdentityCardActionInfo;
  canCancelApproval?: boolean;
  /** 'lịch sử từ chối' (drawer Đã duyệt — RejectIcHistoryItem). */
  rejectHistories?: IdentityCardActionInfo[];
}

const REFERRER_LAN = {
  name: 'Nguyễn Hồng Lan',
  phone: '0903123456',
  email: 'hong.lan@gmail.com',
  dob: '1995-04-12',
  gender: 'FEMALE',
  job: 'WORKER',
  note: 'Muốn giới thiệu bạn bè học IELTS để nhận thưởng',
  relatedJobInfo: 'Công ty FPT Software',
  jobVerified: true,
  createdAt: '2026-10-02T03:10:00.000Z',
} as const;

const REFERRER_TUAN = {
  name: 'Trần Quốc Tuấn',
  phone: '0912777888',
  email: 'quoc.tuan@outlook.com',
  dob: '1998-11-30',
  gender: 'MALE',
  job: 'STUDENT',
  note: 'Sinh viên BUH, giới thiệu lớp bạn cùng trường',
  relatedJobInfo: 'ĐH Kinh doanh & Công nghệ HN',
  jobVerified: true,
  createdAt: '2026-10-05T09:40:00.000Z',
} as const;

const REFERRER_THANH = {
  name: 'Lê Thu Thanh',
  phone: '0356888999',
  email: 'thu.thanh.kol@dolenglish.vn',
  dob: '2000-02-18',
  gender: 'FEMALE',
  job: 'KOL',
  note: 'KOL TikTok học tiếng Anh — hợp tác content giới thiệu khóa học',
  relatedJobInfo: 'TikTok @thanhlearns',
  jobVerified: false,
  createdAt: '2026-10-08T02:20:00.000Z',
} as const;

/** Tab 'Chờ duyệt' (waiting_for_approval_identify_account_management). */
export const IDENTITY_CARDS_WAITING: ReferralIdentityCard[] = [
  {
    id: 'ic-5001',
    referrerUser: { ...REFERRER_LAN },
    cardName: 'Nguyễn Hồng Lan',
    cardDob: '1995-04-12',
    cardGender: 'FEMALE',
    frontImage: 'cccd-front-ic-5001.jpg',
    backImage: 'cccd-back-ic-5001.jpg',
    createdAt: '2026-10-20T04:05:00.000Z',
    status: 'WAITING_FOR_APPROVAL',
  },
  {
    id: 'ic-5002',
    referrerUser: { ...REFERRER_TUAN },
    cardName: 'Trần Quốc Tuấn',
    cardDob: '1998-11-30',
    cardGender: 'MALE',
    frontImage: 'cccd-front-ic-5002.jpg',
    backImage: 'cccd-back-ic-5002.jpg',
    createdAt: '2026-10-21T07:15:00.000Z',
    status: 'WAITING_FOR_APPROVAL',
  },
  {
    id: 'ic-5003',
    referrerUser: { ...REFERRER_THANH },
    cardName: 'Lê Thu Thanh',
    cardDob: '2000-02-18',
    cardGender: 'FEMALE',
    frontImage: 'cccd-front-ic-5003.jpg',
    backImage: 'cccd-back-ic-5003.jpg',
    createdAt: '2026-10-22T01:30:00.000Z',
    status: 'WAITING_FOR_APPROVAL',
  },
];

/** Tab 'Đã duyệt' (approved_identify_account_management). */
export const IDENTITY_CARDS_APPROVED: ReferralIdentityCard[] = [
  {
    id: 'ic-5011',
    referrerUser: {
      name: 'Phạm Văn Đức',
      phone: '0987111222',
      email: 'van.duc@gmail.com',
      dob: '1992-06-08',
      gender: 'MALE',
      job: 'WORKER',
      note: 'Giới thiệu đồng nghiệp học tối',
      relatedJobInfo: 'Viettel Solutions',
      jobVerified: true,
      createdAt: '2026-09-12T02:00:00.000Z',
    },
    cardName: 'Phạm Văn Đức',
    cardDob: '1992-06-08',
    cardGender: 'MALE',
    frontImage: 'cccd-front-ic-5011.jpg',
    backImage: 'cccd-back-ic-5011.jpg',
    createdAt: '2026-10-14T08:00:00.000Z',
    status: 'APPROVED',
    currentAction: { byUser: 'Admin Referral', actionAt: '2026-10-15T02:30:00.000Z' },
    canCancelApproval: true,
    rejectHistories: [
      {
        byUser: 'Admin Referral',
        actionAt: '2026-10-13T03:00:00.000Z',
        reason: 'INVALID_IMAGE',
      },
    ],
  },
  {
    id: 'ic-5012',
    referrerUser: { ...REFERRER_THANH, name: 'Lê Thu Thanh', jobVerified: true },
    cardName: 'Lê Thu Thanh',
    cardDob: '2000-02-18',
    cardGender: 'FEMALE',
    frontImage: 'cccd-front-ic-5012.jpg',
    backImage: 'cccd-back-ic-5012.jpg',
    createdAt: '2026-10-16T01:45:00.000Z',
    status: 'APPROVED',
    currentAction: { byUser: 'Admin Referral', actionAt: '2026-10-17T06:10:00.000Z' },
    canCancelApproval: true,
  },
];

/** Tab 'Bị từ chối' (rejected_identify_account_management). */
export const IDENTITY_CARDS_REJECTED: ReferralIdentityCard[] = [
  {
    id: 'ic-5021',
    referrerUser: {
      name: 'Đỗ Minh Khoa',
      phone: '0345999000',
      email: 'minh.khoa@yahoo.com',
      dob: '1990-01-25',
      gender: 'MALE',
      job: 'OTHER',
      note: 'Muốn nhận thưởng giới thiệu',
      relatedJobInfo: '-',
      jobVerified: false,
      createdAt: '2026-09-30T07:20:00.000Z',
    },
    cardName: 'Đỗ Minh Khoa',
    cardDob: '1990-01-25',
    cardGender: 'MALE',
    frontImage: 'cccd-front-ic-5021.jpg',
    backImage: 'cccd-back-ic-5021.jpg',
    createdAt: '2026-10-10T03:40:00.000Z',
    status: 'REJECTED',
    currentAction: {
      byUser: 'Admin Referral',
      actionAt: '2026-10-11T02:05:00.000Z',
      reason: 'INFO_NOT_MATCHED',
    },
  },
  {
    id: 'ic-5022',
    referrerUser: {
      name: 'Vũ Ngọc Mai',
      phone: '0978333444',
      email: 'ngoc.mai@gmail.com',
      dob: '1997-09-03',
      gender: 'FEMALE',
      job: 'STUDENT',
      note: 'Giới thiệu bạn học chung lớp',
      relatedJobInfo: 'ĐH Ngoại thương',
      jobVerified: true,
      createdAt: '2026-10-01T01:10:00.000Z',
    },
    cardName: 'Vũ Ngọc Mai',
    cardDob: '1997-09-03',
    cardGender: 'FEMALE',
    frontImage: 'cccd-front-ic-5022.jpg',
    backImage: 'cccd-back-ic-5022.jpg',
    createdAt: '2026-10-12T05:25:00.000Z',
    status: 'REJECTED',
    currentAction: {
      byUser: 'Admin Referral',
      actionAt: '2026-10-12T08:50:00.000Z',
      reason: 'EXPIRED_CARD',
    },
  },
];

/** Hợp nhất 3 trạng thái cho console (state mock cục bộ duyệt/từ chối di chuyển giữa tab). */
export const IDENTITY_CARDS_ALL: ReferralIdentityCard[] = [
  ...IDENTITY_CARDS_WAITING,
  ...IDENTITY_CARDS_APPROVED,
  ...IDENTITY_CARDS_REJECTED,
];
