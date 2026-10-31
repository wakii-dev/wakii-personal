// CenterWorkspace — shell route /center/* (Captain wire), port 1:1
//   AdminCMCDLayoutStateful (center-director/containers): header (logo + page-info theo
//   menu active + actions) + sider + content switch theo activeKey từng trang
//   (getLayout activeItem của cd-cm-menu-items). Sider tái dùng TeacherSider
//   (sections/teacher — KHÔNG sửa) với CENTER_MENUS.
// Sheet id port đầy đủ: calendar · course-mgmt 4 listing · supply_session (xem
//   CENTER_PORTED_SHEET_IDS) — còn lại GapPage ghi rõ gap. Course detail mở drill-down
//   inline (doltech new-tab route — stand-in).
import { useState } from 'react';
import { useLocation } from 'react-router';
import { Icon } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import {
  CENTER_MENUS,
  CENTER_PORTED_SHEET_IDS,
  retrieveCenterMenuItems,
} from '../../data/center-menus.js';
import type { TeacherMenuItem } from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import type { CenterCourseRow } from '../../data/center-courses.js';
import { CalendarTab, CALENDAR_CSS } from './CalendarTab.js';
import { CourseListing, COURSE_LISTING_CSS, CONSOLE_CARD_CSS } from './CoursesTab.js';
import { SupplyClassTab, SUPPLY_CSS } from './SupplyClassTab.js';
import { CourseDetail, COURSE_DETAIL_CSS } from './CourseDetail.js';
import { CD_SHARED_CSS, GapPage } from './shared.js';

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

/** Sub-route doltech ↔ menu id (getLayout activeItem từng page) — match không prefix
 * nên ăn cả route /center/* (wakii) lẫn /center-director/* (path doltech giữ nguyên
 * trong menu). */
const CENTER_ROUTE_ACTIVE_KEY: Array<[subroute: string, activeKey: string]> = [
  ['/course-management/calendar', 'calendar'],
  ['/course-management/courses/all', 'course_management_all_courses'],
  ['/course-management/courses/in-progress', 'course_management_in_progress'],
  ['/course-management/courses/upcoming', 'course_management_upcoming'],
  ['/course-management/courses/completed', 'course_management_completed'],
  ['/course-management/courses/supply-class', 'supply_session'],
];

export function resolveCenterActiveKey(pathname: string): string {
  for (const [subroute, activeKey] of CENTER_ROUTE_ACTIVE_KEY) {
    if (pathname.includes(subroute)) {
      return activeKey;
    }
  }
  return 'course_management_all_courses';
}

const STATUS_BY_KEY: Record<string, 'all' | 'IN_PROGRESS' | 'UPCOMING' | 'COMPLETED'> = {
  course_management_all_courses: 'all',
  course_management_in_progress: 'IN_PROGRESS',
  course_management_upcoming: 'UPCOMING',
  course_management_completed: 'COMPLETED',
};

// GAP text từng sheet chưa port — hiện trong GapPage cho story sau nhặt.
const CENTER_GAPS: Record<string, string> = {
  schedule_video_normal_n_rolling:
    'video-session-management/normal-rolling-courses — listing video buổi học + player.',
  schedule_video_extra: 'video-session-management/extra-courses — listing video khóa extra.',
  buoi_khong_can_hoc: 'free-day — danh sách buổi không cần học.',
  session_extra_weekend: 'course-management/session/extra-weekend — buổi extra cuối tuần.',
  course_trial_all: 'course-trial/all-courses — quản lý course học thử + data-entry.',
  adjust_attendance_listing:
    'adjust-attendance — DS học viên điều chỉnh thành vắng mặt (modal extends attendance).',
  mismatch_attendance: 'alert-management/session-check — lỗi sai GV và số HV.',
  CENTER_DIRECTOR_LOG_WORK_MENU: 'log-work — quản lý hoạt động khác của GV.',
  tat_ca_bai_assignment:
    'assignment-management/all — tái dùng AssignmentConsole (/teacher/assignment) khi Captain wire.',
  quan_ly_ta_assignment:
    'assignment-management/manage-ta — tái dùng tab Quản lý TA của AssignmentConsole.',
  quan_ly_teacher_assignment:
    'assignment-management/manage-teacher — tái dùng tab Quản lý teacher của AssignmentConsole.',
  tat_ca_bai_test_final_test:
    'final-test listing — tái dùng FinalTestWorkspace (/teacher/final-test) khi Captain wire.',
  quan_ly_teacher_final_test:
    'final-test/teacher-statistic — tái dùng TeacherStatistic của FinalTestWorkspace.',
  quan_ly_ta_final_test: 'final-test/ta-statistic — port riêng (chưa có ở wakii).',
  cs_note: 'cs-management/note — worker sections/cs-ops đang port song song.',
  cs_goi_vang: 'cs-management/danh-sach-goi-vang — worker sections/cs-ops đang port.',
  cs_red_flag: 'cs-management/red-flag — worker sections/cs-ops đang port.',
  cs_xep_hoc_bu: 'cs-management/xep-hoc-bu — worker sections/cs-ops đang port.',
  cs_xep_dummy: 'cs-management/xep-dummy — worker sections/cs-ops đang port.',
  CHECK_LIST_BY_COURSE_MANAGEMENT: 'cs-management/check-list/by-course-management.',
  CHECK_LIST_TEMPLATE: 'cs-management/check-list/template-management.',
  cs_task_statistic: 'cs-management/task-statistic — thống kê task CS.',
  attendance_gv: 'teacher-management/attendance-gv — attendance GV theo course.',
  feedback_hv: 'teacher-management/feedback — feedback HV về GV.',
  teacher_note: 'teacher-management/note — GV note tổng hợp.',
  student_management: 'student-management app riêng (route /student-management doltech).',
  teacher_info_system: 'statistic/teachers — Teacher Info System thống kê GV.',
};

