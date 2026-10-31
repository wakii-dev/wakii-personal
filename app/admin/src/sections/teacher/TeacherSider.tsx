// TeacherSider — port 1:1 doltech SidebarTeacher + SidebarLinkItem family
// (NormalLink / GroupLink / GroupItemLink / separator), spec:
//   libs/modules/src/lib/course-app-sheet/ui/sidebar/*.tsx
//   menu data: teacher/detail/menu/teacher-menu-items.tsx (fixture.ts)
// Behavior port: group top-level mở sẵn (expanded=true), group-item mở khi
// click/active-path, hover/active bg primary10 + chữ primary100, badge
// countedItems pill primary100, separator 1px gray20 margin 12px.
//
// DEVIATION icons: doltech dùng @doltech/icons SystemV2 — wakii không có bộ này;
// map gần đúng qua @wakii/ui-kit Icon (primeicons subset) + dot span cho
// IconSystemV2EssentialDotSmall. Màu/sizing giữ parity (16px, gray120/primary100).
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Icon, type IconName } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import type { TeacherMenuItem, TeacherMenuIcon } from './fixture.js';

const ICON_MAP: Record<TeacherMenuIcon, IconName | 'dot'> = {
  home: 'home',
  calendar: 'calendar',
  'log-work': 'check',
  course: 'folder',
  attendance: 'check-circle',
  'extra-assignment': 'pencil',
  ticket: 'ellipsis-h',
  assignment: 'copy',
  'final-test': 'file',
  feedback: 'check',
  note: 'pencil',
  supply: 'refresh',
  student: 'users',
  penalty: 'minus',
  reward: 'plus',
  'extra-weekend': 'clock',
  statistics: 'star',
  dot: 'dot',
};

function MenuIcon({ icon }: { icon?: TeacherMenuIcon }) {
  if (!icon) {
    return null;
  }
  if (ICON_MAP[icon] === 'dot') {
    return <span aria-hidden className="tw-sider-dot" />;
  }
  return <Icon name={ICON_MAP[icon] as IconName} size={16} />;
}

/** IconSystemV2ArrowDropdownArrowRight — xoay 90° khi expanded. */
function Chevron() {
  return (
    <span aria-hidden className="tw-sider-chevron">
      <Icon name="chevron-right" size={14} />
    </span>
  );
}

// NormalLink — link lá (icon + title + badge countedItems) --------------------
function NormalLink({ item, active }: { item: TeacherMenuItem; active: boolean }) {
  return (
    <div className={`tw-sider-link${active ? ' active' : ''}`}>
      {item.icon && (
        <span className="tw-sider-icon">
          <MenuIcon icon={item.icon} />
        </span>
      )}
      <Link to={item.path ?? '#'}>
        <span className="tw-sider-link-content">
          {item.title}
          {typeof item.countedItems === 'number' && (
            <span className="tw-sider-counted">{item.countedItems}</span>
          )}
        </span>
      </Link>
    </div>
  );
}

