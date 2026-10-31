// Marking shared cells — port 1:1 doltech entrance-test-v2 listing cells (labels
// tiếng Việt giữ nguyên):
//   features/data-entry/components/Cells/CellContentEntranceTestDealID.tsx (CellContact)
//   features/data-entry/components/Cells/CellCompany.tsx (Từ — COMPANY_CONTENT)
//   AdminUserEntranceTestByStatus/index.tsx cột 'Test info' (name · program · level ·
//     mins · Online/Offline · Due — CellStrapiCMS mock label thô)
//   .../summarize/ta-tm/component/table-cell/CellStatusEntranceTestStatusAndProgress.tsx
//     (status dot + sub theo status — SUBMITTED/IN_MARKING/DONE/TAKEN_BY_SYSTEM/CS_*)
//   test-marker/{waiting-for-mark,marking,marked} extra columns: 'Ngày nộp bài'
//     (getPeriodTime + TIME_MONTH_NAME_FORMAT), 'Ngày chấm xong' (+ Có chấm lại · EC),
//     'EC in charge' (TextCopyable + Created date).
// Styling scoped `mk-*` qua <style> (pattern cso-*), MỌI màu colorsV2.
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { getPeriodTime } from '../assignment/utils.js';
import { companyLabel } from '../../data/marking-company.js';
import type { MarkingCompany } from '../../data/marking-company.js';
import {
  entranceStatusOf,
  type EntranceMarkingRow,
  type EntranceMarkerPerson,
} from '../../data/marking-entrance.js';

const EMPTY_TEXT = '-';
const MONTHS_ABBR = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
] as const;