function SheetContent({ activeKey }: { activeKey: string }) {
  const [detailKey, setDetailKey] = useState<string | null>(null);

  if (detailKey) {
    return <CourseDetail subClassKey={detailKey} onBack={() => setDetailKey(null)} />;
  }
  if (activeKey === 'calendar') {
    return <CalendarTab />;
  }
  if (activeKey === 'supply_session') {
    return <SupplyClassTab />;
  }
  const status = STATUS_BY_KEY[activeKey];
  if (status) {
    return (
      <CourseListing
        status={status}
        onViewDetail={(record: CenterCourseRow) => setDetailKey(record.subClassKey)}
      />
    );
  }
  const item = retrieveCenterMenuItems(activeKey, CENTER_MENUS);
  return (
    <GapPage
      title={item?.title ?? activeKey}
      gap={CENTER_GAPS[activeKey] ?? 'Chưa port trong đợt này — xem báo cáo story.'}
    />
  );
}

const WORKSPACE_CSS = `
.cdn-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.cdn-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.cdn-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.cdn-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.cdn-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.cdn-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.cdn-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.cdn-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.cdn-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.cdn-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.cdn-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.cdn-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.cdn-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.cdn-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.cdn-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.cdn-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.cdn-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.cdn-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

function Header({ activeItem }: { activeItem?: TeacherMenuItem }) {
  return (
    <header role="banner" className="cdn-ws-header">
      <div className="cdn-ws-logo">
        <img src={LOGO_URL} alt="logo" />
      </div>
      <div className="cdn-ws-right">
        <div className="cdn-ws-page-info">
          <span className="cdn-ws-page-title">{activeItem?.title}</span>
          {activeItem?.description && (
            <span className="cdn-ws-page-desc">{activeItem.description}</span>
          )}
        </div>
        <div className="cdn-ws-page-actions">
          <button type="button" className="cdn-ws-action-btn" aria-label="Thông báo">
            <Icon name="bell" size={18} />
          </button>
          <button type="button" className="cdn-ws-user" aria-label="Tài khoản center director">
            <span className="cdn-ws-avatar">CD</span>
          </button>
          {/* popover + confirm modal doltech — TODO auth (same AssignmentConsolePage) */}
          <button type="button" className="cdn-ws-logout">Đăng xuất</button>
        </div>
      </div>
    </header>
  );
}

interface CenterWorkspaceProps {
  /** Override activeKey (mặc định derive từ location.pathname). */
  activeKey?: string;
}

export function CenterWorkspace({ activeKey }: CenterWorkspaceProps) {
  const location = useLocation();
  const resolvedKey = activeKey ?? resolveCenterActiveKey(location.pathname);
  const activeItem = retrieveCenterMenuItems(resolvedKey, CENTER_MENUS);

  return (
    <div className="cdn-ws" data-testid="center-workspace" data-active-key={resolvedKey}>
      <style>{WORKSPACE_CSS}</style>
      <style>{CD_SHARED_CSS + CALENDAR_CSS + COURSE_LISTING_CSS + CONSOLE_CARD_CSS + SUPPLY_CSS + COURSE_DETAIL_CSS}</style>
      <Header activeItem={activeItem} />
      <div className="cdn-ws-body">
        <div className="cdn-ws-sidebar">
          <TeacherSider items={CENTER_MENUS} activeItem={activeItem} />
        </div>
        <div className="cdn-ws-content">
          {CENTER_PORTED_SHEET_IDS.has(resolvedKey) ? (
            // key theo sheet — đổi menu reset drill-down course detail
            <SheetContent key={resolvedKey} activeKey={resolvedKey} />
          ) : (
            <GapPage
              title={activeItem?.title ?? resolvedKey}
              gap={CENTER_GAPS[resolvedKey] ?? 'Chưa port trong đợt này — xem báo cáo story.'}
            />
          )}
        </div>
      </div>
    </div>
  );
}
