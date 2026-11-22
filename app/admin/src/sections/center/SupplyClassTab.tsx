// SupplyClassTab — port 1:1 doltech Quản lý dạy thay
//   (pages/center-director/course-management/courses/supply-class →
//   ListingCMCDManagementSupplyClass + useListingSupplyClassColumn):
//   10 cột — Actual Syllabus code · Course name (tag cuốn chiếu + progress) · Buổi học ·
//   Type · Điểm danh · Teacher gốc · Teacher Supply · Checking (BẤT THƯỜNG đỏ) ·
//   Đúng so với projected · Last updated.
// View buổi → Drawer chi tiết (doltech new-tab view-attendance — stand-in gap).
import { useState } from 'react';
import { Descriptions, Drawer, Table, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { CENTER_SUPPLY_CLASS_ROWS, type SupplyClassRow } from '../../data/center-courses.js';
import { CD_SHARED_CSS, DotStatus, UserCell } from './shared.js';
import { CONSOLE_CARD_CSS } from './CoursesTab.js';

const SESSION_TYPE_LABEL: Record<SupplyClassRow['sessionType'], string> = {
  MAIN: 'Buổi chính',
  SUPPLY: 'Dạy thay',
  EXTRA: 'Buổi extra',
};

export const SUPPLY_CSS = `
.cd-supply-flag { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; line-height: 20px; font-weight: 600; padding: 0 8px; border-radius: 20px; background: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

export function SupplyClassTab() {
  const [detail, setDetail] = useState<SupplyClassRow | null>(null);

  const columns: Array<TableColumn<SupplyClassRow>> = [
    {
      key: 'actualSyllabusCode',
      title: 'Actual Syllabus code',
      frozen: 'left',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-medium">{r.actualSyllabusCode}</span>
          <span className="cd-cell-meta">{r.date}</span>
        </div>
      ),
    },
    {
      key: 'courseName',
      title: 'Course name',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-medium">{r.classCodeName}</span>
          <span className="cd-meta-row cd-cell-meta">
            {r.subClassId}
            {r.classType === 'cuốn chiếu' && <span className="cd-tag-rolling">cuốn chiếu</span>}
          </span>
          <span className="cd-cell-meta">
            {r.passedSessionCount}/{r.noOfSessions} buổi
          </span>
        </div>
      ),
    },
    {
      key: 'session',
      title: 'Buổi học',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-medium">Buổi {r.sessionNumber}</span>
          <span className="cd-cell-meta">{r.date}</span>
        </div>
      ),
    },
    {
      key: 'sessionType',
      title: 'Type',
      render: (r) =>
        r.sessionType === 'SUPPLY' ? (
          <span className="cd-supply-flag">Dạy thay</span>
        ) : (
          <span className="cd-cell-regular">{SESSION_TYPE_LABEL[r.sessionType]}</span>
        ),
    },
    { key: 'attendance', title: 'Điểm danh', render: (r) => <span className="cd-cell-regular">{r.attendance}</span> },
    {
      key: 'teacherProjected',
      title: 'Teacher gốc',
      render: (r) => <UserCell name={r.teacherProjected.name} email={r.teacherProjected.email} />,
    },
    {
      key: 'supplyTeacher',
      title: 'Teacher Supply',
      render: (r) =>
        r.supplyTeacher ? (
          <UserCell name={r.supplyTeacher.name} email={r.supplyTeacher.email} />
        ) : (
          <span className="cd-cell-regular">-</span>
        ),
    },
    {
      key: 'checking',
      title: 'Checking',
      render: (r) =>
        r.checking ? (
          r.checking === 'BẤT THƯỜNG' ? (
            <span className="cd-supply-flag">{r.checking}</span>
          ) : (
            <DotStatus label={r.checking} color={colorsV2.green100} />
          )
        ) : (
          <span className="cd-cell-regular">-</span>
        ),
    },
    {
      key: 'projectedActualCheck',
      title: 'Đúng so với projected',
      render: (r) => <span className="cd-cell-regular">{r.projectedActualCheck}</span>,
    },
    {
      key: 'lastModified',
      title: 'Last updated',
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
      render: (r) => (
        <button
          type="button"
          className="cd-link-btn"
          onClick={() => setDetail(r)}
          aria-label={`View buổi ${r.sessionNumber} ${r.classCodeName}`}
        >
          View
        </button>
      ),
    },
  ];

  return (
    <div className="cd-supply" data-testid="cd-supply">
      <Table<SupplyClassRow>
        columns={columns}
        dataSource={CENTER_SUPPLY_CLASS_ROWS}
        rowKey="key"
        striped
        paginator
        pageSize={10}
        scroll={{ y: 420 }}
        emptyMessage={<p className="cd-empty">Không có buổi dạy thay nào</p>}
        classNames={{ header: 'cd-table-head' }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Buổi ${detail.sessionNumber} — ${detail.classCodeName}` : ''}
        width={440}
      >
        {detail && (
          <Descriptions
            items={[
              { label: 'Syllabus code', children: detail.actualSyllabusCode },
              { label: 'Buổi học', children: `Buổi ${detail.sessionNumber} · ${detail.date}` },
              { label: 'Type', children: SESSION_TYPE_LABEL[detail.sessionType] },
              { label: 'Điểm danh', children: detail.attendance },
              { label: 'Teacher gốc', children: `${detail.teacherProjected.name} (${detail.teacherProjected.email})` },
              {
                label: 'Teacher Supply',
                children: detail.supplyTeacher
                  ? `${detail.supplyTeacher.name} (${detail.supplyTeacher.email})`
                  : '-',
              },
              { label: 'Checking', children: detail.checking ?? '-' },
              { label: 'Đúng so với projected', children: detail.projectedActualCheck },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}

export { CONSOLE_CARD_CSS };
