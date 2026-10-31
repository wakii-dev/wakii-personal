// Tab 'Danh sách Red Flag' — port 1:1 doltech SectionAllRedFlag +
// SectionRedFlagGVTaoThem (/admin/red-flags/courses + mark-cheating qua prop
// `cheating`): columns HỌC VIÊN · Hubspot id · COURSE · NOTE RED FLAG (reason) ·
// TOTAL RED flag · NGÀY TẠO (CellLastModifiedAt) · STATUS (DotStatus: Chưa làm/Đang
// làm/Đã làm/Archived) · result · Deadline (CellGoiVangDeadline parity) · cs owner ·
// Last activity · action. Filter Status + CS phụ trách.
// Gap: doltech 2 section 'RED FLAG CHƯA LÀM' / 'TẤT CẢ RED FLAG' + focus mode —
// console gộp 1 bảng lọc qua Status (default 'Chưa làm' — parity section đầu).
import { useMemo, useState } from 'react';
import { type TableColumn } from '@wakii/ui-kit';
import {
  CS_LAN_PHUONG,
  CS_QUANG_LINH,
  CS_THU_HA,
  RED_FLAG_RECORDS,
  type RedFlagRecord,
  type RedFlagStatus,
} from '../../data/cs-ops-daily-task.js';
import { CellCourseInfo, CellStudent, CellUserCard, ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import { CellDeadline, CellLastModified, DotStatus, type DotColor, StudentMeta } from './cells.js';
import { SectionHead } from './AttendanceTabs.js';

const CS_OPTIONS = [
  { label: CS_LAN_PHUONG.name, value: CS_LAN_PHUONG.id },
  { label: CS_THU_HA.name, value: CS_THU_HA.id },
  { label: CS_QUANG_LINH.name, value: CS_QUANG_LINH.id },
];

/** STATUS red flag — label family DotStatus (CellXuLyRedFlagStatus parity). */
export const RED_FLAG_STATUS_OPTIONS: Array<{ label: string; value: RedFlagStatus }> = [
  { label: 'Chưa làm', value: 'CHUA_LAM' },
  { label: 'Đang làm', value: 'DANG_LAM' },
  { label: 'Đã làm', value: 'DA_LAM' },
  { label: 'Archived', value: 'ARCHIVED' },
];

export function redFlagStatusOf(record: RedFlagRecord): RedFlagStatus {
  return record.status;
}

export interface RedFlagTabProps {
  /** Tab 'Mark cheating' — chỉ hiện red flag cheating (route mark-cheating). */
  cheating?: boolean;
  onViewDetail?: (record: RedFlagRecord) => void;
  /** Rows override cho test/standalone. */
  rows?: RedFlagRecord[];
}

export function RedFlagTab({ cheating = false, onViewDetail, rows: rowsProp }: RedFlagTabProps) {
  const [store] = useState<RedFlagRecord[]>(RED_FLAG_RECORDS);
  const rows = rowsProp ?? store;
  const [status, setStatus] = useState<RedFlagStatus | ''>(cheating ? '' : 'CHUA_LAM');
  const [csId, setCsId] = useState('');
  const loading = useMockLatency([status, csId, cheating]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          Boolean(r.cheating) === cheating &&
          (!status || redFlagStatusOf(r) === status) &&
          (!csId || r.csInCharge.id === csId),
      ),
    [rows, status, csId, cheating],
  );

  const filters: TopFilter[] = [
    {
      key: 'status',
      ariaLabel: 'Lọc Status',
      options: [{ label: 'All', value: '' }, ...RED_FLAG_STATUS_OPTIONS],
      value: status,
      onChange: (value) => setStatus(value as RedFlagStatus | ''),
    },
    {
      key: 'cs',
      ariaLabel: 'Lọc CS phụ trách',
      options: [{ label: 'All', value: '' }, ...CS_OPTIONS],
      value: csId,
      onChange: setCsId,
    },
  ];

  const columns: Array<TableColumn<RedFlagRecord>> = [
    {
      key: 'student',
      title: 'HỌC VIÊN',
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
      render: (r) => <span className="cso-cell-sub">{r.student.hubspotId ?? '-'}</span>,
    },
    { key: 'course', title: 'COURSE', render: (r) => <CellCourseInfo course={r.course} /> },
    {
      key: 'reason',
      title: 'NOTE RED FLAG',
      render: (r) => <span className="cso-cell-sub cso-reason">{r.redFlagReason}</span>,
    },
    {
      key: 'total',
      title: 'TOTAL RED flag',
      render: (r) => <span className="cso-cell-primary">{r.totalRedFlag}</span>,
    },
    {
      key: 'createdAt',
      title: 'NGÀY TẠO',
      render: (r) => <CellLastModified date={r.markRedFlagAt} author={r.createdBy.name} />,
    },
    {
      key: 'status',
      title: 'STATUS',
      render: (r) => {
        const spec: Record<RedFlagStatus, { color: DotColor; text: string }> = {
          CHUA_LAM: { color: 'gray', text: 'Chưa làm' },
          DANG_LAM: { color: 'blue', text: 'Đang làm' },
          DA_LAM: { color: 'green', text: 'Đã làm' },
          ARCHIVED: { color: 'purple', text: 'Archived' },
        };
        const item = spec[redFlagStatusOf(r)];
        return <DotStatus color={item.color} text={item.text} />;
      },
    },
    {
      key: 'result',
      title: 'result',
      render: (r) => <span className="cso-cell-sub cso-reason">{r.result ?? '-'}</span>,
    },
    {
      key: 'deadline',
      title: 'Deadline',
      render: (r) => <CellDeadline date={r.redFlagDeadlineAt} completedAt={r.actionAt} />,
    },
    { key: 'cs', title: 'cs owner', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'lastActivity',
      title: 'Last activity',
      render: (r) => <CellLastModified date={r.lastModifiedAt} author={r.lastModifiedBy} />,
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View red flag ${r.student.fullName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid={cheating ? 'cs-ops-tab-mark-cheating' : 'cs-ops-tab-red-flag'}>
      <SectionHead
        title={cheating ? 'Mark cheating' : 'Red flag chưa làm'}
        count={filtered.length}
        unit="red flag"
      />
      <StandardTable<RedFlagRecord>
        columns={columns}
        dataSource={filtered}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student name"
        searchFields={(r) => [r.student.fullName, r.student.email, r.redFlagReason]}
        topFilters={filters}
        emptyMessage="Không có red flag nào khớp bộ lọc"
      />
    </div>
  );
}

export const RED_FLAG_TAB_CSS = `
.cso-reason { max-width: 260px; white-space: normal; }
`;
