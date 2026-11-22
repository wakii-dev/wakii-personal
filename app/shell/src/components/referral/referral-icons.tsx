// referral-icons.tsx — bộ icon khu referral portal, port tương đương
// @doltech/icons SystemV2 (wakii chưa có thư viện icon doltech; glyph vẽ lại
// giữ ngôn ngữ line-icon 1.7px stroke, 24 viewBox — mirror lms-icons.tsx).
// Chỉ dùng trong khu referral/ — KHÔNG thay Icon của @wakii/ui-kit ở nơi khác.
import type { ReactNode } from 'react';

interface ReferralIconProps {
  size?: number;
  color?: string;
  className?: string;
  'aria-hidden'?: boolean;
}

function Svg({
  size = 20,
  color = 'currentColor',
  className,
  children,
  ...rest
}: ReferralIconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flexShrink: 0 }}
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

/** IconSystemV2Icon15UserAddUserUserFrame — menu "Tổng quan Referral". */
export const IconUserAddUser = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="9.5" cy="8" r="3.5" />
    <path d="M3.5 20c.7-3.2 3.1-5 6-5s5.3 1.8 6 5" />
    <path d="M17 6.5h5M19.5 4v5" />
  </Svg>
);

/** IconSystemV2Icon15ExchangeCashBanknoteCoins — menu "Quản lý tiền thưởng". */
export const IconCashCoins = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="3" y="6.5" width="18" height="11" rx="2" />
    <circle cx="12" cy="12" r="2.5" />
    <path d="M6.5 12h.01M17.5 12h.01" />
  </Svg>
);

/** IconSystemV2CourseInfoOutline2Px — menu "Chương trình và chính sách". */
export const IconInfoOutline = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11v5M12 7.8h.01" />
  </Svg>
);

/** IconSystemV215WidthIcon15CommunicationShare — menu "Thông tin về DOL". */
export const IconShare = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="17.5" cy="6" r="2.5" />
    <circle cx="17.5" cy="18" r="2.5" />
    <path d="M8.3 10.8 15.2 7.2M8.3 13.2l6.9 3.6" />
  </Svg>
);

/** IconSystemV2Icon15UserUserProfile — menu "Thông tin tài khoản" (My profile). */
export const IconUserProfile = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5.5 20c.8-3.4 3.4-5.2 6.5-5.2s5.7 1.8 6.5 5.2" />
  </Svg>
);

/** IconSystemV2Icon15UserUserGroupPeople — stat "Giới thiệu thành công". */
export const IconPeopleGroup = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="9" r="3" />
    <path d="M3.5 19c.6-2.8 2.7-4.4 5.5-4.4s4.9 1.6 5.5 4.4" />
    <circle cx="17" cy="8" r="2.4" />
    <path d="M16.5 13.2c2.2.2 3.6 1.6 4 3.8" />
  </Svg>
);

/** IconSystemV2Icon15ExchangeTimeCoins — stat "Tiền gần đủ điều kiện". */
export const IconTimeCoins = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Svg>
);

/** IconSystemV2Icon15ExchangeMoneybagModernCoins — stat "tổng số tiền đã nhận". */
export const IconMoneybag = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M9.5 7.5 8 4.5h8l-1.5 3" />
    <path d="M8 7.5h8c2.2 1.6 3.5 4 3.5 6.8A7.5 7.5 0 0 1 4.5 14.3C4.5 11.5 5.8 9.1 8 7.5Z" />
    <path d="M12 11.5v4M10.5 13l1.5-1.5 1.5 1.5" />
  </Svg>
);

/** IconSystemV2Icon15ExchangeWallet — stat "số dư hiện tại" + gift card rút tiền. */
export const IconWallet = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M4 8A1.5 1.5 0 0 1 5.5 6.5H18A1.5 1.5 0 0 1 19.5 8v9A1.5 1.5 0 0 1 18 18.5H5.5A1.5 1.5 0 0 1 4 17V8Z" />
    <path d="M4 10h15.5" />
    <path d="M15.5 14.2h.01" />
  </Svg>
);

/** IconSystemV2FinanceBank — hình thức nhận ngân hàng. */
export const IconBank = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M4 10 12 4.5 20 10" />
    <path d="M5.5 10v8M18.5 10v8M9.5 10v8M14.5 10v8M4 18.5h16" />
  </Svg>
);

/** IconSystemV2LogoMomoColor — hình thức nhận MoMo (brand glyph màu). */
export const IconMomo = ({ size = 20 }: ReferralIconProps) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" style={{ flexShrink: 0 }}>
    <rect x="2" y="5" width="20" height="14" rx="4" fill="#A50064" />
    <text
      x="12"
      y="14.8"
      textAnchor="middle"
      fontSize="7"
      fontWeight="700"
      fill="#fff"
      fontFamily="inherit"
    >
      MoMo
    </text>
  </svg>
);

