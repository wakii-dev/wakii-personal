// CsOpsConsole — port 1:1 doltech ECCS admin (customer success operations console):
// các page Daily Task + entrance-test dashboard gộp tab (pattern AssignmentConsole):
//   ① Attendance GV  (daily-task/attendance-gv → SectionBuoiCanDiemDanh)
//   ② Attendance HV  (daily-task/attendance-hv → SectionDiemDanhTheoBuoi)
//   ③ Danh sách gọi vắng (danh-sach-goi-vang → SectionHVVangCanLienHe)
//   ④ Danh sách Red Flag (red-flags/courses → SectionAllRedFlag)
//   ⑤ Feedback form  (missing-form/feedback → SectionMissingFeedbackForm)
//   ⑥ Entrance form  (missing-form/entrance → SectionMissingEntranceForm)
//   ⑦ Xếp bù sau vắng (schedules/xep-hoc-bu → SectionHVCanXepHocBu)
//   ⑧ Dashboard      (khoa-hoc/entrance-test/overall → OverallSummarizeComponent)
// Tab labels/menuId = menu doltech (data/cs-ops-menus.ts — port eccs-menu-items).
//
// Shell: page tự chứa header + sider (mirror AssignmentConsolePage/FinalTestWorkspace,
// prefix riêng `cso-ws-*`); sider tái dùng TeacherSider + retrieveTeacherMenuItems
// (sections/teacher — import, KHÔNG sửa) với CS_OPS_MENUS. Bảng tái dùng StandardTable
// + CELLS_CSS (sections/assignment — import, KHÔNG sửa). Route đích Captain wire
// (App.tsx không đụng).
import { useState } from 'react';
import { Descriptions, Drawer, Icon, Tabs } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import type {
  AttendanceGvSession,
  AttendanceHvSession,
  GoiVangRecord,
  MissingEntranceRow,
  MissingFeedbackRow,
  RedFlagRecord,
  XepHocBuRow,
} from '../../data/cs-ops-daily-task.js';
import { CS_OPS_MENUS } from '../../data/cs-ops-menus.js';
import { retrieveTeacherMenuItems } from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { CELLS_CSS } from '../assignment/cells.js';
import { STANDARD_TABLE_CSS } from '../assignment/StandardTable.js';
import { AttendanceGvTab, AttendanceHvTab, ATTENDANCE_TABS_CSS } from './AttendanceTabs.js';
import { GoiVangTab, GOI_VANG_TAB_CSS } from './GoiVangTab.js';
import {
  MissingEntranceFormTab,
  MissingFeedbackFormTab,
  MISSING_FORMS_TABS_CSS,
} from './MissingFormsTabs.js';
import { RedFlagTab, RED_FLAG_TAB_CSS } from './RedFlagTab.js';
import { XepHocBuTab, XEP_HOC_BU_TAB_CSS } from './XepHocBuTab.js';
import {
  EntranceTestDashboardTab,
  ENTRANCE_DASHBOARD_CSS,
} from './EntranceTestDashboardTab.js';
import { CS_OPS_CELLS_CSS } from './cells.js';

// ─── Tab → doltech menu id (getLayout activeKey từng page) ───────────────────────────

export const CS_OPS_TABS = [
  { key: 'attendance-gv', label: 'Attendance GV', menuId: 'daily_task_attendance_gv' },
  { key: 'attendance-hv', label: 'Attendance HV', menuId: 'daily_task_attendance_hv' },
  { key: 'goi-vang', label: 'Danh sách gọi vắng', menuId: 'daily_task_danh_sach_goi_vang' },
  { key: 'red-flag', label: 'Danh sách Red Flag', menuId: 'daily_task_danh_sach_red_flag' },
  { key: 'mark-cheating', label: 'Mark cheating', menuId: 'daily_task_cheating_red_flag' },
  { key: 'missing-feedback-form', label: 'Feedback form', menuId: 'feedback_form' },
  { key: 'missing-entrance-form', label: 'Entrance form', menuId: 'entrance_form' },
  { key: 'xep-hoc-bu', label: 'Xếp bù sau vắng', menuId: 'request_xep_hoc_bu' },
  {
    key: 'entrance-test-dashboard',
    label: 'Dashboard',
    menuId: 'khoa_hoc_entrance_test_dashboard',
  },
] as const;

export type CsOpsTabKey = (typeof CS_OPS_TABS)[number]['key'];

// ─── Row action payload — View trên từng tab (Drawer preview stand-in route đích) ────

export type CsOpsDetailAction =
  | { kind: 'attendance-gv'; record: AttendanceGvSession }
  | { kind: 'attendance-hv'; record: AttendanceHvSession }
  | { kind: 'goi-vang'; record: GoiVangRecord }
  | { kind: 'missing-feedback-form'; record: MissingFeedbackRow }
  | { kind: 'missing-entrance-form'; record: MissingEntranceRow }
  | { kind: 'red-flag'; record: RedFlagRecord }
  | { kind: 'mark-cheating'; record: RedFlagRecord }
  | { kind: 'xep-hoc-bu'; record: XepHocBuRow };

