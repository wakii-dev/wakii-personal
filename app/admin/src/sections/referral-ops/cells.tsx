// Referral-ops shared cells — port 1:1 doltech referral listing cells (labels giữ
// nguyên), nguồn:
//   shared/ui/Table/TableCellContentStatusWithdrawal (trạng thái rút tiền + statusAt)
//   shared/ui/TableCellContentAdminSuspiciousBehaviorStatus (Chưa xử lý/Đã xử lý)
//   program-management/{TableCellContentAdminProgramName,TableCellContentAdminProgramType}
//   ui/lib/figma/Table/TableCellContentGeneralText (primary + subTexts)
//   ui/lib/figma/Table/TableCellContentAdminDateUserModified (date + bởi author)
//   user-group-management/columns/CellGroupName (tên nhóm + 'N người dùng')
// CellUserCard / ViewLink — tái dùng QUA IMPORT từ sections/assignment/cells.tsx.
// Styling scoped `rfo-*` qua <style>, MỌI màu từ colorsV2 — cấm hex/rgba.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  PROGRAM_STATUS_DISPLAY_TEXT,
  PROGRAM_TYPE_DISPLAY_TEXT,
  RESOLVE_SUSPICIOUS_STATUS_DISPLAY_TEXT,
  TRANSACTION_STATUS_DISPLAY_TEXT,
  formatThousand,
  type ProgramStatus,
  type ProgramType,
  type ResolveSuspiciousStatus,
  type TransactionStatus,
} from '../../data/referral-ops-constants.js';
import { formatDateTime2 } from '../assignment/utils.js';

const EMPTY_TEXT = '-';

// ─── TableCellContentGeneralText — primary + các dòng sub ────────────────────────────

export function CellGeneralText({
  text,
  subTexts = [],
}: {
  text?: string | null;
  subTexts?: Array<string | null | undefined>;
}) {
  if (!text) {
    return <span className="rfo-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary rfo-ellipsis" title={text}>
        {text}
      </span>
      {subTexts.filter(Boolean).map((sub) => (
        <span key={sub as string} className="rfo-cell-sub rfo-ellipsis">
          {sub}
        </span>
      ))}
    </div>
  );
}

// ─── TableCellContentStatusWithdrawal — pill trạng thái + ngày xác nhận ─────────────

export const WITHDRAWAL_STATUS_COLOR: Record<TransactionStatus, string> = {
  PENDING: colorsV2.yellow100,
  TRANSFERRED: colorsV2.blue100,
  COMPLETED: colorsV2.green100,
  PAYMENT_ACCOUNT_INVALID: colorsV2.red100,
  REQUEST_COMPLAINT: colorsV2.red100,
};

export function CellWithdrawalStatus({ record }: { record: { status: TransactionStatus; statusAt?: string } }) {
  const color = WITHDRAWAL_STATUS_COLOR[record.status];
  return (
    <div className="rfo-cell">
      <span className="rfo-status-line">
        <span aria-hidden className="rfo-dot" style={{ background: color }} />
        <span style={{ color }}>{TRANSACTION_STATUS_DISPLAY_TEXT[record.status]}</span>
      </span>
      {record.statusAt && (
        <span className="rfo-cell-sub">{formatDateTime2(record.statusAt)}</span>
      )}
    </div>
  );
}

// ─── TableCellContentAdminSuspiciousBehaviorStatus — Chưa xử lý / Đã xử lý ──────────

export function CellSuspiciousStatus({ status }: { status: ResolveSuspiciousStatus }) {
  const resolved = status === 'COMPLETED';
  const color = resolved ? colorsV2.green100 : colorsV2.yellow100;
  return (
    <span className="rfo-status-line">
      <span aria-hidden className="rfo-dot" style={{ background: color }} />
      <span style={{ color }}>{RESOLVE_SUSPICIOUS_STATUS_DISPLAY_TEXT[status]}</span>
    </span>
  );
}

// ─── TableCellContentAdminProgramName — tên + pill trạng thái chương trình ──────────

export const PROGRAM_STATUS_COLOR: Record<ProgramStatus, string> = {
  UPCOMING: colorsV2.yellow100,
  ONGOING: colorsV2.blue100,
  ENDED: colorsV2.gray120,
  EARLY_ENDED: colorsV2.red100,
};

