// StudentSider — sidebar trái LMS Student Dashboard (port StudentSideNavbar +
// SidebarMenuItemStudentViewFirst + useStudentDashboardLeftSidebarMenu doltech).
// Menu 1:1 nhãn doltech: Home / Courses / Room & schedule (nhóm main) — Test
// history / Certificates / Memory capsule / DOL Linearculture (nhóm footer;
// Linearculture giữ visible:false như doltech — có dữ liệu, không render).
// Route paths theo lmsStudentDashboardRoutingUrls doltech (/my-classes...).
import { useLocation, useNavigate } from 'react-router';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import {
  IconBookCourse,
  IconBulbIdea,
  IconCalendar,
  IconCertificate,
  IconHistory,
  IconHome,
  IconMemoryCapsule,
} from './lms-icons';
import { dolTextStyle } from './lms-tokens';

export interface LmsSiderMenuItem {
  id: string;
  label: string;
  path: string;
  /** doltech visible:false — có trong dữ liệu, không render. */
  visible: boolean;
}

export interface LmsSiderMenuGroup {
  id: 'main' | 'footer';
  items: LmsSiderMenuItem[];
}

/** Cấu trúc menu — 1:1 useStudentDashboardLeftSidebarMenu doltech (test neo đây). */
export const LMS_SIDEBAR_MENU_GROUPS: LmsSiderMenuGroup[] = [
  {
    id: 'main',
    items: [
      { id: 'home', label: 'Home', path: '/my-classes', visible: true },
      { id: 'courses', label: 'Courses', path: '/my-classes/courses', visible: true },
      { id: 'room-n-schedule', label: 'Room & schedule', path: '/my-classes/room-n-schedule', visible: true },
    ],
  },
  {
    id: 'footer',
    items: [
      { id: 'test-history', label: 'Test history', path: '/my-classes/test-history', visible: true },
      { id: 'certifications', label: 'Certificates', path: '/my-classes/certificates', visible: true },
      { id: 'yearbook', label: 'Memory capsule', path: '/my-classes/memories', visible: true },
      { id: 'linearculture', label: 'DOL Linearculture', path: '/my-classes/linear-culture', visible: false },
    ],
  },
];

const MENU_ICONS: Record<string, (props: { size?: number; color?: string }) => React.JSX.Element> = {
  home: IconHome,
  courses: IconBookCourse,
  'room-n-schedule': IconCalendar,
  'test-history': IconHistory,
  certifications: IconCertificate,
  yearbook: IconMemoryCapsule,
  linearculture: IconBulbIdea,
};

/** Một item menu — SidebarMenuItemStudentViewFirst doltech: pill trắng, hover
 * gray10, active primary10 + icon/text primary100, icon 20px, text regular/14-20. */
function StudentSiderItem({
  item,
  active,
  onClick,
}: {
  item: LmsSiderMenuItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = MENU_ICONS[item.id] ?? IconHome;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      data-testid={`lms-sider-item-${item.id}`}
      className="flex w-full cursor-pointer items-center rounded-2 border-none bg-transparent p-[12px_14px] text-left transition-colors hover:bg-[var(--lms-item-hover)]"
      style={
        {
          backgroundColor: active ? colorsV2.primary10 : 'transparent',
          // hover bg = colorsV2.gray10 (SidebarMenuItemStudentViewFirst doltech) —
          // qua CSS var vì theme Tailwind kit không có palette gray10
          '--lms-item-hover': colorsV2.gray10,
        } as React.CSSProperties
      }
    >
      <span style={{ marginRight: 12, color: active ? colorsV2.primary100 : colorsV2.gray120, display: 'flex' }}>
        <Icon size={20} />
      </span>
      <span style={{ ...dolTextStyle('regular/14-20', active ? 'primary100' : 'black100') }}>
        {item.label}
      </span>
    </button>
  );
}

export interface StudentSiderProps {
  /** Ghi đè path active (mặc định: so khớp useLocation.pathname). */
  activePath?: string;
  /** Bắt sự kiện navigate (mặc định: useNavigate().push). */
  onNavigate?: (path: string) => void;
}

/** Sidebar menu — 2 nhóm main/footer ngăn bằng LineDivider gray20 (doltech). */
export function StudentSider({ activePath, onNavigate }: StudentSiderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const current = activePath ?? location.pathname;

  return (
    <nav className="student-side-navbar h-full overflow-y-auto" aria-label="Menu học viên">
      {LMS_SIDEBAR_MENU_GROUPS.map((group, groupIndex) => (
        <div key={group.id} data-testid={`lms-sider-group-${group.id}`}>
          <div style={{ padding: groupIndex === 0 ? '20px 16px 12px' : '12px 16px', display: 'grid', rowGap: 4 }}>
            {group.items
              .filter((item) => item.visible)
              .map((item) => (
                <StudentSiderItem
                  key={item.id}
                  item={item}
                  active={current === item.path}
                  onClick={() => (onNavigate ? onNavigate(item.path) : navigate(item.path))}
                />
              ))}
          </div>
          {groupIndex < LMS_SIDEBAR_MENU_GROUPS.length - 1 && (
            <div style={{ height: 1, backgroundColor: colorsV2.gray20 }} aria-hidden="true" />
          )}
        </div>
      ))}
    </nav>
  );
}
