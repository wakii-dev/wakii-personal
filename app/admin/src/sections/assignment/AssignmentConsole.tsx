// AssignmentConsole — port 1:1 doltech teacher assignment-correction console
// (apps/lms-teacher/pages/assignment-management/*): correction queue với 6 tab
//   ① Tất cả bài assignment   (all.tsx → ListTeacherAllAssignment)
//   ② Bài chờ duyệt           (my-course/waiting-for-approve.tsx → List…WaitingForApproved)
//   ③ Quản lý theo course     (manage-by-course/index.tsx → ManageAssignmentByCourse)
//   ④ Quản lý deadline        (manage-by-deadline/index.tsx → ManageAssignmentByDeadline)
//   ⑤ Quản lý TA              (manage-ta/index.tsx → TaAssignmentManageTa)
//   ⑥ Bài trả trễ 3-5 ngày    (manage-teacher/[teacherId]/late{-3,-5}-days.tsx →
//                              ViewTeacherAssignmentLate — drill-down gộp thành tab,
//                              Select teacher + Segmented 3/5 ngày)
// Tab labels = menu titles doltech (fixture TEACHER_MENUS); tab → activeKey mapping
// giữ nguyên doltech getLayout (mỗi tab 1 menu id).
//
// Shell: doltech getLayout bọc AdminTeacherLayoutStateful — page tự dựng header +
// sider TÁI SỬ DỤNG TeacherSider/TEACHER_MENUS/useTeacherHome của sections/teacher
// (import, không sửa). Shell CSS clone với prefix riêng `asm-ws-*` vì
// TeacherWorkspace chưa có children slot (file ownership — xem báo cáo).
//
// Row action 'View': doltech mở correction-detail route tab mới — wakii chưa có
// route đích nên mở Drawer preview (Descriptions) — stand-in, xem gap báo cáo.
import { useState } from 'react';
import { Drawer, Descriptions, Icon, Tabs } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import type {
  AssignmentByDeadline,
  AssignmentCorrection,
  CourseAssignmentStatistic,
  LateMarkingRecord,
  TaAssignmentSummary,
} from '../../data/assignment-types.js';
import { TEACHER_MENUS, retrieveTeacherMenuItems, type TeacherMenuItem } from '../teacher/fixture.js';
import { useTeacherHome } from '../teacher/api.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { AllAssignmentTab } from './AllAssignmentTab.js';
import { WaitingForApproveTab } from './WaitingForApproveTab.js';
import { ByCourseTab } from './ByCourseTab.js';
import { ByDeadlineTab } from './ByDeadlineTab.js';
import { ManageTaTab } from './ManageTaTab.js';
import { LateTab } from './LateTab.js';
import { CELLS_CSS } from './cells.js';
import { STANDARD_TABLE_CSS } from './StandardTable.js';
import { MANAGE_TA_CSS } from './ManageTaTab.js';
import { LATE_TAB_CSS } from './LateTab.js';

// ─── Tab → doltech menu id (getLayout activeKey từng page) ───────────────────────────

export const ASSIGNMENT_TABS = [
  { key: 'all', label: 'Tất cả bài assignment', menuId: 'tat_ca_bai_assignment' },
  { key: 'waiting-for-approve', label: 'Bài chờ duyệt', menuId: 'bai_cho_duyet_assignment' },
  { key: 'by-course', label: 'Quản lý theo course', menuId: 'quan_ly_course_assignment' },
  { key: 'by-deadline', label: 'Quản lý deadline', menuId: 'quan_ly_course_assignment_deadline' },
  { key: 'manage-ta', label: 'Quản lý TA', menuId: 'quan_ly_ta_assignment' },
  { key: 'late', label: 'Bài trả trễ', menuId: 'quan_ly_teacher_assignment' },
] as const;

export type AssignmentTabKey = (typeof ASSIGNMENT_TABS)[number]['key'];

// ─── Row action payload — View trên từng tab ─────────────────────────────────────────

export type AssignmentDetailAction =
  | { kind: 'correction'; tab: AssignmentTabKey; record: AssignmentCorrection }
  | { kind: 'course'; tab: AssignmentTabKey; record: CourseAssignmentStatistic }
  | { kind: 'deadline'; tab: AssignmentTabKey; record: AssignmentByDeadline }
  | { kind: 'ta'; tab: AssignmentTabKey; record: TaAssignmentSummary }
  | { kind: 'late'; tab: AssignmentTabKey; record: LateMarkingRecord };

// ─── withCountedItems — badge menu (mirror TeacherWorkspace; đếm từ home fixture) ────

