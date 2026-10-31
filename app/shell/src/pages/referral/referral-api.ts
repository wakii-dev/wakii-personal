// referral-api.ts — API layer Referral user portal /referral/* (HOI-12, port
// doltech apps/referral-user + libs/modules referral-user {overview,redemption,
// my-profile}).
//
// ⚠️ CONTRACT CHỜ: referral service CHƯA tồn tại ở wakii. Hợp đồng dự kiến
// gộp mỗi trang doltech thành MỘT endpoint aggregate:
//   GET /api/referral/v1/overview   — getGeneralInfo + getAdminProgramValidTest
//                                     + getUserRedemptionListing (doltech 3 call)
//   GET /api/referral/v1/redemption — getUserWallet + getUserWalletTransactionListing
//   GET /api/referral/v1/profile    — getPersonalInfo + getUserBankAccount
// Mutation (CreateCodeModal / WithdrawModal gọi, hiện fixture-local):
//   POST   /api/referral/v1/overview/codes            body {referredName, referredPhone, referredEmail, type:'PERSONAL'}
//   POST   /api/referral/v1/redemption/withdraws      body {requestedAmount, paymentAccountId}
//   POST   /api/referral/v1/profile/payment-accounts  body {type:'BANK'|'E_WALLET', bankCode, accountName, accountNumber}
//   PUT    /api/referral/v1/profile/payment-accounts/:id
//   GET    /api/referral/v1/redemption/withdraw-validation (useWithdrawValidation doltech)
// Khi service land: giữ nguyên shape dưới (UI không đổi), đổi path nếu gateway khác.
//
// FALLBACK DAY-1: fetch fail → FIXTURE_* (referral-fixtures.ts) — pattern
// useLmsDashboard (api/lms.ts): live-first, `source` cho devtools + test.
//
// ⚠️ DIVERGENCE (auth) — doltech referral-user là portal ĐỘC LẬP với email/
// password auth riêng (pages login / sign-up / retrieve-password / onboarding +
// authManager riêng). Wakii TÁI DÙNG session auth sẵn có (auth-client + session
// slice; RequireAuth do coordinator wire ở route /referral/*) — KHÔNG port
// login/sign-up/onboarding. JWT do ApiClient gắn (authTokenStorage) như lms.
import { useQuery } from '@tanstack/react-query';
import { ApiClient } from '@wakii/fe-shared';
import { authTokenStorage } from '@wakii/fe-shared/auth-client';
import { timeoutFetch } from '../../api';
import {
  FIXTURE_REFERRAL_OVERVIEW,
  FIXTURE_REFERRAL_PROFILE,
  FIXTURE_REFERRAL_REDEMPTION,
} from './referral-fixtures';

const REFERRAL_TIMEOUT_MS = 10_000;

export const referralApi = new ApiClient({
  baseUrl: __API_BASE_URL__,
  tokenStorage: authTokenStorage,
  fetchImpl: timeoutFetch(REFERRAL_TIMEOUT_MS),
});

// ─── Types — mirror doltech response shapes (fields UI tiêu thụ) ──────────────

/** ReferralRedemptionStatusEnum doltech (referral/shared/utils/constants). */
export type ReferralRedemptionStatus =
  | 'CREATED'
  | 'PHONE_CHANGED'
  | 'SNATCH_OWNER'
  | 'NOT_YET_CONTACTED'
  | 'CONTACTED'
  | 'CANNOT_CONTACT'
  | 'REWARD_PAID'
  | 'REGISTERED'
  | 'DEPOSIT_PAID'
  | 'TUITION_PAID'
  | 'STUDYING'
  | 'TUITION_REFUNDED'
  | 'ELIGIBLE_FOR_THE_AWARD'
  | 'EXPIRED'
  | 'OLD_STUDENT'
  | 'DELETED';

/** ReferralAmountStatusEnum doltech (referral-user/shared/utils/constants). */
export type ReferralAmountStatus = 'NOT_ELIGIBLE' | 'ALMOST_ELIGIBLE' | 'INVALID' | 'ELIGIBLE';

/** ProgramTypeEnum doltech: PUBLIC → general-program, SPECIAL_GROUP → private-program. */
export type ReferralProgramType = 'PUBLIC' | 'SPECIAL_GROUP' | 'UNKNOWN';

export interface ReferralPageInfo {
  totalElements: number;
  totalPages: number;
}

/** Một dòng bảng "Tổng quan Referral" (getUserRedemptionListing doltech). */
export interface ReferralRedemptionRow {
  id: string;
  referredUser: { name?: string; phone?: string | null };
  codeId?: string;
  codeExpiredAt?: string;
  status?: ReferralRedemptionStatus;
  statusAt?: string;
  createdAt?: string;
  amount?: number;
  amountStatus?: ReferralAmountStatus;
  waitingDaysForEligibility?: number;
}

/** getGeneralInfo doltech — statistic + cờ tab "Mã chung". */
export interface ReferralGeneralInfo {
  totalReferralCompleted: number;
  totalAlmostEligibleAmount: number;
  canCreateGeneralCode: boolean;
  haveReferral: boolean;
}

/** getAdminProgramValidTest doltech — driving Banner overview. */
export interface ReferralProgramInfo {
  type: ReferralProgramType;
  program?: {
    discountAmount?: number;
    rewardAmount?: number;
    eligibleDay?: number;
    period?: { from?: string; to?: string };
  };
}

