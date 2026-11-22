// TeacherHome — port 1:1 doltech course-app-sheet/teacher/detail/pages/home:
//   layout/TeacherHomeTemplate.tsx + TeacherHomeMainContent.tsx
//   ui/BoxHeader, ui/BoxLayout, ui/LayoutExpandCollapse, ui/BoxNextLesson,
//   ui/QuickBoxAssignmentTracking, ui/QuickBoxAttendanceTracking,
//   ui/QuickBoxTeacherTicketTracking, ui/QuickBoxFinalTestTracking
// 5 widget sections (hợp đồng test HOI-10): ① 7-day schedule strip ② tasks due
// (assignment) ③ attendance due ④ tickets ⑤ final-test marking stats.
//
// Scope note: BoxInProgressCourse/BoxOtherCourse/QuickBoxNoteHvTracking +
// right-rail (TeacherHomeSidebar 290px ≥1366) nằm ngoài 5 widget lần này — TODO
// sub-task sau (cần thêm fields courseTaskSummary/teacherNotePhase).
import { useState, type ReactNode } from 'react';
import { Icon } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  TICKET_TYPE_CONTENT,
  TEACHER_ASSIGNMENT_STATUS_LABEL,
  type TeacherAttendanceDue,
  type TeacherFinalTestStatistic,
  type TeacherHomeData,
  type TeacherSchedulesPage,
  type TeacherTicketTask,
  type TeacherUserAssignment,
  type TeacherUserFinalTest,
  type TeacherAssignmentTask,
} from './fixture.js';
import { useTeacherHome } from './api.js';

// TODO auth: doltech lọc skill theo authInfo.userInfo.id — wire session wakii
// khi có; tạm dùng id teacher của fixture.
const CURRENT_TEACHER_ID = 'teacher-001';

// ─── utils (port doltech date helpers — display-only) ────────────────────────

