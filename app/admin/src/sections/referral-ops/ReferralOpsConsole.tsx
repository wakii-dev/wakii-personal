// ReferralOpsConsole — port 1:1 doltech referral-admin console:
//   ① Định danh tài khoản    (identity-card/{waiting-for-approval,rejected,approved})
//   ② Yêu cầu rút tiền       (withdrawal-request/{pending,transferred,complaint,
//                             payment-account-invalid,completed,all})
//   ③ Chương trình giới thiệu (program/{program-management,user-group-management})
//   ④ Hành vi đáng ngờ        (suspicious-activity/{by-ec,by-user})
// Outer tabs = group menu doltech; sub-tab pill trong từng area = page lá (menuId =
// activeKey getLayout từng page — data/referral-ops-menus.ts).
//
// Shell: page tự chứa header + sider (mirror CsOpsConsolePage, prefix riêng
// `rfo-ws-*`); sider tái dùng TeacherSider + retrieveTeacherMenuItems
// (sections/teacher — import, KHÔNG sửa) với REFERRAL_OPS_MENUS. Bảng tái dùng
// StandardTable + CELLS_CSS (sections/assignment — import, KHÔNG sửa). Route đích
// Captain wire (App.tsx không đụng).
import { useState } from 'react';
import { Icon, Tabs } from '@wakii/ui-kit';
import { colorsV2, shellGeometry } from '@wakii/fe-shared/dol-theme';
import { REFERRAL_OPS_MENUS } from '../../data/referral-ops-menus.js';
import { CELLS_CSS } from '../assignment/cells.js';
import { STANDARD_TABLE_CSS } from '../assignment/StandardTable.js';
import { retrieveTeacherMenuItems } from '../teacher/fixture.js';
import { TeacherSider } from '../teacher/TeacherSider.js';
import { KycArea, KYC_TABS_CSS, type KycSubKey } from './KycTabs.js';
import { WithdrawalArea, WITHDRAWAL_TABS_CSS, type WithdrawalSubKey } from './WithdrawalTabs.js';
import { SuspiciousArea, SUSPICIOUS_TABS_CSS, type SuspiciousSubKey } from './SuspiciousTabs.js';
import { ProgramArea, PROGRAM_TABS_CSS, type ProgramSubKey } from './ProgramTabs.js';

// ─── Outer tab → doltech menu group ─────────────────────────────────────────────────

export const REFERRAL_OPS_AREAS = [
  { key: 'identity', label: 'Định danh tài khoản', groupId: 'identity_account_management' },
  { key: 'withdrawal', label: 'Yêu cầu rút tiền', groupId: 'withdrawal_request' },
  { key: 'program', label: 'Chương trình giới thiệu', groupId: 'program' },
  { key: 'suspicious', label: 'Hành vi đáng ngờ', groupId: 'suspicious_activity' },
] as const;

export type ReferralOpsAreaKey = (typeof REFERRAL_OPS_AREAS)[number]['key'];

export const REFERRAL_OPS_DEFAULT_MENU_ID = 'waiting_for_approval_identify_account_management';

function findAreaByMenuId(menuId: string): { area: ReferralOpsAreaKey; group: string } {
  const group = REFERRAL_OPS_MENUS.find(
    (g) => g.id && g.subs?.some((s) => s.id === menuId),
  );
  const matched = REFERRAL_OPS_AREAS.find((a) => a.groupId === group?.id);
  return {
    area: matched?.key ?? 'identity',
    group: group?.id ?? 'identity_account_management',
  };
}

// ─── Console (outer tabs + area listing) ────────────────────────────────────────────

interface ReferralOpsConsoleProps {
  /** Controlled menuId đồng bộ header/sider page shell; bỏ → mặc định KYC chờ duyệt. */
  menuId?: string;
  onMenuIdChange?: (menuId: string) => void;
}

export function ReferralOpsConsole({ menuId, onMenuIdChange }: ReferralOpsConsoleProps) {
  const [innerMenuId, setInnerMenuId] = useState<string>(REFERRAL_OPS_DEFAULT_MENU_ID);
  const currentMenuId = menuId ?? innerMenuId;
  const { area } = findAreaByMenuId(currentMenuId);

  const changeMenuId = (next: string) => {
    setInnerMenuId(next);
    onMenuIdChange?.(next);
  };

  return (
    <div className="rfo-console" data-testid="referral-ops-console">
      <Tabs
        items={REFERRAL_OPS_AREAS.map((a) => ({
          key: a.key,
          label: a.label,
          children: renderArea(a.key, currentMenuId, changeMenuId),
        }))}
        activeKey={area}
        onChange={(key) => {
          // Đổi area → sub đầu tiên của group (doltech: group không active, leaf active).
          const groupId = REFERRAL_OPS_AREAS.find((x) => x.key === key)?.groupId;
          const firstSub = REFERRAL_OPS_MENUS.find((g) => g.id === groupId)?.subs?.[0];
          if (firstSub) {
            changeMenuId(firstSub.id);
          }
        }}
      />
    </div>
  );
}

function renderArea(
  key: ReferralOpsAreaKey,
  menuId: string,
  onChange: (menuId: string) => void,
): React.ReactNode {
  switch (key) {
    case 'identity':
      return <KycArea activeKey={menuId as KycSubKey} onSubChange={onChange} />;
    case 'withdrawal':
      return <WithdrawalArea activeKey={menuId as WithdrawalSubKey} onSubChange={onChange} />;
    case 'program':
      return <ProgramArea activeKey={menuId as ProgramSubKey} onSubChange={onChange} />;
    case 'suspicious':
      return <SuspiciousArea activeKey={menuId as SuspiciousSubKey} onSubChange={onChange} />;
    default:
      return null;
  }
}

