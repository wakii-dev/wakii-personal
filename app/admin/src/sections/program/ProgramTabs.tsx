// ProgramTabs — 3 tab lõi program-director port 1:1 doltech teacher-management:
//   RewardTab   (teacher-reward/listing/TeacherRewardListing + useTeacherRewardListingTableColumns:
//                N. · teacher · khóa normal đã dạy · khóa rolling đã dạy · khóa normal đã
//                đánh giá · khóa rolling đã đánh giá · tổng bonus · action)
//   PenaltyTab  (teacher-penalty/listing/useTeacherPenaltyListingTableColumns: N. · Teacher ·
//                assn chưa/đã duyệt trễ hơn 5 ngày · final chưa/đã chấm trễ hơn 3 ngày ·
//                note chưa/đã điền trễ · tổng tiền phạt · discount · tiền phạt sau discount)
//   CourseReviewTab (course-review/listing/useCourseReviewAllListingTableColumns: N. · Course ·
//                teacher · Status (Chưa/Đang/Đã đánh giá) · Hạng mức (RANK_DISPLAY_TEXT) ·
//                AD/AM duyệt (AM_REVIEW_TEXT) · Extra bonus · Ghi chú · Bonus)
// View detail → Drawer (doltech new-tab [teacherUserId]/[courseReviewId] — stand-in gap).
import { useState } from 'react';
import { Descriptions, Drawer, Table, type TableColumn } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  AM_REVIEW_TEXT,
  PD_COURSE_REVIEWS,
  PD_TEACHER_PENALTIES,
  PD_TEACHER_REWARDS,
  RANK_DISPLAY_TEXT,
  REVIEW_STATUS_COLOR,
  REVIEW_STATUS_LABEL,
  formatVnd,
  type CourseReviewRow,
  type TeacherPenaltyRow,
  type TeacherRewardRow,
} from '../../data/program-teacher-mgmt.js';
import { CD_SHARED_CSS, DotStatus, UserCell } from '../center/shared.js';

export const PROGRAM_TABS_CSS = `
.pd-tabs { display: grid; gap: 16px; min-width: 0; }
.pd-table-head th { text-transform: uppercase; font-size: 12px; line-height: 16px; letter-spacing: 0.2px; color: ${colorsV2.gray120}; background-color: ${colorsV2.neutral5}; }
.pd-total { font-size: 12px; line-height: 20px; color: ${colorsV2.gray120}; text-align: right; }
`;

// ─── Tiền thưởng giáo viên (TeacherRewardListing) ─────────────────────────────

