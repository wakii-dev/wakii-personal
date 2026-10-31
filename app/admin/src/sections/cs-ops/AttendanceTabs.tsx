// Tab Attendance GV + Attendance HV — port 1:1 doltech:
//   SectionBuoiCanDiemDanh (getManagedByMeSessionNeedAttendancePaged — /admin/daily-task/
//   attendance-gv): columns # · NGÀY/BUỔI (sort asc/desc) · COURSE/SYLLABUS CODE · GV ·
//   STATUS · CS PHỤ TRÁCH · action; filters Teacher/CS phụ trách/sort; search by buổi ID;
//   extraInfo 'N buổi'.
//   SectionDiemDanhTheoBuoi (getSessionsPaged — /admin/daily-task/attendance-hv):
//   columns NGÀY/BUỔI · SYLLABUS (center/room/sessionType) · COURSE · GV · Status ·
//   HỌC BÙ · HV VẮNG · RED FLAG · CS PHỤ TRÁCH · action; filter Status/CS phụ trách +
//   date range; syllabusCode 'cancel' → cell mờ (AttendanceOpacityWrapper).
// Focus-mode doltech (LayoutPageContentECCSWithFocusMode) không port — console wakii
// dùng tab bar; gap ghi báo cáo.
import { useMemo, useState } from 'react';
import { Icon, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import type { AssignmentPerson } from '../../data/assignment-types.js';
import {
  ATTENDANCE_GV_SESSIONS,
  ATTENDANCE_HV_SESSIONS,
  CS_LAN_PHUONG,
  CS_QUANG_LINH,
  CS_THU_HA,
  type AttendanceGvSession,
  type AttendanceHvSession,
  type GoiVangCallStatus,
} from '../../data/cs-ops-daily-task.js';
import { CellCourseInfo, CellStudent, CellUserCard, ViewLink } from '../assignment/cells.js';
import { StandardTable, useMockLatency, type TopFilter } from '../assignment/StandardTable.js';
import {
  CellAttendanceStatus,
  CellCourseSyllabusCode,
  CellNgayBuoi,
  CellNumberPair,
  CellTeacherRole,
} from './cells.js';

// ─── Shared section head — ResponsiveTypography uppercase + extraInfo 'N buổi' ───────

export function SectionHead({
  title,
  count,
  unit = 'buổi',
}: {
  title: string;
  count?: number;
  unit?: string;
}) {
  return (
    <div className="cso-section-head">
      <span className="cso-section-title">{title}</span>
      <span className="cso-section-count">
        {count ?? 0} {unit}
      </span>
    </div>
  );
}

// ─── Shared filter option sets (doltech useDefaultFilterTeacher / CSInCharges) ───────

const TEACHER_OPTIONS = [
  { label: 'GV Hoàng Nam', value: 'teacher-002' },
  { label: 'GV Minh Tuấn', value: 'teacher-004' },
  { label: 'GV Thanh Hằng', value: 'teacher-005' },
];

const CS_OPTIONS = [
  { label: CS_LAN_PHUONG.name, value: CS_LAN_PHUONG.id },
  { label: CS_THU_HA.name, value: CS_THU_HA.id },
  { label: CS_QUANG_LINH.name, value: CS_QUANG_LINH.id },
];

function teacherIdOf(person?: AssignmentPerson | null): string {
  return person?.id ?? '';
}

function matchTeacher(teacherId: string, person?: AssignmentPerson | null): boolean {
  return !teacherId || teacherIdOf(person) === teacherId;
}

function matchCs(csId: string, person: AssignmentPerson): boolean {
  return !csId || person.id === csId;
}

// ─── Tab Attendance GV — Buổi cần điểm danh ──────────────────────────────────────────

export interface AttendanceGvTabProps {
  onViewDetail?: (record: AttendanceGvSession) => void;
}

export function AttendanceGvTab({ onViewDetail }: AttendanceGvTabProps) {
  const [teacherId, setTeacherId] = useState('');
  const [csId, setCsId] = useState('');
  const [sortOrder, setSortOrder] = useState('desc');
  const loading = useMockLatency([teacherId, csId, sortOrder]);

  const rows = useMemo(
    () =>
      ATTENDANCE_GV_SESSIONS.filter(
        (r) =>
          matchTeacher(teacherId, r.projectedTeacher ?? r.supplyTeacher) && matchCs(csId, r.csInCharge),
      ).sort((a, b) =>
        sortOrder === 'desc'
          ? new Date(b.date).getTime() - new Date(a.date).getTime()
          : new Date(a.date).getTime() - new Date(b.date).getTime(),
      ),
    [teacherId, csId, sortOrder],
  );

  const filters: TopFilter[] = [
    {
      key: 'teacher',
      ariaLabel: 'Lọc Teacher',
      options: [{ label: 'All', value: '' }, ...TEACHER_OPTIONS],
      value: teacherId,
      onChange: setTeacherId,
    },
    {
      key: 'cs',
      ariaLabel: 'Lọc CS phụ trách',
      options: [{ label: 'All', value: '' }, ...CS_OPTIONS],
      value: csId,
      onChange: setCsId,
    },
    {
      key: 'sort',
      ariaLabel: 'Sắp xếp ngày/buổi',
      options: [
        { label: 'Mới nhất', value: 'desc' },
        { label: 'Cũ nhất', value: 'asc' },
      ],
      value: sortOrder,
      onChange: setSortOrder,
    },
  ];

  const columns: Array<TableColumn<AttendanceGvSession>> = [
    {
      key: 'session',
      title: 'NGÀY/BUỔI',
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
      key: 'course',
      title: 'COURSE/SYLLABUS CODE',
      render: (r) => (
        <CellCourseSyllabusCode
          courseName={r.course.correctCourseName}
          syllabusCode={r.syllabusCode}
          syllabusCodeDescription={r.syllabusCodeDescription}
          sessionNumber={r.sessionNumber}
        />
      ),
    },
    {
      key: 'teacher',
      title: 'GV',
      render: (r) => (
        <CellTeacherRole projectedTeacher={r.projectedTeacher} supplyTeacher={r.supplyTeacher} />
      ),
    },
    {
      key: 'status',
      title: 'STATUS',
      render: (r) => (
        <CellAttendanceStatus
          status={r.status}
          attendanceCheckAt={r.attendanceCheckAt}
          expiredTimeDiffInSeconds={r.expiredTimeDiffInSeconds}
        />
      ),
    },
    { key: 'cs', title: 'CS PHỤ TRÁCH', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View buổi ${r.sessionNumber} — ${r.course.correctCourseName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-attendance-gv">
      <SectionHead title="Buổi cần điểm danh" count={rows.length} />
      <StandardTable<AttendanceGvSession>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by buổi ID"
        searchFields={(r) => [r.scheduleDataKey, r.subClassKey, String(r.sessionNumber)]}
        topFilters={filters}
        topRightActions={<span className="cso-updated">Cập nhật lúc 08:00 hằng ngày</span>}
        emptyMessage="Không có buổi cần điểm danh nào khớp bộ lọc"
      />
    </div>
  );
}

// ─── Tab Attendance HV — Danh sách buổi học ──────────────────────────────────────────

/** CellScheduleAttendanceStatus — Status tab HV (label family CellCourseAttendance). */
function CellScheduleAttendance({ row }: { row: AttendanceHvSession }) {
  if (!row.haveCheckAttendance) {
    return (
      <CellAttendanceStatus
        status={row.expiredTimeDiffInSeconds > 0 ? 'NOT_COMPLETED' : 'UPCOMING'}
        expiredTimeDiffInSeconds={row.expiredTimeDiffInSeconds}
      />
    );
  }
  const late = row.expiredTimeDiffInSeconds > 0;
  return (
    <CellAttendanceStatus
      status={late ? 'LATE_BUT_COMPLETED' : 'COMPLETED'}
      attendanceCheckAt={row.attendanceCheckAt}
    />
  );
}

/** AttendanceOpacityWrapper — syllabusCode 'cancel' → cell mờ, not-allowed. */
function Cancelled({ row, children }: { row: AttendanceHvSession; children: React.ReactNode }) {
  if (!row.syllabusCancelled) {
    return <>{children}</>;
  }
  return <span className="cso-cancelled">{children}</span>;
}

/** Attendance HV status filter — doltech filterObj status 'ALL' + have/expired. */
const HV_STATUS_OPTIONS = [
  { label: 'All', value: 'ALL' },
  { label: 'Đã điểm danh', value: 'CHECKED' },
  { label: 'Chưa điểm danh', value: 'NOT_CHECKED' },
] as const;

export interface AttendanceHvTabProps {
  onViewDetail?: (record: AttendanceHvSession) => void;
}

export function AttendanceHvTab({ onViewDetail }: AttendanceHvTabProps) {
  const [status, setStatus] = useState<string>('ALL');
  const [csId, setCsId] = useState('');
  const loading = useMockLatency([status, csId]);

  const rows = useMemo(
    () =>
      ATTENDANCE_HV_SESSIONS.filter((r) => {
        if (!matchCs(csId, r.csInCharge)) {
          return false;
        }
        if (status === 'CHECKED') {
          return r.haveCheckAttendance;
        }
        if (status === 'NOT_CHECKED') {
          return !r.haveCheckAttendance;
        }
        return true;
      }),
    [status, csId],
  );

  const columns: Array<TableColumn<AttendanceHvSession>> = [
    {
      key: 'session',
      title: 'NGÀY/BUỔI',
      render: (r) => (
        <Cancelled row={r}>
          <CellNgayBuoi
            date={r.date}
            startTime={r.startTime}
            endTime={r.endTime}
            sessionNumber={r.sessionNumber}
          />
        </Cancelled>
      ),
    },
    {
      key: 'syllabus',
      title: 'SYLLABUS',
      render: (r) => (
        <Cancelled row={r}>
          <div className="cso-cell">
            <span className="cso-cell-primary cso-ellipsis" title={r.syllabusCodeDescription}>
              {r.syllabusCodeDescription}
            </span>
            <span className="cso-cell-sub">
              <span className="cso-cell-strong">{r.syllabusCode}</span>
              <span aria-hidden className="cso-dot cso-dot-inline" />
              <span>
                {r.sessionType} · {r.room}
              </span>
            </span>
          </div>
        </Cancelled>
      ),
    },
    {
      key: 'course',
      title: 'COURSE',
      render: (r) => <CellCourseInfo course={r.course} />,
    },
    {
      key: 'teacher',
      title: 'GV',
      render: (r) => (
        <Cancelled row={r}>
          <CellTeacherRole projectedTeacher={r.projectedTeacher} supplyTeacher={r.supplyTeacher} />
        </Cancelled>
      ),
    },
    {
      key: 'status',
      title: 'Status',
      render: (r) => (
        <Cancelled row={r}>
          <CellScheduleAttendance row={r} />
        </Cancelled>
      ),
    },
    {
      key: 'hocBu',
      title: 'HỌC BÙ',
      render: (r) => (
        <Cancelled row={r}>
          <span className="cso-cell-primary">{`${r.noStudentMakeUpSession} HV`}</span>
        </Cancelled>
      ),
    },
    {
      key: 'hvVang',
      title: 'HV VẮNG',
      render: (r) => (
        <Cancelled row={r}>
          <CellNumberPair
            icon={<Icon name="user" size={14} />}
            value1={r.noStudentAbsent}
            value2={r.totalStudents}
          />
        </Cancelled>
      ),
    },
    {
      key: 'redFlag',
      title: 'RED FLAG',
      render: (r) => (
        <Cancelled row={r}>
          <CellNumberPair
            icon={<Icon name="exclamation-triangle" size={14} />}
            value1={r.noStudentRedFlag}
            value2={r.totalStudents}
          />
        </Cancelled>
      ),
    },
    { key: 'cs', title: 'CS PHỤ TRÁCH', render: (r) => <CellUserCard person={r.csInCharge} /> },
    {
      key: 'actions',
      title: '',
      render: (r) => (
        <ViewLink
          text="View"
          ariaLabel={`View buổi ${r.sessionNumber} — ${r.course.correctCourseName}`}
          disabled={loading}
          onClick={() => onViewDetail?.(r)}
        />
      ),
    },
  ];

  return (
    <div className="cso-tab" data-testid="cs-ops-tab-attendance-hv">
      <SectionHead title="Danh sách buổi học" count={rows.length} />
      <StandardTable<AttendanceHvSession>
        columns={columns}
        dataSource={rows}
        rowKey="id"
        loading={loading}
        searchPlaceholder="Search by buổi ID"
        searchFields={(r) => [r.scheduleDataKey, r.subClassKey, String(r.sessionNumber)]}
        topFilters={[
          {
            key: 'status',
            ariaLabel: 'Lọc Status',
            options: [...HV_STATUS_OPTIONS],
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
        emptyMessage="Không có buổi học nào khớp bộ lọc"
      />
    </div>
  );
}

export const ATTENDANCE_TABS_CSS = `
.cso-tab { display: grid; gap: 16px; min-width: 0; }
.cso-section-head { display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; gap: 16px; }
.cso-section-title { font-size: 14px; line-height: 20px; font-weight: 600; text-transform: uppercase; color: ${colorsV2.gray120}; }
.cso-section-count { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cso-updated { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cso-cancelled { opacity: 0.3; display: inline-block; min-width: 0; }
`;

// re-export cho console/gói test tiện assert enum status gọi vắng
export type { GoiVangCallStatus };