export interface ReferralOverviewData {
  generalInfo: ReferralGeneralInfo;
  program: ReferralProgramInfo;
  redemptions: { content: ReferralRedemptionRow[]; page: ReferralPageInfo };
}

/** Trạng thái giao dịch ví (TableCellContentStatusWithdraw doltech). */
export type ReferralWithdrawStatus =
  | 'PENDING'
  | 'PAYMENT_ACCOUNT_INVALID'
  | 'TRANSFERRED'
  | 'REQUEST_COMPLAINT'
  | 'COMPLETED';

/** getUserWallet doltech + totalPendingAmount (HOI-12 pending/available split). */
export interface ReferralWallet {
  totalWithdrawnAmount: number;
  /** Tổng tiền trong yêu cầu rút đang PENDING — doltech tính từ transaction listing. */
  totalPendingAmount: number;
  totalBalanceAmount: number;
}

/** Một dòng bảng "Quản lý tiền thưởng" (getUserWalletTransactionListing doltech). */
export interface ReferralTransactionRow {
  id: string;
  createdAt?: string;
  eventType?: 'INCREASE' | 'DECREASE';
  requestAmount?: number;
  status?: ReferralWithdrawStatus;
  statusAt?: string;
  referrerUser?: { name?: string } | null;
  paymentAccount?: { accountNumber?: string; bankName?: string } | null;
}

export interface ReferralRedemptionData {
  wallet: ReferralWallet;
  transactions: { content: ReferralTransactionRow[]; page: ReferralPageInfo };
}

/** Tài khoản nhận tiền (getUserBankAccount doltech — type BANK | E_WALLET 'MOMO'). */
export interface ReferralPaymentAccount {
  id: string;
  type: 'BANK' | 'E_WALLET';
  bankCode?: string;
  bankShortName?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  isDefault?: boolean;
}

/** getPersonalInfo doltech (PersonalInfoFormModel — fields profile tab tiêu thụ). */
export interface ReferralPersonalInfo {
  name?: string;
  email?: string;
  phone?: string;
  dob?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  job?: string;
  socialUrl?: string;
  avatar?: { path?: string } | null;
}

export interface ReferralProfileData {
  personalInfo: ReferralPersonalInfo;
  paymentAccounts: ReferralPaymentAccount[];
}

export type ReferralDataSource = 'live' | 'fixture';

export interface ReferralQueryResult<T> {
  data: T;
  source: ReferralDataSource;
  isPending: boolean;
}

// ─── Fetchers (hợp đồng tương lai — xem header) ───────────────────────────────

export function fetchReferralOverview(): Promise<ReferralOverviewData> {
  return referralApi.get<ReferralOverviewData>('/api/referral/v1/overview');
}

export function fetchReferralRedemption(): Promise<ReferralRedemptionData> {
  return referralApi.get<ReferralRedemptionData>('/api/referral/v1/redemption');
}

export function fetchReferralProfile(): Promise<ReferralProfileData> {
  return referralApi.get<ReferralProfileData>('/api/referral/v1/profile');
}

// ─── Hooks — live-first, fixture fallback (pattern useLmsDashboard) ───────────

export function useReferralOverview(): ReferralQueryResult<ReferralOverviewData> {
  const query = useQuery({
    queryKey: ['referral-overview'],
    queryFn: fetchReferralOverview,
    retry: false,
    staleTime: 60_000,
  });
  if (query.isPending) {
    return { data: FIXTURE_REFERRAL_OVERVIEW, source: 'fixture', isPending: true };
  }
  if (query.isError || !query.data) {
    return { data: FIXTURE_REFERRAL_OVERVIEW, source: 'fixture', isPending: false };
  }
  return { data: query.data, source: 'live', isPending: false };
}

export function useReferralRedemption(): ReferralQueryResult<ReferralRedemptionData> {
  const query = useQuery({
    queryKey: ['referral-redemption'],
    queryFn: fetchReferralRedemption,
    retry: false,
    staleTime: 60_000,
  });
  if (query.isPending) {
    return { data: FIXTURE_REFERRAL_REDEMPTION, source: 'fixture', isPending: true };
  }
  if (query.isError || !query.data) {
    return { data: FIXTURE_REFERRAL_REDEMPTION, source: 'fixture', isPending: false };
  }
  return { data: query.data, source: 'live', isPending: false };
}

export function useReferralProfile(): ReferralQueryResult<ReferralProfileData> {
  const query = useQuery({
    queryKey: ['referral-profile'],
    queryFn: fetchReferralProfile,
    retry: false,
    staleTime: 60_000,
  });
  if (query.isPending) {
    return { data: FIXTURE_REFERRAL_PROFILE, source: 'fixture', isPending: true };
  }
  if (query.isError || !query.data) {
    return { data: FIXTURE_REFERRAL_PROFILE, source: 'fixture', isPending: false };
  }
  return { data: query.data, source: 'live', isPending: false };
}

// ─── Format helpers (port formatNumber THOUSAND_FORMAT + formatDate doltech) ──

/** formatNumber(x, THOUSAND_FORMAT) doltech → "1.500.000" (separator chấm). */
export function formatMoney(amount?: number | null): string {
  if (amount == null || Number.isNaN(amount)) return '0';
  return new Intl.NumberFormat('vi-VN').format(amount);
}

/** formatDate DATE_FORMAT_2 doltech → "dd/MM/yyyy". */
export function formatDateVi(iso?: string | null): string {
  if (!iso) return '-';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