// GroupLink — group top-level ('Khóa học', 'Thống kê'), mở sẵn -----------------
function GroupLink({
  item,
  renderSub,
}: {
  item: TeacherMenuItem;
  renderSub: (sub: TeacherMenuItem) => React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(true);
  return (
    <div className={`tw-sider-group${expanded ? ' expanded' : ''}`}>
      <div
        role="button"
        tabIndex={0}
        className="tw-sider-group-header"
        onClick={() => setExpanded((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setExpanded((o) => !o);
          }
        }}
      >
        <Chevron />
        <span className="tw-sider-group-title">{item.title}</span>
      </div>
      {expanded && (item.subs?.length ?? 0) > 0 && (
        <div className="tw-sider-group-body">{item.subs?.map((sub) => renderSub(sub))}</div>
      )}
    </div>
  );
}

// GroupItemLink — item cấp 2 dưới group (icon + title ± subs expand/collapse) --
function GroupItemLink({
  item,
  activeItem,
}: {
  item: TeacherMenuItem;
  activeItem?: TeacherMenuItem;
}) {
  const location = useLocation();
  const isActive = activeItem?.id === item.id || Boolean(item.path && location.pathname.includes(item.path));
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const expanded = (selectedPath === null && isActive) || selectedPath === item.path;
  const hasSubs = (item.subs?.length ?? 0) > 0;

  const toggle = () => {
    if (!hasSubs) {
      return;
    }
    setSelectedPath((prev) => (prev === item.path ? 'NO_SELECTED' : (item.path ?? 'NO_SELECTED')));
  };

  return (
    <div className={`tw-sider-group${isActive ? ' active' : ''}`}>
      <div
        role={hasSubs ? 'button' : undefined}
        tabIndex={hasSubs ? 0 : undefined}
        className={`tw-sider-group-item-header${expanded ? ' expanded' : ''}`}
        onClick={toggle}
        onKeyDown={(e) => {
          if (hasSubs && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            toggle();
          }
        }}
      >
        <span className="tw-sider-icon">
          <MenuIcon icon={item.icon} />
        </span>
        {hasSubs ? (
          <>
            <span className="tw-sider-group-title">{item.title}</span>
            <Chevron />
          </>
        ) : (
          <Link to={item.path ?? '#'}>{item.title}</Link>
        )}
      </div>
      {hasSubs && expanded && (
        <div className="tw-sider-group-body">
          {item.subs?.map((sub) => (
            <NormalLink key={sub.id} item={sub} active={activeItem?.id === sub.id} />
          ))}
        </div>
      )}
    </div>
  );
}

// CSS — mọi màu từ colorsV2, geometry từ shellGeometry (không hardcode màu) ----
const siderCss = `
.tw-sider { padding: 20px 0; max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; }
.tw-sider-dot { width: 6px; height: 6px; border-radius: 50%; background: ${colorsV2.gray120}; display: inline-block; }
.tw-sider-icon { line-height: 0; color: ${colorsV2.gray120}; display: inline-flex; align-items: center; }
.tw-sider-link { color: ${colorsV2.gray180}; margin: 0 16px; cursor: pointer; padding: 12px 14px; display: flex; align-items: center; gap: 8px; border-radius: 8px; font-size: 14px; line-height: 20px; }
.tw-sider-link:hover, .tw-sider-link.active { font-weight: 600; background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
.tw-sider-link a { text-decoration: none; color: inherit; flex: 1; min-width: 0; }
.tw-sider-link-content { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.tw-sider-counted { padding: 2px 8px; background: ${colorsV2.primary100}; border-radius: 20px; color: ${colorsV2.white100}; font-size: 12px; line-height: 20px; font-weight: 600; }
.tw-sider-group { margin: 0 16px; }
.tw-sider-group-title { flex: 1; min-width: 0; }
.tw-sider-group-header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; cursor: pointer; border-radius: 8px; color: ${colorsV2.gray100}; font-size: 14px; line-height: 20px; }
.tw-sider-group-header:hover { font-weight: 600; background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
.tw-sider-group-item-header { display: flex; align-items: center; gap: 8px; padding: 12px 14px; cursor: pointer; border-radius: 8px; color: ${colorsV2.gray180}; font-size: 14px; line-height: 20px; }
.tw-sider-group-item-header a { text-decoration: none; color: inherit; flex: 1; min-width: 0; }
.tw-sider-group-item-header:hover { font-weight: 600; background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
.tw-sider-group-item-header:hover .tw-sider-icon { color: ${colorsV2.primary100}; }
.tw-sider-group.active > .tw-sider-group-item-header { color: ${colorsV2.primary100}; }
.tw-sider-group.active > .tw-sider-group-item-header .tw-sider-icon { color: ${colorsV2.primary100}; }
.tw-sider-group-body > div { margin: 0; }
.tw-sider-chevron { display: inline-flex; line-height: 0; color: ${colorsV2.gray100}; transition: transform 0.3s; }
.tw-sider-group-header.expanded .tw-sider-chevron, .tw-sider-group-item-header.expanded .tw-sider-chevron { transform: rotate(90deg); }
.tw-sider-group-header:hover .tw-sider-chevron, .tw-sider-group-item-header:hover .tw-sider-chevron { color: ${colorsV2.primary100}; }
.tw-sider-separator { height: 1px; background: ${colorsV2.gray20}; margin: 12px 0; }
`;

interface TeacherSiderProps {
  items: TeacherMenuItem[];
  activeItem?: TeacherMenuItem;
}

/** SidebarTeacher — render menu tree theo loại item (spec SidebarLinkItem switch). */
export function TeacherSider({ items, activeItem }: TeacherSiderProps) {
  const renderContent = (item: TeacherMenuItem): React.ReactNode => {
    switch (item.type) {
      case 'link':
        return <NormalLink key={item.id} item={item} active={activeItem?.id === item.id} />;
      case 'group':
        return <GroupLink key={item.id} item={item} renderSub={renderContent} />;
      case 'group-item':
        return <GroupItemLink key={item.id} item={item} activeItem={activeItem} />;
      case 'separator':
        return <div key={item.id} role="separator" className="tw-sider-separator" />;
      default:
        return <p key={item.id}>{`${item.type} is not supported`}</p>;
    }
  };

  return (
    <nav aria-label="Sidebar teacher" className="tw-sider" style={{ backgroundColor: colorsV2.white100 }}>
      <style>{siderCss}</style>
      {items.map((item) => renderContent(item))}
    </nav>
  );
}
