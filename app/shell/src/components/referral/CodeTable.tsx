// CodeTable — bảng listing quản trị của referral portal (port
// ReferralManagementTable + ManagementTable antd + cột doltech):
//   - CodeTable: bảng "Tổng quan Referral" — cột
//     useReferralCodeManagementListingTableColumns: STT / Người được giới thiệu /
//     mã giới thiệu (copy + hạn) / Trạng thái (chip dot) / Ngày tạo / tiền thưởng.
//   - TransactionTable: bảng "Quản lý tiền thưởng" — cột
//     useReferralTransactionManagementListingTableColumns: Ngày giao dịch /
//     mô tả giao dịch / số tiền / Trạng thái.
// Row card: td nền neutral0, radius 12 đầu/cuối, border-spacing 0 8px (doltech).
// Status chip: dot 11px (nền tone20 + lõi 5px tone100) + nhãn medium/14-20 +
// ngày regular/12-20 — port TableCellContentStudentStatusDetailStudentContact
// (redemption) + TableCellContentStatusWithdraw (withdraw).
import { Children, type ReactNode } from 'react';
import {
  formatDateVi,
  formatMoney,
  type ReferralAmountStatus,
  type ReferralRedemptionRow,
  type ReferralRedemptionStatus,
  type ReferralTransactionRow,
  type ReferralWithdrawStatus,
} from '../../pages/referral/referral-api';
import { colorsV2, dolTextStyle, flexGap, verticalSpace } from './referral-tokens';
import { IconCopy, IconEye, IconPhoneCall } from './referral-icons';

// ─── Hằng số hiển thị — 1:1 doltech constants ─────────────────────────────────

/** REFERRAL_REDEMPTION_STATUS_DISPLAY_NAME doltech (referral/shared/constants). */
export const REFERRAL_REDEMPTION_STATUS_DISPLAY_NAME: Record<ReferralRedemptionStatus, string> = {
  CREATED: 'Mới tạo',
  PHONE_CHANGED: 'Đổi số điện thoại',
  SNATCH_OWNER: 'Giành quyền sở hữu',
  NOT_YET_CONTACTED: 'Chưa liên hệ',
  CONTACTED: 'Đã liên hệ',
  CANNOT_CONTACT: 'Không liên hệ được',
  REWARD_PAID: 'Đã trả thưởng',
  REGISTERED: 'Đã đăng ký học',
  DEPOSIT_PAID: 'Đã đóng cọc',
  TUITION_PAID: 'Đã đóng học phí',
  STUDYING: 'Đã đi học',
  TUITION_REFUNDED: 'Đã hoàn học phí',
  ELIGIBLE_FOR_THE_AWARD: 'Đủ điều kiện nhận thưởng',
  EXPIRED: 'Mã hết hạn',
  OLD_STUDENT: 'Học viên cũ',
  DELETED: 'Đã xóa',
};

/** REFERRAL_AMOUNT_STATUS_DISPLAY_NAME doltech. */
export const REFERRAL_AMOUNT_STATUS_DISPLAY_NAME: Record<ReferralAmountStatus, string> = {
  NOT_ELIGIBLE: 'Chưa đủ điều kiện',
  ALMOST_ELIGIBLE: 'Gần đủ điều kiện',
  INVALID: 'Không hợp lệ',
  ELIGIBLE: 'Đủ điều kiện',
};

/** STATUS_DISPLAY_TEXT của TableCellContentStatusWithdraw doltech. */
export const WITHDRAW_STATUS_DISPLAY_TEXT: Record<ReferralWithdrawStatus, string> = {
  PENDING: 'Chờ xử lý',
  PAYMENT_ACCOUNT_INVALID: 'Sai tài khoản',
  TRANSFERRED: 'Đã chuyển tiền',
  REQUEST_COMPLAINT: 'Khiếu nại',
  COMPLETED: 'Hoàn thành',
};

export type StatusChipTone = 'neutral' | 'info' | 'warning' | 'success' | 'error';