function withCountedItems(
  menus: TeacherMenuItem[],
  counts: { assignmentWaitingApprove?: number; finalTestWaitingMark?: number },
): TeacherMenuItem[] {
  return menus.map((item) => ({
    ...item,
    subs: item.subs?.map((sub) => ({
      ...sub,
      subs: sub.subs?.map((leaf) =>
        leaf.id === 'bai_cho_duyet_assignment' && counts.assignmentWaitingApprove !== undefined
          ? { ...leaf, countedItems: counts.assignmentWaitingApprove }
          : leaf.id === 'bai_hv_cho_cham_final_test' && counts.finalTestWaitingMark !== undefined
            ? { ...leaf, countedItems: counts.finalTestWaitingMark }
            : leaf,
      ),
    })),
  }));
}

// ─── Detail Drawer (stand-in cho correction-detail route doltech) ────────────────────

function DetailDescriptions({ action }: { action: AssignmentDetailAction }) {
  if (action.kind === 'correction') {
    const r = action.record;
    return (
      <Descriptions
        items={[
          { label: 'Học viên', children: `${r.student.fullName} (${r.student.email})` },
          { label: 'Course', children: r.course.correctCourseName },
          { label: 'Assignment', children: r.assignmentName },
          { label: 'Ngày HV nộp', children: r.submittedAt },
          { label: 'Trạng thái', children: r.status },
          { label: 'GV được assign', children: r.teacher.name },
        ]}
      />
    );
  }
  if (action.kind === 'late') {
    const r = action.record;
    return (
      <Descriptions
        items={[
          { label: 'Học viên', children: `${r.student.fullName} (${r.student.email})` },
          { label: 'Course', children: r.course.correctCourseName },
          { label: 'Correction', children: r.correctionId },
          { label: 'Ngày HV nộp', children: r.submittedAt },
          { label: 'Ngày gửi học viên', children: r.approvedAt },
          { label: 'Tổng thời gian gửi HV', children: `${r.sentLateDays} ngày trễ` },
        ]}
      />
    );
  }
  if (action.kind === 'ta') {
    const r = action.record;
    return (
      <Descriptions
        items={[
          { label: 'TA', children: `${r.userInfo.name} (${r.userInfo.email})` },
          { label: 'Nhận duyệt', children: String(r.approved.total) },
          { label: 'Đã gửi HV Level thấp', children: String(r.sentToStudentLowLevel.total) },
          { label: 'Đã gửi HV Level cao', children: String(r.sentToStudentHighLevel.total) },
          { label: 'Student rating', children: r.general.avgStudentRating ? String(r.general.avgStudentRating) : '-' },
        ]}
      />
    );
  }
  if (action.kind === 'course') {
    const r = action.record;
    return (
      <Descriptions
        items={[
          { label: 'Course', children: r.courseInfo.correctCourseName },
          { label: 'Teacher', children: r.teachers.map((t) => t.name).join(', ') },
          { label: 'Học viên', children: String(r.courseInfo.studentCount) },
          {
            label: 'Bài trả trễ >5 ngày',
            children: `W: ${r.lateMoreThan5Days.totalWriting} · S: ${r.lateMoreThan5Days.totalSpeaking}`,
          },
          {
            label: 'Student rating',
            children: r.general.avgStudentRating ? String(r.general.avgStudentRating) : '-',
          },
        ]}
      />
    );
  }
  const r = action.record;
  return (
    <Descriptions
      items={[
        { label: 'Assignment', children: r.name },
        { label: 'Course', children: r.courseInfo.correctCourseName },
        { label: 'Trạng thái', children: r.status === 'OPENING' ? 'Đang làm' : 'Hết hạn' },
        { label: 'GV assigned', children: r.assignedTeacher.name },
        {
          label: 'Tiến độ',
          children: `${r.stats.totalMarkedApproved}/${r.stats.totalSubmitted} đã trả · ${r.pendingApprovalCount} chờ duyệt`,
        },
      ]}
    />
  );
}

// ─── Console (tab bar + 6 tab listing) ───────────────────────────────────────────────

interface AssignmentConsoleProps {
  /** Controlled (page shell sync sider/header); bỏ → tự quản state nội bộ. */
  activeKey?: AssignmentTabKey;
  onTabChange?: (key: AssignmentTabKey) => void;
}

