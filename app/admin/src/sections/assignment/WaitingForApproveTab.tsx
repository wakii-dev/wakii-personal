// Tab 'Bài chờ duyệt' — port ListTeacherMyCourseWaitingForApprovedAssignment
// (my-course/waiting-for-approved-assignment/*.tsx).
// Query doltech: status[] = [MARKED, WAITING_FOR_AI_MARKING, PENDING,
// IN_APPROVING, MARKING] + only=MY_COURSE (WAITING_FOR_APPROVE_STATUSES +
// correction.myCourse). Columns: Student · Course · Assignment · Trạng thái chấm ·
// Ngày HV nộp (sort) · Người chấm · View. Filters: Course · Type · Ngày TA nộp.
import { useMemo, useState } from 'react';
import type { TableColumn } from '@wakii/ui-kit';
import {
  ASSIGNMENT_TYPE_FILTER_OPTIONS,
  ASSIGNMENT_TYPE_NAME,
  WAITING_FOR_APPROVE_STATUSES,
  type AssignmentCorrection,
} from '../../data/assignment-types.js';
import {
  COURSE_IELTS60,
  COURSE_IELTS70_ROLLING,
  COURSE_TOEIC500,
  MOCK_ASSIGNMENT_CORRECTIONS,
} from '../../data/assignment-corrections.js';
import { toIsoDate, toIsoDateEnd } from './AllAssignmentTab.js';
import {
  CellAssignmentName,
  CellCourseInfo,
  CellStatusMarking,
  CellStudent,
  CellTimerHighlight,
  CellUserCard,
  ViewLink,
} from './cells.js';
import { StandardTable, useMockLatency, type TopDateRange } from './StandardTable.js';

export interface WaitingForApproveTabProps {
  onViewDetail?: (record: AssignmentCorrection) => void;
}

const COURSE_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: COURSE_IELTS60.opCourseKey, value: COURSE_IELTS60.subClassKey },
  { label: COURSE_IELTS70_ROLLING.opCourseKey, value: COURSE_IELTS70_ROLLING.subClassKey },
  { label: COURSE_TOEIC500.opCourseKey, value: COURSE_TOEIC500.subClassKey },
];

export function WaitingForApproveTab({ onViewDetail }: WaitingForApproveTabProps) {
  const [courseKey, setCourseKey] = useState('');
  const [assignmentType, setAssignmentType] = useState('');
  const [markedRange, setMarkedRange] = useState<TopDateRange['value']>(null);
  const loading = useMockLatency([courseKey, assignmentType, markedRange]);

  const rows = useMemo(
    () =>
      MOCK_ASSIGNMENT_CORRECTIONS.filter(
        (c) =>
          c.myCourse &&
          WAITING_FOR_APPROVE_STATUSES.includes(c.status) &&
          (!courseKey || c.course.subClassKey === courseKey) &&
          (!assignmentType || c.assignmentType === assignmentType) &&
          (!markedRange ||
            (c.submittedAt >= toIsoDate(markedRange[0]) &&
              c.submittedAt <= toIsoDateEnd(markedRange[1]))),
      ),
    [courseKey, assignmentType, markedRange],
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
      key: 'statusMarking',
      title: 'Trạng thái chấm',
      render: (c) => <CellStatusMarking record={c} />,
    },
    {
      key: 'submittedAt',
      title: 'Ngày HV nộp',
      sortable: true,
      render: (c) => <CellTimerHighlight time={c.submittedAt} />,
    },
    {
      // doltech: WAITING_FOR_AI_MARKING hiển thị markingStartedAt, else markingCompletedAt
      key: 'marker',
      title: 'Người chấm',
      render: (c) => (
        <CellUserCard
          person={c.marker}
          subText={c.status === 'WAITING_FOR_AI_MARKING' ? c.submittedAt : c.markingCompletedAt}
        />
      ),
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
        { key: 'course', ariaLabel: 'Lọc Course', options: COURSE_FILTER_OPTIONS, value: courseKey, onChange: setCourseKey },
        { key: 'type', ariaLabel: 'Lọc Type', options: ASSIGNMENT_TYPE_FILTER_OPTIONS.map((o) => ({ ...o })), value: assignmentType, onChange: setAssignmentType },
      ]}
      dateRange={{ label: 'Ngày TA nộp', value: markedRange, onChange: setMarkedRange }}
      emptyMessage="Không có bài chờ duyệt nào khớp bộ lọc"
    />
  );
}
