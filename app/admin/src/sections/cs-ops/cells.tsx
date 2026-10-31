// CS-ops shared cells — port 1:1 doltech listing cells (labels tiếng Việt giữ nguyên):
//   teacher/course-management/pages/supply-class/components/{CellContentNgayBuoi,
//     CellCourseSyllabusCode,CellContentTeacherProjectedOrSupply,CellNumber,
//     CellNumberByNumber}.tsx
//   eccs/page/page-components/SectionBuoiCanDiemDanh → CellCourseAttendance (status)
//   eccs/page/page-components/SectionHVVangCanLienHe/columns/{CellStatus,
//     CellGoiVangDeadline,CellSendSmsStatus}.tsx
//   eccs/page/page-components/SectionMissingEntranceForm/columns/CellFeedbackRemind.tsx
//   ui/lib/figma/Table/TableCellContentUserInfo (subClassKey + phone sub)
//   shared/components/CellLastModifiedAt (date + author)
// CellStudent / CellCourseInfo / CellCourseInfoStatistic / CellUserCard / ViewLink —
// tái dùng QUA IMPORT từ sections/assignment/cells.tsx (same doltech nguồn gốc,
// không đụng file đó). Styling scoped `cso-*` qua <style>, MỌI màu colorsV2.
import type { ReactNode } from 'react';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { AssignmentPerson, AssignmentStudent } from '../../data/assignment-types.js';
import { formatDateTime2, formatDateTime6, secondsToShortTimeString } from '../assignment/utils.js';

const EMPTY_TEXT = '-';

// ─── CellContentNgayBuoi — date + time range + buổi N ───────────────────────────────

export function CellNgayBuoi({
  date,
  startTime,
  endTime,
  sessionNumber,
}: {
  date?: string;
  startTime?: string;
  endTime?: string;
  sessionNumber?: number;
}) {
  return (
    <div className="cso-cell">
      <span className="cso-cell-primary">
        {date ? formatDateTime2(date).split(', ')[1] ?? EMPTY_TEXT : EMPTY_TEXT}
      </span>
      <span className="cso-cell-sub">
        {startTime && endTime ? `${startTime} - ${endTime}` : EMPTY_TEXT}
        {sessionNumber !== undefined && (
          <>
            <span aria-hidden className="cso-dot cso-dot-inline" />
            <span>Buổi {sessionNumber}</span>
          </>
        )}
      </span>
    </div>
  );
}

// ─── CellCourseSyllabusCode — courseName + syllabusCode (+ description) ─────────────

export function CellCourseSyllabusCode({
  courseName,
  syllabusCode,
  syllabusCodeDescription,
  sessionNumber,
}: {
  courseName?: string;
  syllabusCode?: string;
  syllabusCodeDescription?: string;
  sessionNumber?: number;
}) {
  return (
    <div className="cso-cell">
      <span className="cso-cell-primary cso-ellipsis" title={courseName}>
        {courseName ?? EMPTY_TEXT}
      </span>
      <span className="cso-cell-sub">
        <span className="cso-cell-strong">{syllabusCode ?? EMPTY_TEXT}</span>
        {sessionNumber !== undefined && <span>Buổi {sessionNumber}</span>}
      </span>
      {syllabusCodeDescription && (
        <span className="cso-cell-sub cso-ellipsis">{syllabusCodeDescription}</span>
      )}
    </div>
  );
}

// ─── CellContentTeacherProjectedOrSupply — tên + role Projected/Supply ──────────────

export function CellTeacherRole({
  projectedTeacher,
  supplyTeacher,
}: {
  projectedTeacher?: AssignmentPerson | null;
  supplyTeacher?: AssignmentPerson | null;
}) {
  // CellContentTeacherProjectedOrSupply doltech: supplyTeacher ưu tiên (badge
  // 'Dạy thay'), fallback projectedTeacher.
  const teacher = supplyTeacher ?? projectedTeacher;
  if (!teacher) {
    return <span className="cso-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="cso-cell">
      <span className="cso-cell-primary cso-ellipsis">{teacher.name}</span>
      <span className="cso-cell-sub">
        {supplyTeacher ? 'Dạy thay' : 'Projected'}
        <span aria-hidden className="cso-dot cso-dot-inline" />
        <span className="cso-ellipsis">{teacher.email}</span>
      </span>
    </div>
  );
}

// ─── CellCourseAttendance — status điểm danh GV (label + sub màu colorsV2) ──────────

