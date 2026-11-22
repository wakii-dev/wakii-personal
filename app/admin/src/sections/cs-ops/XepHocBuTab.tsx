// Tab 'Xếp bù sau vắng' — port 1:1 doltech SectionHVCanXepHocBu (XepBuBinhThuong —
// /admin/schedules/xep-hoc-bu): columns HỌC VIÊN (phone + HS id) · BUỔI VẮNG ·
// BUỔI BÙ ('-' khi chưa xếp) · COURSE/SYLLABUS CODE · CS PHỤ TRÁCH · CS THỰC HIỆN ·
// LAST MODIFIED · ACTION (Xếp bù — ModalXepHocBu; Xem buổi bù — CellContentBuoiPopover).
// Filters: CS phụ trách + Status (Chưa xếp bù/Đã xếp bù). Gap: bảng 'Xếp bù đặc biệt'
// (TableHVCanXepHocBuDacBiet) + BookMarked + 'Lịch sử xếp bù' modal chưa port (gap
// ghi báo cáo); Modal xếp bù wakii là form gọn chọn buổi bù gợi ý.
import { useMemo, useState } from 'react';
import { Modal, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  CS_LAN_PHUONG,
  CS_QUANG_LINH,
  CS_THU_HA,
  XEP_HOC_BU_ROWS,
  type XepHocBuRow,
} from '../../data/cs-ops-daily-task.js';
import { CellStudent, CellUserCard, ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import { CellCourseSyllabusCode, CellLastModified, CellNgayBuoi, StudentMeta } from './cells.js';
import { SectionHead } from './AttendanceTabs.js';

const CS_OPTIONS = [
  { label: CS_LAN_PHUONG.name, value: CS_LAN_PHUONG.id },
  { label: CS_THU_HA.name, value: CS_THU_HA.id },
  { label: CS_QUANG_LINH.name, value: CS_QUANG_LINH.id },
];

const STATUS_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Chưa xếp bù', value: 'chua-xep' },
  { label: 'Đã xếp bù', value: 'da-xep' },
];

export interface XepHocBuTabProps {
  onViewDetail?: (record: XepHocBuRow) => void;
}

