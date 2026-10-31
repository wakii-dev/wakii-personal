// MarkingConsole — port 1:1 doltech marking tools (2 app gộp 1 console, pattern
// CsOpsConsole — sections/cs-ops import-style):
//   ① Entrance marking queue (entrance-test-v2 test-marker: waiting-for-mark · marking ·
//      marked — 3 queue trong 1 tab qua Segmented + Drawer chấm part/skill)
//   ② Manage by company (entrance-test-v2 manage-by-company/[company] — overall + all-tests
//      theo công ty đối tác)
//   ③ Mid-final AI marking (mid-final-test — AI streaming marking mock + GV override).
// Tab labels/menuId = menu doltech (tatmMenu + route param company + mid-final-test).
//
// Shell: page tự chứa header + sider (mirror CsOpsConsolePage, prefix riêng `mk-ws-*`);
// sider tái dùng TeacherSider + retrieveTeacherMenuItems (sections/teacher — import,
// KHÔNG sửa) với MARKING_MENUS. Bảng tái dùng StandardTable + CELLS_CSS (sections/
// assignment — import, KHÔNG sửa). Route đích Captain wire (App.tsx không đụng).
import { useState } from 'react';
import { Icon, Tabs } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import { MARKING_MENUS } from '../../data/marking-menus.js';
import { retrieveTeacherMenuItems } from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { CELLS_CSS } from '../assignment/cells.js';
import { STANDARD_TABLE_CSS } from '../assignment/StandardTable.js';
import {
  ENTRANCE_QUEUE_TAB_CSS,
  EntranceQueueTab,
} from './EntranceQueueTab.js';
import {
  MANAGE_COMPANY_TAB_CSS,
  ManageByCompanyTab,
} from './ManageByCompanyTab.js';
import { AI_MARKING_TAB_CSS, AiMarkingTab } from './AiMarkingTab.js';
import { MARKING_CELLS_CSS } from './cells.js';

// ─── Tab → doltech menu id (getLayout activeKey từng page) ───────────────────────────

export const MARKING_TABS = [
  {
    key: 'entrance-queue',
    label: 'Entrance marking queue',
    menuId: 'USER_ENTRANCE_WFM',
  },
  {
    key: 'manage-by-company',
    label: 'Manage by company',
    menuId: 'manage_by_company_overall',
  },
  {
    key: 'ai-marking',
    label: 'Mid-final AI marking',
    menuId: 'mid_final_test_ai_marking',
  },
] as const;

export type MarkingTabKey = (typeof MARKING_TABS)[number]['key'];

// ─── Console (tab bar + listing) ─────────────────────────────────────────────────────

interface MarkingConsoleProps {
  /** Controlled (page shell sync sider/header); bỏ → tự quản state nội bộ. */
  activeKey?: MarkingTabKey;
  onTabChange?: (key: MarkingTabKey) => void;
}

export function MarkingConsole({ activeKey, onTabChange }: MarkingConsoleProps) {
  const [innerKey, setInnerKey] = useState<MarkingTabKey>('entrance-queue');
  const currentKey = activeKey ?? innerKey;

  return (
    <div className="mk-console" data-testid="marking-console">
      <Tabs
        items={MARKING_TABS.map((tab) => ({
          key: tab.key,
          label: tab.label,
          children: renderTab(tab.key),
        }))}
        activeKey={currentKey}
        onChange={(key) => {
          setInnerKey(key as MarkingTabKey);
          onTabChange?.(key as MarkingTabKey);
        }}
      />
    </div>
  );
}

function renderTab(key: MarkingTabKey): React.ReactNode {
  switch (key) {
    case 'entrance-queue':
      return <EntranceQueueTab />;
    case 'manage-by-company':
      return <ManageByCompanyTab />;
    case 'ai-marking':
      return <AiMarkingTab />;
    default:
      return null;
  }
}

// ─── CSS — console + shell (mọi màu từ colorsV2, geometry từ shellGeometry) ──────────

const CONSOLE_CSS = `
.mk-console { display: grid; gap: 24px; min-width: 0; }
.mk-console > .mk-console-card, .mk-console [role='tabpanel'] > * { min-width: 0; }
`;

const SHELL_CSS = `
.mk-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.mk-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.mk-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.mk-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.mk-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.mk-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.mk-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.mk-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.mk-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.mk-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.mk-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.mk-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.mk-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.mk-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.mk-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.mk-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.mk-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.mk-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

// ─── MarkingConsolePage — route target /marking (Captain wire) ───────────────────────

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

export function MarkingConsolePage() {
  const [activeTab, setActiveTab] = useState<MarkingTabKey>('entrance-queue');
  const activeMenuId =
    MARKING_TABS.find((t) => t.key === activeTab)?.menuId ?? 'USER_ENTRANCE_WFM';
  const activeItem = retrieveTeacherMenuItems(activeMenuId, MARKING_MENUS);

  return (
    <div className="mk-ws" data-testid="marking-page">
      <style>
        {SHELL_CSS +
          CONSOLE_CSS +
          CELLS_CSS +
          STANDARD_TABLE_CSS +
          MARKING_CELLS_CSS +
          ENTRANCE_QUEUE_TAB_CSS +
          MANAGE_COMPANY_TAB_CSS +
          AI_MARKING_TAB_CSS}
      </style>
      <header role="banner" className="mk-ws-header">
        <div className="mk-ws-logo">
          <img src={LOGO_URL} alt="logo" />
        </div>
        <div className="mk-ws-right">
          <div className="mk-ws-page-info">
            <span className="mk-ws-page-title">{activeItem?.title}</span>
            {activeItem?.description && (
              <span className="mk-ws-page-desc">{activeItem.description}</span>
            )}
          </div>
          <div className="mk-ws-page-actions">
            <button type="button" className="mk-ws-action-btn" aria-label="Thông báo">
              <Icon name="bell" size={18} />
            </button>
            <button type="button" className="mk-ws-user" aria-label="Tài khoản TA/TM">
              <span className="mk-ws-avatar">TA</span>
            </button>
            <button type="button" className="mk-ws-logout">
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <div className="mk-ws-body">
        <div className="mk-ws-sidebar">
          <TeacherSider items={MARKING_MENUS} activeItem={activeItem} />
        </div>
        <div className="mk-ws-content">
          <MarkingConsole activeKey={activeTab} onTabChange={setActiveTab} />
        </div>
      </div>
    </div>
  );
}
