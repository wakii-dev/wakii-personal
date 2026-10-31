// Final-test marking console — shared cells + status chips, port 1:1 doltech:
//   libs/modules/.../final-test/shared/table-cell/CellContentFinalTest{StudentName,
//   Info,TimeSubmitted,WeekStatistic}.tsx
//   libs/ui/src/lib/final-test/cells/CellCourseSheetFinalTest{CourseInfo,
//   StartEndDate}.tsx · CellCourseSheetTestMode.tsx · CellCourseSheetFinalTestStatusTOEIC
//   libs/ui/src/lib/final-test/components/{TestProgressButtons,DoTestProgressStatus,
//   DetailSkillStatus}.tsx (skill chips + popover DETAIL)
//   libs/ui/src/lib/standard/components/DotWithText (status dot)
// Màu status map DO_TEST màu theo status-key (DoTestProgressStatus styled css):
//   chua-mo black30 · chua-lam black80 · da-lam green · het-hang red ·
//   dang-lam/cho-ai-cham/dang-nhap blue · nop-thieu/bo-giay-trang yellow ·
//   nop-lai warning — wakii resolve sang colorsV2 tokens (black* → blackAlpha*).
import { useEffect, useState, type ReactNode } from 'react';
import { Popover } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  MARKING_STATUS_KEY,
  PROGRESS_STATUS_LABEL,
  STATUS_HAVE_PEN,
  SUBMIT_STATUS_KEY,
  formatDateTime6,
  formatSecondToMinutes,
  formatDateDMY,
  getPeriodTime,
  type FinalTestCourseInfo,
  type FinalTestOpenSkill,
  type FinalTestSkillName,
  type FinalTestStudent,
  type ProgressStatusKey,
  type UserFinalTestRow,
} from '../../data/final-test-shared.js';

// ─── CSS dùng chung — mọi màu từ colorsV2 (không hardcode hex) ────────────────

export const ftSharedCss = `
.ft-cell { display: grid; gap: 2px; align-content: start; }
.ft-cell-medium { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.ft-cell-regular { font-size: 14px; line-height: 20px; font-weight: 400; color: ${colorsV2.gray180}; }
.ft-cell-meta { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-dot-sep { width: 3px; height: 3px; border-radius: 50%; background: ${colorsV2.gray40}; display: inline-block; }
.ft-meta-row { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.ft-link-btn { display: inline-flex; align-items: center; gap: 4px; border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.blue100}; }
.ft-link-btn:hover { text-decoration: underline; }
.ft-link-btn.gray { color: ${colorsV2.gray120}; }
.ft-course-tags { display: inline-flex; align-items: center; gap: 6px; }
.ft-tag-rolling { font-size: 12px; line-height: 20px; font-weight: 500; padding: 0 8px; border-radius: 20px; background: ${colorsV2.purple10}; color: ${colorsV2.purple100}; }
.ft-tag-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; font-weight: 500; padding: 0 8px; border-radius: 20px; border: 1px solid ${colorsV2.gray40}; color: ${colorsV2.gray180}; }
.ft-status-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }
.ft-skill-chips { display: flex; align-items: center; gap: 4px; cursor: pointer; }
.ft-skill-chip { position: relative; width: 24px; height: 24px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; font-size: 12px; line-height: 16px; font-weight: 600; }
.ft-skill-chip .ft-red-dot { position: absolute; top: -3px; right: -3px; width: 8px; height: 8px; border-radius: 50%; background: ${colorsV2.red100}; border: 1px solid ${colorsV2.white100}; }
.ft-popover-detail { display: grid; gap: 8px; min-width: 220px; }
.ft-popover-detail-row { display: grid; grid-template-columns: max-content 1fr; gap: 8px; align-items: baseline; font-size: 14px; line-height: 20px; }
.ft-popover-detail-skill { font-weight: 500; color: ${colorsV2.gray180}; }
.ft-popover-detail-teacher { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-week-stat { display: grid; gap: 2px; }
.ft-week-stat .ft-week-label { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray100}; }
.ft-week-stat .ft-week-value { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.ft-time-highlight { color: ${colorsV2.red100}; }
.ft-avatar { width: 24px; height: 24px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 11px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.ft-user-row { display: flex; align-items: center; gap: 12px; min-width: 0; }
.ft-user-row .ft-user-name { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.ft-user-row .ft-user-active { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; white-space: nowrap; }
`;

