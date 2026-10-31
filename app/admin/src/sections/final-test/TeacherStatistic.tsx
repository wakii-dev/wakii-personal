// TeacherStatistic — port 1:1 doltech ListFinalTestEmployeeStatistic + useTableColumn
// (libs/modules/.../final-test/all/teacher-statistic/): bảng thống kê GV chấm
// final test — TEACHER (avatar + tên + email, click = view detail) · CHỜ CHẤM ·
// ĐANG CHẤM · ĐÃ TRẢ HV (GV tự/Others) · HV NỘP · ĐI CHẤM GIÙM · TIME TRẢ TB ·
// TRỄ >3 NGÀY (link → danh sách late) · View. Sort mặc định CHỜ CHẤM desc
// ('totalSkillWaitingForMark,DESC'). Top-right: meta 'Last updated / Expired
// after' (lastRedisSync +1h) + nút guide mở modal giải thích dữ liệu (port
// ButtonModalInfoGuide + ModalDataExplanationFinalTestTeacherStatistic).
import { useState } from 'react';
import { Icon, Modal } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  FINAL_TEST_STATISTIC_LAST_REDIS_SYNC,
  FINAL_TEST_TEACHER_STATISTIC,
  type FinalTestTeacherStatisticRow,
} from '../../data/final-test-teacher-statistic.js';
import { secondsToShortTimeString } from '../../data/final-test-shared.js';
import { FinalTestTable, type FinalTestColumn } from './FinalTestTable.js';
import { FinalTestStyles, GVTACell, UserActivityRow, WeekStatisticCell, useMockLatency } from './shared.js';

const statisticCss = `
.ft-statistic-meta { display: inline-flex; align-items: center; gap: 8px; font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.ft-statistic-meta b { font-weight: 600; color: ${colorsV2.gray180}; }
.ft-guide-btn { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border: 1px solid ${colorsV2.gray40}; border-radius: 8px; background: ${colorsV2.white100}; color: ${colorsV2.gray180}; font-size: 14px; line-height: 20px; cursor: pointer; }
.ft-guide-btn:hover { background: ${colorsV2.neutral10}; }
.ft-explain { display: grid; gap: 10px; font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; }
.ft-explain dt { font-weight: 600; color: ${colorsV2.gray120}; font-size: 12px; line-height: 16px; text-transform: uppercase; }
`;

/** port ModalDataExplanationFinalTestTeacherStatistic — giải thích từng cột. */
const DATA_EXPLANATION: { term: string; description: string }[] = [
  { term: 'Chờ chấm', description: 'Số skill GV được assign đang chờ chấm (S/W) và tổng skill Overall (O).' },
  { term: 'Đang chấm', description: 'Số skill GV đang chấm, tính từ lúc GV bấm nhận chấm.' },
  { term: 'Đã trả HV', description: 'GV tự: skill GV tự chấm và trả HV. Others: skill do GV khác chấm giúp.' },
  { term: 'HV nộp', description: 'Số skill HV trong lớp được assign đã nộp.' },
  { term: 'Đi chấm giùm', description: 'Số skill GV chấm giúp lớp của GV khác.' },
  { term: 'Time trả tb', description: 'Thời gian trung bình từ lúc nhận chấm đến lúc trả HV.' },
  { term: 'Trễ >3 ngày', description: 'Số skill trả HV trễ quá 3 ngày kể từ deadline.' },
];

function DataExplanationModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <>
      <style>{statisticCss}</style>
      <Modal open={open} title="Giải thích dữ liệu thống kê" onCancel={onClose} onOk={onClose} okText="Đã hiểu">
        <dl className="ft-explain">
          {DATA_EXPLANATION.map((item) => (
            <div key={item.term}>
              <dt>{item.term}</dt>
              <dd style={{ margin: 0 }}>{item.description}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
}

function buildColumns({
  onViewDetail,
  onViewLate,
}: {
  onViewDetail: (row: FinalTestTeacherStatisticRow) => void;
  onViewLate: (row: FinalTestTeacherStatisticRow) => void;
}): FinalTestColumn<FinalTestTeacherStatisticRow>[] {
  return [
    {
      title: 'TEACHER',
      key: 'teacher',
      width: 200,
      render: (row) => (
        <button type="button" className="ft-link-btn" style={{ textTransform: 'none' }} onClick={() => onViewDetail(row)}>
          <UserActivityRow
            name={row.name}
            meta={<span className="ft-cell-meta">{row.email}</span>}
          />
        </button>
      ),
    },
    {
      title: 'CHỜ CHẤM',
      key: 'totalSkillWaitingForMark',
      width: 145,
      render: (row) => (
        <WeekStatisticCell ws={row.noAssignedSkillWaitingForMark} overall={row.noAssignedSkillOverallWaitingForMark} />
      ),
    },
    {
      title: 'ĐANG CHẤM',
      key: 'totalSkillInMarking',
      width: 145,
      render: (row) => (
        <WeekStatisticCell ws={row.noAssignedSkillInMarking} overall={row.noAssignedSkillOverallInMarking} />
      ),
    },
    {
      title: 'ĐÃ TRẢ HV',
      key: 'totalSkillMarked',
      width: 145,
      render: (row) => (
        <GVTACell
          gv={row.noAssignedSkillMarked + row.noAssignedSkillOverallMarked || '-'}
          others={row.noAssignedSkillMarkedByOther + row.noAssignedSkillOverallMarkedByOther || '-'}
        />
      ),
    },
    {
      title: 'HV NỘP',
      key: 'totalAssignedSkillSubmitted',
      width: 145,
      render: (row) => (
        <WeekStatisticCell
          ws={row.noAssignedSkillStudentSubmitted}
          overall={row.noAssignedSkillOverallStudentSubmitted}
        />
      ),
    },
    {
      title: 'ĐI CHẤM GIÙM',
      key: 'totalSkillMarkedForOther',
      width: 145,
      render: (row) => (
        <WeekStatisticCell ws={row.noSkillMarkedForOther} overall={row.noSkillOverallMarkedForOther} />
      ),
    },
    {
      title: 'TIME TRẢ TB',
      key: 'totalAvgTimeMarkedSkill',
      width: 145,
      render: (row) => (
        <span className="ft-cell-regular">
          {row.totalAvgTimeMarkedSkill > 0 ? secondsToShortTimeString(row.totalAvgTimeMarkedSkill) : '-'}
        </span>
      ),
    },
    {
      title: 'TRỄ >3 NGÀY',
      key: 'totalSkillLateMoreThan3Days',
      width: 145,
      render: (row) => (
        <button type="button" className="ft-link-btn" onClick={() => onViewLate(row)}>
          {row.totalSkillLateMoreThan3Days || '-'}
        </button>
      ),
    },
    {
      title: '',
      key: 'action',
      width: 68,
      render: (row) => (
        <button type="button" className="ft-link-btn" onClick={() => onViewDetail(row)}>
          View
        </button>
      ),
    },
  ];
}

interface TeacherStatisticProps {
  /** Override cho test/standalone — mặc định mock FINAL_TEST_TEACHER_STATISTIC. */
  rows?: FinalTestTeacherStatisticRow[];
  loading?: boolean;
}

function formatHourMinute(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function expiredAfterLabel(iso: string): string {
  const expiresAt = new Date(iso).getTime() + 3_600_000;
  const diffMinutes = Math.max(Math.round((expiresAt - Date.now()) / 60_000), 0);
  return diffMinutes > 0 ? `${diffMinutes} phút nữa` : 'đã hết hạn';
}

export function TeacherStatistic({ rows: rowsProp, loading: loadingProp }: TeacherStatisticProps) {
  const mockRows = FINAL_TEST_TEACHER_STATISTIC;
  const mockLoading = useMockLatency();
  const rows = rowsProp ?? mockRows;
  const loading = loadingProp ?? mockLoading;
  const [explainOpen, setExplainOpen] = useState(false);

  // Sort mặc định 'totalSkillWaitingForMark,DESC' (doltech defaultSortOrder).
  const sortedRows = [...rows].sort(
    (a, b) =>
      b.noAssignedSkillWaitingForMark + b.noAssignedSkillOverallWaitingForMark -
      (a.noAssignedSkillWaitingForMark + a.noAssignedSkillOverallWaitingForMark),
  );

  const columns = buildColumns({
    onViewDetail: () => {
      // doltech: router.push teacher-statistic detail — route detail chưa port
      // (ngoài scope story: chỉ overview + 4 queue + stats), no-op chờ wire.
    },
    onViewLate: () => {
      // doltech: mở teacher-statistic/[teacherId]/late — idem, gap.
    },
  });

  return (
    <div data-testid="ft-teacher-statistic">
      <FinalTestStyles />
      <style>{statisticCss}</style>
      <FinalTestTable<FinalTestTeacherStatisticRow>
        tableLabel="Quản lý teacher — thống kê chấm final test"
        columns={columns}
        rows={sortedRows}
        rowKey={(row) => row.userId}
        getSearchText={(row) => `${row.name} ${row.email}`}
        searchPlaceholder="Search by teacher or email"
        loading={loading}
        emptyTitle="Không có dữ liệu thống kê teacher"
        emptyDescription="Dữ liệu đồng bộ theo giờ — thử lại sau."
        totalLabel={(count) => `Tổng ${count} teacher`}
        toolbarActions={
          <>
            <span className="ft-statistic-meta">
              <Icon name="clock" size={14} />
              <span>
                Last updated <b>{formatHourMinute(FINAL_TEST_STATISTIC_LAST_REDIS_SYNC)}</b> · Expired
                after <b>{expiredAfterLabel(FINAL_TEST_STATISTIC_LAST_REDIS_SYNC)}</b>
              </span>
            </span>
            <button type="button" className="ft-guide-btn" onClick={() => setExplainOpen(true)}>
              <Icon name="help-circle" size={14} />
              Giải thích dữ liệu
            </button>
          </>
        }
      />
      <DataExplanationModal open={explainOpen} onClose={() => setExplainOpen(false)} />
    </div>
  );
}
