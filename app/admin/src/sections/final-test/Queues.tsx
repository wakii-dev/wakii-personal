// 4 queue trang marking console — port 1:1 từng List* doltech (libs/modules/.../
// final-test/{all/waiting-for-mark,me/in-marking,me/marked,me/request-re-submit}):
//   ListFinalTestWaitingForMark   → WaitingForMark  (có assign marker modal)
//   ListFinalTestInMarking        → InMarking
//   ListFinalTestMarked           → Marked
//   ListFinalTestRequestReSubmit  → RequestReSubmit
// Dữ liệu: mock FINAL_TEST_QUEUE_ROWS (statuses từng tab port từ constants —
// SUBMITTED/WAITING_FOR_AI_* · IN_MARKING* · FINAL_TEST_MARKED_STATUSES ·
// FINAL_TEST_SENT_BACK_STATUSES + inReSubmitMode). Filter/search/paging local.
// Filter options: doltech fetch API (searchCourseSheet/CMS) — mock derive từ rows.
import { useMemo, useState } from 'react';
import {
  FINAL_TEST_MODE_FILTER_OPTIONS,
  FINAL_TEST_SKILL_FILTER_OPTIONS,
  type FinalTestQueueId,
  type FilterOption,
  type FinalTestSkillName,
  type UserFinalTestRow,
} from '../../data/final-test-shared.js';
import { FINAL_TEST_QUEUE_ROWS } from '../../data/final-test-queues.js';
import { TEACHER_SKILL_CANDIDATES } from '../../data/final-test-teacher-statistic.js';
import { FinalTestTable, type FinalTestColumn, type FinalTestFilterItem } from './FinalTestTable.js';
import { FinalTestStyles, useMockLatency } from './shared.js';
import {
  buildInMarkingColumns,
  buildMarkedColumns,
  buildRequestReSubmitColumns,
  buildWaitingForMarkColumns,
} from './columns.js';
import { AssignMarkerModal } from './AssignMarkerModal.js';

const SEARCH_PLACEHOLDER = 'Search by name, email, sdt';

function getSearchText(row: UserFinalTestRow): string {
  return [row.student.fullName, row.student.email, row.student.phone ?? '']
    .filter(Boolean)
    .join(' ');
}

/** Derive course/level options từ rows (doltech load từ API — mock nội bộ). */
function buildFilterItems(rows: UserFinalTestRow[]): FinalTestFilterItem<UserFinalTestRow>[] {
  const courses: FilterOption[] = [
    { label: 'All', value: null },
    ...[...new Set(rows.map((row) => row.course.classCode))].map((classCode) => ({
      label: classCode,
      value: classCode,
    })),
  ];
  const levels: FilterOption[] = [
    { label: 'All', value: null },
    ...[...new Set(rows.map((row) => row.course.level))].map((level) => ({
      label: level,
      value: level,
    })),
  ];
  return [
    {
      key: 'skill',
      prefix: 'Skill',
      options: FINAL_TEST_SKILL_FILTER_OPTIONS,
      predicate: (row, value) => row.skillNames.includes(value as FinalTestSkillName),
    },
    {
      key: 'course',
      prefix: 'Course',
      options: courses,
      predicate: (row, value) => row.course.classCode === value,
    },
    {
      key: 'program',
      prefix: 'Program',
      options: [
        { label: 'All', value: null },
        { label: 'IELTS', value: 'IELTS' },
        { label: 'TOEIC', value: 'TOEIC' },
      ],
      predicate: (row, value) => value !== null && row.course.level.startsWith(value),
    },
    {
      key: 'level',
      prefix: 'Level',
      options: levels,
      predicate: (row, value) => row.course.level === value,
    },
    {
      key: 'mode',
      prefix: 'Mode',
      options: FINAL_TEST_MODE_FILTER_OPTIONS,
      predicate: (row, value) => row.mode === value,
    },
  ];
}

type ColumnsBuilder = (args: {
  onViewDetail: (row: UserFinalTestRow) => void;
  onAssignMarker?: (row: UserFinalTestRow) => void;
}) => FinalTestColumn<UserFinalTestRow>[];

interface QueueProps {
  /** Override cho test/standalone — mặc định mock theo queue. */
  rows?: UserFinalTestRow[];
  loading?: boolean;
}

interface FinalTestQueuePageProps extends QueueProps {
  queueId: FinalTestQueueId;
  tableLabel: string;
  emptyTitle: string;
  buildColumns: ColumnsBuilder;
  /** waiting-for-mark mở modal 'Chọn teacher mới' (assign marker). */
  withAssignMarker?: boolean;
}