/** Style tag dùng chung — page root include 1 lần. */
export function FinalTestStyles() {
  return <style>{ftSharedCss}</style>;
}

// ─── Status → màu (colorsV2 tokens) ───────────────────────────────────────────

const STATUS_COLOR: Record<ProgressStatusKey, string> = {
  'chua-mo': colorsV2.blackAlpha30,
  'chua-lam': colorsV2.blackAlpha80,
  'dang-lam': colorsV2.blue100,
  'dang-nhap': colorsV2.blue100,
  'chua-nhap': colorsV2.blue100,
  'cho-ai-cham': colorsV2.blue100,
  'da-lam': colorsV2.green100,
  'nop-thieu': colorsV2.yellow120,
  'bo-giay-trang': colorsV2.yellow120,
  'het-hang': colorsV2.red100,
  'nop-lai': colorsV2.warningPrimary,
};

const SKILL_LETTER: Record<FinalTestSkillName, string> = {
  LISTENING: 'L',
  READING: 'R',
  WRITING: 'W',
  SPEAKING: 'S',
  OVERALL: 'O',
};

/** resolveSkillStatusKey — MARKING_MODE ưu tiên markingStatus + cờ inReSubmitMode/
 * confirmLeaveBlank (TestProgressButtons observer logic port). */
export function resolveSkillStatusKey(
  skill: FinalTestOpenSkill,
  mode: 'MARKING_MODE' | 'SUBMIT_MODE',
): ProgressStatusKey {
  if (skill.inReSubmitMode) {
    return 'nop-lai';
  }
  if (skill.confirmLeaveBlank) {
    return mode === 'MARKING_MODE' ? 'bo-giay-trang' : 'da-lam';
  }
  const status = mode === 'MARKING_MODE' ? (skill.markingStatus ?? skill.status) : skill.status;
  return (mode === 'MARKING_MODE' ? MARKING_STATUS_KEY : SUBMIT_STATUS_KEY)[status];
}

/** ProgressSkillChips — TestProgressButtons port: chip chữ cái L/R/W/S/O tô màu
 * theo status + red-dot khi status "có bút"; hover → popover DETAIL từng skill. */
