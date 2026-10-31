// Center/Program console — shared cells + CSS (prefix `cd-`), port 1:1 doltech:
//   ColumnTeacher / SideHeaderGeneral (avatar chữ + name + email + totalLesson)
//   TableCellContentOrder (N. cột thứ tự) · ColumnCourseStatistic (count bài)
//   dot-status (DotWithText) — CourseStatus/ReviewStatus/AttendanceStatus.
// Mọi màu qua colorsV2 tokens (không hex/rgba), geometry qua shellGeometry.
import type { ReactNode } from 'react';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';

export const CD_SHARED_CSS = `
.cd-user { display: flex; align-items: center; gap: 12px; min-width: 0; }
.cd-avatar { width: 32px; height: 32px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 12px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; flex: none; }
.cd-user-name { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.cd-user-email { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cd-cell { display: grid; gap: 2px; align-content: start; }
.cd-cell-medium { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.cd-cell-regular { font-size: 14px; line-height: 20px; font-weight: 400; color: ${colorsV2.gray180}; }
.cd-cell-meta { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cd-meta-row { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
.cd-dot-sep { width: 3px; height: 3px; border-radius: 50%; background: ${colorsV2.gray40}; display: inline-block; }
.cd-status-dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; flex: none; }
.cd-count { font-size: 20px; line-height: 28px; font-weight: 600; color: ${colorsV2.gray180}; }
.cd-amount { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.gray180}; }
.cd-tag-rolling { font-size: 12px; line-height: 20px; font-weight: 500; padding: 0 8px; border-radius: 20px; background: ${colorsV2.purple10}; color: ${colorsV2.purple100}; }
.cd-tag-status { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; font-weight: 500; padding: 0 8px; border-radius: 20px; border: 1px solid ${colorsV2.gray40}; color: ${colorsV2.gray180}; }
.cd-link-btn { display: inline-flex; align-items: center; gap: 4px; border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.blue100}; }
.cd-link-btn:hover { text-decoration: underline; }
.cd-link-btn.gray { color: ${colorsV2.gray120}; }
.cd-empty { margin: 0; padding: 32px 16px; text-align: center; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.cd-gap-page { display: grid; gap: 8px; place-items: center; padding: 48px 24px; text-align: center; }
.cd-gap-page .cd-gap-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 600; color: ${colorsV2.gray180}; }
.cd-gap-page .cd-gap-desc { margin: 0; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; max-width: 520px; }
`;

/** initials — 2 chữ cuối tên (pattern ft-avatar). */
function initials(name: string): string {
  return (
    name
      .split(' ')
      .map((part) => part[0])
      .slice(-2)
      .join('') || '?'
  );
}

/** ColumnTeacher / SideHeaderGeneral — avatar + name + email (+ optional meta). */
export function UserCell({
  name,
  email,
  meta,
}: {
  name: string;
  email?: string;
  meta?: ReactNode;
}) {
  return (
    <div className="cd-user">
      <span aria-hidden className="cd-avatar">
        {initials(name)}
      </span>
      <div className="cd-cell">
        <span className="cd-user-name">{name}</span>
        {email && <span className="cd-user-email">{email}</span>}
        {meta}
      </div>
    </div>
  );
}

/** DotWithText — chấm màu + label (status course/review/attendance). */
export function DotStatus({ label, color }: { label: string; color: string }) {
  return (
    <span className="cd-meta-row cd-cell-regular">
      <span aria-hidden className="cd-status-dot" style={{ background: color }} />
      {label}
    </span>
  );
}

/** CourseStatus → màu (TeacherCourseStatus doltech: IN_PROGRESS blue · UPCOMING
 * yellow · COMPLETED green). */
export const COURSE_STATUS_META: Record<string, { label: string; color: string }> = {
  IN_PROGRESS: { label: 'In-progress', color: colorsV2.blue100 },
  UPCOMING: { label: 'Up-coming', color: colorsV2.yellow100 },
  COMPLETED: { label: 'Complete', color: colorsV2.green100 },
};

/** Trang gap — menu doltech chưa port đợt này (placeholder disabled-equivalent,
 * ghi rõ gap để story sau nhặt). */
export function GapPage({ title, gap }: { title: string; gap: string }) {
  return (
    <div className="cd-gap-page" role="note" aria-label={`Chưa port — ${title}`}>
      <p className="cd-gap-title">{title}</p>
      <p className="cd-gap-desc">Gap: {gap}</p>
    </div>
  );
}
