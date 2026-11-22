// Referral-ops withdrawal request (yêu cầu rút tiền) — mock data, port shape 1:1
// doltech getAdminReferralWithdrawalListing / getAdminReferralWithdrawalDetail:
//   record: { id, referrerUser { name, phone, email, job }, requestAmount,
//     transferType (BANK|E_WALLET), paymentAccount { type, bankName, accountName,
//     accountNumber }, createdAt, status, statusAt, transferredAction { actionAt,
//     byUser }, requestComplaintReason, requestComplaintAt, histories }
// 5 trạng thái trên UI doltech: PENDING · TRANSFERRED · REQUEST_COMPLAINT ·
// PAYMENT_ACCOUNT_INVALID · COMPLETED (PROCESSING/FAILED/CANCELLED không show).
import type { BankAccountType, JobType, TransactionStatus } from './referral-ops-constants.js';

export interface WithdrawalReferrer {
  name: string;
  phone: string;
  email: string;
  job: JobType;
}

export interface PaymentAccount {
  type: BankAccountType;
  bankName?: string;
  accountName: string;
  accountNumber: string;
}

export interface WithdrawHistoryItem {
  status: string;
  /** WITHDRAW_HISTORY_STATUS_DISPLAY_TEXT doltech. */
  displayText: string;
  actionAt: string;
  byUser: string;
}

export interface ReferralWithdrawalRequest {
  id: string;
  referrerUser: WithdrawalReferrer;
  requestAmount: number;
  transferType: BankAccountType;
  paymentAccount: PaymentAccount;
  createdAt: string;
  status: TransactionStatus;
  statusAt?: string;
  transferredAction?: { actionAt: string; byUser: string };
  requestComplaintReason?: string;
  requestComplaintAt?: string;
  histories: WithdrawHistoryItem[];
}