type AttendanceStatusSpec = { label: string; color: string };

export const ATTENDANCE_STATUS_SPEC: Record<string, AttendanceStatusSpec> = {
  LATE_BUT_COMPLETED: { label: 'Đã điểm danh trễ', color: colorsV2.red100 },
  LATE: { label: 'Trễ điểm danh', color: colorsV2.red100 },
  NOT_COMPLETED: { label: 'Chưa điểm danh', color: colorsV2.blue100 },
  COMPLETED: { label: 'Đã điểm danh', color: colorsV2.green100 },
  UPCOMING: { label: 'Chưa diễn ra', color: colorsV2.gray120 },
};

export function CellAttendanceStatus({
  status,
  attendanceCheckAt,
  expiredTimeDiffInSeconds,
}: {
  status: string;
  attendanceCheckAt?: string;
  expiredTimeDiffInSeconds?: number;
}) {
  const spec = ATTENDANCE_STATUS_SPEC[status] ?? { label: status, color: colorsV2.yellow100 };
  const done = status === 'COMPLETED' || status === 'LATE_BUT_COMPLETED';
  return (
    <div className="cso-cell">
      <span className="cso-status-line">
        <span aria-hidden className="cso-dot" style={{ background: spec.color }} />
        <span style={{ color: spec.color }}>{spec.label}</span>
      </span>
      {done && attendanceCheckAt && (
        <span className="cso-cell-sub">{formatDateTime6(attendanceCheckAt)}</span>
      )}
      {!done && status !== 'UPCOMING' && (expiredTimeDiffInSeconds ?? 0) > 0 && (
        <span className="cso-cell-sub">
          Đã qua {secondsToShortTimeString(expiredTimeDiffInSeconds ?? 0)}
        </span>
      )}
    </div>
  );
}

// ─── CellNumberByNumber — 'a / b' + icon (HV VẮNG / RED FLAG) ───────────────────────

export function CellNumberPair({
  icon,
  value1,
  value2,
}: {
  icon?: ReactNode;
  value1?: number;
  value2?: number;
}) {
  return (
    <span className="cso-number-pair">
      {icon}
      <span className="cso-cell-primary">
        {value1 ?? 0}/{value2 ?? 0}
      </span>
    </span>
  );
}

// ─── CellFeedbackRemind — 'Gửi mail lần N' màu theo count + last email date ─────────

export function CellFeedbackRemind({
  reminderCount,
  lastEmailAt,
}: {
  reminderCount: number;
  lastEmailAt?: string;
}) {
  const count = Math.min(Math.max(reminderCount, 1), 3);
  const color = count === 1 ? colorsV2.green100 : count === 2 ? colorsV2.yellow120 : colorsV2.red100;
  return (
    <div className="cso-cell">
      <span className="cso-cell-medium" style={{ color }}>
        Gửi mail lần {reminderCount}
      </span>
      <span className="cso-cell-sub">{formatDateTime6(lastEmailAt)}</span>
    </div>
  );
}

// ─── DotStatus + CellStatus gọi vắng — Archived/Đã làm/Đang làm/Chưa làm ─────────────

export type DotColor = 'green' | 'blue' | 'gray' | 'purple' | 'red' | 'yellow';

export const DOT_COLOR: Record<DotColor, string> = {
  green: colorsV2.green100,
  blue: colorsV2.blue100,
  gray: colorsV2.gray60,
  purple: colorsV2.purple100,
  red: colorsV2.red100,
  yellow: colorsV2.yellow100,
};

export function DotStatus({ color, text }: { color: DotColor; text: string }) {
  return (
    <span className="cso-status-line">
      <span aria-hidden className="cso-dot" style={{ background: DOT_COLOR[color] }} />
      <span style={{ color: DOT_COLOR[color] }}>{text}</span>
    </span>
  );
}

