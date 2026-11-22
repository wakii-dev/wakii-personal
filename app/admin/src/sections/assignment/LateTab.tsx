// Tab 'Bài trả trễ' — port ViewTeacherAssignmentLate (manage/teacher/
// ViewAssignmentLate/ViewTeacherAssignmentLate.tsx + useTableColumns.tsx).
// doltech: drill-down từ Quản lý teacher với teacherId + lateDays (3|5) — console
// gộp thành 1 tab: Select teacher (default GV có bài trễ) + Segmented 'Trễ hơn
// 3 ngày'/'Trễ hơn 5 ngày' (parity 2 route late-3-days/late-5-days) + header
// teacher (avatar + name + Teacher + Last active) + DateRangePicker + table.
// Columns: Student · Course · Ngày HV Nộp · Ngày gửi học viên · Người duyệt ·
// Thời gian duyệt · Người chấm · Thời gian chấm · Tổng thời gian gửi HV · View.
import { useMemo, useState } from 'react';
import { Avatar, Segmented, Select, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { LateMarkingRecord } from '../../data/assignment-types.js';
import {
  MOCK_LATE_MARKING_RECORDS,
  MOCK_TEACHER_SUMMARIES,
} from '../../data/assignment-corrections.js';
import { getLastActiveFormat, secondsToShortTimeString } from './utils.js';
import { CellCourseInfo, CellStudent, CellTimerHighlight, CellUserCard, ViewLink } from './cells.js';
import { StandardTable, useMockLatency, type TopDateRange } from './StandardTable.js';

export interface LateTabProps {
  onViewDetail?: (record: LateMarkingRecord) => void;
}

export function LateTab({ onViewDetail }: LateTabProps) {
  // Default teacher = GV đầu tiên CÓ bài trễ (doltech drill luôn theo 1 teacher).
  const defaultTeacher =
    MOCK_TEACHER_SUMMARIES.find((t) => t.general.lateMoreThan3Days > 0)?.userId ??
    MOCK_TEACHER_SUMMARIES[0].userId;
  const [teacherId, setTeacherId] = useState(defaultTeacher);
  const [lateDays, setLateDays] = useState('3');
  const [range, setRange] = useState<TopDateRange['value']>(null);
  const loading = useMockLatency([teacherId, lateDays, range]);

  const teacher = MOCK_TEACHER_SUMMARIES.find((t) => t.userId === teacherId);

  const rows = useMemo(
    () =>
      MOCK_LATE_MARKING_RECORDS.filter(
        (r) =>
          r.teacherId === teacherId &&
          r.sentLateDays > Number(lateDays) &&
          (!range || (r.submittedAt >= isoDate(range[0]) && r.submittedAt <= isoDateEnd(range[1]))),
      ),
    [teacherId, lateDays, range],
  );

  const columns: Array<TableColumn<LateMarkingRecord>> = [
    { key: 'student', title: 'Student', render: (r) => <CellStudent student={r.student} /> },
    { key: 'course', title: 'Course', render: (r) => <CellCourseInfo course={r.course} /> },
    { key: 'submittedAt', title: 'Ngày HV Nộp', render: (r) => <CellTimerHighlight time={r.submittedAt} /> },
    { key: 'approvedAt', title: 'Ngày gửi học viên', render: (r) => <CellTimerHighlight time={r.approvedAt} /> },
    {
      key: 'approver',
      title: 'Người duyệt',
      render: (r) => <CellUserCard person={r.approver} />,
    },
    {
      key: 'timeApprovingInSeconds',
      title: 'Thời gian duyệt',
      render: (r) => <span className="asm-cell-primary">{secondsToShortTimeString(r.timeApprovingInSeconds)}</span>,
    },
    {
      key: 'marker',
      title: 'Người chấm',
      render: (r) => <CellUserCard person={r.marker} />,
    },
    {
      key: 'timeMarkingInSeconds',
      title: 'Thời gian chấm',
      render: (r) => <span className="asm-cell-primary">{secondsToShortTimeString(r.timeMarkingInSeconds)}</span>,
    },
    {
      key: 'timeSentToStudentInSeconds',
      title: 'Tổng thời gian gửi HV',
      render: (r) => (
        <span className="asm-cell-strong">{secondsToShortTimeString(r.timeSentToStudentInSeconds)}</span>
      ),
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View bài của ${r.student.fullName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="asm-late-tab">
      {/* Header teacher — doltech UserAvatarCourse + name + MetaRow + DateRangePicker */}
      <div className="asm-late-header">
        <Avatar size={48} src={teacher?.userInfo.avatarUrl} alt={teacher?.userInfo.name}>
          {teacher?.userInfo.name.charAt(0) ?? '?'}
        </Avatar>
        <div className="asm-late-teacher-info">
          <span className="asm-late-teacher-name">{teacher?.userInfo.name}</span>
          <span className="asm-late-teacher-meta">
            Teacher
            {teacher && ` · Last active: ${getLastActiveFormat(teacher.lastActivityAt)}`}
          </span>
        </div>
        <div className="asm-late-controls">
          <Segmented
            ariaLabel="Khoảng trễ hạn"
            options={[
              { label: 'Trễ hơn 3 ngày', value: '3' },
              { label: 'Trễ hơn 5 ngày', value: '5' },
            ]}
            value={lateDays}
            onChange={setLateDays}
          />
          <SelectTeacher value={teacherId} onChange={setTeacherId} />
        </div>
      </div>
      <StandardTable<LateMarkingRecord>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student"
        searchFields={(r) => [r.student.fullName, r.student.email]}
        dateRange={{ label: 'All time', value: range, onChange: setRange }}
        emptyMessage={`Không có bài trả trễ hơn ${lateDays} ngày nào khớp bộ lọc`}
      />
    </div>
  );
}

function SelectTeacher({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Select
      ariaLabel="Chọn teacher"
      value={value}
      onChange={(v) => onChange(String(v))}
      options={MOCK_TEACHER_SUMMARIES.map((t) => ({
        label: t.userInfo.name,
        value: t.userId,
      }))}
      className="asm-late-teacher-select"
    />
  );
}

export const LATE_TAB_CSS = `
.asm-late-tab { display: grid; gap: 16px; min-width: 0; }
.asm-late-header { display: grid; grid-template-columns: max-content minmax(0, 1fr) max-content; align-items: center; gap: 16px; padding: 16px; background: ${colorsV2.white100}; border-radius: 12px; }
.asm-late-teacher-info { display: grid; gap: 4px; min-width: 0; }
.asm-late-teacher-name { font-size: 20px; line-height: 28px; font-weight: 600; color: ${colorsV2.black100}; }
.asm-late-teacher-meta { font-size: 12px; line-height: 20px; color: ${colorsV2.black60}; }
.asm-late-controls { display: flex; align-items: center; gap: 12px; }
.asm-late-teacher-select { width: 200px; }
`;

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function isoDateEnd(date: Date): string {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}
