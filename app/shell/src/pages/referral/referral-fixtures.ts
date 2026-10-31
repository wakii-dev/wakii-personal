// referral-fixtures.ts — fixture FALLBACK cho referral portal (HOI-12).
// Mirror response-shape doltech referral-user APIs tiêu thụ ở UI:
//   - getGeneralInfo + getAdminProgramValidTest + getUserRedemptionListing (overview)
//   - getUserWallet + getUserWalletTransactionListing (redemption)
//   - getPersonalInfo + getUserBankAccount (my-profile)
// (xem libs/modules/src/lib/referral-user/shared/apis/* của doltech).
// Khi referral service wakii land (hợp đồng /api/referral/v1/*, xem referral-api.ts)
// → fixture chỉ còn dùng khi fetch fail (pattern lms-fixtures.ts).
import type {
  ReferralOverviewData,
  ReferralPaymentAccount,
  ReferralProfileData,
  ReferralRedemptionData,
} from './referral-api';

/** Ngân hàng cho select "Chọn ngân hàng" (getBanks doltech — common/bank/page). */
export const FIXTURE_BANKS: { code: string; shortName: string; name: string }[] = [
  { code: 'VCB', shortName: 'VCB', name: 'Ngân hàng TMCP Ngoại thương Việt Nam' },
  { code: 'TCB', shortName: 'TCB', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  { code: 'MB', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân đội' },
  { code: 'CTG', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
];

/** Tài khoản nhận tiền fixture (getUserBankAccount doltech — type BANK | E_WALLET). */
export const FIXTURE_PAYMENT_ACCOUNTS: ReferralPaymentAccount[] = [
  {
    id: 'pa-bank-1',
    type: 'BANK',
    bankCode: 'VCB',
    bankShortName: 'VCB',
    bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
    accountName: 'NGUYEN VAN REFERRER',
    accountNumber: '0123456789',
    isDefault: true,
  },
];

export const FIXTURE_REFERRAL_OVERVIEW: ReferralOverviewData = {
  generalInfo: {
    totalReferralCompleted: 3,
    totalAlmostEligibleAmount: 1_500_000,
    canCreateGeneralCode: false,
    haveReferral: true,
  },
  program: {
    type: 'PUBLIC',
    program: {
      discountAmount: 500_000,
      rewardAmount: 500_000,
      eligibleDay: 7,
      period: { from: '2026-10-01', to: '2026-12-31' },
    },
  },
  redemptions: {
    content: [
      {
        id: 'red-001',
        referredUser: { name: 'Trần Học Viên A', phone: '0901234567' },
        codeId: 'DOL-A1B2C3',
        codeExpiredAt: '2026-11-15',
        status: 'REGISTERED',
        statusAt: '2026-10-12',
        createdAt: '2026-10-05',
        amount: 500_000,
        amountStatus: 'ELIGIBLE',
        waitingDaysForEligibility: 0,
      },
      {
        id: 'red-002',
        referredUser: { name: 'Lê Học Viên B', phone: '0937654321' },
        codeId: 'DOL-D4E5F6',
        codeExpiredAt: '2026-11-20',
        status: 'STUDYING',
        statusAt: '2026-10-20',
        createdAt: '2026-10-08',
        amount: 500_000,
        amountStatus: 'ALMOST_ELIGIBLE',
        waitingDaysForEligibility: 4,
      },
      {
        id: 'red-003',
        referredUser: { name: 'Phạm Học Viên C', phone: '0918111222' },
        codeId: 'DOL-G7H8I9',
        codeExpiredAt: '2026-10-30',
        status: 'CANNOT_CONTACT',
        statusAt: '2026-10-18',
        createdAt: '2026-10-02',
        amount: 500_000,
        amountStatus: 'NOT_ELIGIBLE',
        waitingDaysForEligibility: 0,
      },
      {
        id: 'red-004',
        referredUser: { name: 'Vũ Học Viên D', phone: null },
        codeId: 'DOL-J0K1L2',
        codeExpiredAt: '2026-09-30',
        status: 'EXPIRED',
        statusAt: '2026-09-30',
        createdAt: '2026-08-30',
        amount: 500_000,
        amountStatus: 'INVALID',
        waitingDaysForEligibility: 0,
      },
    ],
    page: { totalElements: 4, totalPages: 1 },
  },
};

export const FIXTURE_REFERRAL_REDEMPTION: ReferralRedemptionData = {
  wallet: {
    totalWithdrawnAmount: 3_000_000,
    /** HOI-12 contract: pending/available split — tổng tiền đang chờ xử lý (PENDING). */
    totalPendingAmount: 1_500_000,
    totalBalanceAmount: 4_500_000,
  },
  transactions: {
    content: [
      {
        id: 'txn-001',
        createdAt: '2026-10-25',
        eventType: 'INCREASE',
        requestAmount: 500_000,
        status: 'COMPLETED',
        statusAt: '2026-10-26',
        referrerUser: { name: 'Trần Học Viên A' },
        paymentAccount: null,
      },
      {
        id: 'txn-002',
        createdAt: '2026-10-27',
        eventType: 'DECREASE',
        requestAmount: 1_500_000,
        status: 'PENDING',
        statusAt: '2026-10-27',
        referrerUser: null,
        paymentAccount: {
          accountNumber: '0123456789',
          bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
        },
      },
      {
        id: 'txn-003',
        createdAt: '2026-10-10',
        eventType: 'DECREASE',
        requestAmount: 3_000_000,
        status: 'TRANSFERRED',
        statusAt: '2026-10-12',
        referrerUser: null,
        paymentAccount: {
          accountNumber: '0123456789',
          bankName: 'Ngân hàng TMCP Ngoại thương Việt Nam',
        },
      },
    ],
    page: { totalElements: 3, totalPages: 1 },
  },
};

export const FIXTURE_REFERRAL_PROFILE: ReferralProfileData = {
  personalInfo: {
    name: 'Nguyễn Văn Referrer',
    email: 'referrer@example.com',
    phone: '0909888777',
    dob: '1998-04-12',
    gender: 'MALE',
    job: 'STUDENT',
    socialUrl: 'facebook.com/referrer',
    avatar: null,
  },
  paymentAccounts: FIXTURE_PAYMENT_ACCOUNTS,
};