/** formatDate(iso, TIME_MONTH_NAME_FORMAT) — 'MMM DD, yyyy' (vd 'Oct 30, 2026'). */
export function formatMonthName(iso?: string | null): string {
  if (!iso) {
    return '';
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  return `${MONTHS_ABBR[d.getMonth()]} ${String(d.getDate()).padStart(2, '0')}, ${d.getFullYear()}`;
}

// ─── CellContentEntranceTestDealID — tên + phone/email sub (click mở bài chấm) ───────

export function CellContact({
  row,
  onOpen,
}: {
  row: EntranceMarkingRow;
  onOpen?: (row: EntranceMarkingRow) => void;
}) {
  const name = `${row.contact.firstName} ${row.contact.lastName}`.trim();
  return (
    <div className="mk-cell">
      {onOpen ? (
        <button type="button" className="mk-contact-link" onClick={() => onOpen(row)}>
          {name}
        </button>
      ) : (
        <span className="mk-cell-primary mk-ellipsis" title={name}>
          {name}
        </span>
      )}
      <span className="mk-cell-sub">
        <span className="mk-ellipsis">{row.contact.phone ?? row.contact.email}</span>
      </span>
    </div>
  );
}

// ─── CellCompany — cột 'Từ' (COMPANY_CONTENT label) ──────────────────────────────────

export function CellCompany({ company }: { company: MarkingCompany }) {
  return <span className="mk-cell-primary">{companyLabel(company)}</span>;
}

// ─── 'Test info' — name · program · level · mins · mode · Due ────────────────────────

export function CellTestInfo({ row }: { row: EntranceMarkingRow }) {
  const test = row.entranceTest;
  const mins = `${Math.round(test.durationInSeconds / 60)} mins`;
  return (
    <div className="mk-cell">
      <span className="mk-cell-primary mk-ellipsis" title={test.name}>
        {test.name}
      </span>
      <span className="mk-cell-sub mk-wrap">
        <span>{test.program}</span>
        <span aria-hidden className="mk-dot" />
        <span>{test.level}</span>
        <span aria-hidden className="mk-dot" />
        <span>{mins}</span>
        <span aria-hidden className="mk-dot" />
        <span>{row.mode === 'ONLINE' ? 'Online' : 'Offline'}</span>
        {row.mode === 'ONLINE' && row.dueDate && (
          <>
            <span aria-hidden className="mk-dot" />
            <span>Due: {formatMonthName(row.dueDate)}</span>
          </>
        )}
      </span>
    </div>
  );
}

// ─── CellStatusEntranceTestStatusAndProgress — dot + label + sub theo status ─────────

export function CellEntranceStatus({ row }: { row: EntranceMarkingRow }) {
  const option = entranceStatusOf(row);
  const colorToken: Record<string, string> = {
    gray: colorsV2.gray60,
    blue: colorsV2.blue100,
    yellow: colorsV2.yellow100,
    red: colorsV2.red100,
    green: colorsV2.green100,
  };
  const label = row.mode === 'OFFLINE' && option.labelOffline ? option.labelOffline : option.label;
  let sub: string | null = null;
  switch (row.status) {
    case 'SUBMITTED':
      sub = `Submitted: ${formatMonthName(row.submittedAt)}`;
      break;
    case 'IN_MARKING':
      sub = `Marker: ${row.markedBy?.name ?? EMPTY_TEXT}`;
      break;
    case 'DONE':
      sub = `Chấm xong: ${formatMonthName(row.markedAt)}`;
      break;
    case 'TAKEN_BY_SYSTEM':
      sub = row.takenAt ? formatMonthName(row.takenAt) : null;
      break;
    case 'CS_PLAN_TO_SEND_TO_STUDENT':
      sub = `Ngày hẹn: ${formatMonthName(row.dueDate)}`;
      break;
    case 'CS_SENT_TO_STUDENT':
    case 'CS_SENT_TO_STUDENT_LATE':
      sub = `Chấm xong: ${formatMonthName(row.markedAt)}`;
      break;
    default:
      sub = null;
  }
  return (
    <div className="mk-cell">
      <span className="mk-cell-primary">
        <span aria-hidden className="mk-dot lg" style={{ background: colorToken[option.color] }} />
        <span style={{ color: colorToken[option.color] }}>{label}</span>
      </span>
      {sub && <span className="mk-cell-sub">{sub}</span>}
      {(row.status === 'SUBMITTED' || row.status === 'IN_MARKING') && (
        <span className="mk-cell-sub">
          {row.progress.submittedSkillCount}/{row.progress.totalSkill} sections
        </span>
      )}
    </div>
  );
}

// ─── 'Ngày nộp bài' — getPeriodTime (highlight > 1 ngày) + date ──────────────────────

export function CellNgayNop({ submittedAt }: { submittedAt?: string }) {
  if (!submittedAt) {
    return <span className="mk-cell-sub">{EMPTY_TEXT}</span>;
  }
  const period = getPeriodTime(submittedAt);
  return (
    <div className="mk-cell">
      <span className={period.shouldHightLight ? 'mk-time-highlight' : 'mk-cell-primary'}>
        {period.message}
      </span>
      <span className="mk-cell-sub">{formatMonthName(submittedAt)}</span>
    </div>
  );
}

// ─── 'Ngày chấm xong' — date (+ Có chấm lại · EC khi remarkRequestedBy) ──────────────

export function CellNgayChamXong({ row }: { row: EntranceMarkingRow }) {
  if (!row.markedAt) {
    return <span className="mk-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="mk-cell">
      <span className="mk-cell-primary">{formatMonthName(row.markedAt)}</span>
      {row.remarkRequestedBy && (
        <span className="mk-cell-sub">
          <span>Có chấm lại</span>
          <span aria-hidden className="mk-dot" />
          <span>EC: {row.remarkRequestedBy.name}</span>
        </span>
      )}
    </div>
  );
}

// ─── 'EC in charge' — TextCopyable name + Created date ───────────────────────────────

export function CellEcInCharge({
  person,
  createdAt,
}: {
  person?: EntranceMarkerPerson;
  createdAt: string;
}) {
  return (
    <div className="mk-cell">
      <span className="mk-cell-primary mk-ellipsis">{person?.name ?? EMPTY_TEXT}</span>
      <span className="mk-cell-sub">Created: {formatMonthName(createdAt)}</span>
    </div>
  );
}

// ─── CSS — mọi màu từ colorsV2 (không hardcode) ──────────────────────────────────────

export const MARKING_CELLS_CSS = `
.mk-cell { display: grid; gap: 2px; align-items: center; min-width: 0; }
.mk-cell-primary { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; display: inline-flex; align-items: center; gap: 4px; }
.mk-cell-sub { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; min-width: 0; }
.mk-cell-sub.mk-wrap { flex-wrap: wrap; }
.mk-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mk-dot { width: 3px; height: 3px; border-radius: 50%; flex: none; display: inline-block; background: ${colorsV2.gray40}; }
.mk-dot.lg { width: 4px; height: 4px; }
.mk-time-highlight { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.accent100}; }
.mk-contact-link { border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.blue100}; text-align: left; }
.mk-contact-link:hover { text-decoration: underline; }
`;
