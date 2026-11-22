// ReferralSider — sidebar trái Referral user portal (port SidebarReferralUser +
// LayoutReferralUser sidebar slot + referral-user-menu-items doltech).
//
// MENU PARITY doltech (useReferralUserMenuItems):
//   tong_quan_referral "Tổng quan Referral"  → /manage/referral-overview
//   quan_ly_tien_thuong "Quản lý tiền thưởng" → /manage/referral-redemption
//   chuong_trinh_va_chinh_sach "Chương trình và chính sách" → /manage/policies
//   thong_tin_ve_dol "Thông tin về DOL" → /manage/about-dol
// Wakii re-root về /referral/* (coordinator wire). My profile ("Thông tin tài
// khoản", /manage/my-profile doltech — vào qua AccountButtonSidebar dưới đáy
// sidebar) được thêm LÊN MENU footer theo contract HOI-12 (sider items: Referral
// overview / Redemption / My profile + footer items) — AccountButtonSidebar vẫn
// giữ 1:1 ở đáy. Item style: SidebarLinkItem doltech — margin 0 16px, padding
// 12px 14px, icon 20 gap 8, radius 8; hover/active: bg primary10 + primary100 +
// weight 600.
import { useLocation, useNavigate } from 'react-router';
import { colorsV2, dolTextStyle, flexGap } from './referral-tokens';
import {
  IconArrowRight,
  IconCashCoins,
  IconInfoOutline,
  IconShare,
  IconUserAddUser,
  IconUserProfile,
} from './referral-icons';

export type ReferralMenuIcon = (props: { size?: number }) => React.JSX.Element;

export interface ReferralSiderMenuItem {
  id: string;
  label: string;
  path: string;
  icon: ReferralMenuIcon;
}

export interface ReferralSiderMenuGroup {
  id: 'main' | 'footer';
  items: ReferralSiderMenuItem[];
}

/** Cấu trúc menu — neo contract test (parity referral-user-menu-items doltech). */
export const REFERRAL_MENU_GROUPS: ReferralSiderMenuGroup[] = [
  {
    id: 'main',
    items: [
      {
        id: 'tong_quan_referral',
        label: 'Tổng quan Referral',
        path: '/referral',
        icon: IconUserAddUser,
      },
      {
        id: 'quan_ly_tien_thuong',
        label: 'Quản lý tiền thưởng',
        path: '/referral/redemption',
        icon: IconCashCoins,
      },
    ],
  },
  {
    id: 'footer',
    items: [
      {
        id: 'thong_tin_tai_khoan',
        label: 'Thông tin tài khoản',
        path: '/referral/profile',
        icon: IconUserProfile,
      },
      {
        id: 'chuong_trinh_va_chinh_sach',
        label: 'Chương trình và chính sách',
        path: '/referral/policies',
        icon: IconInfoOutline,
      },
      {
        id: 'thong_tin_ve_dol',
        label: 'Thông tin về DOL',
        path: '/referral/about-dol',
        icon: IconShare,
      },
    ],
  },
];

/** SidebarLinkItem doltech (type link — NormalLink): pill, hover/active primary10. */
function ReferralSiderItem({
  item,
  active,
  onClick,
}: {
  item: ReferralSiderMenuItem;
  active: boolean;
  onClick: () => void;
}) {
  const Icon = item.icon;
  const cls = active ? 'active' : '';
  return (
    <button
      type="button"
      data-testid={`referral-sider-item-${item.id}`}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={`sidebar-item--link ${cls}`}
      style={{
        ...flexGap(8),
        alignItems: 'center',
        cursor: 'pointer',
        border: 'none',
        textAlign: 'left',
        width: 'calc(100% - 32px)',
        margin: '0 16px',
        padding: '12px 14px',
        borderRadius: 8,
        backgroundColor: active ? colorsV2.primary10 : 'transparent',
        color: active ? colorsV2.primary100 : colorsV2.gray180,
        fontWeight: active ? 600 : 400,
        fontSize: 14,
        lineHeight: '20px',
      }}
    >
      <span className="icon-wrapper" style={{ display: 'flex', color: 'inherit' }}>
        <Icon size={20} />
      </span>
      {item.label}
    </button>
  );
}