export function AssignmentConsole({ activeKey, onTabChange }: AssignmentConsoleProps) {
  const [innerKey, setInnerKey] = useState<AssignmentTabKey>('all');
  const [detail, setDetail] = useState<AssignmentDetailAction | null>(null);
  const currentKey = activeKey ?? innerKey;

  return (
    <div className="asm-console" data-testid="assignment-console">
      <Tabs
        items={ASSIGNMENT_TABS.map((tab) => ({
          key: tab.key,
          label: tab.label,
          children: renderTab(tab.key, setDetail),
        }))}
        activeKey={currentKey}
        onChange={(key) => {
          setInnerKey(key as AssignmentTabKey);
          onTabChange?.(key as AssignmentTabKey);
        }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Chi tiết — ${ASSIGNMENT_TABS.find((t) => t.key === detail.tab)?.label}` : ''}
        width={480}
      >
        {detail && <DetailDescriptions action={detail} />}
      </Drawer>
    </div>
  );
}

function renderTab(
  key: AssignmentTabKey,
  onViewDetail: (action: AssignmentDetailAction) => void,
): React.ReactNode {
  let content: React.ReactNode;
  switch (key) {
    case 'all':
      content = (
        <AllAssignmentTab
          onViewDetail={(record) => onViewDetail({ kind: 'correction', tab: 'all', record })}
        />
      );
      break;
    case 'waiting-for-approve':
      content = (
        <WaitingForApproveTab
          onViewDetail={(record) =>
            onViewDetail({ kind: 'correction', tab: 'waiting-for-approve', record })
          }
        />
      );
      break;
    case 'by-course':
      content = (
        <ByCourseTab
          onViewDetail={(record) => onViewDetail({ kind: 'course', tab: 'by-course', record })}
        />
      );
      break;
    case 'by-deadline':
      content = (
        <ByDeadlineTab
          onViewDetail={(record) => onViewDetail({ kind: 'deadline', tab: 'by-deadline', record })}
        />
      );
      break;
    case 'manage-ta':
      content = (
        <ManageTaTab onViewDetail={(record) => onViewDetail({ kind: 'ta', tab: 'manage-ta', record })} />
      );
      break;
    case 'late':
      content = (
        <LateTab onViewDetail={(record) => onViewDetail({ kind: 'late', tab: 'late', record })} />
      );
      break;
    default:
      content = null;
  }
  // doltech TableWrapper — listing nằm trên card trắng radius 12.
  return <div className="asm-console-card">{content}</div>;
}

// ─── CSS — console + shell (mọi màu từ colorsV2, geometry từ shellGeometry) ──────────

const CONSOLE_CSS = `
.asm-console { display: grid; gap: 24px; min-width: 0; }
.asm-console-card { background: ${colorsV2.white100}; border-radius: 12px; padding: 16px 20px 20px; }
`;
const SHELL_CSS = `
.asm-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.asm-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.asm-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.asm-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.asm-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.asm-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.asm-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.asm-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.asm-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.asm-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.asm-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.asm-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.asm-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.asm-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.asm-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.asm-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.asm-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.asm-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

// ─── AssignmentConsolePage — route target /teacher/assignment (Captain wire) ─────────

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

export function AssignmentConsolePage() {
  const [activeTab, setActiveTab] = useState<AssignmentTabKey>('all');
  const activeMenuId = ASSIGNMENT_TABS.find((t) => t.key === activeTab)?.menuId ?? 'tat_ca_bai_assignment';

  // Live-first home aggregate — badge 'Bài chờ duyệt' (same TeacherWorkspace).
  const { data } = useTeacherHome();
  const menus = withCountedItems(TEACHER_MENUS, {
    assignmentWaitingApprove: data.assignmentTask.waitingForApproveCount,
    finalTestWaitingMark: data.finalTestStatistic.waitingForMarkCount,
  });
  const activeItem = retrieveTeacherMenuItems(activeMenuId, menus);

  return (
    <div className="asm-ws">
      <style>{SHELL_CSS + CONSOLE_CSS + CELLS_CSS + STANDARD_TABLE_CSS + MANAGE_TA_CSS + LATE_TAB_CSS}</style>
      <header role="banner" className="asm-ws-header">
        <div className="asm-ws-logo">
          <img src={LOGO_URL} alt="logo" />
        </div>
        <div className="asm-ws-right">
          <div className="asm-ws-page-info">
            <span className="asm-ws-page-title">{activeItem?.title}</span>
            {activeItem?.description && (
              <span className="asm-ws-page-desc">{activeItem.description}</span>
            )}
          </div>
          <div className="asm-ws-page-actions">
            <button type="button" className="asm-ws-action-btn" aria-label="Thông báo">
              <Icon name="bell" size={18} />
            </button>
            <button type="button" className="asm-ws-user" aria-label="Tài khoản giáo viên">
              <span className="asm-ws-avatar">GV</span>
            </button>
            {/* popover + confirm modal doltech — TODO auth (same TeacherWorkspace) */}
            <button type="button" className="asm-ws-logout">
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <div className="asm-ws-body">
        <div className="asm-ws-sidebar">
          <TeacherSider items={menus} activeItem={activeItem} />
        </div>
        <div className="asm-ws-content">
          <AssignmentConsole activeKey={activeTab} onTabChange={setActiveTab} />
        </div>
      </div>
    </div>
  );
}