/** Dot palette theo tone (class .neutral/.info/... của Status doltech). */
const TONE_COLORS: Record<StatusChipTone, { dotBg: string; dot: string; text: string }> = {
  neutral: { dotBg: colorsV2.neutral20, dot: colorsV2.neutral100, text: colorsV2.textColorNeutralSubtle },
  info: { dotBg: colorsV2.blue20, dot: colorsV2.blue100, text: colorsV2.textColorInfoPrimary },
  warning: { dotBg: colorsV2.yellow20, dot: colorsV2.yellow100, text: colorsV2.textColorWarningPrimary },
  success: { dotBg: colorsV2.green20, dot: colorsV2.green100, text: colorsV2.textColorSuccessPrimary },
  error: { dotBg: colorsV2.red20, dot: colorsV2.red100, text: colorsV2.textColorErrorPrimary },
};

/** switch dotStatus của TableCellContentStudentStatusDetailStudentContact. */
export function redemptionStatusTone(status?: ReferralRedemptionStatus): StatusChipTone {
  switch (status) {
    case 'OLD_STUDENT':
    case 'EXPIRED':
    case 'TUITION_REFUNDED':
      return 'error';
    case 'STUDYING':
    case 'TUITION_PAID':
      return 'success';
    case 'CANNOT_CONTACT':
      return 'warning';
    case 'REGISTERED':
    case 'CONTACTED':
      return 'info';
    default:
      return 'neutral';
  }
}

/** switch dotStatus của TableCellContentStatusWithdraw. */
export function withdrawStatusTone(status?: ReferralWithdrawStatus): StatusChipTone {
  switch (status) {
    case 'PAYMENT_ACCOUNT_INVALID':
      return 'error';
    case 'COMPLETED':
      return 'success';
    case 'REQUEST_COMPLAINT':
      return 'warning';
    case 'TRANSFERRED':
      return 'info';
    default:
      return 'neutral';
  }
}

// ─── StatusChip — dot + label (+ ngày) ────────────────────────────────────────