export const WITHDRAWAL_REQUESTS: ReferralWithdrawalRequest[] = [
  // ── PENDING (tab Chờ xử lý) ──
  {
    id: 'wd-8001',
    referrerUser: {
      name: 'Nguyễn Hồng Lan',
      phone: '0903123456',
      email: 'hong.lan@gmail.com',
      job: 'WORKER',
    },
    requestAmount: 1_250_000,
    transferType: 'BANK',
    paymentAccount: {
      type: 'BANK',
      bankName: 'Vietcombank',
      accountName: 'NGUYEN HONG LAN',
      accountNumber: '0071000886668',
    },
    createdAt: '2026-10-27T02:30:00.000Z',
    status: 'PENDING',
    histories: [{ status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-27T02:30:00.000Z', byUser: 'Nguyễn Hồng Lan' }],
  },
  {
    id: 'wd-8002',
    referrerUser: {
      name: 'Trần Quốc Tuấn',
      phone: '0912777888',
      email: 'quoc.tuan@outlook.com',
      job: 'STUDENT',
    },
    requestAmount: 500_000,
    transferType: 'E_WALLET',
    paymentAccount: {
      type: 'E_WALLET',
      accountName: 'TRAN QUOC TUAN',
      accountNumber: '0912777888',
    },
    createdAt: '2026-10-28T11:05:00.000Z',
    status: 'PENDING',
    histories: [{ status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-28T11:05:00.000Z', byUser: 'Trần Quốc Tuấn' }],
  },
  // ── TRANSFERRED (tab Đã chuyển tiền) ──
  {
    id: 'wd-8011',
    referrerUser: {
      name: 'Phạm Văn Đức',
      phone: '0987111222',
      email: 'van.duc@gmail.com',
      job: 'WORKER',
    },
    requestAmount: 2_000_000,
    transferType: 'BANK',
    paymentAccount: {
      type: 'BANK',
      bankName: 'Techcombank',
      accountName: 'PHAM VAN DUC',
      accountNumber: '19035688990012',
    },
    createdAt: '2026-10-24T03:00:00.000Z',
    status: 'TRANSFERRED',
    transferredAction: { actionAt: '2026-10-25T07:45:00.000Z', byUser: 'Admin Referral' },
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-24T03:00:00.000Z', byUser: 'Phạm Văn Đức' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-25T07:45:00.000Z', byUser: 'Admin Referral' },
    ],
  },
  {
    id: 'wd-8012',
    referrerUser: {
      name: 'Lê Thu Thanh',
      phone: '0356888999',
      email: 'thu.thanh.kol@dolenglish.vn',
      job: 'KOL',
    },
    requestAmount: 3_500_000,
    transferType: 'E_WALLET',
    paymentAccount: {
      type: 'E_WALLET',
      accountName: 'LE THU THANH',
      accountNumber: '0356888999',
    },
    createdAt: '2026-10-25T01:20:00.000Z',
    status: 'TRANSFERRED',
    transferredAction: { actionAt: '2026-10-26T04:15:00.000Z', byUser: 'Admin Referral' },
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-25T01:20:00.000Z', byUser: 'Lê Thu Thanh' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-26T04:15:00.000Z', byUser: 'Admin Referral' },
    ],
  },
  // ── REQUEST_COMPLAINT (tab Khiếu nại) ──
  {
    id: 'wd-8021',
    referrerUser: {
      name: 'Hoàng Thị Nhung',
      phone: '0965123123',
      email: 'thi.nhung@gmail.com',
      job: 'WORKER',
    },
    requestAmount: 800_000,
    transferType: 'BANK',
    paymentAccount: {
      type: 'BANK',
      bankName: 'MB Bank',
      accountName: 'HOANG THI NHUNG',
      accountNumber: '0601123456789',
    },
    createdAt: '2026-10-22T02:10:00.000Z',
    status: 'REQUEST_COMPLAINT',
    transferredAction: { actionAt: '2026-10-23T06:30:00.000Z', byUser: 'Admin Referral' },
    requestComplaintReason: 'Chưa nhận được tiền dù admin báo đã chuyển',
    requestComplaintAt: '2026-10-26T09:20:00.000Z',
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-22T02:10:00.000Z', byUser: 'Hoàng Thị Nhung' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-23T06:30:00.000Z', byUser: 'Admin Referral' },
      { status: 'REQUEST_COMPLAINT', displayText: 'Đã gửi khiếu nại', actionAt: '2026-10-26T09:20:00.000Z', byUser: 'Hoàng Thị Nhung' },
    ],
  },
  {
    id: 'wd-8022',
    referrerUser: {
      name: 'Bùi Anh Tuấn',
      phone: '0398555666',
      email: 'anh.tuan@gmail.com',
      job: 'TEACHER',
    },
    requestAmount: 1_100_000,
    transferType: 'E_WALLET',
    paymentAccount: {
      type: 'E_WALLET',
      accountName: 'BUI ANH TUAN',
      accountNumber: '0398555666',
    },
    createdAt: '2026-10-23T04:40:00.000Z',
    status: 'REQUEST_COMPLAINT',
    transferredAction: { actionAt: '2026-10-24T08:00:00.000Z', byUser: 'Admin Referral' },
    requestComplaintReason: 'Nhận thiếu số tiền so với yêu cầu rút',
    requestComplaintAt: '2026-10-27T02:55:00.000Z',
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-23T04:40:00.000Z', byUser: 'Bùi Anh Tuấn' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-24T08:00:00.000Z', byUser: 'Admin Referral' },
      { status: 'REQUEST_COMPLAINT', displayText: 'Đã gửi khiếu nại', actionAt: '2026-10-27T02:55:00.000Z', byUser: 'Bùi Anh Tuấn' },
    ],
  },
  // ── PAYMENT_ACCOUNT_INVALID (tab Sai tài khoản) ──
  {
    id: 'wd-8031',
    referrerUser: {
      name: 'Đỗ Minh Khoa',
      phone: '0345999000',
      email: 'minh.khoa@yahoo.com',
      job: 'OTHER',
    },
    requestAmount: 650_000,
    transferType: 'BANK',
    paymentAccount: {
      type: 'BANK',
      bankName: 'VietinBank',
      accountName: 'DO MINH KHOA',
      accountNumber: '102888777666',
    },
    createdAt: '2026-10-20T07:35:00.000Z',
    status: 'PAYMENT_ACCOUNT_INVALID',
    statusAt: '2026-10-21T03:12:00.000Z',
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-20T07:35:00.000Z', byUser: 'Đỗ Minh Khoa' },
      { status: 'PAYMENT_ACCOUNT_INVALID', displayText: 'Sai thông tin tài khoản', actionAt: '2026-10-21T03:12:00.000Z', byUser: 'Admin Referral' },
    ],
  },
  // ── COMPLETED (tab Đã hoàn thành) ──
  {
    id: 'wd-8041',
    referrerUser: {
      name: 'Ngô Phương Anh',
      phone: '0982000111',
      email: 'phuong.anh@gmail.com',
      job: 'DOL_STUDENT' as JobType,
    },
    requestAmount: 1_500_000,
    transferType: 'BANK',
    paymentAccount: {
      type: 'BANK',
      bankName: 'BIDV',
      accountName: 'NGO PHUONG ANH',
      accountNumber: '21310004567890',
    },
    createdAt: '2026-10-15T02:00:00.000Z',
    status: 'COMPLETED',
    statusAt: '2026-10-18T05:30:00.000Z',
    transferredAction: { actionAt: '2026-10-16T08:20:00.000Z', byUser: 'Admin Referral' },
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-15T02:00:00.000Z', byUser: 'Ngô Phương Anh' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-16T08:20:00.000Z', byUser: 'Admin Referral' },
      { status: 'COMPLETED', displayText: 'Hoàn thành', actionAt: '2026-10-18T05:30:00.000Z', byUser: 'Admin Referral' },
    ],
  },
  {
    id: 'wd-8042',
    referrerUser: {
      name: 'Phạm Văn Đức',
      phone: '0987111222',
      email: 'van.duc@gmail.com',
      job: 'WORKER',
    },
    requestAmount: 900_000,
    transferType: 'E_WALLET',
    paymentAccount: {
      type: 'E_WALLET',
      accountName: 'PHAM VAN DUC',
      accountNumber: '0987111222',
    },
    createdAt: '2026-10-10T03:25:00.000Z',
    status: 'COMPLETED',
    statusAt: '2026-10-12T07:10:00.000Z',
    transferredAction: { actionAt: '2026-10-11T02:45:00.000Z', byUser: 'Admin Referral' },
    histories: [
      { status: 'CREATE', displayText: 'Đã tạo yêu cầu rút tiền', actionAt: '2026-10-10T03:25:00.000Z', byUser: 'Phạm Văn Đức' },
      { status: 'TRANSFERRED', displayText: 'Đã chuyển tiền', actionAt: '2026-10-11T02:45:00.000Z', byUser: 'Admin Referral' },
      { status: 'COMPLETED', displayText: 'Hoàn thành', actionAt: '2026-10-12T07:10:00.000Z', byUser: 'Admin Referral' },
    ],
  },
];