/** Bộ khung chung 4 queue — toolbar/filters/loading/empty/pagination qua
 * FinalTestTable (mirror StandardTableV1 props doltech). */
function FinalTestQueuePage({
  queueId,
  tableLabel,
  emptyTitle,
  buildColumns,
  withAssignMarker = false,
  rows: rowsProp,
  loading: loadingProp,
}: FinalTestQueuePageProps) {
  const mockRows = FINAL_TEST_QUEUE_ROWS[queueId];
  const mockLoading = useMockLatency();
  const rows = rowsProp ?? mockRows;
  const loading = loadingProp ?? mockLoading;
  const filterItems = useMemo(() => buildFilterItems(rows), [rows]);
  const [assignRow, setAssignRow] = useState<UserFinalTestRow | null>(null);
  const [assigned, setAssigned] = useState<Record<string, UserFinalTestRow['assignedTeachers']>>({});

  // Assign marker — merge phân công mới vào mock rows (state local, mock API).
  const effectiveRows = useMemo(
    () => rows.map((row) => (assigned[row.id] ? { ...row, assignedTeachers: assigned[row.id] } : row)),
    [rows, assigned],
  );

  const handleAssign = (recordId: string, mapping: Record<string, FinalTestSkillName[]>) => {
    const nextTeachers = Object.entries(mapping).map(([teacherId, skills]) => {
      const candidate = TEACHER_SKILL_CANDIDATES.find((c) => c.teacherId === teacherId);
      return {
        id: teacherId,
        name: candidate?.teacherInfo.name ?? teacherId,
        email: candidate?.teacherInfo.email ?? '',
        skills,
      };
    });
    setAssigned((prev) => ({ ...prev, [recordId]: nextTeachers }));
    setAssignRow(null);
  };

  const columns = buildColumns({
    onViewDetail: () => {
      // doltech: mở marking console tab mới (handleNavigateCourseSheetFinalTest*)
      // — route marking console chưa port, no-op chờ wire (báo gap).
    },
    onAssignMarker: withAssignMarker ? setAssignRow : undefined,
  });

  return (
    <div data-testid={`ft-queue-${queueId}`}>
      <FinalTestStyles />
      <FinalTestTable<UserFinalTestRow>
        tableLabel={tableLabel}
        columns={columns}
        rows={effectiveRows}
        rowKey={(row) => row.id}
        getSearchText={getSearchText}
        searchPlaceholder={SEARCH_PLACEHOLDER}
        filterItems={filterItems}
        loading={loading}
        emptyTitle={emptyTitle}
        emptyDescription="Thử đổi bộ lọc hoặc tìm kiếm khác."
        totalLabel={(count) => `Tổng ${count} bài test`}
      />
      <AssignMarkerModal
        row={assignRow}
        onClose={() => setAssignRow(null)}
        onAssign={handleAssign}
      />
    </div>
  );
}

// ─── 4 queue export (mỗi component tự build columns như useTableColumn) ───────

/** all/waiting-for-mark — 'Bài HV chờ chấm' (menu bai_hv_cho_cham_final_test). */
export function WaitingForMark(props: QueueProps) {
  return (
    <FinalTestQueuePage
      {...props}
      queueId="waiting-for-mark"
      tableLabel="Bài HV chờ chấm"
      emptyTitle="Không có bài test nào chờ chấm"
      withAssignMarker
      buildColumns={buildWaitingForMarkColumns}
    />
  );
}

/** me/in-marking — 'Bài đang chấm lớp của tôi'. */
export function InMarking(props: QueueProps) {
  return (
    <FinalTestQueuePage
      {...props}
      queueId="in-marking"
      tableLabel="Bài đang chấm lớp của tôi"
      emptyTitle="Không có bài test nào đang chấm"
      buildColumns={buildInMarkingColumns}
    />
  );
}

/** me/marked — 'Bài đã chấm lớp của tôi'. */
export function Marked(props: QueueProps) {
  return (
    <FinalTestQueuePage
      {...props}
      queueId="marked"
      tableLabel="Bài đã chấm lớp của tôi"
      emptyTitle="Không có bài test nào đã chấm"
      buildColumns={buildMarkedColumns}
    />
  );
}

/** me/request-re-submit — 'Bài học viên bị trả lại'. */
export function RequestReSubmit(props: QueueProps) {
  return (
    <FinalTestQueuePage
      {...props}
      queueId="request-re-submit"
      tableLabel="Bài học viên bị trả lại"
      emptyTitle="Không có bài test nào bị trả lại"
      buildColumns={buildRequestReSubmitColumns}
    />
  );
}
