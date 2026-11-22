// Tab 'Quản lý deadline' — port ManageAssignmentByDeadline (manage/by-deadline/
// ManageAssignmentByDeadline.tsx + hooks/useTableColumns.tsx + columns/*).
// Columns doltech: Course · Assignment · Status (Đang làm/Hết hạn) ·
// ngày mở / hết hạn · GV assigned · Tổng bài HV nộp · tổng bài đã trả hv ·
// bài chờ duyệt · View. Filters: Teacher · Course · Status (Đang mở/Hết hạn).
import { useMemo, useState } from 'react';
import type { TableColumn } from '@wakii/ui-kit';
import {
  ASSIGNMENT_TYPE_NAME,
  DEADLINE_STATUS_FILTER_OPTIONS,
  type AssignmentByDeadline,
} from '../../data/assignment-types.js';
import {
  COURSE_IELTS60,
  COURSE_IELTS70_ROLLING,
  COURSE_TOEIC500,
  MOCK_TEACHERS,
} from '../../data/assignment-corrections.js';
import { MOCK_ASSIGNMENT_BY_DEADLINE } from '../../data/assignment-manage.js';
import {
  CellAssignmentName,
  CellCourseInfo,
  CellDeadlineStatus,
  CellOpenCloseAt,
  CellProgress,
  CellTeacherAssign,
  ViewLink,
} from './cells.js';
import { StandardTable, useMockLatency } from './StandardTable.js';

export interface ByDeadlineTabProps {
  onViewDetail?: (record: AssignmentByDeadline) => void;
}

const TEACHER_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  ...MOCK_TEACHERS.map((t) => ({ label: t.email, value: t.id })),
];

const COURSE_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: COURSE_IELTS60.correctCourseName, value: COURSE_IELTS60.subClassKey },
  { label: COURSE_IELTS70_ROLLING.correctCourseName, value: COURSE_IELTS70_ROLLING.subClassKey },
  { label: COURSE_TOEIC500.correctCourseName, value: COURSE_TOEIC500.subClassKey },
];

export function ByDeadlineTab({ onViewDetail }: ByDeadlineTabProps) {
  const [teacherId, setTeacherId] = useState('');
  const [subClassKey, setSubClassKey] = useState('');
  const [status, setStatus] = useState('');
  const loading = useMockLatency([teacherId, subClassKey, status]);

  const rows = useMemo(
    () =>
      MOCK_ASSIGNMENT_BY_DEADLINE.filter(
        (r) =>
          (!teacherId || r.assignedTeacher.id === teacherId) &&
          (!subClassKey || r.courseInfo.subClassKey === subClassKey) &&
          (!status || r.status === status),
      ),
    [teacherId, subClassKey, status],
  );

  const columns: Array<TableColumn<AssignmentByDeadline>> = [
    { key: 'course', title: 'Course', render: (r) => <CellCourseInfo course={r.courseInfo} /> },
    {
      key: 'assignment',
      title: 'Assignment',
      render: (r) => (
        <CellAssignmentName name={r.name} type={ASSIGNMENT_TYPE_NAME[r.assignmentType]} />
      ),
    },
    { key: 'status', title: 'Status', render: (r) => <CellDeadlineStatus status={r.status} /> },
    {
      key: 'openCloseAt',
      title: 'ngày mở / hết hạn',
      render: (r) => <CellOpenCloseAt openedAt={r.openedAt} closedAt={r.closedAt} />,
    },
    {
      key: 'assignedTeacher',
      title: 'GV assigned',
      render: (r) => <CellTeacherAssign person={r.assignedTeacher} />,
    },
    {
      key: 'totalSubmitted',
      title: 'Tổng bài HV nộp',
      render: (r) => <CellProgress count={r.stats.totalSubmitted} total={r.stats.total} />,
    },
    {
      key: 'totalMarkedApproved',
      title: 'tổng bài đã trả hv',
      render: (r) => (
        <CellProgress count={r.stats.totalMarkedApproved} total={r.stats.totalSubmitted} />
      ),
    },
    {
      key: 'pendingApprovalCount',
      title: 'bài chờ duyệt',
      render: (r) => <span className="asm-cell-primary">{r.pendingApprovalCount}</span>,
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View ${r.name}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <StandardTable<AssignmentByDeadline>
      columns={columns}
      dataSource={rows}
      rowKey="id"
      loading={loading}
      searchPlaceholder="Search by assignment"
      searchFields={(r) => [r.name, r.courseInfo.correctCourseName]}
      topFilters={[
        { key: 'teacher', ariaLabel: 'Lọc Teacher', options: TEACHER_FILTER_OPTIONS, value: teacherId, onChange: setTeacherId },
        { key: 'course', ariaLabel: 'Lọc Course', options: COURSE_FILTER_OPTIONS, value: subClassKey, onChange: setSubClassKey },
        { key: 'status', ariaLabel: 'Lọc Status', options: DEADLINE_STATUS_FILTER_OPTIONS.map((o) => ({ ...o })), value: status, onChange: setStatus },
      ]}
      emptyMessage="Không có assignment nào khớp bộ lọc"
    />
  );
}
