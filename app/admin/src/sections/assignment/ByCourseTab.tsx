// Tab 'Quản lý theo course' — port ManageAssignmentByCourse (manage/by-course/
// ManageAssignmentByCourse.tsx + useTableColumns.tsx + useFilterOptions.tsx).
// Columns doltech: Course · Teacher · Bài đã mở (W:/S:) · Tổng bài HV nộp ·
// Tổng bài đã trả HV · Bài trả trễ >5 ngày · Student rating · View.
// Counters theo đúng công thức doltech (open/total, submitted/total*studentCount,
// sent/submitted, '-' khi cột rỗng). Filters: Teacher · Start date (range).
import { useMemo, useState } from 'react';
import type { TableColumn } from '@wakii/ui-kit';
import type { CourseAssignmentStatistic } from '../../data/assignment-types.js';
import { MOCK_COURSE_ASSIGNMENT_STATISTIC, } from '../../data/assignment-manage.js';
import { MOCK_TEACHERS } from '../../data/assignment-corrections.js';
import { toIsoDate, toIsoDateEnd } from './AllAssignmentTab.js';
import {
  CellCourseInfoStatistic,
  CellStudentRating,
  ViewLink,
} from './cells.js';
import { StandardTable, useMockLatency, type TopDateRange } from './StandardTable.js';

export interface ByCourseTabProps {
  onViewDetail?: (record: CourseAssignmentStatistic) => void;
}

const TEACHER_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  ...MOCK_TEACHERS.map((t) => ({ label: t.name, value: t.email })),
];

const EMPTY_CELL = <span className="asm-cell-sub">-</span>;

/** Cột 'Bài đã mở' — W: open/total · S: open/total ('-' khi cả W+S rỗng). */
function renderSkillOpen(record: CourseAssignmentStatistic) {
  const info = record.courseInfo.openCloseInfo;
  const emptyWriting = info.total.totalWritingCount === 0 && info.opening.totalWritingCount === 0;
  const emptySpeaking =
    info.total.totalSpeakingCount === 0 && info.opening.totalSpeakingCount === 0;
  if (emptyWriting && emptySpeaking) {
    return EMPTY_CELL;
  }
  return (
    <div className="asm-cell-status">
      {!emptyWriting && (
        <span className="asm-cell-primary">
          W: {info.opening.totalWritingCount || 0}/{info.total.totalWritingCount || 0}
        </span>
      )}
      {!emptySpeaking && (
        <span className="asm-cell-primary">
          S: {info.opening.totalSpeakingCount || 0}/{info.total.totalSpeakingCount || 0}
        </span>
      )}
    </div>
  );
}

/** Cột 'Tổng bài HV nộp' — W: submitted/total*studentCount. */
function renderSubmitted(record: CourseAssignmentStatistic) {
  const info = record.courseInfo.openCloseInfo;
  const studentCount = record.courseInfo.studentCount || 1;
  const emptyWriting =
    record.submitted.totalWriting === 0 && info.total.totalWritingCount * studentCount === 0;
  const emptySpeaking =
    record.submitted.totalSpeaking === 0 && info.total.totalSpeakingCount * studentCount === 0;
  if (emptyWriting && emptySpeaking) {
    return EMPTY_CELL;
  }
  return (
    <div className="asm-cell-status">
      {!emptyWriting && (
        <span className="asm-cell-primary">
          W: {record.submitted.totalWriting || 0}/{info.total.totalWritingCount * studentCount}
        </span>
      )}
      {!emptySpeaking && (
        <span className="asm-cell-primary">
          S: {record.submitted.totalSpeaking || 0}/{info.total.totalSpeakingCount * studentCount}
        </span>
      )}
    </div>
  );
}

/** Cột 'Tổng bài đã trả HV' — W: sent/submitted. */
function renderSentToStudent(record: CourseAssignmentStatistic) {
  const emptyWriting =
    record.sentToStudent.totalWriting === 0 && record.submitted.totalWriting === 0;
  const emptySpeaking =
    record.sentToStudent.totalSpeaking === 0 && record.submitted.totalSpeaking === 0;
  if (emptyWriting && emptySpeaking) {
    return EMPTY_CELL;
  }
  return (
    <div className="asm-cell-status">
      {!emptyWriting && (
        <span className="asm-cell-primary">
          W: {record.sentToStudent.totalWriting || 0}/{record.submitted.totalWriting || 0}
        </span>
      )}
      {!emptySpeaking && (
        <span className="asm-cell-primary">
          S: {record.sentToStudent.totalSpeaking || 0}/{record.submitted.totalSpeaking || 0}
        </span>
      )}
    </div>
  );
}

