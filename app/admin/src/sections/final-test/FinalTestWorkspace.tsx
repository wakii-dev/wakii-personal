// FinalTestWorkspace — shell route /teacher/final-test/*, port AdminTeacherLayoutStateful
// với activeKey từng trang final-test (doltech app/lms-teacher/pages/final-test/*:
// mỗi page bọc getLayout activeKey riêng — overview/waiting-for-mark/in-marking/
// marked/request-re-submit/teacher-statistic):
//   header (logo 264px cột + page-info theo menu active + actions) — geometry/
//   màu mirror TeacherWorkspace (topbar 64 / sider 264, colorsV2); sider tái dùng
//   TeacherSider + TEACHER_MENUS (sections/teacher — KHÔNG sửa, chỉ import) với
//   badge 'Bài HV chờ chấm' từ mock queue (doltech: query listing pending).
// activeKey derive từ URL (sub-route /teacher/final-test/all|me/...) — Captain
// wire 1 route '/teacher/final-test/*' là đủ; prop activeKey override cho test.
import { useLocation } from 'react-router';
import { Icon } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import {
  TEACHER_MENUS,
  retrieveTeacherMenuItems,
  type TeacherMenuItem,
} from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { FINAL_TEST_QUEUE_ROWS } from '../../data/final-test-queues.js';
import { Overview } from './Overview.js';
import { WaitingForMark, InMarking, Marked, RequestReSubmit } from './Queues.js';
import { TeacherStatistic } from './TeacherStatistic.js';
import { FinalTestStyles } from './shared.js';

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

/** doltech getLayout activeKey ↔ sub-route (lms-teacher-routing.config). */
const ROUTE_ACTIVE_KEY: [subroute: string, activeKey: string][] = [
  ['/final-test/all/overview', 'tong_quan_final_test'],
  ['/final-test/all/waiting-for-mark', 'bai_hv_cho_cham_final_test'],
  ['/final-test/me/request-re-submit', 'bai_da_tra_lai_lop_cua_toi_final_test'],
  ['/final-test/me/in-marking', 'bai_dang_cham_lop_cua_toi_final_test'],
  ['/final-test/me/marked', 'bai_da_cham_lop_cua_toi_final_test'],
  ['/final-test/all/teacher-statistic', 'quan_ly_teacher_final_test'],
];

export type FinalTestActiveKey = (typeof ROUTE_ACTIVE_KEY)[number][1];

export function resolveActiveKey(pathname: string): FinalTestActiveKey {
  for (const [subroute, activeKey] of ROUTE_ACTIVE_KEY) {
    if (pathname.includes(subroute)) {
      return activeKey as FinalTestActiveKey;
    }
  }
  return 'tong_quan_final_test';
}

/** Badge 'Bài HV chờ chấm' — doltech đếm từ listing pending; wakii mock queue. */
function withFinalTestCounts(menus: TeacherMenuItem[]): TeacherMenuItem[] {
  const pendingCount = FINAL_TEST_QUEUE_ROWS['waiting-for-mark'].length;
  return menus.map((item) => ({
    ...item,
    subs: item.subs?.map((sub) => ({
      ...sub,
      subs: sub.subs?.map((leaf) =>
        leaf.id === 'bai_hv_cho_cham_final_test' ? { ...leaf, countedItems: pendingCount } : leaf,
      ),
    })),
  }));
}

/** Nội dung theo activeKey — 6 trang ported (overview + 4 queue + stats). */
function FinalTestContent({ activeKey }: { activeKey: FinalTestActiveKey }) {
  switch (activeKey) {
    case 'bai_hv_cho_cham_final_test':
      return <WaitingForMark />;
    case 'bai_dang_cham_lop_cua_toi_final_test':
      return <InMarking />;
    case 'bai_da_cham_lop_cua_toi_final_test':
      return <Marked />;
    case 'bai_da_tra_lai_lop_cua_toi_final_test':
      return <RequestReSubmit />;
    case 'quan_ly_teacher_final_test':
      return <TeacherStatistic />;
    case 'tong_quan_final_test':
    default:
      return <Overview />;
  }
}

// HeaderTeacher mirror — geometry (64/264) + màu colorsV2, markup như
// TeacherWorkspace (port 1:1 HeaderTeacher doltech).
const workspaceCss = `
.ftl-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.ftl-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.ftl-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.ftl-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.ftl-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.ftl-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.ftl-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.ftl-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.ftl-ws-page-info { display: grid; grid-template-columns: max-content max-content; align-items: center; gap: 16px; }
.ftl-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.blackAlpha100}; }
.ftl-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.ftl-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.ftl-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.ftl-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.ftl-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.ftl-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.ftl-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.ftl-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

function HeaderTeacher({ activeItem }: { activeItem?: TeacherMenuItem }) {
  return (
    <header role="banner" className="ftl-ws-header">
      <div className="ftl-ws-logo">
        <img src={LOGO_URL} alt="logo" />
      </div>
      <div className="ftl-ws-right">
        <div className="ftl-ws-page-info">
          <span className="ftl-ws-page-title">{activeItem?.title}</span>
          {activeItem?.description && <span className="ftl-ws-page-desc">{activeItem.description}</span>}
        </div>
        <div className="ftl-ws-page-actions">
          <button type="button" className="ftl-ws-action-btn" aria-label="Thông báo">
            <Icon name="bell" size={18} />
          </button>
          <button type="button" className="ftl-ws-user" aria-label="Tài khoản giáo viên">
            <span className="ftl-ws-avatar">GV</span>
          </button>
          {/* popover + confirm modal doltech — TODO auth; render action trực tiếp */}
          <button type="button" className="ftl-ws-logout">
            <Icon name="external-link" size={18} />
            Đăng xuất
          </button>
        </div>
      </div>
    </header>
  );
}

interface FinalTestWorkspaceProps {
  /** Override activeKey (mặc định derive từ location.pathname). */
  activeKey?: FinalTestActiveKey;
}

/**
 * AdminTeacherLayoutStateful cho final-test console: header + TeacherSider +
 * content switch theo sub-route. Menu còn lại (Tất cả bài test / lớp của tôi,
 * Quản lý TA, Quản lý theo course) chưa port — route vào vẫn thấy shell +
 * Tổng quan (default), báo story sau.
 */
export function FinalTestWorkspace({ activeKey }: FinalTestWorkspaceProps) {
  const location = useLocation();
  const resolvedKey = activeKey ?? resolveActiveKey(location.pathname);
  const menus = withFinalTestCounts(TEACHER_MENUS);
  const activeItem = retrieveTeacherMenuItems(resolvedKey, menus);

  return (
    <div className="ftl-ws" data-testid="final-test-workspace" data-active-key={resolvedKey}>
      <style>{workspaceCss}</style>
      <FinalTestStyles />
      <HeaderTeacher activeItem={activeItem} />
      <div className="ftl-ws-body">
        <div className="ftl-ws-sidebar">
          <TeacherSider items={menus} activeItem={activeItem} />
        </div>
        <div className="ftl-ws-content">
          <FinalTestContent activeKey={resolvedKey} />
        </div>
      </div>
    </div>
  );
}
