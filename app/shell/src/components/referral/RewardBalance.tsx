// RewardBalance — cặp StatisticCard "Quản lý tiền thưởng" (port StatisticCard
// doltech: icon box 68px radius 16 nền tint + label uppercase + amount
// semi-bold/28-36). Wakii thêm dòng pending/available split dưới thẻ số dư
// (contract HOI-12: "reward balance shows pending/available split" — doltech
// getUserWallet chỉ có totalWithdrawnAmount + totalBalanceAmount, pending tính
// từ transaction listing PENDING).
// Cũng export StatisticCard cho trang Overview ("Giới thiệu thành công" /
// "Tiền gần đủ điều kiện" — type referral/waiting) 1:1 doltech.
import type { ReactNode } from 'react';
import { formatMoney, type ReferralWallet } from '../../pages/referral/referral-api';
import { colorsV2, dolTextStyle, verticalSpace } from './referral-tokens';
import { IconMoneybag, IconWallet } from './referral-icons';

const STAT_TYPE_COLORS = {
  referral: { bg: colorsV2.blue10, color: colorsV2.iconColorInfoPrimary },
  waiting: { bg: colorsV2.yellow10, color: colorsV2.yellow100 },
  total: { bg: colorsV2.primary10, color: colorsV2.primary100 },
  balance: { bg: colorsV2.green10, color: colorsV2.iconColorSuccessPrimary },
} as const;

export interface StatisticCardProps {
  type?: keyof typeof STAT_TYPE_COLORS;
  amountType?: 'number' | 'money';
  amount?: number;
  label?: string;
  unit?: string;
  icon?: ReactNode;
  /** Dòng phụ dưới amount (pending split — wakii extension, xem header). */
  subLabel?: ReactNode;
}

/** StatisticCard doltech — card trắng radius 20, icon box 68 radius 16. */
export function StatisticCard({
  type = 'referral',
  icon,
  amountType = 'number',
  amount,
  label,
  unit,
  subLabel,
}: StatisticCardProps) {
  const c = STAT_TYPE_COLORS[type];
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr)',
        columnGap: 20,
        alignItems: 'center',
        padding: 20,
        borderRadius: 20,
        backgroundColor: colorsV2.neutral0,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          ...c,
          width: 68,
          minWidth: 68,
          height: 68,
          minHeight: 68,
          borderRadius: 16,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 32,
        }}
      >
        {icon}
      </div>
      <div style={verticalSpace(8)}>
        <div
          style={{
            ...dolTextStyle('semi-bold/14-20', 'textColorNeutralSecondary'),
            textTransform: 'uppercase',
          }}
        >
          {label}
        </div>
        <div style={dolTextStyle('semi-bold/28-36', 'textColorNeutralSecondary')}>
          <span style={{ color: colorsV2.textColorNeutralPrimary }}>
            {amountType === 'money' ? formatMoney(amount) : amount}
          </span>{' '}
          {unit}
        </div>
        {subLabel}
      </div>
    </div>
  );
}

export interface RewardBalanceProps {
  wallet?: ReferralWallet;
}

/**
 * Cặp thống kê ví — port <Statistic> của RedemptionPage doltech:
 *   thẻ 1 type total  "tổng số tiền đã nhận" (totalWithdrawnAmount)
 *   thẻ 2 type balance "số dư hiện tại"     (totalBalanceAmount)
 * Thẻ số dư kèm subLabel pending split khi totalPendingAmount > 0.
 */
export function RewardBalance({ wallet }: RewardBalanceProps) {
  const pending = wallet?.totalPendingAmount ?? 0;
  return (
    <div
      className="reward-balance"
      style={{
        display: 'grid',
        gridAutoFlow: 'column',
        gridAutoColumns: 'minmax(0, 1fr)',
        alignItems: 'center',
        columnGap: 20,
      }}
    >
      <div data-testid="reward-balance-total">
        <StatisticCard
          type="total"
          amountType="money"
          amount={wallet?.totalWithdrawnAmount ?? 0}
          label="tổng số tiền đã nhận"
          unit="đồng"
          icon={<IconMoneybag />}
        />
      </div>
      <div data-testid="reward-balance-available">
        <StatisticCard
          type="balance"
          amountType="money"
          amount={wallet?.totalBalanceAmount ?? 0}
          label="số dư hiện tại"
          unit="đồng"
          icon={<IconWallet />}
          subLabel={
            pending > 0 ? (
              <div
                data-testid="reward-balance-pending"
                style={{ ...dolTextStyle('regular/14-20', 'textColorWarningPrimary') }}
              >
                trong đó {formatMoney(pending)} đồng đang chờ xử lý
              </div>
            ) : undefined
          }
        />
      </div>
    </div>
  );
}