// ─── CSS — console + shell (mọi màu từ colorsV2, geometry từ shellGeometry) ─────────

const CONSOLE_CSS = `
.rfo-console { display: grid; gap: 24px; min-width: 0; }
.rfo-console [role='tabpanel'] { background: ${colorsV2.white100}; border-radius: 12px; padding: 16px 20px 20px; }
.rfo-footer-count { font-size: 13px; line-height: 20px; color: ${colorsV2.gray120}; }
`;

const SHELL_CSS = `
.rfo-ws { display: grid; grid-template-rows: ${shellGeometry.topbarHeight}px 1fr; height: 100%; min-height: 100vh; background-color: ${colorsV2.neutral10}; }
.rfo-ws-body { display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); }
.rfo-ws-sidebar { background-color: ${colorsV2.white100}; border-right: 1px solid ${colorsV2.gray20}; }
.rfo-ws-content { max-height: calc(100vh - ${shellGeometry.topbarHeight}px); overflow: auto; padding: 32px 32px 60px; }
.rfo-ws-header { height: ${shellGeometry.topbarHeight}px; background-color: ${colorsV2.white100}; border-bottom: 1px solid ${colorsV2.gray20}; display: grid; grid-template-columns: ${shellGeometry.sidebarWidth}px minmax(0, 1fr); align-items: center; }
.rfo-ws-logo { padding: 12px 20px; border-right: 1px solid ${colorsV2.gray20}; display: flex; align-items: center; }
.rfo-ws-logo img { width: 110px; height: 40px; object-fit: contain; }
.rfo-ws-right { width: 100%; border-left: 1px solid ${colorsV2.gray20}; padding: 12px 32px; display: grid; grid-template-columns: minmax(0, 1fr) max-content; align-items: center; }
.rfo-ws-page-info { display: grid; align-items: center; grid-template-columns: max-content max-content; gap: 16px; }
.rfo-ws-page-title { font-size: 18px; line-height: 24px; font-weight: 600; color: ${colorsV2.black100}; }
.rfo-ws-page-desc { font-size: 14px; line-height: 20px; font-weight: 500; color: ${colorsV2.gray120}; }
.rfo-ws-page-actions { display: grid; gap: 12px; grid-auto-flow: column; grid-auto-columns: max-content; align-items: center; }
.rfo-ws-action-btn { width: 40px; height: 40px; border: none; background: none; cursor: pointer; color: ${colorsV2.gray120}; border-radius: 8px; display: inline-flex; align-items: center; justify-content: center; }
.rfo-ws-action-btn:hover { background-color: ${colorsV2.neutral10}; color: ${colorsV2.gray180}; }
.rfo-ws-user { border: none; background: none; cursor: pointer; padding: 0; }
.rfo-ws-avatar { width: 36px; height: 36px; border-radius: 50%; background: ${colorsV2.blue10}; color: ${colorsV2.blue100}; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; }
.rfo-ws-logout { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; cursor: pointer; font-size: 14px; line-height: 20px; color: ${colorsV2.gray120}; padding: 8px 10px; border-radius: 8px; }
.rfo-ws-logout:hover { background-color: ${colorsV2.primary10}; color: ${colorsV2.primary100}; }
`;

// ─── ReferralOpsConsolePage — route target /referral-ops (Captain wire) ──────────────

const LOGO_URL =
  'https://gqefcpylonobj.vcdn.cloud/directus-upload/1bf7462a-c8a9-4f12-8bad-8748c79d6bd9.png';

export function ReferralOpsConsolePage() {
  const [menuId, setMenuId] = useState<string>(REFERRAL_OPS_DEFAULT_MENU_ID);
  const activeItem = retrieveTeacherMenuItems(menuId, REFERRAL_OPS_MENUS);

  return (
    <div className="rfo-ws" data-testid="referral-ops-page">
      <style>
        {SHELL_CSS +
          CONSOLE_CSS +
          CELLS_CSS +
          STANDARD_TABLE_CSS +
          KYC_TABS_CSS +
          WITHDRAWAL_TABS_CSS +
          SUSPICIOUS_TABS_CSS +
          PROGRAM_TABS_CSS}
      </style>
      <header role="banner" className="rfo-ws-header">
        <div className="rfo-ws-logo">
          <img src={LOGO_URL} alt="logo" />
        </div>
        <div className="rfo-ws-right">
          <div className="rfo-ws-page-info">
            <span className="rfo-ws-page-title">{activeItem?.title}</span>
            {activeItem?.description && (
              <span className="rfo-ws-page-desc">{activeItem.description}</span>
            )}
          </div>
          <div className="rfo-ws-page-actions">
            <button type="button" className="rfo-ws-action-btn" aria-label="Thông báo">
              <Icon name="bell" size={18} />
            </button>
            <button type="button" className="rfo-ws-user" aria-label="Tài khoản Admin Referral">
              <span className="rfo-ws-avatar">AR</span>
            </button>
            {/* popover + confirm modal doltech — TODO auth (same CsOpsConsolePage) */}
            <button type="button" className="rfo-ws-logout">
              Đăng xuất
            </button>
          </div>
        </div>
      </header>
      <div className="rfo-ws-body">
        <div className="rfo-ws-sidebar">
          <TeacherSider items={REFERRAL_OPS_MENUS} activeItem={activeItem} />
        </div>
        <div className="rfo-ws-content">
          <ReferralOpsConsole menuId={menuId} onMenuIdChange={setMenuId} />
        </div>
      </div>
    </div>
  );
}