/** getTimeDifferenceForTeacherStats — compact '3 ngày' / '5 giờ' / '30 phút'. */
function timeAgoShort(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) {
    return `${Math.max(minutes, 1)} phút`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} giờ`;
  }
  return `${Math.floor(hours / 24)} ngày`;
}

/** secondsToShortTimeString — cột 'Đã qua' (attendance). */
function secondsToShortTimeString(seconds: number): string {
  if (seconds >= 86_400) {
    return `${Math.floor(seconds / 86_400)} ngày`;
  }
  if (seconds >= 3_600) {
    return `${Math.floor(seconds / 3_600)} tiếng`;
  }
  return `${Math.max(Math.floor(seconds / 60), 1)} phút`;
}

// ─── Building blocks (BoxLayout / BoxHeader / StatisticBox / ExpandCollapse) ──

function BoxLayout({ header, body }: { header: ReactNode; body: ReactNode }) {
  return (
    <div className="tw-th-box-layout">
      <div>{header}</div>
      <div>{body}</div>
    </div>
  );
}

function BoxHeader({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="tw-th-box-header">
      <div className="tw-th-box-header-left">
        <div className="tw-th-icon-wrapper tw-th-icon-blue">{icon}</div>
        <div>
          <div className="tw-th-box-title">{title}</div>
          <div className="tw-th-box-desc">{description}</div>
        </div>
      </div>
    </div>
  );
}

function StatisticBox({ count, label }: { count: number; label: string }) {
  return (
    <div className="tw-th-statistic-box">
      <div className={`tw-th-statistic-count${count === 0 ? ' zero' : ''}`}>{count}</div>
      <div className="tw-th-statistic-label">{label}</div>
    </div>
  );
}

/** LayoutExpandCollapse — title semibold/14-20 gray120 UPPERCASE + chevron xoay 180°. */
function LayoutExpandCollapse({ title, content }: { title: string; content: ReactNode }) {
  const [expand, setExpand] = useState(true);
  return (
    <section className={`tw-th-expand-collapse${expand ? ' expand' : ''}`} aria-label={title}>
      <button
        type="button"
        className="tw-th-expand-header"
        aria-expanded={expand}
        aria-label={`Ẩn/hiện ${title}`}
        onClick={() => setExpand((o) => !o)}
      >
        <span className="tw-th-expand-title">{title}</span>
        <span aria-hidden className="tw-th-expand-chevron">
          <Icon name="chevron-up" size={16} />
        </span>
      </button>
      {expand && (
        <div className="tw-th-expand-body">
          <div className="tw-th-box-wrapper">{content}</div>
        </div>
      )}
    </section>
  );
}

// ─── ① BoxNextLesson — 7-day schedule strip ──────────────────────────────────

function NextLessonSmall({
  schedule,
}: {
  schedule: TeacherSchedulesPage['content'][number];
}) {
  const { startTime, endTime, date, supplyLesson, today } = schedule;
  return (
    <div
      className={`tw-th-lesson-chip${today ? ' today' : ''}${supplyLesson ? ' supply' : ''}`}
      role="button"
      tabIndex={0}
      title={supplyLesson ? 'Buổi dạy thay' : 'Xem lịch buổi dạy'}
    >
      <div className="tw-th-lesson-date">
        {today ? (
          <>
            <span className="tw-th-lesson-time-today">
              {startTime} - {endTime}
            </span>
            <span className="tw-th-tag-today">Today</span>
          </>
        ) : (
          <>
            <span className="tw-th-lesson-date-text">{date}</span>
            <span className="tw-th-lesson-time">
              {startTime} - {endTime}
            </span>
          </>
        )}
      </div>
      <span aria-hidden className="tw-th-lesson-marker">
        {supplyLesson ? <Icon name="refresh" size={14} /> : <Icon name="info-circle" size={14} />}
      </span>
    </div>
  );
}

function BoxNextLesson({ schedules }: { schedules: TeacherSchedulesPage }) {
  const content = schedules?.content ?? [];
  const startDate = content[0]?.date;
  const endDate = content[content.length - 1]?.date;
  return (
    <BoxLayout
      header={
        <BoxHeader
          title="Buổi dạy tiếp theo trong 7 ngày"
          description={`${startDate} -> ${endDate}`}
          icon={<Icon name="calendar" size={20} />}
        />
      }
      body={
        <div className="tw-th-next-lesson">
          <div className="tw-th-lesson-list">
            {content.map((schedule, index) => (
              <NextLessonSmall key={index} schedule={schedule} />
            ))}
          </div>
          <div className="tw-th-lesson-footer">
            <span className="tw-th-lesson-total">{schedules?.totalElements} buổi</span>
            <div className="tw-th-lesson-nav">
              <button type="button" className="tw-th-icon-btn" aria-label="Tuần trước" disabled>
                <Icon name="chevron-left" size={16} />
              </button>
              <button type="button" className="tw-th-icon-btn" aria-label="Tuần sau" disabled>
                <Icon name="chevron-right" size={16} />
              </button>
            </div>
          </div>
        </div>
      }
    />
  );
}

// ─── Bảng dùng chung (StatisticTable port thu gọn) ───────────────────────────

interface Column<T> {
  title: string;
  key: string;
  align?: 'center';
  width?: number;
  render: (record: T) => ReactNode;
}

function StatisticTable<T>({
  dataSource,
  columns,
  onRowClick,
}: {
  dataSource: T[];
  columns: Column<T>[];
  onRowClick?: (record: T) => void;
}) {
  return (
    <div className="tw-th-table">
      <table>
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} style={col.width ? { width: col.width } : undefined}>
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {dataSource.map((record, i) => (
            <tr
              key={i}
              onClick={onRowClick ? () => onRowClick(record) : undefined}
              className={onRowClick ? 'clickable' : undefined}
            >
              {columns.map((col) => (
                <td key={col.key} style={col.align === 'center' ? { textAlign: 'center' } : undefined}>
                  {col.render(record)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function WidgetFooter({ text }: { text: string }) {
  return (
    <div className="tw-th-widget-footer">
      <button type="button" className="tw-th-text-link">
        {text}
        <Icon name="chevron-right" size={14} />
      </button>
    </div>
  );
}

function EmptyStateDone() {
  return <div className="tw-th-empty">Đã hết task cần làm</div>;
}

// ─── ② QuickBoxAssignmentTracking — tasks due ────────────────────────────────

function QuickBoxAssignmentTracking({ assignmentTask }: { assignmentTask: TeacherAssignmentTask }) {
  const { userAssignments, inApproving, waitingForApprove } = {
    userAssignments: assignmentTask?.userAssignments ?? [],
    inApproving: assignmentTask?.inApprovingCount ?? 0,
    waitingForApprove: assignmentTask?.waitingForApproveCount ?? 0,
  };
  const doneTask = inApproving === 0 && waitingForApprove === 0;
  return (
    <div className="tw-th-widget">
      <div className="tw-th-widget-header-pad">
        <BoxHeader
          title="Assignment"
          description="Assignment cần duyệt"
          icon={<Icon name="copy" size={20} />}
        />
      </div>
      <div className="tw-th-group-info">
        <StatisticBox count={waitingForApprove} label="Chờ duyệt" />
        <StatisticBox count={inApproving} label="Đang duyệt" />
      </div>
      {doneTask ? (
        <EmptyStateDone />
      ) : (
        <StatisticTable<TeacherUserAssignment>
          dataSource={userAssignments}
          columns={[
            { title: 'HV', key: 'hv', width: 120, render: (r) => <span className="tw-th-cell-medium">{r.studentName}</span> },
            {
              title: 'Test name',
              key: 'name',
              width: 220,
              render: (r) => <span className="tw-th-cell-gray">{r.assignmentName}</span>,
            },
            {
              title: 'Chấm xong',
              key: 'submitted',
              width: 90,
              render: (r) => <span className="tw-th-cell-gray">{timeAgoShort(r.submittedAt)}</span>,
            },
            {
              title: 'Status',
              key: 'status',
              width: 140,
              align: 'center',
              render: (r) => (
                <span className="tw-th-cell-blue">{TEACHER_ASSIGNMENT_STATUS_LABEL[r.status]}</span>
              ),
            },
          ]}
        />
      )}
      <WidgetFooter text="Assignment cần duyệt" />
    </div>
  );
}

// ─── ③ QuickBoxAttendanceTracking — attendance due ───────────────────────────

function QuickBoxAttendanceTracking({
  sessionNeedAttendance,
}: {
  sessionNeedAttendance: TeacherHomeData['sessionNeedAttendance'];
}) {
  const attendances = sessionNeedAttendance?.attendances ?? [];
  const unchecked = sessionNeedAttendance?.unCheckedAttendanceCount ?? 0;
  const late = sessionNeedAttendance?.lateAttendanceCount ?? 0;
  const doneTask = unchecked === 0 && late === 0;
  return (
    <div className="tw-th-widget">
      <div className="tw-th-widget-header-row">
        <div className="tw-th-statistic-title">
          <div className="tw-th-icon-wrapper tw-th-icon-blue">
            <Icon name="check-circle" size={20} />
          </div>
          <div>
            <div className="tw-th-box-title">Điểm danh</div>
            <div className="tw-th-box-desc">Điểm danh cần hoàn thành</div>
          </div>
        </div>
        <div className="tw-th-group-row">
          <div className="tw-th-statistic-box">
            <div className="tw-th-statistic-inline">
              <span className="tw-th-count-blue">{unchecked}</span> Buổi
            </div>
            <div className="tw-th-statistic-label">Chưa điểm danh</div>
          </div>
          <div className="tw-th-statistic-box">
            <div className="tw-th-statistic-inline">
              <span className="tw-th-count-red">{late}</span> Buổi
            </div>
            <div className="tw-th-statistic-label">Trễ điểm danh</div>
          </div>
        </div>
      </div>
      {doneTask ? (
        <EmptyStateDone />
      ) : (
        <StatisticTable<TeacherAttendanceDue>
          dataSource={attendances}
          columns={[
            {
              title: 'Buổi',
              key: 'session',
              width: 95,
              render: (r) => <span className="tw-th-cell-medium">Buổi {r.sessionNumber}</span>,
            },
            { title: 'Ngày', key: 'date', width: 87, render: (r) => <span className="tw-th-cell-gray">{r.date}</span> },
            {
              title: 'Course',
              key: 'course',
              width: 296,
              render: (r) => <span className="tw-th-cell-gray">{r.courseName}</span>,
            },
            {
              title: 'Status',
              key: 'status',
              width: 128,
              align: 'center',
              render: (r) => (
                <span className={r.status === 'LATE' ? 'tw-th-cell-red' : 'tw-th-cell-blue'}>
                  {r.status === 'LATE' ? 'Trễ điểm danh' : 'Chưa điểm danh'}
                </span>
              ),
            },
            {
              title: 'Đã qua',
              key: 'expired',
              width: 68,
              align: 'center',
              render: (r) => (
                <span className="tw-th-cell-gray">{secondsToShortTimeString(r.expiredTimeDiffInSeconds)}</span>
              ),
            },
          ]}
        />
      )}
      <WidgetFooter text="Buổi cần điểm danh" />
    </div>
  );
}

// ─── ④ QuickBoxTeacherTicketTracking — tickets ───────────────────────────────

const TICKET_STATUS_CLASS: Record<string, string> = {
  IN_PROGRESS: 'tw-th-cell-blue',
  NEED_COMPLETE_TODAY: 'tw-th-cell-yellow',
  LATE: 'tw-th-cell-red',
};

function QuickBoxTeacherTicketTracking({ teacherTicket }: { teacherTicket: TeacherTicketTask }) {
  const tickets = teacherTicket?.tickets ?? [];
  const lateCount = teacherTicket?.lateCount ?? 0;
  const inProgressCount = teacherTicket?.inProgressCount ?? 0;
  const needCompleteTodayCount = teacherTicket?.needCompleteTodayCount ?? 0;
  const doneTask = inProgressCount === 0 && lateCount === 0 && needCompleteTodayCount === 0;
  return (
    <div className="tw-th-widget">
      <div className="tw-th-widget-header-row">
        <div className="tw-th-statistic-title">
          <div className="tw-th-icon-wrapper tw-th-icon-blue">
            <Icon name="pencil" size={20} />
          </div>
          <div>
            <div className="tw-th-box-title">Ticket riêng của GV</div>
            <div className="tw-th-box-desc">Ticket của bạn đến hạn cần làm</div>
          </div>
        </div>
        <div className="tw-th-group-row">
          <div className="tw-th-statistic-box">
            <div className={`tw-th-statistic-count${inProgressCount === 0 ? ' zero' : ''} tw-th-blue`}>
              {inProgressCount}
            </div>
            <div className="tw-th-statistic-label">Trong hạn</div>
          </div>
          <div className="tw-th-statistic-box">
            <div className={`tw-th-statistic-count${needCompleteTodayCount === 0 ? ' zero' : ''} tw-th-yellow`}>
              {needCompleteTodayCount}
            </div>
            <div className="tw-th-statistic-label">Hôm nay</div>
          </div>
          <div className="tw-th-statistic-box">
            <div className={`tw-th-statistic-count${lateCount === 0 ? ' zero' : ''} tw-th-red`}>
              {lateCount}
            </div>
            <div className="tw-th-statistic-label">Trễ hạn</div>
          </div>
        </div>
      </div>
      {doneTask ? (
        <EmptyStateDone />
      ) : (
        <StatisticTable<(typeof tickets)[number]>
          dataSource={tickets}
          columns={[
            {
              title: 'type',
              key: 'type',
              width: 112,
              render: (r) => <span className="tw-th-cell-medium">{TICKET_TYPE_CONTENT[r.type] ?? r.type}</span>,
            },
            {
              title: 'description',
              key: 'desc',
              width: 220,
              render: (r) => <span className="tw-th-cell-gray">{r.description}</span>,
            },
            {
              title: 'Course',
              key: 'course',
              width: 196,
              render: (r) => <span className="tw-th-cell-gray">{r.courseName}</span>,
            },
            {
              title: 'Student',
              key: 'student',
              width: 140,
              render: (r) => <span className="tw-th-cell-gray">{r.studentNames.join(', ')}</span>,
            },
            {
              title: 'Deadline',
              key: 'deadline',
              width: 90,
              align: 'center',
              render: (r) => <span className={TICKET_STATUS_CLASS[r.status] ?? ''}>{r.deadlineAt}</span>,
            },
          ]}
        />
      )}
      <WidgetFooter text="Ticket riêng của GV" />
    </div>
  );
}

// ─── ⑤ QuickBoxFinalTestTracking — marking stats ─────────────────────────────

function getSkill(openSkills: TeacherUserFinalTest['openSkills']): string {
  return openSkills
    .filter(
      (skill) =>
        ['SUBMITTED', 'IN_MARKING', 'IN_MARKING_BACK'].includes(skill.status) &&
        skill.teacherId === CURRENT_TEACHER_ID,
    )
    .map((skill) => skill.skillName[0])
    .join(', ');
}

function QuickBoxFinalTestTracking({
  items,
  statistic,
}: {
  items: TeacherUserFinalTest[];
  statistic: TeacherFinalTestStatistic;
}) {
  const waitingForMark = statistic?.waitingForMarkCount ?? 0;
  const markingCount = statistic?.markingCount ?? 0;
  const doneTask = (waitingForMark === 0 && markingCount === 0) || items.length === 0;
  return (
    <div className="tw-th-widget">
      <div className="tw-th-widget-header-pad">
        <BoxHeader
          title="Final test"
          description="Final test cần chấm"
          icon={<Icon name="file" size={20} />}
        />
      </div>
      <div className="tw-th-group-info">
        <StatisticBox count={doneTask ? 0 : waitingForMark} label="Chờ chấm" />
        <StatisticBox count={doneTask ? 0 : markingCount} label="Đang chấm" />
      </div>
      {doneTask ? (
        <EmptyStateDone />
      ) : (
        <StatisticTable<TeacherUserFinalTest>
          dataSource={items}
          columns={[
            {
              title: 'HV',
              key: 'hv',
              width: 120,
              render: (r) => <span className="tw-th-cell-medium">{r.student.fullName}</span>,
            },
            {
              title: 'Test name',
              key: 'name',
              width: 200,
              render: (r) => <span className="tw-th-cell-gray">{r.finalTest.name}</span>,
            },
            {
              title: 'NỘP',
              key: 'submitted',
              width: 90,
              render: (r) => <span className="tw-th-cell-gray">{timeAgoShort(r.submittedAt)}</span>,
            },
            {
              title: 'Kĩ năng',
              key: 'skills',
              width: 180,
              align: 'center',
              render: (r) => <span className="tw-th-cell-blue">{getSkill(r.openSkills)}</span>,
            },
          ]}
        />
      )}
      <WidgetFooter text="Final test cần chấm" />
    </div>
  );
}

// ─── TeacherHomeMainContent (3 nhóm LayoutExpandCollapse như doltech) ─────────

export function TeacherHomeMainContent({ data }: { data: TeacherHomeData }) {
  return (
    <div className="tw-th-main-content">
      <LayoutExpandCollapse
        title="Quá trình dạy"
        content={<BoxNextLesson schedules={data.schedulesWithinNext7Days} />}
      />
      <LayoutExpandCollapse
        title="Chấm bài"
        content={
          <div className="tw-th-marking-grid">
            <QuickBoxAssignmentTracking assignmentTask={data.assignmentTask} />
            <QuickBoxFinalTestTracking items={data.userFinalTest} statistic={data.finalTestStatistic} />
          </div>
        }
      />
      <LayoutExpandCollapse
        title="daily tasks"
        content={
          <>
            <QuickBoxAttendanceTracking sessionNeedAttendance={data.sessionNeedAttendance} />
            <QuickBoxTeacherTicketTracking teacherTicket={data.teacherTicket} />
          </>
        }
      />
    </div>
  );
}

// ─── CSS — mọi màu từ colorsV2 (không hardcode màu) ───────────────────────────

const homeCss = `
.tw-home-template { min-width: 0; }
.tw-home-main { min-width: 0; }
@media (min-width: 1366px) { .tw-home-template { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 48px; } }
.tw-th-main-content { display: grid; gap: 48px; }
.tw-th-expand-collapse { display: grid; gap: 20px; }
.tw-th-expand-header { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; border: none; background: none; padding: 0; }
.tw-th-expand-title { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.gray120}; text-transform: uppercase; letter-spacing: 0.2px; }
.tw-th-expand-chevron { display: inline-flex; line-height: 0; color: ${colorsV2.gray80}; transform: rotate(180deg); transition: transform 0.3s; }
.tw-th-box-wrapper { display: grid; gap: 16px; }
.tw-th-box-layout { padding: 20px; border-radius: 16px; background-color: ${colorsV2.white100}; display: grid; gap: 20px; }
.tw-th-box-header { display: flex; justify-content: space-between; align-items: flex-start; }
.tw-th-box-header-left { display: flex; align-items: center; gap: 16px; }
.tw-th-icon-wrapper { width: 48px; height: 48px; border-radius: 8px; display: inline-flex; justify-content: center; align-items: center; flex: none; }
.tw-th-icon-blue { background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; }
.tw-th-box-title { font-size: 16px; line-height: 24px; font-weight: 600; color: ${colorsV2.gray180}; margin-bottom: 2px; }
.tw-th-box-desc { font-size: 14px; line-height: 16px; color: ${colorsV2.gray120}; }
.tw-th-next-lesson { display: grid; gap: 12px; }
.tw-th-lesson-list { display: flex; flex-wrap: wrap; gap: 10px; }
.tw-th-lesson-chip { padding: 8px 10px; border-radius: 12px; background-color: ${colorsV2.white100}; box-shadow: inset 0 0 0 1px ${colorsV2.gray20}; display: flex; align-items: center; gap: 8px; min-width: 0; cursor: pointer; }
.tw-th-lesson-chip:hover { box-shadow: inset 0 0 0 1px ${colorsV2.gray80}; }
.tw-th-lesson-chip.supply { box-shadow: inset 0 0 0 1px ${colorsV2.blue40}; }
.tw-th-lesson-date { display: flex; align-items: center; gap: 8px; }
.tw-th-lesson-date-text { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray180}; }
.tw-th-lesson-time { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray140}; }
.tw-th-lesson-time-today { font-size: 14px; line-height: 20px; font-weight: 600; color: ${colorsV2.blue100}; }
.tw-th-tag-today { font-size: 12px; line-height: 20px; padding: 2px 8px; border-radius: 20px; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-weight: 600; }
.tw-th-lesson-marker { display: inline-flex; color: ${colorsV2.gray120}; line-height: 0; }
.tw-th-lesson-footer { display: flex; justify-content: space-between; align-items: center; }
.tw-th-lesson-total { font-size: 14px; line-height: 16px; color: ${colorsV2.gray120}; }
.tw-th-lesson-nav { display: flex; align-items: center; gap: 4px; }
.tw-th-icon-btn { width: 32px; height: 32px; border-radius: 50%; border: 1px solid ${colorsV2.gray20}; background: ${colorsV2.white100}; color: ${colorsV2.gray120}; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; }
.tw-th-icon-btn:disabled { opacity: 0.5; cursor: default; }
.tw-th-marking-grid { display: grid; gap: 16px; }
@media (min-width: 1366px) { .tw-th-marking-grid { grid-template-columns: minmax(0,1fr) minmax(0,1fr); } }
.tw-th-widget { border-radius: 12px; background: ${colorsV2.white100}; overflow: hidden; }
.tw-th-widget-header-pad { padding: 16px 20px 6px; }
.tw-th-widget-header-row { display: flex; align-items: flex-start; }
.tw-th-widget-header-row > div { flex: 1; }
.tw-th-statistic-title { display: flex; align-items: center; gap: 16px; padding: 16px 20px 6px; }
.tw-th-group-row { display: flex; align-items: center; gap: 16px; padding: 16px 0; }
.tw-th-group-row > div { flex: 1; }
.tw-th-group-info { display: flex; align-items: center; gap: 16px; padding: 20px; }
.tw-th-group-info > div { flex: 1; }
.tw-th-statistic-box { display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; }
.tw-th-statistic-count { font-size: 20px; line-height: 28px; font-weight: 600; color: ${colorsV2.blue100}; }
.tw-th-statistic-count.zero { color: ${colorsV2.gray80}; }
.tw-th-statistic-count.tw-th-blue { color: ${colorsV2.blue100}; }
.tw-th-statistic-count.tw-th-yellow { color: ${colorsV2.yellow120}; }
.tw-th-statistic-count.tw-th-red { color: ${colorsV2.red100}; }
.tw-th-statistic-inline { font-size: 20px; line-height: 28px; font-weight: 600; color: ${colorsV2.gray120}; }
.tw-th-count-blue { color: ${colorsV2.blue100}; }
.tw-th-count-red { color: ${colorsV2.red100}; }
.tw-th-statistic-label { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.tw-th-table { overflow-x: auto; }
.tw-th-table table { width: 100%; border-collapse: collapse; }
.tw-th-table th { text-align: left; font-size: 12px; line-height: 16px; font-weight: 600; color: ${colorsV2.gray120}; padding: 12px 20px 8px; background: ${colorsV2.neutral5}; border-bottom: 1px solid ${colorsV2.gray20}; white-space: nowrap; }
.tw-th-table td { font-size: 14px; line-height: 20px; color: ${colorsV2.gray180}; padding: 12px 20px; border-bottom: 1px solid ${colorsV2.gray20}; }
.tw-th-table tr.clickable { cursor: pointer; }
.tw-th-table tr.clickable:hover td { background: ${colorsV2.neutral10}; }
.tw-th-cell-medium { font-weight: 500; color: ${colorsV2.gray180}; }
.tw-th-cell-gray { color: ${colorsV2.gray120}; }
.tw-th-cell-blue { color: ${colorsV2.blue100}; }
.tw-th-cell-yellow { color: ${colorsV2.yellow120}; }
.tw-th-cell-red { color: ${colorsV2.red100}; }
.tw-th-widget-footer { border-top: 1px solid ${colorsV2.gray20}; padding: 20px; display: flex; justify-content: flex-start; }
.tw-th-text-link { display: inline-flex; align-items: center; gap: 4px; border: none; background: none; padding: 0; cursor: pointer; font-size: 14px; font-weight: 500; color: ${colorsV2.blue100}; }
.tw-th-empty { padding: 32px 20px; text-align: center; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; }
`;

// ─── TeacherHome — template + data (từ useTeacherHome hoặc props workspace) ───

/**
 * TeacherHomeTemplate port: ≥1366px grid `minmax(0,1fr) 290px` (main + right
 * rail). Right rail (TeacherHomeSidebar — leaderboard/task quick view) TODO
 * sub-task sau; hiện render single-column main content.
 *
 * data/source: TeacherWorkspace đã gọi useTeacherHome (để gắn countedItems
 * menu) thì truyền xuống; standalone (demo/test) tự gọi hook.
 */
export function TeacherHome(props?: { data?: TeacherHomeData; source?: 'live' | 'fixture'; isPending?: boolean }) {
  const hook = useTeacherHome();
  const data = props?.data ?? hook.data;
  const source = props?.source ?? hook.source;
  const isPending = props?.isPending ?? hook.isPending;
  return (
    <div
      data-testid="teacher-home"
      data-source={source}
      data-loading={isPending ? 'true' : 'false'}
      className="tw-home-template"
    >
      <style>{homeCss}</style>
      <div className="tw-home-main">
        <TeacherHomeMainContent data={data} />
      </div>
    </div>
  );
}
