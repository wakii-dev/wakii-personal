// ProgramWorkspace — shell route /program/* (Captain wire), port 1:1
//   PageLayout + useProgramDirectorMenu (app-menus/by-role/programDirectorMenu):
//   header (logo + page-info theo menu active) + sider + content switch theo
//   activeKey. Sider tái dùng TeacherSider (sections/teacher — KHÔNG sửa) với
//   PROGRAM_MENUS. Port đầy đủ: Course mgmt 4 listing (tái dùng CourseListing của
//   center — doltech PD cũng gọi useTableColumn của center-director), Tiền phạt GV,
//   Đánh giá khóa học, Tiền thưởng GV; còn lại GapPage.
import { useState } from 'react';
import { useLocation } from 'react-router';
import { Icon } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import {
  PROGRAM_MENUS,
  PROGRAM_PORTED_SHEET_IDS,
  retrieveProgramMenuItems,
} from '../../data/program-menus.js';
import type { TeacherMenuItem } from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { CourseListing, COURSE_LISTING_CSS, CONSOLE_CARD_CSS } from '../center/CoursesTab.js';
import { CD_SHARED_CSS, GapPage } from '../center/shared.js';
import { RewardTab, PenaltyTab, CourseReviewTab, PROGRAM_TABS_CSS } from './ProgramTabs.js';

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

/** Sub-route doltech ↔ menu id (routing.url PROGRAM_DIRECTOR_*) — match không prefix
 * nên ăn cả route /program/* (wakii) lẫn /program-director/* (path doltech). */
const PROGRAM_ROUTE_ACTIVE_KEY: Array<[subroute: string, activeKey: string]> = [
  ['/course-mgmt/all', 'ALL_COURSES'],
  ['/course-mgmt/in-progress', 'IN_PROGRESS_COURSES'],
  ['/course-mgmt/upcoming', 'UPCOMING_COURSES'],
  ['/course-mgmt/completed', 'COMPLETED_COURSES'],
  ['/teacher-penalty', 'PD_TEACHER_PENALTY'],
  ['/course-review', 'PD_COURSE_REVIEW'],
  ['/teacher-reward', 'PD_TEACHER_REWARD'],
];

export function resolveProgramActiveKey(pathname: string): string {
  for (const [subroute, activeKey] of PROGRAM_ROUTE_ACTIVE_KEY) {
    if (pathname.includes(subroute)) {
      return activeKey;
    }
  }
  return 'PD_TEACHER_REWARD';
}

const STATUS_BY_KEY: Record<string, 'all' | 'IN_PROGRESS' | 'UPCOMING' | 'COMPLETED'> = {
  ALL_COURSES: 'all',
  IN_PROGRESS_COURSES: 'IN_PROGRESS',
  UPCOMING_COURSES: 'UPCOMING',
  COMPLETED_COURSES: 'COMPLETED',
};

// GAP text từng sheet chưa port.
const PROGRAM_GAPS: Record<string, string> = {
  PD_SYLLABUS_MANA_ALL: 'syllabus app riêng (routingUrls.lms.PD_SYLLABUS_MANA_ALL).',
  PD_ATTENDANCE_GV: 'teacher-management/attendance-gv — attendance GV (listing + drill-down).',
  PD_FEEDBACK_GV: 'teacher-management/feedback — feedback HV về GV.',
  PD_NOTE_GV: 'teacher-management/note — GV note tổng hợp.',
  ALL_ASSIGNMENT:
    'assignment-management/all — tái dùng AssignmentConsole (/teacher/assignment) khi Captain wire.',
  TA_MANAGEMENT: 'assignment-management/manage-ta — tái dùng tab Quản lý TA của AssignmentConsole.',
  TEACHER_MANAGEMENT:
    'assignment-management/manage-teacher — tái dùng tab Quản lý teacher của AssignmentConsole.',
  ALL_FINAL_TEST:
    'final-test listing — tái dùng FinalTestWorkspace (/teacher/final-test) khi Captain wire.',
  TA_FINAL_TEST_MANAGEMENT: 'final-test teacher-statistic — tái dùng TeacherStatistic.',
  TEACHER_FINAL_TEST_MANAGEMENT: 'final-test ta-statistic — port riêng (chưa có ở wakii).',
  PD_LOG_WORK: 'log-work — quản lý hoạt động khác của GV.',
  PD_TEACHER_PROGRESS_MANAGEMENT:
    'teacher-progress-management — tiến độ GV (listing + teacher-detail).',
  PD_VIDEO_NORMAL_N_ROLLING: 'video-session-management/normal-rolling-courses.',
  PD_VIDEO_EXTRA: 'video-session-management/extra-courses.',
};

