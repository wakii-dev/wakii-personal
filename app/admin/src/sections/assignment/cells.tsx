// Shared table cells — port 1:1 doltech listing cells (labels tiếng Việt giữ nguyên):
//   ta/component/listing/base/{CellAssignmentStudent,CellAssignmentCourseInfo,
//     AssignmentNameCell,TimerHighLight}.tsx
//   ta/component/shared/{CellContentAssignmentStatusMarking,
//     CellContentAssignmentStatusInApproving,CellContentAssignmentStatusStudentRating,
//     CellAssignmentTATeacher,TableTAAssignmentActivityLast3Days→CellTaMarkStatistic}.tsx
//   common-modules/table/StudentRatingCell.tsx
//   manage/by-deadline/columns/{CellAssignmentStatus,CellProgress,CellTeacherAssign,
//     CellAssignmentOpenCloseAt}.tsx
//   manage/teacher/popover/InfoAssignmentTopStudentLate.tsx
//
// Styling: scoped classes `asm-*` qua <style> (pattern TeacherHome tw-th-*), MỌI màu
// từ @wakii/fe-shared/dol-theme colorsV2 — cấm hardcode hex.
import type { ReactNode } from 'react';
import { Avatar, Icon, Popover } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  assignmentRatingToValue,
  RATING_CONTENT_MAPPING,
  COURSE_STATUS_LABEL,
  type AssignmentCorrection,
  type AssignmentCourseRef,
  type AssignmentPerson,
  type AssignmentStudent,
  type StudentLateItem,
  type TaMarkStatistic,
} from '../../data/assignment-types.js';
import { formatDateTime2, formatDateTime6, getPeriodTime, getLastActiveFormat } from './utils.js';

const EMPTY_TEXT = '-';

// ─── ViewLink — doltech TextLink blue (row action) ───────────────────────────────────

export function ViewLink({
  text,
  onClick,
  disabled,
  ariaLabel,
}: {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      className={`asm-view-link${disabled ? ' disabled' : ''}`}
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel ?? text}
    >
      {text}
    </button>
  );
}

// ─── CellAssignmentStudent — tên (medium) + email (+ hubspotId, dot ngăn) ────────────

export function CellStudent({ student }: { student: AssignmentStudent }) {
  return (
    <div className="asm-cell-student">
      <span className="asm-cell-primary" title={student.fullName}>
        {student.fullName || student.name}
      </span>
      <span className="asm-cell-sub">
        <span className="asm-ellipsis">{student.email}</span>
        {student.hubspotId && (
          <>
            <span aria-hidden className="asm-dot asm-dot-inline" />
            <span className="asm-ellipsis">{student.hubspotId}</span>
          </>
        )}
      </span>
    </div>
  );
}

// ─── CellAssignmentCourseInfo — course + status màu + Rolling/Normal (+ Lẻ .N skill) ─

export function CellCourseInfo({ course }: { course: AssignmentCourseRef }) {
  return (
    <div className="asm-cell-course">
      <span className="asm-cell-primary asm-ellipsis" title={course.correctCourseName}>
        {course.correctCourseName}
      </span>
      <span className="asm-cell-sub">
        <span className={`asm-course-status status-${course.correctedCourseStatus}`}>
          {COURSE_STATUS_LABEL[course.correctedCourseStatus] ?? course.correctedCourseStatus}
        </span>
        <span aria-hidden className="asm-dot asm-dot-inline" />
        <span>{course.classType === 'ROLLING' ? 'Rolling' : 'Normal'}</span>
        {course.classType === 'ROLLING' && (
          <>
            <span aria-hidden className="asm-dot asm-dot-inline" />
            <span className="asm-cell-strong">
              Lẻ .{course.subClassNumber} - {course.rollingSkill}
            </span>
          </>
        )}
      </span>
    </div>
  );
}

// ─── CellAssignmentCourseInfoStatistic — biến thể by-course (opCourseKey + Normal) ───

