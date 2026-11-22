// Tab 'Tất cả bài assignment' — port ListTeacherAllAssignment (all-assignments/
// ListTeacherAllAssignment.tsx + useTableColumn.tsx + useFilterOption.tsx).
// Columns doltech: Student · Course · Assignment · Ngày HV Nộp (sort) · GV được
// assign · Người chấm · Người duyệt · Trạng thái chấm · Trạng thái duyệt ·
// Student rating · View. Filters: Teacher · Course · Type · Status · Ngày nộp.
import { useMemo, useState } from 'react';
import type { TableColumn } from '@wakii/ui-kit';
import {
  ASSIGNMENT_STATUS_FILTER_OPTIONS,
  ASSIGNMENT_TYPE_FILTER_OPTIONS,
  ASSIGNMENT_TYPE_NAME,
  type AssignmentCorrection,
} from '../../data/assignment-types.js';
import { MOCK_ASSIGNMENT_CORRECTIONS, MOCK_TEACHERS } from '../../data/assignment-corrections.js';
import { COURSE_IELTS60, COURSE_IELTS60_COMPLETED, COURSE_IELTS70_ROLLING, COURSE_TOEIC500 } from '../../data/assignment-corrections.js';
import {
  CellAssignmentName,
  CellCourseInfo,
  CellStatusInApproving,
  CellStatusMarking,
  CellStatusStudentRating,
  CellStudent,
  CellTimerHighlight,
  CellUserCard,
  ViewLink,
} from './cells.js';
import { StandardTable, useMockLatency, type TopDateRange } from './StandardTable.js';

export interface AllAssignmentTabProps {
  onViewDetail?: (record: AssignmentCorrection) => void;
}

const TEACHER_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  ...MOCK_TEACHERS.map((t) => ({ label: t.name, value: t.id })),
];

const COURSE_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: COURSE_IELTS60.opCourseKey, value: COURSE_IELTS60.subClassKey },
  { label: COURSE_IELTS70_ROLLING.opCourseKey, value: COURSE_IELTS70_ROLLING.subClassKey },
  { label: COURSE_TOEIC500.opCourseKey, value: COURSE_TOEIC500.subClassKey },
  { label: COURSE_IELTS60_COMPLETED.opCourseKey, value: COURSE_IELTS60_COMPLETED.subClassKey },
];

export function AllAssignmentTab({ onViewDetail }: AllAssignmentTabProps) {
  const [teacherId, setTeacherId] = useState('');
  const [courseKey, setCourseKey] = useState('');
  const [assignmentType, setAssignmentType] = useState('');
  const [status, setStatus] = useState('');
  const [submittedRange, setSubmittedRange] = useState<TopDateRange['value']>(null);
  const loading = useMockLatency([teacherId, courseKey, assignmentType, status, submittedRange]);

  const rows = useMemo(
    () =>
      MOCK_ASSIGNMENT_CORRECTIONS.filter(
        (c) =>
          (!teacherId || c.teacher.id === teacherId) &&
          (!courseKey || c.course.subClassKey === courseKey) &&
          (!assignmentType || c.assignmentType === assignmentType) &&
          (!status || c.status === status) &&
          (!submittedRange ||
            (c.submittedAt >= toIsoDate(submittedRange[0]) &&
              c.submittedAt <= toIsoDateEnd(submittedRange[1]))),
      ),
    [teacherId, courseKey, assignmentType, status, submittedRange],
  );

  const columns: Array<TableColumn<AssignmentCorrection>> = [
    { key: 'student', title: 'Student', render: (c) => <CellStudent student={c.student} /> },
    { key: 'course', title: 'Course', render: (c) => <CellCourseInfo course={c.course} /> },
    {
      key: 'assignment',
      title: 'Assignment',
      render: (c) => (
        <CellAssignmentName name={c.assignmentName} type={ASSIGNMENT_TYPE_NAME[c.assignmentType]} />
      ),
    },
    {
      key: 'submittedAt',
      title: 'Ngày HV Nộp',
      sortable: true,
      render: (c) => <CellTimerHighlight time={c.submittedAt} />,
    },
    {
      key: 'teacher',
      title: 'GV được assign',
      render: (c) => <CellUserCard person={c.teacher} />,
    },
    { key: 'marker', title: 'Người chấm', render: (c) => <CellUserCard person={c.marker} /> },
    { key: 'approver', title: 'Người duyệt', render: (c) => <CellUserCard person={c.approver} /> },
    {
      key: 'statusMarking',
      title: 'Trạng thái chấm',
      render: (c) => <CellStatusMarking record={c} />,
    },
    {
      key: 'statusApproving',
      title: 'Trạng thái duyệt',
      render: (c) => <CellStatusInApproving record={c} />,
    },
    {
      key: 'studentRating',
      title: 'Student rating',
      render: (c) => <CellStatusStudentRating record={c} />,
    },
    {
      key: 'actions',
      title: '',
      render: (c) => (
        <ViewLink
          text="View"
          ariaLabel={`View bài của ${c.student.fullName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(c)}
        />
      ),
    },
  ];

  return (
    <StandardTable<AssignmentCorrection>
      columns={columns}
      dataSource={rows}
      rowKey="id"
      loading={loading}
      searchPlaceholder="Search by student or assignment"
      searchFields={(c) => [c.student.fullName, c.student.email, c.assignmentName]}
      topFilters={[
        { key: 'teacher', ariaLabel: 'Lọc Teacher', options: TEACHER_FILTER_OPTIONS, value: teacherId, onChange: setTeacherId },
        { key: 'course', ariaLabel: 'Lọc Course', options: COURSE_FILTER_OPTIONS, value: courseKey, onChange: setCourseKey },
        { key: 'type', ariaLabel: 'Lọc Type', options: ASSIGNMENT_TYPE_FILTER_OPTIONS.map((o) => ({ ...o })), value: assignmentType, onChange: setAssignmentType },
        { key: 'status', ariaLabel: 'Lọc Status', options: ASSIGNMENT_STATUS_FILTER_OPTIONS.map((o) => ({ ...o })), value: status, onChange: setStatus },
      ]}
      dateRange={{
        label: 'Ngày nộp',
        value: submittedRange,
        onChange: setSubmittedRange,
      }}
      emptyMessage="Không có bài assignment nào khớp bộ lọc"
    />
  );
}

/** ISO date (YYYY-MM-DD) — so sánh chuỗi với submittedAt ISO. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** End-of-day ISO date bound (23:59:59.999). */
export function toIsoDateEnd(date: Date): string {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end.toISOString();
}