export function ProgressSkillChips({
  openSkills,
  mode = 'MARKING_MODE',
}: {
  openSkills: FinalTestOpenSkill[];
  mode?: 'MARKING_MODE' | 'SUBMIT_MODE';
}) {
  return (
    <Popover
      trigger="hover"
      placement="bottom"
      title="DETAIL"
      content={
        <div className="ft-popover-detail">
          {openSkills.map((skill) => {
            const statusKey = resolveSkillStatusKey(skill, mode);
            return (
              <div key={skill.skillName} className="ft-popover-detail-row">
                <span className="ft-popover-detail-skill">
                  {SKILL_LETTER[skill.skillName]} · {skill.skillName}
                </span>
                <span>
                  <span style={{ color: STATUS_COLOR[statusKey], fontWeight: 500 }}>
                    {PROGRESS_STATUS_LABEL[statusKey]}
                  </span>
                  {skill.teacherInfo?.name && (
                    <div className="ft-popover-detail-teacher">GV: {skill.teacherInfo.name}</div>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      }
    >
      <span
        className="ft-skill-chips"
        role="img"
        aria-label={`Tiến độ từng skill: ${openSkills
          .map((s) => `${s.skillName} ${PROGRESS_STATUS_LABEL[resolveSkillStatusKey(s, mode)]}`)
          .join(', ')}`}
      >
        {openSkills.map((skill) => {
          const statusKey = resolveSkillStatusKey(skill, mode);
          return (
            <span
              key={skill.skillName}
              title={`${skill.skillName} — ${PROGRESS_STATUS_LABEL[statusKey]}`}
              className="ft-skill-chip"
              style={{ color: STATUS_COLOR[statusKey], boxShadow: `inset 0 0 0 1px ${colorsV2.gray20}` }}
            >
              {SKILL_LETTER[skill.skillName]}
              {STATUS_HAVE_PEN.includes(skill.markingStatus ?? skill.status) && (
                <span aria-hidden className="ft-red-dot" />
              )}
            </span>
          );
        })}
      </span>
    </Popover>
  );
}

// ─── Cells dùng chung ─────────────────────────────────────────────────────────

/** CellContentFinalTestStudentName — tên + hsObjectId • email. */
export function StudentCell({ student }: { student: FinalTestStudent }) {
  return (
    <div className="ft-cell">
      <span className="ft-cell-medium">{student.fullName || '...'}</span>
      <span className="ft-meta-row ft-cell-meta">
        {student.hsObjectId}
        <span aria-hidden className="ft-dot-sep" />
        {student.email}
      </span>
    </div>
  );
}

/** CellCourseSheetFinalTestCourseInfo — course name + key/subClass + tag
 * 'cuốn chiếu' + TextTestStatus (UPCOMING/IN_PROGRESS/COMPLETED). */
export function CourseCell({ course }: { course: FinalTestCourseInfo }) {
  const statusTag = {
    UPCOMING: { label: 'up-coming', color: colorsV2.yellow100 },
    IN_PROGRESS: { label: 'In-progress', color: colorsV2.blue100 },
    COMPLETED: { label: 'Complete', color: colorsV2.green100 },
  }[course.status];
  return (
    <div className="ft-cell">
      <span className="ft-cell-medium">{course.courseName || course.classCode}</span>
      <span className="ft-meta-row ft-cell-meta">
        {course.key}
        {course.subClassId}
        {course.classType === 'ROLLING' && <span className="ft-tag-rolling">cuốn chiếu</span>}
      </span>
      <span className="ft-tag-status">
        <span aria-hidden className="ft-status-dot" style={{ background: statusTag.color }} />
        {statusTag.label}
      </span>
    </div>
  );
}

/** CellCourseSheetStartEndDate — Start:/End: (DATE_FORMAT DD/MM/YYYY). */
export function CourseTimeCell({ course }: { course: FinalTestCourseInfo }) {
  return (
    <div className="ft-cell">
      <span className="ft-meta-row ft-cell-regular">
        <span className="ft-cell-meta">Start:</span>
        <span className="ft-cell-medium">{formatDateDMY(course.startDate)}</span>
      </span>
      <span className="ft-meta-row ft-cell-regular">
        <span className="ft-cell-meta">End:</span>
        <span className="ft-cell-medium">{formatDateDMY(course.endDate)}</span>
      </span>
    </div>
  );
}

/** CellContentFinalTestInfo — tên test + level • N Skills • XXm. */
export function TestInfoCell({ row }: { row: UserFinalTestRow }) {
  return (
    <div className="ft-cell">
      <span className="ft-cell-medium">{row.finalTest.name}</span>
      <span className="ft-meta-row ft-cell-meta">
        {row.course.level || row.finalTest.level}
        <span aria-hidden className="ft-dot-sep" />
        {row.finalTest.skillCount} Skills
        <span aria-hidden className="ft-dot-sep" />
        {formatSecondToMinutes(row.finalTest.durationInSeconds)}m
      </span>
    </div>
  );
}

/** CellCourseSheetTestMode — 'Online' / 'Offline'. */
export function ModeCell({ row }: { row: UserFinalTestRow }) {
  return <span className="ft-cell-regular">{row.mode === 'OFFLINE' ? 'Offline' : 'Online'}</span>;
}

/** CellCourseSheetFinalTestStatusTOEIC — dot 'Đang mở'/'Hết hạn'/'Hoàn thành'
 * + sub 'Due date: …' khi online; isOverDue = deadline trước hiện tại. */
export function TestStatusCell({ row }: { row: UserFinalTestRow }) {
  const isOnline = row.mode === 'ONLINE';
  const isOverDue = Boolean(row.deadline && new Date(row.deadline).getTime() < Date.now());
  const isAllSubmitted = row.progressStatistic?.isAllSubmitted === true;
  let color = colorsV2.blue100;
  let label = 'Đang mở';
  let subLabel = `Due date: ${formatDateTime6(row.deadline)}`;
  if (isOnline && isOverDue) {
    color = colorsV2.red100;
    label = 'Hết hạn';
  }
  if (isAllSubmitted) {
    color = colorsV2.green100;
    label = 'Hoàn thành';
    subLabel = '';
  }
  return (
    <div className="ft-cell">
      <span className="ft-meta-row ft-cell-regular">
        <span aria-hidden className="ft-status-dot" style={{ background: color }} />
        {label}
      </span>
      {isOnline && subLabel && <span className="ft-cell-meta">{subLabel}</span>}
    </div>
  );
}

/** CellContentFinalTestTimeSubmitted — time-diff '3d 4h' (đỏ khi quá 1 ngày)
 * + dòng dưới 'HH:mm, MMM DD, yyyy'. */
export function TimeSubmittedCell({ submittedAt }: { submittedAt?: string }) {
  const period = getPeriodTime(submittedAt);
  return (
    <div className="ft-cell">
      <span className={`ft-cell-medium${period.shouldHighlight ? ' ft-time-highlight' : ''}`}>
        {period.message ?? '-'}
      </span>
      <span className="ft-cell-meta">{formatDateTime6(submittedAt)}</span>
    </div>
  );
}

/** CellTeacherSkill (forAssignedTeachers) — GV được assign + skills (W, S, O). */
export function AssignedTeachersCell({
  teachers,
}: {
  teachers: UserFinalTestRow['assignedTeachers'];
}) {
  if (!teachers || teachers.length === 0) {
    return <span className="ft-cell-regular">-</span>;
  }
  return (
    <div className="ft-cell">
      {teachers.map((teacher) => (
        <span key={teacher.id} className="ft-cell-medium">
          {teacher.name}
          {teacher.skills.length > 0 && (
            <span className="ft-cell-meta"> ({teacher.skills.map((s) => s[0]).join(', ')})</span>
          )}
        </span>
      ))}
    </div>
  );
}

/** CellContentFinalTestWeekStatistic — 'S/W: x' + 'O: y'. */
export function WeekStatisticCell({ ws, overall }: { ws: number | string; overall: number | string }) {
  return (
    <div className="ft-week-stat">
      <span className="ft-week-label">
        S/W: <span className="ft-week-value">{ws || '-'}</span>
      </span>
      <span className="ft-week-label">
        O: <span className="ft-week-value">{overall || '-'}</span>
      </span>
    </div>
  );
}

/** CellContentFinalTestGVTA — 'GV tự: x' + 'Others: y'. */
export function GVTACell({ gv, others }: { gv: number | string; others: number | string }) {
  return (
    <div className="ft-week-stat">
      <span className="ft-week-label">
        GV tự: <span className="ft-week-value">{gv || '-'}</span>
      </span>
      <span className="ft-week-label">
        Others: <span className="ft-week-value">{others || '-'}</span>
      </span>
    </div>
  );
}

/** UserAvatarCourse + name + lastActive fromNow — bảng activity + statistic. */
export function timeAgoFromNow(iso: string | undefined): string {
  if (!iso) {
    return '-';
  }
  const diffSeconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 1) {
    return 'vài giây trước';
  }
  if (minutes < 60) {
    return `${minutes} phút trước`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} giờ trước`;
  }
  const days = Math.floor(hours / 24);
  return `${days} ngày trước`;
}

export function UserActivityRow({
  name,
  avatarUrl,
  meta,
  action,
}: {
  name: string;
  avatarUrl?: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  const initials = name
    .split(' ')
    .map((part) => part[0])
    .slice(-2)
    .join('');
  return (
    <div className="ft-user-row">
      {avatarUrl ? (
        <img src={avatarUrl} alt="" className="ft-avatar" />
      ) : (
        <span aria-hidden className="ft-avatar">
          {initials}
        </span>
      )}
      <span className="ft-user-name">{name}</span>
      <span style={{ flex: 1 }} />
      {meta}
      {action}
    </div>
  );
}

/** Hook mô phỏng latency load mock (pattern Dashboard fetch-mock) — test override
 * qua props loading/rows nên hook chỉ phục vụ demo skeleton. */
export function useMockLatency(ms = 120): boolean {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return loading;
}