export function CellCourseInfoStatistic({ course }: { course: AssignmentCourseRef }) {
  return (
    <div className="asm-cell-course">
      <span className="asm-cell-primary asm-ellipsis" title={course.correctCourseName}>
        {course.correctCourseName}
      </span>
      <span className="asm-cell-sub">
        <span>{course.opCourseKey}</span>
        {course.classType === 'NORMAL' && <span className="asm-cell-strong">Normal</span>}
        {course.classType === 'ROLLING' && (
          <span className="asm-cell-strong">
            Lẻ .{course.subClassNumber} - {course.rollingSkill}
          </span>
        )}
        <span className={`asm-course-status status-${course.correctedCourseStatus}`}>
          {COURSE_STATUS_LABEL[course.correctedCourseStatus] ?? course.correctedCourseStatus}
        </span>
      </span>
    </div>
  );
}

// ─── AssignmentNameCell — tên bài + type text (getAssignmentTypeNameAndIcon) ─────────

export function CellAssignmentName({ name, type }: { name: string; type: string }) {
  return (
    <div className="asm-cell-course">
      <span className="asm-cell-primary asm-ellipsis" title={name}>
        {name}
      </span>
      <span className="asm-cell-sub">{type}</span>
    </div>
  );
}

// ─── TimerHighLightComponent — time-ago (accent khi > 1 ngày) + datetime ─────────────

export function CellTimerHighlight({ time }: { time?: string | null }) {
  const period = getPeriodTime(time);
  return (
    <div className="asm-cell-course">
      <span className={period.shouldHightLight ? 'asm-time-highlight' : 'asm-cell-primary'}>
        {period.message}
      </span>
      <span className="asm-cell-sub">{formatDateTime6(time)}</span>
    </div>
  );
}

// ─── UserCardGeneral — avatar + name + subText ───────────────────────────────────────

export function CellUserCard({
  person,
  subText,
}: {
  person?: AssignmentPerson | null;
  subText?: ReactNode;
}) {
  if (!person) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="asm-cell-user">
      <Avatar size={28} src={person.avatarUrl} alt={person.name}>
        {person.name.charAt(0)}
      </Avatar>
      <div className="asm-cell-course">
        <span className="asm-cell-primary asm-ellipsis">{person.name}</span>
        {subText !== undefined ? (
          <span className="asm-cell-sub asm-ellipsis">{subText}</span>
        ) : (
          <span className="asm-cell-sub asm-ellipsis">{person.email}</span>
        )}
      </div>
    </div>
  );
}

// ─── CellContentAssignmentStatusMarking — cột 'Trạng thái chấm' ──────────────────────

const MARKING_CELL_SPEC: Record<
  string,
  { dot: keyof typeof colorsV2; label: string; color: keyof typeof colorsV2; date?: 'removed' | 'resubmit' | 'marking' }
> = {
  WAITING_FOR_AI_MARKING: { dot: 'gray60', label: 'Chờ AI chấm', color: 'black60' },
  PENDING: { dot: 'gray60', label: 'Chờ chấm', color: 'black60' },
  MARKING: { dot: 'blue100', label: 'Đang chấm', color: 'blue100' },
  REMOVED: { dot: 'yellow100', label: 'Bị teacher gỡ', color: 'yellow100', date: 'removed' },
  WAITING_FOR_RESUBMITTED: {
    dot: 'yellow100',
    label: 'Chờ HV submit lại',
    color: 'yellow100',
    date: 'resubmit',
  },
};