export function ReferralStatusChip({
  tone,
  label,
  dateAt,
}: {
  tone: StatusChipTone;
  label: string;
  dateAt?: string;
}) {
  const c = TONE_COLORS[tone];
  return (
    <div style={verticalSpace(4)} data-testid={`referral-status-chip-${tone}`}>
      <div style={{ ...flexGap(6), alignItems: 'center' }}>
        <span
          aria-hidden="true"
          style={{
            width: 11,
            minWidth: 11,
            height: 11,
            minHeight: 11,
            borderRadius: '50%',
            backgroundColor: c.dotBg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span style={{ width: 5, height: 5, borderRadius: '50%', backgroundColor: c.dot }} />
        </span>
        <span style={{ ...dolTextStyle('medium/14-20'), color: c.text }}>{label}</span>
      </div>
      {dateAt && (
        <div style={{ ...flexGap(4), alignItems: 'center' }}>
          <span style={dolTextStyle('regular/12-20', 'textColorNeutralSecondary')}>
            {formatDateVi(dateAt)}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Cell ports ───────────────────────────────────────────────────────────────

/** TableCellContentInvitedUser — tên + phone (icon phone 12px). */
function InvitedUserCell({ name, phone }: { name?: string; phone?: string | null }) {
  if (!name) return <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>;
  return (
    <div style={verticalSpace(2)}>
      <div style={dolTextStyle('medium/14-20', 'textColorNeutralPrimary')}>{name}</div>
      <div style={{ ...flexGap(2), alignItems: 'center' }}>
        <IconPhoneCall size={12} color={colorsV2.gray100} />
        <span style={dolTextStyle('regular/12-20', 'textColorNeutralSecondary')}>
          {phone ?? '-'}
        </span>
      </div>
    </div>
  );
}

/** TableCellContentRefCode — mã + copy + dòng hạn (code cá nhân). */
function RefCodeCell({ codeId, codeExpiredAt }: { codeId?: string; codeExpiredAt?: string }) {
  if (!codeId) return <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>;
  return (
    <div style={verticalSpace(2)}>
      <div style={{ ...flexGap(4), alignItems: 'center' }}>
        <span style={dolTextStyle('medium/14-20', 'textColorNeutralPrimary')}>{codeId}</span>
        <button
          type="button"
          aria-label={`Copy mã ${codeId}`}
          data-testid={`referral-copy-code-${codeId}`}
          onClick={() => {
            try {
              navigator.clipboard?.writeText(codeId);
            } catch {
              /* clipboard không có trong jsdom — bỏ qua */
            }
          }}
          style={{
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            padding: 2,
            display: 'flex',
            color: colorsV2.gray120,
          }}
        >
          <IconCopy size={14} />
        </button>
      </div>
      <span style={dolTextStyle('regular/12-20', 'textColorNeutralSecondary')}>
        {codeExpiredAt ? `Hạn: ${formatDateVi(codeExpiredAt)}` : '-'}
      </span>
    </div>
  );
}

/** TableCellContentMoney — tiền thưởng theo amountStatus. */
export function MoneyCell({
  amountStatus,
  amount,
  waitingDaysForEligibility,
}: {
  amountStatus?: ReferralAmountStatus;
  amount?: number;
  waitingDaysForEligibility?: number;
}) {
  if (!amountStatus) {
    return <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>;
  }
  let text: ReactNode = REFERRAL_AMOUNT_STATUS_DISPLAY_NAME[amountStatus];
  let textColor = colorsV2.textColorNeutralSecondary;
  let infoMessage: string | undefined;
  const highlight = amountStatus === 'ELIGIBLE';

  switch (amountStatus) {
    case 'ELIGIBLE':
      text = `+${formatMoney(amount)}`;
      textColor = colorsV2.textColorSuccessPrimary;
      break;
    case 'INVALID':
      textColor = colorsV2.textColorErrorPrimary;
      break;
    case 'ALMOST_ELIGIBLE':
      textColor = colorsV2.textColorWarningPrimary;
      infoMessage = `Chờ thêm ${waitingDaysForEligibility} ngày nữa để nhận thưởng`;
      break;
    default:
      break;
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', columnGap: 4 }}>
      <span style={{ ...dolTextStyle(highlight ? 'semi-bold/14-20' : 'regular/14-20'), color: textColor }}>
        {text}
      </span>
      {infoMessage && (
        <span
          title={infoMessage}
          aria-label={infoMessage}
          data-testid="referral-money-info"
          style={{
            ...dolTextStyle('regular/12-16', 'gray100'),
            cursor: 'help',
            alignSelf: 'center',
          }}
        >
          ⓘ
        </span>
      )}
    </div>
  );
}

/** TableCellContentAmount — số tiền giao dịch (+xanh / -đỏ). */
function AmountCell({
  eventType,
  amount,
}: {
  eventType?: 'INCREASE' | 'DECREASE';
  amount?: number;
}) {
  if (!amount) return <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>;
  const positive = eventType === 'INCREASE';
  return (
    <span
      style={{
        ...dolTextStyle('medium/14-20'),
        color: positive ? colorsV2.textColorSuccessPrimary : colorsV2.textColorErrorPrimary,
      }}
    >
      {positive ? '+' : '-'}
      {formatMoney(amount)}
    </span>
  );
}

/** TableCellContentActivity — mô tả giao dịch theo eventType. */
function ActivityCell({ row }: { row: ReferralTransactionRow }) {
  const EVENT_DISPLAY_TEXT = { DECREASE: 'Rút tiền', INCREASE: 'Nhận tiền thưởng' } as const;
  if (!row.eventType) {
    return <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>;
  }
  return (
    <div style={verticalSpace(2)}>
      <div style={dolTextStyle('medium/14-20', 'textColorNeutralPrimary')}>
        {EVENT_DISPLAY_TEXT[row.eventType]}
      </div>
      {row.eventType === 'DECREASE' && (
        <span style={dolTextStyle('regular/12-20', 'textColorNeutralSecondary')}>
          Đến tài khoản {row.paymentAccount?.accountNumber} - {row.paymentAccount?.bankName}
        </span>
      )}
      {row.eventType === 'INCREASE' && (
        <span style={dolTextStyle('regular/12-20', 'textColorNeutralSecondary')}>
          Giới thiệu thành công {row.referrerUser?.name}
        </span>
      )}
    </div>
  );
}

/** Nút xem chi tiết (ButtonIconSecondaryButtonIcon eye doltech). */
function ViewDetailButton({ onClick }: { onClick?: (id: string) => void }) {
  return (
    <button
      type="button"
      aria-label="Xem chi tiết"
      onClick={onClick as () => void}
      style={{
        border: 'none',
        background: 'transparent',
        cursor: 'pointer',
        padding: 6,
        display: 'flex',
        color: colorsV2.gray120,
      }}
    >
      <IconEye size={20} />
    </button>
  );
}

// ─── Table chrome — port ReferralManagementTable ──────────────────────────────

export interface ReferralTableFooterProps {
  totalElements?: number;
  totalPages?: number;
  page?: number;
  /** "4 người" / "3 giao dịch" (extraInfo doltech). */
  extraInfo?: string;
  onPageChange?: (page: number) => void;
}

/** ReferralManagementFooterPagination port — info + prev/next (bản tối giản). */
export function TableFooterPagination({
  totalElements = 0,
  totalPages = 1,
  page = 0,
  extraInfo,
  onPageChange,
}: ReferralTableFooterProps) {
  return (
    <div
      style={{
        ...flexGap(12),
        alignItems: 'center',
        justifyContent: 'flex-end',
        padding: '4px 16px 0',
      }}
    >
      <span style={dolTextStyle('regular/14-20', 'textColorNeutralSecondary')}>
        {extraInfo ?? `${totalElements} dòng`}
      </span>
      <button
        type="button"
        aria-label="Trang trước"
        disabled={page <= 0}
        onClick={() => onPageChange?.(page - 1)}
        style={{
          border: 'none',
          borderRadius: 8,
          background: 'transparent',
          color: page <= 0 ? colorsV2.gray60 : colorsV2.gray140,
          cursor: page <= 0 ? 'not-allowed' : 'pointer',
          padding: '4px 10px',
        }}
      >
        ‹
      </button>
      <span style={dolTextStyle('regular/14-20', 'textColorNeutralSecondary')}>
        Trang {page + 1}/{Math.max(totalPages, 1)}
      </span>
      <button
        type="button"
        aria-label="Trang sau"
        disabled={page + 1 >= totalPages}
        onClick={() => onPageChange?.(page + 1)}
        style={{
          border: 'none',
          borderRadius: 8,
          background: 'transparent',
          color: page + 1 >= totalPages ? colorsV2.gray60 : colorsV2.gray140,
          cursor: page + 1 >= totalPages ? 'not-allowed' : 'pointer',
          padding: '4px 10px',
        }}
      >
        ›
      </button>
    </div>
  );
}

function TableShell({
  columns,
  children,
  loading,
  emptyMessage,
  emptyAction,
  testId,
}: {
  columns: { title: string; width?: number }[];
  children: ReactNode;
  loading?: boolean;
  emptyMessage: string;
  emptyAction?: ReactNode;
  testId: string;
}) {
  if (loading) {
    return (
      <div
        data-testid={`${testId}-loading`}
        style={{
          ...flexGap(8),
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 200,
          color: colorsV2.gray120,
        }}
      >
        <span style={dolTextStyle('regular/14-20', 'gray120')}>Đang tải dữ liệu...</span>
      </div>
    );
  }
  return (
    <div data-testid={testId}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'separate',
          borderSpacing: '0 8px',
          tableLayout: 'fixed',
        }}
      >
        <thead>
          <tr>
            {columns.map((col, i) => (
              <th
                key={col.title + i}
                style={{
                  ...dolTextStyle('semi-bold/14-20', 'gray120'),
                  textTransform: 'uppercase',
                  textAlign: 'left',
                  padding: '4px 12px 8px 16px',
                  width: col.width,
                  backgroundColor: 'transparent',
                }}
              >
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
      {Children.count(children) === 0 && (
        <div
          style={{
            ...flexGap(8),
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 200,
            backgroundColor: colorsV2.gray5,
            borderRadius: 12,
            color: colorsV2.gray100,
          }}
        >
          <span style={dolTextStyle('regular/14-20', 'gray100')}>{emptyMessage}</span>
          {emptyAction}
        </div>
      )}
    </div>
  );
}

function Td({ children, first, last }: { children: ReactNode; first?: boolean; last?: boolean }) {
  return (
    <td
      style={{
        padding: 16,
        backgroundColor: colorsV2.neutral0,
        borderBottom: 'none',
        borderRadius: first ? '12px 0 0 12px' : last ? '0 12px 12px 0' : undefined,
        verticalAlign: 'top',
        overflow: 'hidden',
      }}
    >
      {children}
    </td>
  );
}

// ─── CodeTable — listing "Tổng quan Referral" ─────────────────────────────────

export interface CodeTableProps {
  rows?: ReferralRedemptionRow[];
  loading?: boolean;
  /** Trang hiện tại (STT = size*page + index + 1 — doltech TableCellContentOrder). */
  page?: number;
  size?: number;
  onViewDetail?: (redemptionId: string) => void;
  /** Empty state toàn trang (haveReferral=false doltech). */
  empty?: boolean;
  emptyAction?: ReactNode;
  emptyMessage?: string;
}

export function CodeTable({
  rows = [],
  loading,
  page = 0,
  size = 10,
  onViewDetail,
  empty,
  emptyAction,
  emptyMessage = 'Không có dữ liệu',
}: CodeTableProps) {
  if (empty) {
    return (
      <div
        data-testid="referral-code-table-empty"
        style={{
          ...flexGap(8),
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: 200,
          backgroundColor: colorsV2.gray5,
          borderRadius: 12,
          padding: 24,
        }}
      >
        <span style={dolTextStyle('regular/14-20', 'gray100')}>{emptyMessage}</span>
        {emptyAction}
      </div>
    );
  }
  return (
    <TableShell
      testId="referral-code-table"
      loading={loading}
      emptyMessage={emptyMessage}
      emptyAction={emptyAction}
      columns={[
        { title: 'STT', width: 64 },
        { title: 'Người được giới thiệu', width: 226 },
        { title: 'mã giới thiệu', width: 200 },
        { title: 'Trạng thái', width: 184 },
        { title: 'Ngày tạo', width: 168 },
        { title: 'tiền thưởng', width: 144 },
        { title: '', width: 64 },
      ]}
    >
      {rows.map((row, index) => (
        <tr key={row.id} data-testid={`referral-code-row-${row.id}`}>
          <Td first>
            <span style={dolTextStyle('regular/14-20', 'gray180')}>{size * page + index + 1}</span>
          </Td>
          <Td>
            <InvitedUserCell name={row.referredUser?.name} phone={row.referredUser?.phone} />
          </Td>
          <Td>
            <RefCodeCell codeId={row.codeId} codeExpiredAt={row.codeExpiredAt} />
          </Td>
          <Td>
            {row.status ? (
              <ReferralStatusChip
                tone={redemptionStatusTone(row.status)}
                label={REFERRAL_REDEMPTION_STATUS_DISPLAY_NAME[row.status]}
                dateAt={row.statusAt}
              />
            ) : (
              <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>
            )}
          </Td>
          <Td>
            <span style={dolTextStyle('regular/14-20', 'gray180')}>
              {formatDateVi(row.createdAt)}
            </span>
          </Td>
          <Td>
            <MoneyCell
              amountStatus={row.amountStatus}
              amount={row.amount}
              waitingDaysForEligibility={row.waitingDaysForEligibility}
            />
          </Td>
          <Td last>
            <ViewDetailButton onClick={() => onViewDetail?.(row.id)} />
          </Td>
        </tr>
      ))}
    </TableShell>
  );
}

// ─── TransactionTable — listing "Quản lý tiền thưởng" ─────────────────────────

export interface TransactionTableProps {
  rows?: ReferralTransactionRow[];
  loading?: boolean;
  onViewDetail?: (transactionId: string) => void;
  emptyMessage?: string;
}

export function TransactionTable({
  rows = [],
  loading,
  onViewDetail,
  emptyMessage = 'Không có dữ liệu',
}: TransactionTableProps) {
  return (
    <TableShell
      testId="referral-transaction-table"
      loading={loading}
      emptyMessage={emptyMessage}
      columns={[
        { title: 'Ngày giao dịch', width: 168 },
        { title: 'mô tả giao dịch', width: 458 },
        { title: 'số tiền', width: 180 },
        { title: 'Trạng thái', width: 180 },
        { title: '', width: 64 },
      ]}
    >
      {rows.map((row) => (
        <tr key={row.id} data-testid={`referral-transaction-row-${row.id}`}>
          <Td first>
            <span style={dolTextStyle('regular/14-20', 'gray180')}>
              {formatDateVi(row.createdAt)}
            </span>
          </Td>
          <Td>
            <ActivityCell row={row} />
          </Td>
          <Td>
            <AmountCell eventType={row.eventType} amount={row.requestAmount} />
          </Td>
          <Td>
            {row.status ? (
              <ReferralStatusChip
                tone={withdrawStatusTone(row.status)}
                label={WITHDRAW_STATUS_DISPLAY_TEXT[row.status]}
                dateAt={row.statusAt}
              />
            ) : (
              <span style={dolTextStyle('regular/14-20', 'textColorNeutralDim')}>-</span>
            )}
          </Td>
          <Td last>
            <ViewDetailButton onClick={() => onViewDetail?.(row.id)} />
          </Td>
        </tr>
      ))}
    </TableShell>
  );
}