export function XepHocBuTab({ onViewDetail }: XepHocBuTabProps) {
  const [rows, setRows] = useState<XepHocBuRow[]>(XEP_HOC_BU_ROWS);
  const [status, setStatus] = useState('');
  const [csId, setCsId] = useState('');
  const [scheduling, setScheduling] = useState<XepHocBuRow | null>(null);
  const loading = useMockLatency([status, csId]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (status === 'chua-xep' && r.buDate) {
          return false;
        }
        if (status === 'da-xep' && !r.buDate) {
          return false;
        }
        return !csId || r.csInCharge.id === csId;
      }),
    [rows, status, csId],
  );

  const confirmSchedule = () => {
    if (!scheduling) {
      return;
    }
    setRows((prev) =>
      prev.map((r) =>
        r.id === scheduling.id
          ? {
              ...r,
              buDate: scheduling.buDate ?? '2026-11-10T11:00:00.000Z',
              buSessionNumber: scheduling.buSessionNumber ?? scheduling.oldSessionNumber + 1,
              buScheduleDataKey: scheduling.buScheduleDataKey ?? `sch-bu-${r.id}`,
              lastModifiedAt: new Date().toISOString(),
              lastModifiedBy: 'CS Lan Phương',
            }
          : r,
      ),
    );
    setScheduling(null);
  };

  const columns: Array<TableColumn<XepHocBuRow>> = [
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
      key: 'buoiVang',
      title: 'BUỔI VẮNG',
      render: (r) => <CellNgayBuoi date={r.oldDate} sessionNumber={r.oldSessionNumber} />,
    },
    {
      key: 'buoiBu',
      title: 'BUỔI BÙ',
      render: (r) =>
        r.buDate ? (
          <CellNgayBuoi date={r.buDate} sessionNumber={r.buSessionNumber} />
        ) : (
          <span className="cso-cell-sub">Chưa xếp</span>
        ),
    },
    {
      key: 'course',
      title: 'COURSE/SYLLABUS CODE',
      render: (r) => (
        <CellCourseSyllabusCode
          courseName={r.course.correctCourseName}
          syllabusCode={r.syllabusCode}
          syllabusCodeDescription={r.syllabusCodeDescription}
        />
      ),
    },
    { key: 'cs', title: 'CS PHỤ TRÁCH', render: (r) => <CellUserCard person={r.csInCharge} /> },
    { key: 'createdBy', title: 'CS THỰC HIỆN', render: (r) => <CellUserCard person={r.createdBy} /> },
    {
      key: 'lastModified',
      title: 'LAST MODIFIED',
      render: (r) => <CellLastModified date={r.lastModifiedAt} author={r.lastModifiedBy} />,
    },
    {
      key: 'actions',
      title: 'ACTION',
      render: (r) =>
        r.buDate ? (
          <ViewLink
            text="Xem buổi bù"
            ariaLabel={`Xem buổi bù của ${r.student.fullName}`}
            disabled={loading}
            onClick={() => onViewDetail?.(r)}
          />
        ) : (
          <ViewLink
            text="Xếp bù"
            ariaLabel={`Xếp học bù cho ${r.student.fullName}`}
            disabled={loading}
            onClick={() => setScheduling(r)}
          />
        ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-xep-hoc-bu">
      <SectionHead title="HV cần xếp học bù buổi đã vắng" count={filtered.length} />
      <StandardTable<XepHocBuRow>
        columns={columns}
        dataSource={filtered}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student name"
        searchFields={(r) => [r.student.fullName, r.student.email]}
        topFilters={[
          {
            key: 'status',
            ariaLabel: 'Lọc Status',
            options: STATUS_OPTIONS,
            value: status,
            onChange: setStatus,
          },
          {
            key: 'cs',
            ariaLabel: 'Lọc CS phụ trách',
            options: [{ label: 'All', value: '' }, ...CS_OPTIONS],
            value: csId,
            onChange: setCsId,
          },
        ]}
        emptyMessage="Không có HV cần xếp học bù nào khớp bộ lọc"
      />
      <Modal
        open={scheduling !== null}
        onCancel={() => setScheduling(null)}
        title={`Xếp học bù — ${scheduling?.student.fullName ?? ''}`}
        footer={
          <div className="cso-xepbu-actions">
            <button type="button" className="cso-btn-secondary" onClick={() => setScheduling(null)}>
              Huỷ
            </button>
            <button type="button" className="cso-btn-primary" onClick={confirmSchedule}>
              Xác nhận xếp bù
            </button>
          </div>
        }
      >
        <div className="cso-xepbu-info">
          <p className="cso-xepbu-line">
            Buổi vắng: <strong>Buổi {scheduling?.oldSessionNumber}</strong> —{' '}
            {scheduling?.course.correctCourseName}
          </p>
          <p className="cso-xepbu-line">
            Syllabus: <strong>{scheduling?.syllabusCode}</strong> ({scheduling?.syllabusCodeDescription})
          </p>
          <p className="cso-xepbu-line">
            Buổi bù gợi ý (cùng course, slot trống sớm nhất):{' '}
            <strong>10/11 — 18:00 - 20:00</strong>
          </p>
        </div>
      </Modal>
    </div>
  );
}

export const XEP_HOC_BU_TAB_CSS = `
.cso-xepbu-info { display: grid; gap: 8px; }
.cso-xepbu-line { margin: 0; font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; }
.cso-xepbu-actions { display: flex; justify-content: flex-end; gap: 8px; }
.cso-btn-primary { border: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; background: ${colorsV2.primary100}; color: ${colorsV2.white100}; }
.cso-btn-secondary { border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
`;