export function CellStatusMarking({ record }: { record: AssignmentCorrection }) {
  const { status } = record;
  if (['STUDENT_RATED', 'STUDENT_SEEN', 'APPROVED', 'IN_APPROVING', 'MARKED'].includes(status)) {
    return (
      <div className="asm-cell-status">
        <span className="asm-status-line">
          <span aria-hidden className="asm-dot" style={{ background: colorsV2.green100 }} />
          <span style={{ color: colorsV2.green100 }}>Đã chấm</span>
        </span>
        <span className="asm-status-date">{formatDateTime6(record.markingCompletedAt)}</span>
      </div>
    );
  }
  const spec = MARKING_CELL_SPEC[status];
  if (!spec) {
    return <span className="asm-status-line">{status}</span>;
  }
  const removedBySystem = record.removedBy?.name === 'System';
  const date =
    spec.date === 'removed'
      ? formatDateTime6(record.removedAt)
      : spec.date === 'resubmit'
        ? formatDateTime6(record.requestResubmittedAt)
        : undefined;
  return (
    <div className="asm-cell-status">
      <span className="asm-status-line">
        <span aria-hidden className="asm-dot" style={{ background: colorsV2[spec.dot] }} />
        <span style={{ color: colorsV2[spec.color] }}>
          {status === 'REMOVED' && removedBySystem ? 'Bị system gỡ' : spec.label}
        </span>
      </span>
      {date && <span className="asm-status-date">{date}</span>}
    </div>
  );
}

// ─── CellContentAssignmentStatusInApproving — cột 'Trạng thái duyệt' ─────────────────

export function CellStatusInApproving({ record }: { record: AssignmentCorrection }) {
  const { status } = record;
  if (['WAITING_FOR_AI_MARKING', 'PENDING', 'MARKING', 'WAITING_FOR_RESUBMITTED', 'REMOVED'].includes(status)) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  if (status === 'MARKED') {
    return (
      <span className="asm-status-line">
        <span aria-hidden className="asm-dot" style={{ background: colorsV2.gray60 }} />
        <span style={{ color: colorsV2.black60 }}>Chờ duyệt</span>
      </span>
    );
  }
  if (status === 'IN_APPROVING') {
    return (
      <span className="asm-status-line">
        <span aria-hidden className="asm-dot" style={{ background: colorsV2.blue100 }} />
        <span style={{ color: colorsV2.blue100 }}>Đang duyệt</span>
      </span>
    );
  }
  return (
    <div className="asm-cell-status">
      <span className="asm-status-line">
        <span aria-hidden className="asm-dot" style={{ background: colorsV2.green100 }} />
        <span style={{ color: colorsV2.green100 }}>Đã duyệt</span>
      </span>
      <span className="asm-status-date">{formatDateTime6(record.approvedAt)}</span>
    </div>
  );
}

// ─── CellContentAssignmentStatusStudentRating — cột 'Student rating' ─────────────────

function RatingLine({ rating, at }: { rating: AssignmentCorrection['studentRating']; at?: string | null }) {
  const value = assignmentRatingToValue(rating);
  const bad = value === 7;
  return (
    <div className="asm-cell-status">
      <span className={`asm-status-line${bad ? ' asm-rating-bad' : ''}`}>
        <Icon name="star" size={16} />
        <span>{rating ? RATING_CONTENT_MAPPING[rating] : EMPTY_TEXT}</span>
      </span>
      {at && <span className="asm-status-date">{formatDateTime6(at)}</span>}
    </div>
  );
}

export function CellStatusStudentRating({ record }: { record: AssignmentCorrection }) {
  const { status, studentRating, studentOpenMarkedAt, studentRatingAt } = record;
  if (
    [
      'WAITING_FOR_AI_MARKING',
      'PENDING',
      'MARKING',
      'WAITING_FOR_RESUBMITTED',
      'REMOVED',
      'MARKED',
      'IN_APPROVING',
    ].includes(status)
  ) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  if (status === 'STUDENT_RATED') {
    return <RatingLine rating={studentRating} at={studentRatingAt} />;
  }
  // STUDENT_SEEN / APPROVED
  if (!studentOpenMarkedAt) {
    return (
      <span className="asm-status-line">
        <span aria-hidden className="asm-dot" style={{ background: colorsV2.gray60 }} />
        <span style={{ color: colorsV2.black60 }}>Chưa mở</span>
      </span>
    );
  }
  if (!studentRating) {
    return (
      <div className="asm-cell-status">
        <span className="asm-status-line">
          <span aria-hidden className="asm-dot" style={{ background: colorsV2.yellow100 }} />
          <span style={{ color: colorsV2.yellow120 }}>Chưa đánh giá</span>
        </span>
        <span className="asm-status-date">{formatDateTime6(studentOpenMarkedAt)}</span>
      </div>
    );
  }
  return <RatingLine rating={studentRating} at={studentRatingAt} />;
}