function DetailDescriptions({ action }: { action: CsOpsDetailAction }) {
  switch (action.kind) {
    case 'attendance-gv': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Ngày/buổi', children: `Buổi ${r.sessionNumber} — ${r.startTime} - ${r.endTime}` },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'Syllabus', children: `${r.syllabusCode} (${r.syllabusCodeDescription})` },
            { label: 'GV', children: r.projectedTeacher?.name ?? r.supplyTeacher?.name ?? '-' },
            { label: 'CS phụ trách', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'attendance-hv': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Ngày/buổi', children: `Buổi ${r.sessionNumber} — ${r.startTime} - ${r.endTime}` },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'Địa điểm', children: `${r.sessionType} · ${r.room}` },
            { label: 'HV vắng', children: `${r.noStudentAbsent}/${r.totalStudents}` },
            { label: 'Học bù', children: `${r.noStudentMakeUpSession} HV` },
            { label: 'CS phụ trách', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'goi-vang': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: `${r.student.fullName} (${r.student.phone ?? '-'})` },
            { label: 'Course', children: r.subClassKey },
            { label: 'Đã vắng', children: `${r.totalAbsence} buổi` },
            { label: 'Deadline', children: r.csAbsentDeadlineAt ?? '-' },
            {
              label: 'Note CS',
              children: r.csAbsentNote?.noteFromCS ?? 'Chưa có note',
            },
            { label: 'CS owner', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'missing-feedback-form': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: `${r.student.fullName} (${r.student.email})` },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'Giáo viên', children: r.teachers.map((t) => t.name).join(', ') },
            { label: 'system nhắc', children: `Gửi mail lần ${r.remind.reminderCount}` },
            { label: 'CS phụ trách', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'missing-entrance-form': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: `${r.student.fullName} (${r.student.email})` },
            { label: 'system nhắc', children: `Gửi mail lần ${r.remind.reminderCount}` },
            { label: 'CS phụ trách', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'red-flag': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: r.student.fullName },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'NOTE RED FLAG', children: r.redFlagReason },
            { label: 'TOTAL RED flag', children: String(r.totalRedFlag) },
            { label: 'Người tạo', children: r.createdBy.name },
            { label: 'cs owner', children: r.csInCharge.name },
          ]}
        />
      );
    }
    case 'mark-cheating': {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: r.student.fullName },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'NOTE RED FLAG', children: r.redFlagReason },
            { label: 'TOTAL RED flag', children: String(r.totalRedFlag) },
            { label: 'Người tạo', children: r.createdBy.name },
            { label: 'cs owner', children: r.csInCharge.name },
          ]}
        />
      );
    }
    default: {
      const r = action.record;
      return (
        <Descriptions
          items={[
            { label: 'Học viên', children: r.student.fullName },
            { label: 'Buổi vắng', children: `Buổi ${r.oldSessionNumber}` },
            {
              label: 'Buổi bù',
              children: r.buDate ? `Buổi ${r.buSessionNumber ?? '-'}` : 'Chưa xếp',
            },
            { label: 'Course', children: r.course.correctCourseName },
            { label: 'CS phụ trách', children: r.csInCharge.name },
            { label: 'CS thực hiện', children: r.createdBy.name },
          ]}
        />
      );
    }
  }
}

// ─── Console (tab bar + listing) ─────────────────────────────────────────────────────

interface CsOpsConsoleProps {
  /** Controlled (page shell sync sider/header); bỏ → tự quản state nội bộ. */
  activeKey?: CsOpsTabKey;
  onTabChange?: (key: CsOpsTabKey) => void;
}

export function CsOpsConsole({ activeKey, onTabChange }: CsOpsConsoleProps) {
  const [innerKey, setInnerKey] = useState<CsOpsTabKey>('attendance-gv');
  const [detail, setDetail] = useState<CsOpsDetailAction | null>(null);
  const currentKey = activeKey ?? innerKey;

  return (
    <div className="cso-console" data-testid="cs-ops-console">
      <Tabs
        items={CS_OPS_TABS.map((tab) => ({
          key: tab.key,
          label: tab.label,
          children: renderTab(tab.key, setDetail),
        }))}
        activeKey={currentKey}
        onChange={(key) => {
          setInnerKey(key as CsOpsTabKey);
          onTabChange?.(key as CsOpsTabKey);
        }}
      />
      <Drawer
        open={detail !== null}
        onClose={() => setDetail(null)}
        title={detail ? `Chi tiết — ${CS_OPS_TABS.find((t) => t.key === detail.kind)?.label}` : ''}
        width={480}
      >
        {detail && <DetailDescriptions action={detail} />}
      </Drawer>
    </div>
  );
}

