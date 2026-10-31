// Column builders cho 4 queue — port buildSharedColumns + useTableColumn
// từng tab (libs/modules/.../final-test/{shared,all/waiting-for-mark,me/in-marking,
// me/marked,me/request-re-submit}/useTableColumn.tsx):
//   shared: STUDENT · COURSE · THỜI GIAN COURSE · TEST · MODE · TEST STATUS ·
//           TIẾN ĐỘ LÀM BÀI (mỗi tab slice đầu mảng như doltech take/slice)
//   waiting-for-mark: + 'AI chấm xong' · 'TIẾN ĐỘ CHẤM BÀI' · 'GV ĐƯỢC ASSIGN' · action
//   in-marking:       + 'NGÀY NHẬN CHẤM' · 'TIẾN ĐỘ CHẤM BÀI' · action
//   marked:           + 'NGÀY GỬI HV' · 'TIẾN ĐỘ CHẤM BÀI' · action (View detail/Xem report)
//   request-re-submit:+ 'TIẾN ĐỘ CHẤM BÀI' · action (View detail/Xem report)
// Action View = vào marking console (doltech mở tab mới) — route marking console
// chưa port (ngoài scope story) nên render link + TODO wire; Copy link giữ hành
// vi clipboard; 'Xem report' mở report HV (link mới — mock no-op).
import { useState } from 'react';
import { Icon } from '@wakii/ui-kit';
import {
  TimeSubmittedCell,
  ProgressSkillChips,
  AssignedTeachersCell,
  CourseCell,
  CourseTimeCell,
  ModeCell,
  StudentCell,
  TestInfoCell,
  TestStatusCell,
} from './shared.js';
import type { FinalTestColumn } from './FinalTestTable.js';
import type { UserFinalTestRow } from '../../data/final-test-shared.js';

export const SHARED_COLUMN_COUNT = 7;

/** CellViewTestAndCopyLink — View (blue) + Copy link (gray, clipboard 500ms). */
function CellViewTestAndCopyLink({ onViewDetail }: { onViewDetail: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="ft-cell">
      <button type="button" className="ft-link-btn" onClick={onViewDetail}>
        View
      </button>
      <button
        type="button"
        className="ft-link-btn gray"
        onClick={() => {
          // doltech: clipboard.copy(markning URL) + đổi nhãn 'Copied' 500ms.
          setCopied(true);
          window.setTimeout(() => setCopied(false), 500);
        }}
      >
        {copied ? 'Copied' : 'Copy link'}
        <Icon name="copy" size={14} />
      </button>
    </div>
  );
}

/** TableAction — icon 'View detail' (eye) + 'Xem report' (documents). */
function CellTableActions({ onViewDetail }: { onViewDetail: () => void }) {
  return (
    <div className="ft-cell">
      <button type="button" className="ft-link-btn gray" title="View detail" onClick={onViewDetail}>
        <Icon name="eye" size={16} />
        View detail
      </button>
      <button type="button" className="ft-link-btn gray" title="Xem report" onClick={onViewDetail}>
        <Icon name="file" size={16} />
        Xem report
      </button>
    </div>
  );
}

interface SharedColumnsArgs {
  onViewDetail: (row: UserFinalTestRow) => void;
}

/** buildSharedColumns — 7 cột dùng chung (doltech thứ tự giữ nguyên). */
export function buildSharedColumns({
  onViewDetail,
}: SharedColumnsArgs): FinalTestColumn<UserFinalTestRow>[] {
  return [
    {
      title: 'STUDENT',
      key: 'student',
      width: 196,
      render: (row) => <StudentCell student={row.student} />,
    },
    {
      title: 'COURSE',
      key: 'course',
      width: 280,
      render: (row) => <CourseCell course={row.course} />,
    },
    {
      title: 'THỜI GIAN COURSE',
      key: 'course-time',
      width: 160,
      render: (row) => <CourseTimeCell course={row.course} />,
    },
    {
      title: 'TEST',
      key: 'test',
      width: 232,
      render: (row) => <TestInfoCell row={row} />,
    },
    {
      title: 'MODE',
      key: 'mode',
      width: 80,
      render: (row) => <ModeCell row={row} />,
    },
    {
      title: 'TEST STATUS',
      key: 'test-status',
      width: 180,
      render: (row) => <TestStatusCell row={row} />,
    },
    {
      title: 'TIẾN ĐỘ LÀM BÀI',
      key: 'do-progress',
      width: 160,
      render: (row) => <ProgressSkillChips openSkills={row.openSkills} mode="SUBMIT_MODE" />,
    },
  ];
}

/** take giống lodash — slice an toàn. */
const take = <T,>(arr: T[], n: number): T[] => arr.slice(0, n);

interface QueueColumnsArgs extends SharedColumnsArgs {
  /** Assign marker (waiting-for-mark) — mở modal 'Chọn teacher mới'. */
  onAssignMarker?: (row: UserFinalTestRow) => void;
}