// ─── StudentRatingCell — star + avg (fallback '-') ───────────────────────────────────

export function CellStudentRating({ value }: { value?: number }) {
  if (!value) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <span className="asm-student-rating">
      <Icon name="star" size={14} />
      <span>{Number(value).toFixed(1)}</span>
    </span>
  );
}

// ─── CellAssignmentTATeacher — avatar + tên + rating + last active ───────────────────

export function CellTaTeacher({
  person,
  userId,
  lastActivityAt,
  avgRating,
}: {
  person?: AssignmentPerson;
  userId?: string;
  lastActivityAt?: string | null;
  avgRating?: number;
}) {
  if (!person?.email) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  const lastActive = getLastActiveFormat(lastActivityAt);
  return (
    <div className="asm-cell-user">
      <Avatar size={32} src={person.avatarUrl} alt={person.name}>
        {person.name.charAt(0)}
      </Avatar>
      <div className="asm-cell-course">
        <span className="asm-cell-primary asm-ellipsis">{person.name || person.email || userId}</span>
        <span className="asm-cell-sub">
          {avgRating && <CellStudentRating value={avgRating} />}
          {lastActive && (
            <span style={{ color: lastActive === 'Online' ? colorsV2.green100 : colorsV2.black60 }}>
              {lastActive}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

// ─── CellMarkStatisticItem — total + B/W1/W2 + S1/S2/S3 (cột 'Đã gửi HV Level…') ─────

export function CellTaMarkStatistic({ data }: { data: TaMarkStatistic }) {
  const totalSpeaking = data.speakingPart1Count + data.speakingPart2Count + data.speakingPart3Count;
  const isEmpty = !(
    data.writingTask1Count > 0 ||
    data.writingTask2Count > 0 ||
    data.writingBuildASentenceCount > 0 ||
    totalSpeaking > 0
  );
  if (isEmpty) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="asm-cell-status">
      <span className="asm-cell-primary">{data.total || EMPTY_TEXT}</span>
      <span className="asm-cell-sub asm-meta-row">
        {data.writingBuildASentenceCount > 0 && <span>B: {data.writingBuildASentenceCount}</span>}
        {data.writingTask1Count > 0 && <span>W1: {data.writingTask1Count}</span>}
        {data.writingTask2Count > 0 && <span>W2: {data.writingTask2Count}</span>}
        {data.speakingPart1Count > 0 && <span>S1: {data.speakingPart1Count}</span>}
        {data.speakingPart2Count > 0 && <span>S2: {data.speakingPart2Count}</span>}
        {data.speakingPart3Count > 0 && <span>S3: {data.speakingPart3Count}</span>}
      </span>
    </div>
  );
}

// ─── by-deadline cells: DotStatus · Progress · TeacherAssign · OpenCloseAt ───────────

export function CellDeadlineStatus({ status }: { status: 'OPENING' | 'CLOSED' }) {
  const closed = status === 'CLOSED';
  return (
    <span className="asm-status-line">
      <span
        aria-hidden
        className="asm-dot"
        style={{ background: closed ? colorsV2.red100 : colorsV2.blue100 }}
      />
      <span style={{ color: closed ? colorsV2.red100 : colorsV2.blue100 }}>
        {closed ? 'Hết hạn' : 'Đang làm'}
      </span>
    </span>
  );
}

export function CellProgress({ count, total }: { count?: number; total?: number }) {
  return (
    <span className="asm-cell-primary">
      {count ?? 0}/{total ?? 0}
    </span>
  );
}

export function CellTeacherAssign({ person }: { person?: AssignmentPerson | null }) {
  if (!person) {
    return <span className="asm-cell-sub">{EMPTY_TEXT}</span>;
  }
  return (
    <div className="asm-cell-course">
      <span className="asm-cell-primary asm-ellipsis">{person.name}</span>
      <span className="asm-cell-sub asm-ellipsis">{person.email}</span>
    </div>
  );
}

export function CellOpenCloseAt({ openedAt, closedAt }: { openedAt?: string; closedAt?: string }) {
  return (
    <div className="asm-cell-course">
      <span className="asm-cell-sub">
        Ngày mở: <span className="asm-cell-strong"> {formatDateTime2(openedAt)}</span>
      </span>
      <span className="asm-cell-sub">
        Hết hạn: <span className="asm-cell-strong">{formatDateTime2(closedAt)}</span>
      </span>
    </div>
  );
}

// ─── InfoAssignmentTopStudentLate — info icon + popover top HV chờ lâu ───────────────

export function CellTopStudentLatePopover({ items }: { items: StudentLateItem[] }) {
  return (
    <Popover
      placement="bottom"
      trigger="click"
      content={
        <div className="asm-popover-late">
          {items.length === 0 ? (
            <span className="asm-cell-sub">No data</span>
          ) : (
            items.map((item, i) => {
              const period = getPeriodTime(item.lastSubmissionTime);
              return (
                <div key={i} className="asm-popover-row">
                  <span className="asm-cell-primary">{item.student.fullName}</span>
                  <span className={period.shouldHightLight ? 'asm-time-highlight' : 'asm-cell-strong'}>
                    {period.message}
                  </span>
                  <span className="asm-cell-sub">{formatDateTime6(item.lastSubmissionTime)}</span>
                </div>
              );
            })
          )}
        </div>
      }
    >
      <button
        type="button"
        className="asm-info-trigger"
        aria-label="Học viên chờ lâu nhất"
      >
        <Icon name="info-circle" size={14} />
      </button>
    </Popover>
  );
}

// ─── CSS — mọi màu từ colorsV2 (không hardcode) ──────────────────────────────────────

export const CELLS_CSS = `
.asm-cell-student, .asm-cell-course, .asm-cell-status { display: grid; gap: 2px; align-items: center; min-width: 0; }
.asm-cell-primary { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black100}; }
.asm-cell-sub { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; min-width: 0; }
.asm-cell-strong { font-weight: 500; color: ${colorsV2.black80}; }
.asm-ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.asm-dot { width: 4px; height: 4px; border-radius: 50%; flex: none; display: inline-block; }
.asm-dot-inline { background: ${colorsV2.gray40}; }
.asm-course-status.status-UPCOMING { color: ${colorsV2.yellow100}; }
.asm-course-status.status-IN_PROGRESS { color: ${colorsV2.blue100}; }
.asm-course-status.status-COMPLETED { color: ${colorsV2.green100}; }
.asm-time-highlight { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.accent100}; }
.asm-cell-user { display: flex; align-items: center; gap: 12px; min-width: 0; }
.asm-status-line { display: inline-flex; align-items: center; gap: 4px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.black80}; }
.asm-status-date { font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; }
.asm-rating-bad { color: ${colorsV2.red100}; }
.asm-student-rating { display: inline-flex; align-items: center; gap: 4px; color: ${colorsV2.black80}; font-size: 14px; line-height: 20px; }
.asm-meta-row { flex-wrap: wrap; column-gap: 12px; }
.asm-view-link { border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.blue100}; }
.asm-view-link:hover { text-decoration: underline; }
.asm-view-link:disabled { color: ${colorsV2.gray60}; cursor: default; text-decoration: none; }
.asm-info-trigger { border: none; background: none; padding: 0; cursor: pointer; color: ${colorsV2.gray100}; display: inline-flex; }
.asm-info-trigger:hover { color: ${colorsV2.blue100}; }
.asm-popover-late { display: grid; gap: 8px; min-width: 256px; }
.asm-popover-row { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: 2px 32px; align-items: center; }
.asm-popover-row .asm-cell-sub { grid-column: 1 / -1; }
`;
