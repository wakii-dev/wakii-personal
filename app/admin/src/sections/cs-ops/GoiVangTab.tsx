// Tab 'Danh sách gọi vắng' (gọi vàng gold-list) — port 1:1 doltech
// SectionHVVangCanLienHe (getStudentAbsentNeedContactPaged — /admin/daily-task/
// danh-sach-goi-vang): columns Học viên (avatar + phone + HS id) · Hubspot id ·
// Ngày vắng · Đã vắng · GV · cs owner · Status (CellStatus: Archived/Đã làm/Đang làm/
// Chưa làm + From/On/Done) · Deadline (CellGoiVangDeadline: Đúng hạn/Còn Xh/Trễ Xh) ·
// Last activity · sms/email · action Ghi note (ModalNoteGoiVang).
// Filters — useGoiVangFilterOptions: Status (GOI_VANG_STATUS_OPTIONS) + CS phụ trách +
// Teacher + Khóa học + 'Buổi học diễn ra' (range). Search by student name.
// Gap: doltech tách 2 section 'HV vắng cần liên hệ' / 'HV vắng đã liên hệ' + focus
// mode — console wakii gộp 1 bảng, lọc qua Status (gap ghi báo cáo). Modal note port
// dạng form gọn (textarea + gửi SMS) — ModalNoteGoiVang 3 bước (344+326 dòng) gap.
import { useMemo, useState } from 'react';
import { Modal, Textarea, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { AssignmentPerson } from '../../data/assignment-types.js';
import {
  GOI_VANG_RECORDS,
  GOI_VANG_STATUS_OPTIONS,
  CS_LAN_PHUONG,
  CS_QUANG_LINH,
  CS_THU_HA,
  GV_HOANG_NAM,
  GV_MINH_TUAN,
  GV_THANH_HANG,
  type GoiVangCallStatus,
  type GoiVangRecord,
} from '../../data/cs-ops-daily-task.js';
import { CellStudent, CellUserCard, ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency, type TopDateRange, type TopFilter } from '../assignment/StandardTable.js';
import { CellDeadline, CellGoiVangStatus, CellLastModified, CellNgayBuoi, CellNoteIcon, CellTeacherRole, StudentMeta } from './cells.js';
import { SectionHead } from './AttendanceTabs.js';

const TEACHER_OPTIONS = [
  { label: GV_HOANG_NAM.name, value: GV_HOANG_NAM.id },
  { label: GV_MINH_TUAN.name, value: GV_MINH_TUAN.id },
  { label: GV_THANH_HANG.name, value: GV_THANH_HANG.id },
];

const CS_OPTIONS = [
  { label: CS_LAN_PHUONG.name, value: CS_LAN_PHUONG.id },
  { label: CS_THU_HA.name, value: CS_THU_HA.id },
  { label: CS_QUANG_LINH.name, value: CS_QUANG_LINH.id },
];

/** goiVangStatusOf — derive callStatus từ csAbsentNote (mock không cột riêng). */
export function goiVangStatusOf(record: GoiVangRecord): GoiVangCallStatus | '' {
  const note = record.csAbsentNote;
  if (!note) {
    return '';
  }
  if (note.archived) {
    return 'ARCHIVED';
  }
  if (note.csmarkPresentOnline) {
    return 'MARK_ATTENDANCE_PRESENT';
  }
  if (note.cscallSuccess) {
    return 'CALL_SUCCESS';
  }
  return 'CALL_FAILED';
}

function matchTeacher(teacherId: string, person?: AssignmentPerson | null): boolean {
  return !teacherId || person?.id === teacherId;
}

export interface GoiVangTabProps {
  onViewDetail?: (record: GoiVangRecord) => void;
  /** Rows override cho test/standalone — mặc định mock GOI_VANG_RECORDS. */
  rows?: GoiVangRecord[];
}

export function GoiVangTab({ onViewDetail, rows: rowsProp }: GoiVangTabProps) {
  const [store, setStore] = useState<GoiVangRecord[]>(GOI_VANG_RECORDS);
  const rows = rowsProp ?? store;
  const [status, setStatus] = useState('');
  const [csId, setCsId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [range, setRange] = useState<TopDateRange['value']>(null);
  const [noting, setNoting] = useState<GoiVangRecord | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const loading = useMockLatency([status, csId, teacherId, range]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (status && goiVangStatusOf(r) !== status) {
          return false;
        }
        if (!matchTeacher(teacherId, r.projectedTeacher ?? r.supplyTeacher)) {
          return false;
        }
        if (csId && r.csInCharge.id !== csId) {
          return false;
        }
        if (range) {
          const time = new Date(r.date).getTime();
          if (time < range[0].getTime() || time > range[1].getTime() + 86_399_000) {
            return false;
          }
        }
        return true;
      }),
    [rows, status, csId, teacherId, range],
  );

  const filters: TopFilter[] = [
    {
      key: 'status',
      ariaLabel: 'Lọc Status',
      options: [{ label: 'All', value: '' }, ...GOI_VANG_STATUS_OPTIONS.map((o) => ({ ...o }))],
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
    {
      key: 'teacher',
      ariaLabel: 'Lọc Teacher',
      options: [{ label: 'All', value: '' }, ...TEACHER_OPTIONS],
      value: teacherId,
      onChange: setTeacherId,
    },
  ];

  const submitNote = () => {
    if (!noting) {
      return;
    }
    setStore((prev) =>
      prev.map((r) =>
        r.id === noting.id
          ? {
              ...r,
              csAbsentNote: {
                ...r.csAbsentNote,
                noteFromCS: noteDraft,
                actionAt: new Date().toISOString(),
              },
              lastModifiedAt: new Date().toISOString(),
              lastModifiedBy: 'CS Lan Phương',
            }
          : r,
      ),
    );
    setNoting(null);
    setNoteDraft('');
  };

  const columns: Array<TableColumn<GoiVangRecord>> = [
    {
      key: 'student',
      title: 'Học viên',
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
    {
      key: 'ngayVang',
      title: 'Ngày vắng',
      render: (r) => (
        <CellNgayBuoi
          date={r.date}
          startTime={r.startTime}
          endTime={r.endTime}
          sessionNumber={r.sessionNumber}
        />
      ),
    },
    {
      key: 'totalAbsence',
      title: 'Đã vắng',
      render: (r) => <span className="cso-cell-primary">{r.totalAbsence} buổi</span>,
    },
    {
      key: 'teacher',
      title: 'GV',
      render: (r) => (
        <CellTeacherRole projectedTeacher={r.projectedTeacher} supplyTeacher={r.supplyTeacher} />
      ),
    },
    { key: 'cs', title: 'cs owner', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'status',
      title: 'Status',
      render: (r) => (
        <CellGoiVangStatus
          actionAt={r.csAbsentNote?.actionAt}
          deadlineAt={r.csAbsentDeadlineAt}
          archived={r.csAbsentNote?.archived}
          archivedAt={r.csAbsentNote?.archivedAt}
          noteFromCS={r.csAbsentNote?.noteFromCS}
        />
      ),
    },
    {
      key: 'deadline',
      title: 'Deadline',
      render: (r) => (
        <CellDeadline date={r.csAbsentDeadlineAt} completedAt={r.csAbsentNote?.actionAt} />
      ),
    },
    {
      key: 'lastActivity',
      title: 'Last activity',
      render: (r) => <CellLastModified date={r.lastModifiedAt} author={r.lastModifiedBy} />,
    },
    {
      key: 'sms',
      title: 'sms/email',
      render: (r) => (
        <span
          className="cso-sms"
          role="img"
          aria-label={r.csAbsentNote?.sentEmailByAutomation ? 'Đã gửi SMS' : 'Chưa gửi SMS'}
          style={{ color: r.csAbsentNote?.sentEmailByAutomation ? colorsV2.gray140 : colorsV2.gray60 }}
        >
          ✉
        </span>
      ),
    },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <span className="cso-row-actions">
          <ViewLink
            text={r.csAbsentNote?.noteFromCS ? 'View' : 'Ghi note'}
            ariaLabel={`${r.csAbsentNote?.noteFromCS ? 'View' : 'Ghi note'} buổi gọi vắng ${r.student.fullName}`}
            disabled={loading}
            onClick={() => {
              if (r.csAbsentNote?.noteFromCS) {
                onViewDetail?.(r);
              } else {
                setNoting(r);
                setNoteDraft('');
              }
            }}
          />
          <CellNoteIcon existingNote={r.csAbsentNote?.noteFromCS} />
        </span>
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-goi-vang">
      <SectionHead title="HV vắng cần liên hệ" count={filtered.length} />
      <StandardTable<GoiVangRecord>
        columns={columns}
        dataSource={filtered}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by student name"
        searchFields={(r) => [r.student.fullName, r.student.email, r.student.phone ?? '']}
        topFilters={filters}
        dateRange={{ label: 'Buổi học diễn ra', value: range, onChange: setRange }}
        emptyMessage="Không có học viên vắng nào khớp bộ lọc"
      />
      <Modal
        open={noting !== null}
        onCancel={() => setNoting(null)}
        title={`Ghi note buổi gọi vắng — ${noting?.student.fullName ?? ''}`}
        footer={
          <div className="cso-note-form-actions">
            <button type="button" className="cso-btn-secondary" onClick={() => setNoting(null)}>
              Huỷ
            </button>
            <button
              type="button"
              className="cso-btn-primary"
              disabled={!noteDraft.trim()}
              onClick={submitNote}
            >
              Lưu note
            </button>
          </div>
        }
      >
        <div className="cso-note-form">
          <p className="cso-note-form-desc">
            Ghi kết quả liên hệ HV vắng buổi {noting?.sessionNumber} ({noting?.startTime} -{' '}
            {noting?.endTime}).
          </p>
          <Textarea
            aria-label="Nội dung note CS"
            placeholder="VD: Đã gọi — HV xin nghỉ ốm, hẹn học bù cuối tuần…"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            rows={4}
          />
        </div>
      </Modal>
    </div>
  );
}

export const GOI_VANG_TAB_CSS = `
.cso-row-actions { display: inline-flex; align-items: center; gap: 10px; }
.cso-sms { font-size: 16px; line-height: 1; display: inline-flex; }
.cso-note-form { display: grid; gap: 12px; }
.cso-note-form-desc { margin: 0; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
.cso-note-form-actions { display: flex; justify-content: flex-end; gap: 8px; }
.cso-btn-primary { border: none; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 600; background: ${colorsV2.primary100}; color: ${colorsV2.white100}; }
.cso-btn-primary:disabled { opacity: 0.5; cursor: default; }
.cso-btn-secondary { border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; cursor: pointer; padding: 8px 16px; border-radius: 8px; font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
`;
