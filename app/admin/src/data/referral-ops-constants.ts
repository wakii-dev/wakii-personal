// Referral-ops shared constants — port 1:1 doltech vocabularies (labels tiếng Việt
// giữ nguyên), nguồn:
//   libs/modules/src/lib/referral/shared/utils/constants.ts (transaction/identity/
//     suspicious/program/bank-account/referrer-type/reject-reason)
//   libs/modules/src/lib/referral-user/shared/utils/constants.ts (GENDER/JOB_CONTENT)
//   libs/modules/src/lib/referral/shared/utils/dropdown-options.ts (filter options)
// Wakii chưa có referral service — chỉ port display contracts cho mock + UI.

// ─── Identity card (định danh) ───────────────────────────────────────────────────────

export const IdentityCardStatusEnum = {
  WAITING_FOR_APPROVAL: 'WAITING_FOR_APPROVAL',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCEL_APPROVAL: 'CANCEL_APPROVAL',
} as const;
export type IdentityCardStatus =
  (typeof IdentityCardStatusEnum)[keyof typeof IdentityCardStatusEnum];

export const RejectedIdentityCardReasonEnum = {
  INFO_NOT_MATCHED: 'INFO_NOT_MATCHED',
  INVALID_IMAGE: 'INVALID_IMAGE',
  EXPIRED_CARD: 'EXPIRED_CARD',
  USED_FOR_ANOTHER_ACCOUNT: 'USED_FOR_ANOTHER_ACCOUNT',
  FRAUD_OR_SUSPICIOUS: 'FRAUD_OR_SUSPICIOUS',
  OTHER: 'OTHER',
} as const;
export type RejectedIdentityCardReason =
  (typeof RejectedIdentityCardReasonEnum)[keyof typeof RejectedIdentityCardReasonEnum];

export const REJECTED_IDENTITY_CARD_REASON_DISPLAY_TEXT: Record<
  RejectedIdentityCardReason,
  string
> = {
  INFO_NOT_MATCHED: 'Thông tin nhập không trùng khớp với CCCD',
  INVALID_IMAGE: 'Hình ảnh CCCD không hợp lệ',
  EXPIRED_CARD: 'CCCD đã hết hạn sử dụng',
  USED_FOR_ANOTHER_ACCOUNT: 'CCCD đã sử dụng cho tài khoản khác',
  FRAUD_OR_SUSPICIOUS: 'Phát hiện dấu hiệu gian lận hoặc hành vi đáng ngờ',
  OTHER: 'Lý do khác',
};

// ─── Withdrawal request (yêu cầu rút tiền) ───────────────────────────────────────────

export const TransactionStatusEnum = {
  PENDING: 'PENDING',
  TRANSFERRED: 'TRANSFERRED',
  COMPLETED: 'COMPLETED',
  PAYMENT_ACCOUNT_INVALID: 'PAYMENT_ACCOUNT_INVALID',
  REQUEST_COMPLAINT: 'REQUEST_COMPLAINT',
} as const;
export type TransactionStatus = (typeof TransactionStatusEnum)[keyof typeof TransactionStatusEnum];

export const TRANSACTION_STATUS_DISPLAY_TEXT: Record<TransactionStatus, string> = {
  PENDING: 'Chờ xử lý',
  TRANSFERRED: 'Đã chuyển tiền',
  COMPLETED: 'Hoàn thành',
  PAYMENT_ACCOUNT_INVALID: 'Sai tài khoản',
  REQUEST_COMPLAINT: 'Đang khiếu nại',
};

/** Filter 'Tất cả yêu cầu' — TRANSACTION_STATUS_FILTER_OPTIONS doltech. */
export const TRANSACTION_STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: '', label: 'All' },
  ...(Object.keys(TRANSACTION_STATUS_DISPLAY_TEXT) as TransactionStatus[]).map((value) => ({
    value,
    label: TRANSACTION_STATUS_DISPLAY_TEXT[value],
  })),
];

export const BankAccountTypeEnum = {
  BANK: 'BANK',
  E_WALLET: 'E_WALLET',
} as const;
export type BankAccountType = (typeof BankAccountTypeEnum)[keyof typeof BankAccountTypeEnum];

export const BANK_ACCOUNT_TYPE_DISPLAY_TEXT: Record<BankAccountType, string> = {
  BANK: 'Ngân hàng',
  E_WALLET: 'Momo',
};

export const BANK_ACCOUNT_TYPE_DISPLAY_LONG_TEXT: Record<BankAccountType, string> = {
  BANK: 'Chuyển khoản ngân hàng',
  E_WALLET: 'Chuyển tiền qua MoMo',
};

