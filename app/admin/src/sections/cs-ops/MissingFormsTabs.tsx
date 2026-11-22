// Tabs 'Feedback form' + 'Entrance form' (Danh sách thiếu form) — port 1:1 doltech:
//   SectionMissingFeedbackForm (— /admin/daily-task/missing-form/feedback): Học viên ·
//   Hubspot id · COURSE · giáo viên (avatar multi) · system nhắc (Gửi mail lần N màu
//   theo count) · CS PHỤ TRÁCH · Note · action.
//   SectionMissingEntranceForm (— /admin/daily-task/missing-form/entrance): Học viên ·
//   Hubspot id · system nhắc · CS PHỤ TRÁCH · Note · action.
// Filters: CS phụ trách + 'Trạng thái nhắc' (isReminded doltech). Link form doltech
// (hsforms) — wakii chưa có form URL thật → cột Note icon + View drawer (gap).
import { useMemo, useState } from 'react';
import { Avatar, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { AssignmentPerson } from '../../data/assignment-types.js';
import {
  CS_LAN_PHUONG,
  CS_QUANG_LINH,
  CS_THU_HA,
  MISSING_ENTRANCE_ROWS,
  MISSING_FEEDBACK_ROWS,
  type MissingEntranceRow,
  type MissingFeedbackRow,
} from '../../data/cs-ops-daily-task.js';
import { CellCourseInfoStatistic, CellStudent, CellUserCard, ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import { CellFeedbackRemind, CellNoteIcon, StudentMeta } from './cells.js';
import { SectionHead } from './AttendanceTabs.js';

const CS_OPTIONS = [
  { label: CS_LAN_PHUONG.name, value: CS_LAN_PHUONG.id },
  { label: CS_THU_HA.name, value: CS_THU_HA.id },
  { label: CS_QUANG_LINH.name, value: CS_QUANG_LINH.id },
];

const REMIND_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Đã nhắc', value: 'reminded' },
  { label: 'Chưa nhắc', value: 'not-reminded' },
];

function remindFilter(value: string, reminderCount: number): boolean {
  if (value === 'reminded') {
    return reminderCount > 0;
  }
  if (value === 'not-reminded') {
    return reminderCount === 0;
  }
  return true;
}

// ─── AvatarMulti — giáo viên (max 3 + '+N') ──────────────────────────────────────────

export function CellTeacherAvatars({ teachers }: { teachers: AssignmentPerson[] }) {
  if (teachers.length === 0) {
    return <span className="cso-cell-sub">-</span>;
  }
  const shown = teachers.slice(0, 3);
  return (
    <span className="cso-teacher-avatars" aria-label={teachers.map((t) => t.name).join(', ')}>
      {shown.map((teacher) => (
        <Avatar key={teacher.id} size={28} src={teacher.avatarUrl} alt={teacher.name}>
          {teacher.name.replace('GV ', '').charAt(0)}
        </Avatar>
      ))}
      {teachers.length > shown.length && (
        <span className="cso-teacher-more">+{teachers.length - shown.length}</span>
      )}
    </span>
  );
}

// ─── Tab Feedback form ───────────────────────────────────────────────────────────────

export interface MissingFeedbackFormTabProps {
  onViewDetail?: (record: MissingFeedbackRow) => void;
}

export function MissingFeedbackFormTab({ onViewDetail }: MissingFeedbackFormTabProps) {
  const [csId, setCsId] = useState('');
  const [reminded, setReminded] = useState('');
  const loading = useMockLatency([csId, reminded]);

  const rows = useMemo(
    () =>
      MISSING_FEEDBACK_ROWS.filter(
        (r) => (!csId || r.csInCharge.id === csId) && remindFilter(reminded, r.remind.reminderCount),
      ),
    [csId, reminded],
  );

  const filters: TopFilter[] = [
    {
      key: 'cs',
      ariaLabel: 'Lọc CS phụ trách',
      options: [{ label: 'All', value: '' }, ...CS_OPTIONS],
      value: csId,
      onChange: setCsId,
    },
    {
      key: 'remind',
      ariaLabel: 'Lọc Trạng thái nhắc',
      options: REMIND_OPTIONS,
      value: reminded,
      onChange: setReminded,
    },
  ];

  const columns: Array<TableColumn<MissingFeedbackRow>> = [
    {
      key: 'student',
      title: 'Học viên',
      render: (r) => (
        <div className="cso-cell">
          <CellStudent student={r.student} />
          <StudentMeta student={r.student} />
        </div>
      ),
    },
    {
      key: 'hubspot',
      title: 'Hubspot id',
      render: (r) => <span className="cso-cell-sub">{r.contactId}</span>,
    },
    { key: 'course', title: 'COURSE', render: (r) => <CellCourseInfoStatistic course={r.course} /> },
    {
      key: 'teachers',
      title: 'giáo viên',
      render: (r) => <CellTeacherAvatars teachers={r.teachers} />,
    },
    {
      key: 'remind',
      title: 'system nhắc',
      render: (r) => (
        <CellFeedbackRemind reminderCount={r.remind.reminderCount} lastEmailAt={r.remind.lastEmailSentAt} />
      ),
    },
    { key: 'cs', title: 'CS PHỤ TRÁCH', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'note',
      title: 'Note',
      render: (r) => <CellNoteIcon existingNote={r.remind.noteFromCs} />,
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View HV thiếu feedback form ${r.student.fullName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-missing-feedback-form">
      <SectionHead title="HV thiếu feedback form" count={rows.length} unit="HV" />
      <StandardTable<MissingFeedbackRow>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student name"
        searchFields={(r) => [r.student.fullName, r.student.email]}
        topFilters={filters}
        emptyMessage="Không có HV thiếu feedback form nào khớp bộ lọc"
      />
    </div>
  );
}

// ─── Tab Entrance form ───────────────────────────────────────────────────────────────

export interface MissingEntranceFormTabProps {
  onViewDetail?: (record: MissingEntranceRow) => void;
}

export function MissingEntranceFormTab({ onViewDetail }: MissingEntranceFormTabProps) {
  const [csId, setCsId] = useState('');
  const [reminded, setReminded] = useState('');
  const loading = useMockLatency([csId, reminded]);

  const rows = useMemo(
    () =>
      MISSING_ENTRANCE_ROWS.filter(
        (r) => (!csId || r.csInCharge.id === csId) && remindFilter(reminded, r.remind.reminderCount),
      ),
    [csId, reminded],
  );

  const columns: Array<TableColumn<MissingEntranceRow>> = [
    {
      key: 'student',
      title: 'Học viên',
      render: (r) => (
        <div className="cso-cell">
          <CellStudent student={r.student} />
          <StudentMeta student={r.student} />
        </div>
      ),
    },
    {
      key: 'hubspot',
      title: 'Hubspot id',
      render: (r) => <span className="cso-cell-sub">{r.contactId}</span>,
    },
    {
      key: 'remind',
      title: 'system nhắc',
      render: (r) => (
        <CellFeedbackRemind reminderCount={r.remind.reminderCount} lastEmailAt={r.remind.lastEmailSentAt} />
      ),
    },
    { key: 'cs', title: 'CS PHỤ TRÁCH', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'note',
      title: 'Note',
      render: (r) => <CellNoteIcon existingNote={r.remind.noteFromCs} />,
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View HV thiếu entrance form ${r.student.fullName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-missing-entrance-form">
      <SectionHead title="HV thiếu entrance form" count={rows.length} unit="HV" />
      <StandardTable<MissingEntranceRow>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student name"
        searchFields={(r) => [r.student.fullName, r.student.email]}
        topFilters={[
          {
            key: 'cs',
            ariaLabel: 'Lọc CS phụ trách',
            options: [{ label: 'All', value: '' }, ...CS_OPTIONS],
            value: csId,
            onChange: setCsId,
          },
          {
            key: 'remind',
            ariaLabel: 'Lọc Trạng thái nhắc',
            options: REMIND_OPTIONS,
            value: reminded,
            onChange: setReminded,
          },
        ]}
        emptyMessage="Không có HV thiếu entrance form nào khớp bộ lọc"
      />
    </div>
  );
}

export const MISSING_FORMS_TABS_CSS = `
.cso-teacher-avatars { display: inline-flex; align-items: center; }
.cso-teacher-avatars > * + * { margin-left: -8px; }
.cso-teacher-more { margin-left: 4px; font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
`;