/** Cột 'Bài trả trễ >5 ngày' — W:/S: ('-' khi 0). */
function renderLateMoreThan5Days(record: CourseAssignmentStatistic) {
  const late = record.lateMoreThan5Days;
  if (late.totalWriting === 0 && late.totalSpeaking === 0) {
    return EMPTY_CELL;
  }
  return (
    <div className="asm-cell-status">
      {late.totalWriting !== 0 && (
        <span className="asm-cell-primary">W: {late.totalWriting || 0}</span>
      )}
      {late.totalSpeaking !== 0 && (
        <span className="asm-cell-primary">S: {late.totalSpeaking || 0}</span>
      )}
    </div>
  );
}

export function ByCourseTab({ onViewDetail }: ByCourseTabProps) {
  const [teacherEmail, setTeacherEmail] = useState('');
  const [fromDate, setFromDate] = useState<Date | null>(null);
  const [toDate, setToDate] = useState<Date | null>(null);
  const loading = useMockLatency([teacherEmail, fromDate, toDate]);

  const rows = useMemo(
    () =>
      MOCK_COURSE_ASSIGNMENT_STATISTIC.filter(
        (r) =>
          (!teacherEmail || r.teachers.some((t) => t.email === teacherEmail)) &&
          (!fromDate ||
            !toDate ||
            // fromDate/toDate của getCourseAssignmentStatistic — course nằm trong
            // khoảng khi startDate ≤ cuối ngày to (mock chỉ có ngày bắt đầu).
            (!r.courseInfo.startDate ||
              (r.courseInfo.startDate <= toIsoDateEnd(toDate) &&
                r.courseInfo.startDate >= toIsoDate(fromDate)))),
      ),
    [teacherEmail, fromDate, toDate],
  );

  const columns: Array<TableColumn<CourseAssignmentStatistic>> = [
    { key: 'course', title: 'Course', render: (r) => <CellCourseInfoStatistic course={r.courseInfo} /> },
    {
      key: 'teachers',
      title: 'Teacher',
      render: (r) => (
        <div className="asm-cell-status">
          {r.teachers.map((t) => (
            <span key={t.id} className="asm-cell-primary">
              {t.name}
            </span>
          ))}
        </div>
      ),
    },
    { key: 'skillOpen', title: 'Bài đã mở', render: renderSkillOpen },
    { key: 'submitted', title: 'Tổng bài HV nộp', render: renderSubmitted },
    { key: 'sentToStudent', title: 'Tổng bài đã trả HV', render: renderSentToStudent },
    { key: 'lateMoreThan5Days', title: 'Bài trả trễ >5 ngày', render: renderLateMoreThan5Days },
    {
      key: 'avgStudentRating',
      title: 'Student rating',
      sortable: true,
      render: (r) => <CellStudentRating value={r.general.avgStudentRating} />,
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View ${r.courseInfo.correctCourseName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <StandardTable<CourseAssignmentStatistic>
      columns={columns}
      dataSource={rows}
      rowKey="id"
      loading={loading}
      searchPlaceholder="Search by course name or id"
      searchFields={(r) => [r.courseInfo.correctCourseName, r.courseInfo.opCourseKey, r.courseInfo.subClassKey]}
      topFilters={[
        { key: 'teacher', ariaLabel: 'Lọc Teacher', options: TEACHER_FILTER_OPTIONS, value: teacherEmail, onChange: setTeacherEmail },
      ]}
      dateRange={{
        label: 'Start date',
        value: fromDate && toDate ? [fromDate, toDate] : null,
        onChange: (range) => {
          setFromDate(range?.[0] ?? null);
          setToDate(range?.[1] ?? null);
        },
      }}
      emptyMessage="Không có course nào khớp bộ lọc"
    />
  );
}