/** IconSystemV2Icon15ContentCopyContent — copy mã giới thiệu. */
export const IconCopy = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
    <path d="M5.5 15H5A1.5 1.5 0 0 1 3.5 13.5v-8A1.5 1.5 0 0 1 5 4h8A1.5 1.5 0 0 1 14.5 5.5V6" />
  </Svg>
);

/** IconSystemV2Icon15EssentialEyeShowVisible — xem chi tiết (bảng). */
export const IconEye = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
    <circle cx="12" cy="12" r="2.5" />
  </Svg>
);

/** IconSystemV2Icon15ArrowArrowRightLine — AccountButtonSidebar. */
export const IconArrowRight = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M4.5 12h15M13.5 6l6 6-6 6" />
  </Svg>
);

/** IconSystemV2EssentialPhoneCallFilled — phone người được giới thiệu. */
export const IconPhoneCall = ({ size = 12, color }: ReferralIconProps) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill={color ?? 'currentColor'}
    aria-hidden="true"
    style={{ flexShrink: 0, marginRight: 2 }}
  >
    <path d="M6.6 3.5c.6 0 1.2.4 1.4 1l1 2.5c.2.6.1 1.3-.4 1.7l-1.3 1.2a12.5 12.5 0 0 0 5.8 5.8l1.2-1.3c.4-.5 1.1-.6 1.7-.4l2.5 1c.6.2 1 .8 1 1.4v2.6c0 .9-.7 1.6-1.6 1.5C9.6 19.9 4.1 14.4 3.5 5.1c-.1-.9.6-1.6 1.5-1.6h1.6Z" />
  </svg>
);

/** IconSystemV2Icon15EssentialPenEdit — edit thông tin / tài khoản nhận tiền. */
export const IconPenEdit = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M14.5 5.5 18.5 9.5" />
    <path d="M4 20h4l11-11a2.1 2.1 0 0 0-3-3L5 17l-1 3Z" />
  </Svg>
);

/** IconSystemV2Icon15UsersUserProtectShield — tab "Thay đổi mật khẩu". */
export const IconShield = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M12 3.5 19 6v5.5c0 4.6-3 7.7-7 9-4-1.3-7-4.4-7-9V6l7-2.5Z" />
    <path d="M9 12l2 2 4-4" />
  </Svg>
);

/** IconSystemV2Icon15EssentialExitLogOut — "Đăng xuất". */
export const IconLogout = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M14 4.5H7A1.5 1.5 0 0 0 5.5 6v12A1.5 1.5 0 0 0 7 19.5h7" />
    <path d="M13 12h7M17 8.5l3.5 3.5L17 15.5" />
  </Svg>
);

/** IconSystemV2Icon15TimeCalendarSchedule1 — kỳ hạn chương trình (Banner). */
export const IconCalendarSchedule = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="4" y="5.5" width="16" height="15" rx="2" />
    <path d="M8 3.5v4M16 3.5v4M4 10h16" />
  </Svg>
);

/** IconSystemV2EssentialClose — nút đóng modal. */
export const IconClose = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);

/** IconSystemV2Icon15ArrowArrowLeftLine — back của modal child-page. */
export const IconArrowLeft = (p: ReferralIconProps) => (
  <Svg {...p}>
    <path d="M19.5 12h-15M10.5 6l-6 6 6 6" />
  </Svg>
);

/** IconSystemV2Icon15FinanceCreditCardCheckmarkDoneCheckCertificate — "Đổi hình thức". */
export const IconCardCheck = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="3" y="6.5" width="18" height="11" rx="2" />
    <path d="M3 10h18" />
    <path d="M9.5 14.5l1.8 1.8 3.7-4" />
  </Svg>
);

/** IconDevDiscountPercentage — Banner chương trình (xoay -12°, primary100). */
export const IconDiscountPercent = (p: ReferralIconProps) => (
  <Svg {...p}>
    <circle cx="7.5" cy="7.5" r="2" />
    <circle cx="16.5" cy="16.5" r="2" />
    <path d="M18 6 6 18" />
  </Svg>
);

/** IconSystemV2Icon15CommunicationEmailsLetterMail — success gửi yêu cầu rút tiền. */
export const IconMailSent = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
    <path d="m4.5 7.5 7.5 6 7.5-6" />
  </Svg>
);

/** IconSystemV2Icon15FeatureSuitcase2 — job profile. */
export const IconSuitcase = (p: ReferralIconProps) => (
  <Svg {...p}>
    <rect x="4" y="8" width="16" height="11.5" rx="2" />
    <path d="M9.5 8V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V8" />
    <path d="M4 12.5h16" />
  </Svg>
);