export const ReferrerUserTypeEnum = {
  OTHER: 'OTHER',
  DOL_STUDENT: 'DOL_STUDENT',
  DOL_PARENT: 'DOL_PARENT',
  KOL: 'KOL',
  PARTNER_SCHOOL_TEACHER: 'PARTNER_SCHOOL_TEACHER',
} as const;
export type ReferrerUserType = (typeof ReferrerUserTypeEnum)[keyof typeof ReferrerUserTypeEnum];

export const REFERRER_USER_TYPE_DISPLAY_TEXT: Record<ReferrerUserType, string> = {
  OTHER: 'Thông thường',
  DOL_STUDENT: 'Học viên DOL',
  DOL_PARENT: 'Phụ huynh HV DOL',
  KOL: 'KOL',
  PARTNER_SCHOOL_TEACHER: 'GV liên kết',
};

// ─── Suspicious activity (hành vi đáng ngờ) ──────────────────────────────────────────

export const ResolveSuspiciousStatusEnum = {
  NOT_STARTED: 'NOT_STARTED',
  COMPLETED: 'COMPLETED',
} as const;
export type ResolveSuspiciousStatus =
  (typeof ResolveSuspiciousStatusEnum)[keyof typeof ResolveSuspiciousStatusEnum];

export const RESOLVE_SUSPICIOUS_STATUS_DISPLAY_TEXT: Record<ResolveSuspiciousStatus, string> = {
  NOT_STARTED: 'Chưa xử lý',
  COMPLETED: 'Đã xử lý',
};

export const SuspiciousBehaviorTypeEnum = {
  PAYMENT_ACCOUNT_SHARED: 'PAYMENT_ACCOUNT_SHARED',
  CODE_USED_UNDER_HOUR: 'CODE_USED_UNDER_HOUR',
} as const;
export type SuspiciousBehaviorType =
  (typeof SuspiciousBehaviorTypeEnum)[keyof typeof SuspiciousBehaviorTypeEnum];

export const SUSPICIOUS_BEHAVIOR_TYPE_DISPLAY_TEXT: Record<SuspiciousBehaviorType, string> = {
  PAYMENT_ACCOUNT_SHARED: 'Nhiều người đăng ký học từ 1 người giới thiệu',
  CODE_USED_UNDER_HOUR: 'Mã được sử dụng <2h sau khi tạo',
};

// ─── Program (chương trình giới thiệu) ───────────────────────────────────────────────

export const ProgramTypeEnum = {
  PUBLIC: 'PUBLIC',
  SPECIAL_GROUP: 'SPECIAL_GROUP',
} as const;
export type ProgramType = (typeof ProgramTypeEnum)[keyof typeof ProgramTypeEnum];

export const PROGRAM_TYPE_DISPLAY_TEXT: Record<ProgramType, string> = {
  PUBLIC: 'Công khai',
  SPECIAL_GROUP: 'Đặc biệt',
};

export const ProgramStatusEnum = {
  UPCOMING: 'UPCOMING',
  ONGOING: 'ONGOING',
  ENDED: 'ENDED',
  EARLY_ENDED: 'EARLY_ENDED',
} as const;
export type ProgramStatus = (typeof ProgramStatusEnum)[keyof typeof ProgramStatusEnum];

export const PROGRAM_STATUS_DISPLAY_TEXT: Record<ProgramStatus, string> = {
  UPCOMING: 'Sắp diễn ra',
  ONGOING: 'Đang diễn ra',
  ENDED: 'Đã kết thúc',
  EARLY_ENDED: 'Kết thúc sớm',
};

// ─── Người dùng (referrerUser) — GENDER/JOB content doltech ─────────────────────────

export const GenderTypeEnum = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
  OTHER: 'OTHER',
} as const;
export type GenderType = (typeof GenderTypeEnum)[keyof typeof GenderTypeEnum];

export const GENDER_CONTENT: Record<GenderType, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
};

export const JobTypeEnum = {
  OTHER: 'OTHER',
  STUDENT: 'STUDENT',
  WORKER: 'WORKER',
  TEACHER: 'TEACHER',
  KOL: 'KOL',
  PARTNER_SCHOOL_TEACHER: 'PARTNER_SCHOOL_TEACHER',
} as const;
export type JobType = (typeof JobTypeEnum)[keyof typeof JobTypeEnum];

export const JOB_CONTENT: Record<JobType, string> = {
  STUDENT: 'Học sinh/sinh viên',
  WORKER: 'Người đi làm',
  TEACHER: 'Giáo viên',
  PARTNER_SCHOOL_TEACHER: 'Giáo viên trường liên kết với DOL',
  KOL: 'KOL',
  OTHER: 'Khác',
};

/** formatNumber(x, THOUSAND_FORMAT '0,0') — 10000 → '10,000' (cell số tiền + tiền thưởng). */
export function formatThousand(value?: number | null): string {
  if (value === null || value === undefined) {
    return '';
  }
  return value.toLocaleString('en-US');
}