function renderTab(
  key: CsOpsTabKey,
  onViewDetail: (action: CsOpsDetailAction) => void,
): React.ReactNode {
  let content: React.ReactNode;
  switch (key) {
    case 'attendance-gv':
      content = (
        <AttendanceGvTab
          onViewDetail={(record) => onViewDetail({ kind: 'attendance-gv', record })}
        />
      );
      break;
    case 'attendance-hv':
      content = (
        <AttendanceHvTab
          onViewDetail={(record) => onViewDetail({ kind: 'attendance-hv', record })}
        />
      );
      break;
    case 'goi-vang':
      content = <GoiVangTab onViewDetail={(record) => onViewDetail({ kind: 'goi-vang', record })} />;
      break;
    case 'red-flag':
      content = <RedFlagTab onViewDetail={(record) => onViewDetail({ kind: 'red-flag', record })} />;
      break;
    case 'mark-cheating':
      content = (
        <RedFlagTab
          cheating
          onViewDetail={(record) => onViewDetail({ kind: 'mark-cheating', record })}
        />
      );
      break;
    case 'missing-feedback-form':
      content = (
        <MissingFeedbackFormTab
          onViewDetail={(record) => onViewDetail({ kind: 'missing-feedback-form', record })}
        />
      );
      break;
    case 'missing-entrance-form':
      content = (
        <MissingEntranceFormTab
          onViewDetail={(record) => onViewDetail({ kind: 'missing-entrance-form', record })}
        />
      );
      break;
    case 'xep-hoc-bu':
      content = (
        <XepHocBuTab onViewDetail={(record) => onViewDetail({ kind: 'xep-hoc-bu', record })} />
      );
      break;
    case 'entrance-test-dashboard':
      content = <EntranceTestDashboardTab />;
      break;
    default:
      content = null;
  }
  // doltech TableWrapper — listing nằm trên card trắng radius 12 (parity assignment).
  return <div className="cso-console-card">{content}</div>;
}

// ─── CSS — console + shell (mọi màu từ colorsV2, geometry từ shellGeometry) ──────────

const CONSOLE_CSS = `
.cso-console { display: grid; gap: 24px; min-width: 0; }
.cso-console-card { background: ${colorsV2.white100}; border-radius: 12px; padding: 16px 20px 20px; }
`;

const SHELL_CSS = `
.cso-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.cso-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.cso-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.cso-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.cso-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.cso-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.cso-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.cso-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.cso-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.cso-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.cso-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.cso-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.cso-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.cso-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.cso-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.cso-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.cso-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.cso-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

// ─── CsOpsConsolePage — route target /cs-ops (Captain wire) ──────────────────────────

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

export function CsOpsConsolePage() {
  const [activeTab, setActiveTab] = useState<CsOpsTabKey>('attendance-gv');
  const activeMenuId =
    CS_OPS_TABS.find((t) => t.key === activeTab)?.menuId ?? 'daily_task_attendance_gv';
  const activeItem = retrieveTeacherMenuItems(activeMenuId, CS_OPS_MENUS);

  return (
    <div className="cso-ws" data-testid="cs-ops-page">
      <style>
        {SHELL_CSS +
          CONSOLE_CSS +
          CELLS_CSS +
          STANDARD_TABLE_CSS +
          CS_OPS_CELLS_CSS +
          ATTENDANCE_TABS_CSS +
          GOI_VANG_TAB_CSS +
          MISSING_FORMS_TABS_CSS +
          RED_FLAG_TAB_CSS +
          XEP_HOC_BU_TAB_CSS +
          ENTRANCE_DASHBOARD_CSS}
      </style>
      <header role="banner" className="cso-ws-header">
        <div className="cso-ws-logo">
          <img src={LOGO_URL} alt="logo" />
        </div>
        <div className="cso-ws-right">
          <div className="cso-ws-page-info">
            <span className="cso-ws-page-title">{activeItem?.title}</span>
            {activeItem?.description && (
              <span className="cso-ws-page-desc">{activeItem.description}</span>
            )}
          </div>
          <div className="cso-ws-page-actions">
            <button type="button" className="cso-ws-action-btn" aria-label="Thông báo">
              <Icon name="bell" size={18} />
            </button>
            <button type="button" className="cso-ws-user" aria-label="Tài khoản CS">
              <span className="cso-ws-avatar">CS</span>
            </button>
            {/* popover + confirm modal doltech — TODO auth (same AssignmentConsolePage) */}
            <button type="button" className="cso-ws-logout">
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <div className="cso-ws-body">
        <div className="cso-ws-sidebar">
          <TeacherSider items={CS_OPS_MENUS} activeItem={activeItem} />
        </div>
        <div className="cso-ws-content">
          <CsOpsConsole activeKey={activeTab} onTabChange={setActiveTab} />
        </div>
      </div>
    </div>
  );
}