export function CellProgramName({ name, status }: { name: string; status: ProgramStatus }) {
  const color = PROGRAM_STATUS_COLOR[status];
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary rfo-ellipsis" title={name}>
        {name}
      </span>
      <span className="rfo-status-line">
        <span aria-hidden className="rfo-dot" style={{ background: color }} />
        <span style={{ color }}>{PROGRAM_STATUS_DISPLAY_TEXT[status]}</span>
      </span>
    </div>
  );
}

// ─── TableCellContentAdminProgramType — 'Công khai' / 'Đặc biệt · <nhóm>' ───────────

export function CellProgramType({ type, specialGroupName }: { type: ProgramType; specialGroupName?: string }) {
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary">{PROGRAM_TYPE_DISPLAY_TEXT[type]}</span>
      {type === 'SPECIAL_GROUP' && specialGroupName && (
        <span className="rfo-cell-sub rfo-ellipsis">{specialGroupName}</span>
      )}
    </div>
  );
}

// ─── CellDuration — 'thời gian diễn ra' from → to ───────────────────────────────────

export function CellDuration({ from, to }: { from: string; to: string }) {
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary">{formatDateTime2(from)}</span>
      <span className="rfo-cell-sub">→ {formatDateTime2(to)}</span>
    </div>
  );
}

// ─── CellMoney — '1,250,000đ' (formatNumber THOUSAND_FORMAT) / CellDayCount — '30 ngày'

export function CellMoney({ amount, suffix = 'đ' }: { amount?: number; suffix?: string }) {
  if (!amount) {
    return <span className="rfo-cell-sub">{EMPTY_TEXT}</span>;
  }
  return <span className="rfo-cell-primary">{formatThousand(amount)}{suffix}</span>;
}

export function CellDayCount({ totalDays }: { totalDays?: number }) {
  if (!totalDays) {
    return <span className="rfo-cell-sub">{EMPTY_TEXT}</span>;
  }
  return <span className="rfo-cell-primary">{totalDays} ngày</span>;
}

// ─── CellDateUserModified — date + 'bởi author' (NGÀY TẠO / LAST MODIFIED) ──────────

export function CellDateModified({ date, author }: { date: string; author: string }) {
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary">{formatDateTime2(date)}</span>
      <span className="rfo-cell-sub">bởi {author}</span>
    </div>
  );
}

// ─── CellGroupName — tên nhóm + 'N người dùng' ──────────────────────────────────────

export function CellGroupName({ name, userCount }: { name: string; userCount?: number }) {
  return (
    <div className="rfo-cell">
      <span className="rfo-cell-primary rfo-ellipsis" title={name}>
        {name}
      </span>
      <span className="rfo-cell-sub">{userCount ?? 0} người dùng</span>
    </div>
  );
}

// ─── SectionTitle uppercase doltech (SectionTitle14pxUppercase) ─────────────────────

export function SectionTitle({ text }: { text: string }) {
  return (
    <p className="rfo-section-title" style={{ margin: 0 }}>
      {text}
    </p>
  );
}

// ─── InfoItemKyc — label + content (drawer/modal chi tiết, không icon SystemV2) ─────

export function InfoItem({ label, content, danger }: { label: string; content?: string | null; danger?: boolean }) {
  return (
    <div className="rfo-info-item">
      <span className="rfo-info-label">{label}</span>
      <span className="rfo-info-content" style={danger ? { color: colorsV2.red100 } : undefined}>
        {content || EMPTY_TEXT}
      </span>
    </div>
  );
}

// ─── CSS — mọi màu từ colorsV2 (không hardcode) ─────────────────────────────────────

export const REFERRAL_CELLS_CSS = `
.rfo-cell { display: grid; gap: 2px; align-items: center; min-width: 0; }
.rfo-cell-primary { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; }
.rfo-cell-sub { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; min-width: 0; }
.rfo-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rfo-dot { width: 4px; height: 4px; border-radius: 50%; flex: none; display: inline-block; }
.rfo-status-line { display: inline-flex; align-items: center; gap: 4px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black80}; }
.rfo-section-title { font-size: 14px; line-height: 20px; font-weight: 600; text-transform: uppercase; color: ${colorsV2.black100}; }
.rfo-info-item { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 12px; align-items: baseline; }
.rfo-info-label { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.rfo-info-content { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; min-width: 0; overflow-wrap: anywhere; }
.rfo-row-actions { display: inline-flex; align-items: center; gap: 10px; }
`;