/** waiting-for-mark: take(shared, 5) + AI chấm xong + TIẾN ĐỘ CHẤM BÀI +
 * GV ĐƯỢC ASSIGN + action View/Copy link. */
export function buildWaitingForMarkColumns({
  onViewDetail,
  onAssignMarker,
}: QueueColumnsArgs): FinalTestColumn<UserFinalTestRow>[] {
  return [
    ...take(buildSharedColumns({ onViewDetail }), 5),
    {
      title: 'AI chấm xong',
      key: 'ai-completed',
      width: 173,
      render: (row) => (
        <TimeSubmittedCell submittedAt={row.markingCompletedByAIAtAndOverallAt} />
      ),
    },
    {
      title: 'TIẾN ĐỘ CHẤM BÀI',
      key: 'marking-progress',
      width: 160,
      render: (row) => <ProgressSkillChips openSkills={row.openSkills} mode="MARKING_MODE" />,
    },
    {
      title: 'GV ĐƯỢC ASSIGN',
      key: 'assigned-teachers',
      width: 160,
      render: (row) => (
        <div className="ft-cell">
          <AssignedTeachersCell
            teachers={row.assignedTeachers.filter((teacher) =>
              teacher.skills.some((s) => ['WRITING', 'SPEAKING', 'OVERALL'].includes(s)),
            )}
          />
          <button type="button" className="ft-link-btn" onClick={() => onAssignMarker?.(row)}>
            Đổi teacher
          </button>
        </div>
      ),
    },
    {
      title: '',
      key: 'action',
      width: 110,
      render: (row) => <CellViewTestAndCopyLink onViewDetail={() => onViewDetail(row)} />,
    },
  ];
}

/** in-marking: take(shared, 4) + NGÀY NHẬN CHẤM + TIẾN ĐỘ CHẤM BÀI + action. */
export function buildInMarkingColumns({
  onViewDetail,
}: SharedColumnsArgs): FinalTestColumn<UserFinalTestRow>[] {
  return [
    ...take(buildSharedColumns({ onViewDetail }), 4),
    {
      title: 'NGÀY NHẬN CHẤM',
      key: 'marking-started',
      width: 173,
      render: (row) => <TimeSubmittedCell submittedAt={row.markingStartedAt} />,
    },
    {
      title: 'TIẾN ĐỘ CHẤM BÀI',
      key: 'marking-progress',
      width: 160,
      render: (row) => <ProgressSkillChips openSkills={row.openSkills} mode="MARKING_MODE" />,
    },
    {
      title: '',
      key: 'action',
      width: 110,
      render: (row) => <CellViewTestAndCopyLink onViewDetail={() => onViewDetail(row)} />,
    },
  ];
}

/** NGÀY GỬI HV — row.markedAt, fallback openSkills[].markedAt đầu tiên. */
function resolveMarkedAt(row: UserFinalTestRow): string | undefined {
  if (row.markedAt) {
    return row.markedAt;
  }
  return row.openSkills.find((skill) => skill.markedAt)?.markedAt ?? undefined;
}

/** marked: take(shared, 4) + NGÀY GỬI HV + TIẾN ĐỘ CHẤM BÀI + TableAction. */
export function buildMarkedColumns({
  onViewDetail,
}: SharedColumnsArgs): FinalTestColumn<UserFinalTestRow>[] {
  return [
    ...take(buildSharedColumns({ onViewDetail }), 4),
    {
      title: 'NGÀY GỬI HV',
      key: 'marked-at',
      width: 173,
      render: (row) => <TimeSubmittedCell submittedAt={resolveMarkedAt(row)} />,
    },
    {
      title: 'TIẾN ĐỘ CHẤM BÀI',
      key: 'marking-progress',
      width: 160,
      render: (row) => <ProgressSkillChips openSkills={row.openSkills} mode="MARKING_MODE" />,
    },
    {
      title: '',
      key: 'action',
      width: 110,
      render: (row) => <CellTableActions onViewDetail={() => onViewDetail(row)} />,
    },
  ];
}

/** request-re-submit: take(shared, 4) + TIẾN ĐỘ CHẤM BÀI + TableAction. */
export function buildRequestReSubmitColumns({
  onViewDetail,
}: SharedColumnsArgs): FinalTestColumn<UserFinalTestRow>[] {
  return [
    ...take(buildSharedColumns({ onViewDetail }), 4),
    {
      title: 'TIẾN ĐỘ CHẤM BÀI',
      key: 'marking-progress',
      width: 160,
      render: (row) => <ProgressSkillChips openSkills={row.openSkills} mode="MARKING_MODE" />,
    },
    {
      title: '',
      key: 'action',
      width: 110,
      render: (row) => <CellTableActions onViewDetail={() => onViewDetail(row)} />,
    },
  ];
}
