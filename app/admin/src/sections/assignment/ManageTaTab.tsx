// Tab 'Quản lý TA' — port TaAssignmentManageTa (ta/component/listing/manage-ta/
// TAAssignmentManageTA.tsx + useTableColumns.tsx).
// Columns doltech: TA · Nhận duyệt (sort) · Đã gửi HV Level thấp · Đã gửi HV
// Level cao (total + B/W1/W2 + S1/S2/S3) · Time TB (secondsToShortTimeString) ·
// Student rating · View. Filter: date range (no prefix). Top-right: Last updated
// (lastRedisSync + Expired after 30 phút — port MetaRow + clock icon, icon SystemV2
// map gần đúng qua ui-kit 'clock' như TeacherSider đã làm).
import { useMemo, useState } from 'react';
import { Icon, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { TaAssignmentSummary } from '../../data/assignment-types.js';
import { MOCK_TA_SUMMARIES } from '../../data/assignment-manage.js';
import { MOCK_LAST_REDIS_SYNC_AT } from '../../data/assignment-types.js';
import { formatDateTime6, secondsToShortTimeString } from './utils.js';
import { CellStudentRating, CellTaMarkStatistic, CellTaTeacher, ViewLink } from './cells.js';
import { StandardTable, useMockLatency, type TopDateRange } from './StandardTable.js';

export interface ManageTaTabProps {
  onViewDetail?: (record: TaAssignmentSummary) => void;
}

export function ManageTaTab({ onViewDetail }: ManageTaTabProps) {
  const [range, setRange] = useState<TopDateRange['value']>(null);
  const loading = useMockLatency([range]);

  // doltech mặc định size 50 (một trang) — sort mặc định 'approvedCount,DESC'.
  const rows = useMemo(() => [...MOCK_TA_SUMMARIES].sort((a, b) => b.approved.total - a.approved.total), []);

  const columns: Array<TableColumn<TaAssignmentSummary>> = [
    {
      key: 'ta',
      title: 'TA',
      render: (r) => (
        <CellTaTeacher
          person={r.userInfo}
          userId={r.userId}
          lastActivityAt={r.lastActivityAt}
          avgRating={r.general.avgStudentRating}
        />
      ),
    },
    {
      key: 'approved',
      title: 'Nhận duyệt',
      sortable: true,
      render: (r) => <span className="asm-cell-primary">{r.approved.total || '-'}</span>,
    },
    {
      key: 'sentToStudentLowLevel',
      title: 'Đã gửi HV Level thấp',
      render: (r) => <CellTaMarkStatistic data={r.sentToStudentLowLevel} />,
    },
    {
      key: 'sentToStudentHighLevel',
      title: 'Đã gửi HV Level cao',
      render: (r) => <CellTaMarkStatistic data={r.sentToStudentHighLevel} />,
    },
    {
      key: 'avgTimeSentToStudentInSeconds',
      title: 'Time TB',
      sortable: true,
      render: (r) => (
        <span className="asm-cell-primary">
          {r.general.avgTimeSentToStudentInSeconds
            ? secondsToShortTimeString(r.general.avgTimeSentToStudentInSeconds)
            : '-'}
        </span>
      ),
    },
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
          ariaLabel={`View TA ${r.userInfo.name}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <StandardTable<TaAssignmentSummary>
      columns={columns}
      dataSource={rows}
      rowKey="id"
      loading={loading}
      searchPlaceholder="Search TA by name or email"
      searchFields={(r) => [r.userInfo.name, r.userInfo.email]}
      dateRange={{ label: 'All time', value: range, onChange: setRange }}
      topRightActions={
        <span className="asm-last-sync">
          <span aria-hidden className="asm-last-sync-icon" style={{ color: colorsV2.gray120, display: 'inline-flex', lineHeight: 0 }}>
            <Icon name="clock" size={14} />
          </span>
          <span>
            Last updated <b>{formatDateTime6(MOCK_LAST_REDIS_SYNC_AT)}</b>
            {' · '}
            Expired after <b>30 phút</b>
          </span>
        </span>
      }
      pageSize={50}
      emptyMessage="Không có TA nào khớp bộ lọc"
    />
  );
}

export const MANAGE_TA_CSS = `
.asm-last-sync { display: inline-flex; align-items: center; gap: 8px; color: ${colorsV2.gray120}; }
.asm-last-sync b { font-weight: 600; color: ${colorsV2.gray180}; }
`;