export function RewardTab() {
  const [detail, setDetail] = useState<TeacherRewardRow | null>(null);

  const columns: Array<TableColumn<TeacherRewardRow>> = [
    { key: 'order', title: 'N.', width: '48px', render: (_r, index) => <span className="cd-cell-regular">{index + 1}</span> },
    {
      key: 'name',
      title: 'teacher',
      render: (r) => <UserCell name={r.name} email={r.email} />,
    },
    { key: 'totalNormalCourse', title: 'khóa normal đã dạy', align: 'center', render: (r) => <span className="cd-count">{r.totalNormalCourse}</span> },
    { key: 'totalRollingCourse', title: 'khóa rolling đã dạy', align: 'center', render: (r) => <span className="cd-count">{r.totalRollingCourse}</span> },
    { key: 'totalNormalCourseHaveBonus', title: 'khóa normal đã đánh giá', align: 'center', render: (r) => <span className="cd-count">{r.totalNormalCourseHaveBonus}</span> },
    { key: 'totalRollingCourseHaveBonus', title: 'khóa rolling đã đánh giá', align: 'center', render: (r) => <span className="cd-count">{r.totalRollingCourseHaveBonus}</span> },
    { key: 'totalAmount', title: 'tổng bonus', align: 'right', render: (r) => <span className="cd-amount">{formatVnd(r.totalAmount)}</span> },
    {
      key: 'action',
      title: '',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          className="cd-link-btn"
          onClick={() => setDetail(r)}
          aria-label={`View thưởng ${r.name}`}
        >
          View
        </button>
      ),
    },
  ];

  return (
    <div className="pd-tabs" data-testid="pd-reward">
      <p className="pd-total">{PD_TEACHER_REWARDS.length} teachers</p>
      <Table<TeacherRewardRow>
        columns={columns}
        dataSource={PD_TEACHER_REWARDS}
        rowKey="teacherUserId"
        striped
        paginator
        pageSize={10}
        emptyMessage={<p className="cd-empty">Không có teacher nào được thưởng</p>}
        classNames={{ header: 'pd-table-head' }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Tiền thưởng — ${detail.name}` : ''}
        width={440}
      >
        {detail && (
          <Descriptions
            items={[
              { label: 'Teacher', children: `${detail.name} (${detail.email})` },
              { label: 'Khóa normal đã dạy', children: String(detail.totalNormalCourse) },
              { label: 'Khóa rolling đã dạy', children: String(detail.totalRollingCourse) },
              { label: 'Khóa normal đã đánh giá', children: String(detail.totalNormalCourseHaveBonus) },
              { label: 'Khóa rolling đã đánh giá', children: String(detail.totalRollingCourseHaveBonus) },
              { label: 'Tổng bonus', children: formatVnd(detail.totalAmount) },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}

// ─── Tiền phạt giáo viên (TeacherPenaltyListing) ──────────────────────────────

function PenaltyStatCell({ stat, suffix }: { stat: { total: number; totalAmount: number }; suffix: string }) {
  return (
    <div className="cd-cell">
      <span className="cd-cell-medium">{stat.total}</span>
      <span className="cd-cell-meta">
        {suffix} · {formatVnd(stat.totalAmount)}
      </span>
    </div>
  );
}

export function PenaltyTab() {
  const [detail, setDetail] = useState<TeacherPenaltyRow | null>(null);

  const columns: Array<TableColumn<TeacherPenaltyRow>> = [
    { key: 'order', title: 'N.', width: '48px', render: (_r, index) => <span className="cd-cell-regular">{index + 1}</span> },
    { key: 'name', title: 'Teacher', render: (r) => <UserCell name={r.name} email={r.email} /> },
    { key: 'assignmentUnapprovedLate', title: 'assn chưa duyệt trễ hơn 5 ngày', render: (r) => <PenaltyStatCell stat={r.assignmentUnapprovedLate} suffix="bài" /> },
    { key: 'assignmentApprovedLate', title: 'assn đã duyệt trễ hơn 5 ngày', render: (r) => <PenaltyStatCell stat={r.assignmentApprovedLate} suffix="bài" /> },
    { key: 'finalTestUnmarkedLate', title: 'final chưa chấm trễ hơn 3 ngày', render: (r) => <PenaltyStatCell stat={r.finalTestUnmarkedLate} suffix="skill" /> },
    { key: 'finalTestMarkedLate', title: 'final đã chấm trễ hơn 3 ngày', render: (r) => <PenaltyStatCell stat={r.finalTestMarkedLate} suffix="skill" /> },
    { key: 'studentNoteNotFilledLate', title: 'note chưa điền trễ', render: (r) => <PenaltyStatCell stat={r.studentNoteNotFilledLate} suffix="note" /> },
    { key: 'studentNoteFilledLate', title: 'note đã điền trễ', render: (r) => <PenaltyStatCell stat={r.studentNoteFilledLate} suffix="note" /> },
    { key: 'totalAmount', title: 'tổng tiền phạt', align: 'right', render: (r) => <span className="cd-amount">{formatVnd(r.totalAmount)}</span> },
    {
      key: 'deductedAmount',
      title: 'discount',
      align: 'right',
      render: (r) =>
        r.haveDiscountApplied ? (
          <span style={{ color: colorsV2.green100 }} className="cd-cell-medium">
            -{formatVnd(r.deductedAmount)}
          </span>
        ) : (
          <span className="cd-cell-regular">-</span>
        ),
    },
    { key: 'grandAmount', title: 'tiền phạt sau discount', align: 'right', render: (r) => <span className="cd-amount">{formatVnd(r.grandAmount)}</span> },
    {
      key: 'action',
      title: '',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          className="cd-link-btn"
          onClick={() => setDetail(r)}
          aria-label={`View phạt ${r.name}`}
        >
          View
        </button>
      ),
    },
  ];

  return (
    <div className="pd-tabs" data-testid="pd-penalty">
      <p className="pd-total">{PD_TEACHER_PENALTIES.length} teachers</p>
      <Table<TeacherPenaltyRow>
        columns={columns}
        dataSource={PD_TEACHER_PENALTIES}
        rowKey="teacherUserId"
        striped
        paginator
        pageSize={10}
        scroll={{ y: 420 }}
        emptyMessage={<p className="cd-empty">Không có teacher nào bị phạt</p>}
        classNames={{ header: 'pd-table-head' }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Tiền phạt — ${detail.name}` : ''}
        width={460}
      >
        {detail && (
          <Descriptions
            items={[
              { label: 'Teacher', children: `${detail.name} (${detail.email})` },
              { label: 'Assn chưa duyệt trễ >5 ngày', children: `${detail.assignmentUnapprovedLate.total} bài · ${formatVnd(detail.assignmentUnapprovedLate.totalAmount)}` },
              { label: 'Assn đã duyệt trễ >5 ngày', children: `${detail.assignmentApprovedLate.total} bài · ${formatVnd(detail.assignmentApprovedLate.totalAmount)}` },
              { label: 'Final chưa chấm trễ >3 ngày', children: `${detail.finalTestUnmarkedLate.total} skill · ${formatVnd(detail.finalTestUnmarkedLate.totalAmount)}` },
              { label: 'Final đã chấm trễ >3 ngày', children: `${detail.finalTestMarkedLate.total} skill · ${formatVnd(detail.finalTestMarkedLate.totalAmount)}` },
              { label: 'Tổng tiền phạt', children: formatVnd(detail.totalAmount) },
              { label: 'Discount', children: detail.haveDiscountApplied ? `-${formatVnd(detail.deductedAmount)}` : '-' },
              { label: 'Tiền phạt sau discount', children: formatVnd(detail.grandAmount) },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}

// ─── Đánh giá khóa học (CourseReviewListing — All section) ────────────────────

export function CourseReviewTab() {
  const [detail, setDetail] = useState<CourseReviewRow | null>(null);

  const columns: Array<TableColumn<CourseReviewRow>> = [
    { key: 'order', title: 'N.', width: '48px', render: (_r, index) => <span className="cd-cell-regular">{index + 1}</span> },
    {
      key: 'courseName',
      title: 'Course',
      render: (r) => (
        <div className="cd-cell">
          <span className="cd-cell-medium">{r.courseName}</span>
          <span className="cd-meta-row cd-cell-meta">
            {r.opCourseKey}
            <span aria-hidden className="cd-dot-sep" />
            .{r.subClassNumber}
            {r.classType === 'ROLLING' && <span className="cd-tag-rolling">cuốn chiếu</span>}
          </span>
        </div>
      ),
    },
    { key: 'teacherName', title: 'teacher', render: (r) => <UserCell name={r.teacherName} email={r.teacherEmail} /> },
    {
      key: 'status',
      title: 'Status',
      render: (r) => (
        <DotStatus label={REVIEW_STATUS_LABEL[r.status]} color={REVIEW_STATUS_COLOR[r.status]} />
      ),
    },
    { key: 'rank', title: 'Hạng mức', render: (r) => <span className="cd-cell-regular">{RANK_DISPLAY_TEXT[r.rank]}</span> },
    { key: 'amReview', title: 'AD/AM duyệt', align: 'center', render: (r) => <span className="cd-cell-regular">{AM_REVIEW_TEXT[r.amReview]}</span> },
    { key: 'additionAmount', title: 'Extra bonus', align: 'right', render: (r) => <span className="cd-cell-medium">{formatVnd(r.additionAmount)}</span> },
    {
      key: 'note',
      title: 'Ghi chú',
      render: (r) =>
        r.note ? (
          <span className="cd-cell-regular">{r.note}</span>
        ) : (
          <span className="cd-cell-regular">-</span>
        ),
    },
    { key: 'bonusAmount', title: 'Bonus', align: 'right', render: (r) => <span className="cd-amount">{formatVnd(r.bonusAmount)}</span> },
    {
      key: 'action',
      title: '',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          className="cd-link-btn"
          onClick={() => setDetail(r)}
          aria-label={`View đánh giá ${r.courseName}`}
        >
          View
        </button>
      ),
    },
  ];

  return (
    <div className="pd-tabs" data-testid="pd-review">
      <p className="pd-total">{PD_COURSE_REVIEWS.length} courses</p>
      <Table<CourseReviewRow>
        columns={columns}
        dataSource={PD_COURSE_REVIEWS}
        rowKey="courseReviewId"
        striped
        paginator
        pageSize={10}
        scroll={{ y: 420 }}
        emptyMessage={<p className="cd-empty">Không có khóa học nào được đánh giá</p>}
        classNames={{ header: 'pd-table-head' }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Đánh giá khóa học — ${detail.courseName}` : ''}
        width={460}
      >
        {detail && (
          <Descriptions
            items={[
              { label: 'Course', children: `${detail.courseName} (${detail.opCourseKey}.${detail.subClassNumber})` },
              { label: 'Teacher', children: `${detail.teacherName} (${detail.teacherEmail})` },
              { label: 'Status', children: REVIEW_STATUS_LABEL[detail.status] },
              { label: 'Hạng mức', children: RANK_DISPLAY_TEXT[detail.rank] },
              { label: 'AD/AM duyệt', children: AM_REVIEW_TEXT[detail.amReview] },
              { label: 'Extra bonus', children: formatVnd(detail.additionAmount) },
              { label: 'Ghi chú', children: detail.note || '-' },
              { label: 'Bonus', children: formatVnd(detail.bonusAmount) },
            ]}
          />
        )}
      </Drawer>
    </div>
  );
}
