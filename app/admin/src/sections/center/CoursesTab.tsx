// CoursesTab — port 1:1 doltech course-mgmt listing (4 trang all/in-progress/
// upcoming/completed dùng chung cột — courseManagementListingColumnShared):
//   Course name (courseKey + subClass + tag cuốn chiếu + status progress)
//   Status & progress (dot + x/y buổi) · Study type · Course date (Start/End) ·
//   Nơi học · Publish status · Syllabus Check · Teacher check · Last modified ·
//   Action (View Course — doltech openLinkOnNewTab sang course detail; wakii drill-down
//   inline trong workspace vì chưa có route đích — stand-in, xem gap).
// PD console tái dùng đúng component này (doltech PageAdminListCourseInProgress(viewMode
// 'PD') cũng gọi useTableColumn của center-director — shared thật).
import { useMemo, useState } from 'react';
import { Select, Table, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  CENTER_COURSES,
  type CenterCourseRow,
  type CourseStatus,
} from '../../data/center-courses.js';
import { COURSE_STATUS_META, DotStatus, UserCell, CD_SHARED_CSS } from './shared.js';

export interface CourseListingProps {
  /** Doltech mỗi trang 1 courseStatus — 'all' = không lọc (listing All course). */
  status: CourseStatus | 'all';
  onViewDetail?: (record: CenterCourseRow) => void;
}

const STATUS_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'In-progress', value: 'IN_PROGRESS' },
  { label: 'Up-coming', value: 'UPCOMING' },
  { label: 'Completed', value: 'COMPLETED' },
];

const STUDY_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'Online', value: 'Online' },
  { label: 'Offline', value: 'Offline' },
];

const PUBLISH_FILTER_OPTIONS = [
  { label: 'All', value: '' },
  { label: 'PUBLISHED', value: 'PUBLISHED' },
  { label: 'UNPUBLISHED', value: 'UNPUBLISHED' },
];