export function CellGoiVangStatus({
  actionAt,
  deadlineAt,
  archived,
  archivedAt,
  noteFromCS,
}: {
  actionAt?: string;
  deadlineAt?: string;
  archived?: boolean;
  archivedAt?: string;
  noteFromCS?: string;
}) {
  if (archived) {
    return (
      <div className="cso-cell">
        <DotStatus color="purple" text="Archived" />
        <span className="cso-cell-sub">On: {formatDateTime6(archivedAt)}</span>
      </div>
    );
  }
  if (actionAt) {
    return (
      <div className="cso-cell">
        <DotStatus color="green" text="Đã làm" />
        <span className="cso-cell-sub">Done: {formatDateTime6(actionAt)}</span>
      </div>
    );
  }
  if (deadlineAt) {
    // From: deadline - 7 ngày (CellStatus doltech moment subtract).
    const from = new Date(new Date(deadlineAt).getTime() - 7 * 86_400_000);
    return (
      <div className="cso-cell">
        {noteFromCS ? <DotStatus color="blue" text="Đang làm" /> : <DotStatus color="gray" text="Chưa làm" />}
        <span className="cso-cell-sub">From: {formatDateTime6(from.toISOString())}</span>
      </div>
    );
  }
  return <span className="cso-cell-sub">{EMPTY_TEXT}</span>;
}

// ─── CellGoiVangDeadline — date + Đúng hạn / Còn Xh / Trễ Xh ─────────────────────────

export function CellDeadline({
  date,
  completedAt,
}: {
  date?: string;
  completedAt?: string;
}) {
  if (!date) {
    return <span className="cso-cell-sub">{EMPTY_TEXT}</span>;
  }
  const deadlineMs = new Date(date).getTime();
  const nowMs = Date.now();
  let statusText: string;
  if (completedAt) {
    const hoursLate = Math.floor((new Date(completedAt).getTime() - deadlineMs) / 3_600_000);
    statusText = hoursLate <= 0 ? 'Đúng hạn' : `Trễ ${hoursLate}h`;
  } else {
    const hoursLeft = Math.floor((deadlineMs - nowMs) / 3_600_000);
    statusText = hoursLeft >= 0 ? `Còn ${hoursLeft}h` : `Trễ ${Math.abs(hoursLeft)}h`;
  }
  const expired = completedAt
    ? new Date(completedAt).getTime() > deadlineMs
    : nowMs > deadlineMs;
  return (
    <div className={`cso-cell${expired ? ' expired' : ''}`}>
      <span className="cso-cell-medium">{formatDateTime6(date)}</span>
      <span className="cso-cell-sub">{statusText}</span>
    </div>
  );
}

// ─── CellLastModifiedAt — date + author (NGÀY TẠO / LAST MODIFIED) ──────────────────

export function CellLastModified({ date, author }: { date?: string; author?: string }) {
  return (
    <div className="cso-cell">
      <span className="cso-cell-primary">{formatDateTime6(date)}</span>
      <span className="cso-cell-sub">bởi {author ?? EMPTY_TEXT}</span>
    </div>
  );
}

// ─── TableCellContentUserInfo sub — subClassKey · registrationKey · phone ───────────

export function StudentMeta({ student }: { student: AssignmentStudent & { phone?: string } }) {
  return (
    <span className="cso-cell-sub">
      {student.phone && <span>{student.phone}</span>}
      {student.hubspotId && (
        <>
          <span aria-hidden className="cso-dot cso-dot-inline" />
          <span>HS {student.hubspotId}</span>
        </>
      )}
    </span>
  );
}

// ─── IconGoiVangNote stand-in — 'Note' icon button (existing note → xanh) ───────────

export function CellNoteIcon({ existingNote }: { existingNote?: string }) {
  return (
    <span
      className="cso-note-icon"
      role="img"
      aria-label={existingNote ? 'Có note CS' : 'Chưa có note'}
      style={{ color: existingNote ? colorsV2.green100 : colorsV2.gray60 }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          d="M4 4h16v12l-4 4H4V4z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M8 9h8M8 13h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

// ─── CSS — mọi màu từ colorsV2 (tương thích class asm-* của StandardTable/cells mượn) ─

export const CS_OPS_CELLS_CSS = `
.cso-cell { display: grid; gap: 2px; align-items: center; min-width: 0; }
.cso-cell.expired .cso-cell-medium { color: ${colorsV2.yellow120}; }
.cso-cell-primary { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; }
.cso-cell-medium { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.cso-cell-strong { font-weight: 500; color: ${colorsV2.black80}; }
.cso-cell-sub { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; min-width: 0; }
.cso-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cso-dot { width: 4px; height: 4px; border-radius: 50%; flex: none; display: inline-block; }
.cso-dot-inline { background: ${colorsV2.gray40}; }
.cso-status-line { display: inline-flex; align-items: center; gap: 4px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black80}; }
.cso-number-pair { display: inline-flex; align-items: center; gap: 6px; color: ${colorsV2.gray100}; }
.cso-note-icon { display: inline-flex; align-items: center; }
`;
