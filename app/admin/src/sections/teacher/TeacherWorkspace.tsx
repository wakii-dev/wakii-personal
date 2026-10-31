// TeacherWorkspace — port 1:1 doltech AdminTeacherLayoutStateful:
//   LayoutTeacher (grid rows 64px/1fr, body cols 264px/1fr, content scroll)
//   + HeaderTeacher (logo 264px cột + page-info + page-actions)
//   + SidebarTeacher (TeacherSider)
// Spec: libs/modules/src/lib/course-app-sheet/container/AdminTeacherLayoutStateful.tsx
//       libs/modules/src/lib/course-app-sheet/ui/{LayoutTeacher,HeaderTeacher}.tsx
//
// Geometry: shellGeometry (topbar 64 / sidebar 264) — mọi màu từ colorsV2.
// DEVIATION nhỏ: HeaderTeacher doltech có ButtonNotification + popover user với
// modal confirm logout — wakii admin chưa có auth/notification service nên render
// bell button + avatar + nút 'Đăng xuất' (wire auth TODO).
import { Icon } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import { retrieveTeacherMenuItems, TEACHER_MENUS, type TeacherMenuItem } from './fixture.js';
import { useTeacherHome } from './api.js';
import { TeacherSider } from './TeacherSider.js';
import { TeacherHome } from './TeacherHome.js';

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

/**
 * useTeacherMenu port — doltech gắn countedItems (badge) từ 2 query:
 * 'Bài chờ duyệt' (assignment waiting-approve) + 'Bài HV chờ chấm' final test.
 * Wakii: đếm từ aggregate teacher home (live hoặc fixture — cùng nguồn UI).
 */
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

// HeaderTeacher — topbar 64px, grid 264px/1fr, logo + page-info + actions -------
function HeaderTeacher({ activeItem }: { activeItem?: TeacherMenuItem }) {
  return (
    <header role="banner" className="tw-ws-header">
      <div className="tw-ws-logo">
        <img src={LOGO_URL} alt="logo" />
      </div>
      <div className="tw-ws-right">
        <div className="tw-ws-page-info">
          <span className="tw-ws-page-title">{activeItem?.title}</span>
          {activeItem?.description && (
            <span className="tw-ws-page-desc">{activeItem.description}</span>
          )}
        </div>
        <div className="tw-ws-page-actions">
          <button type="button" className="tw-ws-action-btn" aria-label="Thông báo">
            <Icon name="bell" size={18} />
          </button>
          <button type="button" className="tw-ws-user" aria-label="Tài khoản giáo viên">
            <span className="tw-ws-avatar">GV</span>
          </button>
          {/* popover + confirm modal doltech — TODO auth; render action trực tiếp */}
          <button type="button" className="tw-ws-logout">
            <Icon name="external-link" size={18} />
            Đăng xuất
          </button>
        </div>
      </div>
    </header>
  );
}

// CSS — layout teacher: rows 64px/1fr · body cols 264px/1fr (shellGeometry) -----
const workspaceCss = `
.tw-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.tw-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.tw-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.tw-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.tw-ws-content.no-padding { padding: 0; }
.tw-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.tw-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.tw-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.tw-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.tw-ws-page-info { display: grid; gap: 4px; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.tw-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.tw-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.tw-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.tw-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.tw-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.tw-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.tw-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.tw-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.tw-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

interface TeacherWorkspaceProps {
  /** activeKey — menu id active (doltech AdminTeacherLayoutStateful activeKey). */
  activeKey?: string;
  noContentPadding?: boolean;
}

/** AdminTeacherLayoutStateful — header + sidebar + content (children hoặc home). */
export function TeacherWorkspace({ activeKey = 'home', noContentPadding = false }: TeacherWorkspaceProps) {
  // Live-first (GET /api/lms/v1/teacher/home) — fail → fixture; data nuôi cả
  // menu badges (useTeacherMenu) lẫn home widgets.
  const { data, source, isPending } = useTeacherHome();
  const menus = withCountedItems(TEACHER_MENUS, {
    assignmentWaitingApprove: data.assignmentTask.waitingForApproveCount,
    finalTestWaitingMark: data.finalTestStatistic.waitingForMarkCount,
  });
  const activeItem = retrieveTeacherMenuItems(activeKey, menus);

  return (
    <div className="tw-ws">
      <style>{workspaceCss}</style>
      <HeaderTeacher activeItem={activeItem} />
      <div className="tw-ws-body">
        <div className="tw-ws-sidebar">
          <TeacherSider items={menus} activeItem={activeItem} />
        </div>
        <div className={`tw-ws-content${noContentPadding ? ' no-padding' : ''}`}>
          <TeacherHome data={data} source={source} isPending={isPending} />
        </div>
      </div>
    </div>
  );
}