export function CourseListing({ status, onViewDetail }: CourseListingProps) {
  const [statusFilter, setStatusFilter] = useState('');
  const [studyFilter, setStudyFilter] = useState('');
  const [publishFilter, setPublishFilter] = useState('');

  const rows = useMemo(() => {
    return CENTER_COURSES.filter(
      (course) =>
        (status === 'all' || course.status === status) &&
        (!statusFilter || course.status === statusFilter) &&
        (!studyFilter || course.studyType === studyFilter) &&
        (!publishFilter || course.publishStatus === publishFilter),
    );
  }, [status, statusFilter, studyFilter, publishFilter]);

  const columns: Array<TableColumn<CenterCourseRow>> = [
    {
      key: 'courseName',
      title: 'Course name',
      frozen: 'left',
      render: (record) => {
        const meta = COURSE_STATUS_META[record.status];
        return (
          <div className="cd-cell">
            <span className="cd-cell-medium">{record.courseName}</span>
            <span className="cd-meta-row cd-cell-meta">
              {record.opCourseKey}
              <span aria-hidden className="cd-dot-sep" />
              .{record.subClassNumber}
              {record.classType === 'ROLLING' && <span className="cd-tag-rolling">cuốn chiếu</span>}
            </span>
            <span className="cd-tag-status">
              <span aria-hidden className="cd-status-dot" style={{ background: meta.color }} />
              {meta.label}
            </span>
          </div>
        );
      },
    },
    {
      key: 'progress',
      title: 'Status & progress',
      render: (record) => {
        const meta = COURSE_STATUS_META[record.status];
        return (
          <div className="cd-cell">
            <DotStatus label={meta.label} color={meta.color} />
            <span className="cd-cell-meta">
              {record.passedSessionCount}/{record.noOfSessions} buổi · {record.studentCount} HV
            </span>
          </div>
        );
      },
    },
    { key: 'studyType', title: 'Study type', render: (r) => <span className="cd-cell-regular">{r.studyType}</span> },
    {
      key: 'courseDate',
      title: 'Course date',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-meta-row cd-cell-regular">
            <span className="cd-cell-meta">Start:</span>
            <span className="cd-cell-medium">{r.startDate}</span>
          </span>
          <span className="cd-meta-row cd-cell-regular">
            <span className="cd-cell-meta">End:</span>
            <span className="cd-cell-medium">{r.endDate}</span>
          </span>
        </div>
      ),
    },
    {
      key: 'place',
      title: 'Nơi học',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-regular">{r.center}</span>
          <span className="cd-cell-meta">{r.room}</span>
        </div>
      ),
    },
    {
      key: 'publishStatus',
      title: 'Publish status',
      render: (r) => (
        <DotStatus
          label={r.publishStatus}
          color={r.publishStatus === 'PUBLISHED' ? colorsV2.green100 : colorsV2.gray100}
        />
      ),
    },
    {
      key: 'syllabusCheck',
      title: 'Syllabus Check',
      render: (r) => (
        <DotStatus
          label={r.syllabusCheck ? 'Đã check' : 'Chưa check'}
          color={r.syllabusCheck ? colorsV2.green100 : colorsV2.yellow100}
        />
      ),
    },
    {
      key: 'teacherCheck',
      title: 'Teacher check',
      render: (r) => (
        <DotStatus
          label={r.teacherCheck === 'DONE' ? 'Done' : 'Not yet'}
          color={r.teacherCheck === 'DONE' ? colorsV2.green100 : colorsV2.yellow100}
        />
      ),
    },
    { key: 'csInCharge', title: 'CS PHỤ TRÁCH', render: (r) => <UserCell name={r.csInCharge} /> },
    {
      key: 'lastModified',
      title: 'Last modified',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-regular">{r.lastModifiedAt}</span>
          <span className="cd-cell-meta">{r.lastModifiedBy}</span>
        </div>
      ),
    },
    {
      key: 'action',
      title: '',
      align: 'right',
      render: (record) => (
        <button
          type="button"
          className="cd-link-btn"
          onClick={() => onViewDetail?.(record)}
          aria-label={`View Course ${record.courseName}`}
        >
          View Course
        </button>
      ),
    },
  ];

  return (
    <div className="cd-course-listing">
      <div className="cd-table-top">
        <div className="cd-table-filters">
          <Select
            ariaLabel="Lọc trạng thái course"
            className="cd-filter-select"
            options={STATUS_FILTER_OPTIONS.map((o) => ({ ...o }))}
            value={statusFilter}
            onChange={(v) => setStatusFilter(String(v))}
          />
          <Select
            ariaLabel="Lọc Study type"
            className="cd-filter-select"
            options={STUDY_FILTER_OPTIONS.map((o) => ({ ...o }))}
            value={studyFilter}
            onChange={(v) => setStudyFilter(String(v))}
          />
          <Select
            ariaLabel="Lọc Publish status"
            className="cd-filter-select"
            options={PUBLISH_FILTER_OPTIONS.map((o) => ({ ...o }))}
            value={publishFilter}
            onChange={(v) => setPublishFilter(String(v))}
          />
        </div>
        <span className="cd-table-top-right">{rows.length} courses</span>
      </div>
      <Table<CenterCourseRow>
        columns={columns}
        dataSource={rows}
        rowKey="subClassKey"
        striped
        paginator
        pageSize={10}
        scroll={{ y: 480 }}
        emptyMessage={<p className="cd-empty">Không có khóa học nào khớp bộ lọc</p>}
        classNames={{ header: 'cd-table-head' }}
      />
    </div>
  );
}

export const COURSE_LISTING_CSS = `
.cd-course-listing { display: grid; gap: 16px; min-width: 0; }
.cd-table-top { display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.cd-table-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.cd-filter-select { width: 176px; }
.cd-table-top-right { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; }
.cd-table-head th { text-transform: uppercase; font-size: 12px; line-height: 16px; letter-spacing: 0.2px; color: ${colorsV2.gray120}; background-color: ${colorsV2.neutral5}; }
`;

/** Card trắng bo góc 12 doltech TableWrapper — listing nằm trên card. */
export const CONSOLE_CARD_CSS = `
.cd-console-card { background: ${colorsV2.white100}; border-radius: 12px; padding: 16px 20px 20px; }
`;