/** DolLogoUserReferral port — logo DOL + tagline referral, đầu sidebar. */
function DolLogoReferral() {
  return (
    <div style={{ padding: '20px 16px 12px', ...flexGap(10), alignItems: 'center' }}>
      <svg viewBox="0 0 24 24" width={26} height={26} aria-hidden="true" fill={colorsV2.primary100}>
        <path d="M3 9.2 12 5.5l9 3.7-9 3.7-9-3.7Z" />
        <path d="M7 11.6v4.2c0 1.4 2.2 2.7 5 2.7s5-1.3 5-2.7v-4.2l-5 2-5-2Z" />
      </svg>
      <span>
        <span
          style={{
            display: 'block',
            ...dolTextStyle('semi-bold/16-24', 'black100'),
            letterSpacing: '-0.01em',
          }}
        >
          DOL <span style={{ color: colorsV2.primary100 }}>English</span>
        </span>
        <span style={{ ...dolTextStyle('semi-bold/12-16', 'gray120') }}>Referral</span>
      </span>
    </div>
  );
}

/** AccountButtonSidebar port — avatar + tên + "Thông tin tài khoản" + arrow. */
function AccountButtonSidebar({
  name,
  onViewProfileClick,
}: {
  name?: string;
  onViewProfileClick?: () => void;
}) {
  if (!name) return null;
  return (
    <button
      type="button"
      data-testid="referral-sider-account-button"
      onClick={onViewProfileClick}
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto minmax(0, 1fr) auto',
        alignItems: 'center',
        gap: 12,
        width: '100%',
        padding: '16px 24px',
        border: 'none',
        borderTop: `1px solid ${colorsV2.gray20}`,
        backgroundColor: 'transparent',
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 32,
          height: 32,
          borderRadius: '50%',
          backgroundColor: colorsV2.primary10,
          color: colorsV2.primary100,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          ...dolTextStyle('semi-bold/14-20'),
        }}
      >
        {name.slice(0, 1).toUpperCase()}
      </span>
      <span style={{ minWidth: 0 }}>
        <span
          style={{
            display: 'block',
            ...dolTextStyle('semi-bold/14-20', 'gray180'),
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {name}
        </span>
        <span style={{ ...dolTextStyle('semi-bold/12-16', 'gray120') }}>Thông tin tài khoản</span>
      </span>
      <span style={{ color: colorsV2.gray100, display: 'flex' }}>
        <IconArrowRight size={18} />
      </span>
    </button>
  );
}

export interface ReferralSiderProps {
  /** Ghi đè path active (mặc định: so khớp useLocation.pathname). */
  activePath?: string;
  /** Bắt navigate — ReferralPortalPage route nội bộ bằng state. */
  onNavigate?: (path: string) => void;
  /** Thông tin user footer (AccountButtonSidebar doltech). */
  userInfo?: { name?: string; avatarUrl?: string };
}

export function ReferralSider({ activePath, onNavigate, userInfo }: ReferralSiderProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const current = activePath ?? location.pathname;
  const go = (path: string) => (onNavigate ? onNavigate(path) : navigate(path));

  return (
    <nav
      aria-label="Menu referral"
      style={{
        height: '100%',
        display: 'grid',
        gridTemplateRows: 'auto minmax(0, 1fr) auto',
        backgroundColor: colorsV2.white100,
      }}
    >
      <DolLogoReferral />
      <div style={{ padding: '0 0 16px', overflowY: 'auto' }}>
        {REFERRAL_MENU_GROUPS.map((group, groupIndex) => (
          <div key={group.id} data-testid={`referral-sider-group-${group.id}`}>
            <div style={{ padding: groupIndex === 0 ? '0 0 4px' : '12px 0 4px', display: 'grid', rowGap: 4 }}>
              {group.items.map((item) => (
                <ReferralSiderItem
                  key={item.id}
                  item={item}
                  active={current === item.path}
                  onClick={() => go(item.path)}
                />
              ))}
            </div>
            {groupIndex < REFERRAL_MENU_GROUPS.length - 1 && (
              <div
                style={{ height: 1, margin: '12px 16px', backgroundColor: colorsV2.gray20 }}
                aria-hidden="true"
              />
            )}
          </div>
        ))}
      </div>
      <AccountButtonSidebar
        name={userInfo?.name}
        onViewProfileClick={() => go('/referral/profile')}
      />
    </nav>
  );
}