function SheetContent({ activeKey }: { activeKey: string }) {
  const status = STATUS_BY_KEY[activeKey];
  if (status) {
    return <CourseListing status={status} />;
  }
  if (activeKey === 'PD_TEACHER_PENALTY') {
    return <PenaltyTab />;
  }
  if (activeKey === 'PD_COURSE_REVIEW') {
    return <CourseReviewTab />;
  }
  if (activeKey === 'PD_TEACHER_REWARD') {
    return <RewardTab />;
  }
  const item = retrieveProgramMenuItems(activeKey, PROGRAM_MENUS);
  return (
    <GapPage
      title={item?.title ?? activeKey}
      gap={PROGRAM_GAPS[activeKey] ?? 'Chưa port trong đợt này — xem báo cáo story.'}
    />
  );
}

const WORKSPACE_CSS = `
.pdw-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.pdw-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.pdw-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.pdw-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.pdw-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.pdw-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.pdw-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.pdw-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.pdw-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.pdw-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.pdw-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.pdw-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.pdw-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.pdw-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.pdw-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.pdw-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.pdw-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.pdw-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

function Header({ activeItem }: { activeItem?: TeacherMenuItem }) {
  return (
    <header role="banner" className="pdw-ws-header">
      <div className="pdw-ws-logo">
        <img src={LOGO_URL} alt="logo" />
      </div>
      <div className="pdw-ws-right">
        <div className="pdw-ws-page-info">
          <span className="pdw-ws-page-title">{activeItem?.title}</span>
          {activeItem?.description && (
            <span className="pdw-ws-page-desc">{activeItem.description}</span>
          )}
        </div>
        <div className="pdw-ws-page-actions">
          <button type="button" className="pdw-ws-action-btn" aria-label="Thông báo">
            <Icon name="bell" size={18} />
          </button>
          <button type="button" className="pdw-ws-user" aria-label="Tài khoản program director">
            <span className="pdw-ws-avatar">PD</span>
          </button>
          {/* popover + confirm modal doltech — TODO auth (same AssignmentConsolePage) */}
          <button type="button" className="pdw-ws-logout">Đăng xuất</button>
        </div>
      </div>
    </header>
  );
}

interface ProgramWorkspaceProps {
  /** Override activeKey (mặc định derive từ location.pathname). */
  activeKey?: string;
}

export function ProgramWorkspace({ activeKey }: ProgramWorkspaceProps) {
  const location = useLocation();
  const resolvedKey = activeKey ?? resolveProgramActiveKey(location.pathname);
  const activeItem = retrieveProgramMenuItems(resolvedKey, PROGRAM_MENUS);

  return (
    <div className="pdw-ws" data-testid="program-workspace" data-active-key={resolvedKey}>
      <style>{WORKSPACE_CSS}</style>
      <style>{CD_SHARED_CSS + COURSE_LISTING_CSS + CONSOLE_CARD_CSS + PROGRAM_TABS_CSS}</style>
      <Header activeItem={activeItem} />
      <div className="pdw-ws-body">
        <div className="pdw-ws-sidebar">
          <TeacherSider items={PROGRAM_MENUS} activeItem={activeItem} />
        </div>
        <div className="pdw-ws-content">
          {PROGRAM_PORTED_SHEET_IDS.has(resolvedKey) ? (
            <SheetContent activeKey={resolvedKey} />
          ) : (
            <GapPage
              title={activeItem?.title ?? resolvedKey}
              gap={PROGRAM_GAPS[resolvedKey] ?? 'Chưa port trong đợt này — xem báo cáo story.'}
            />
          )}
        </div>
      </div>
    </div>
  );
}
