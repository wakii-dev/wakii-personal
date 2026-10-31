// DashboardHeader — topbar LMS Student Dashboard (port LmsStudentDashboardHeader
// + NavbarOfflineCourseStudentViewContentDashboard + UserCardNotification doltech):
// hamburger (mobile, mở Drawer chứa user card + notification + menu) · logo DOL ·
// bell + avatar dropdown (Thông tin cá nhân / Đăng xuất → modal confirm).
//
// User: redux session slice (pattern NavBar — useAppSelector s.session.user);
// userProfile từ LMS dashboard (api/lms) override tên/avatar khi có.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Avatar, Drawer, Dropdown, Modal } from '@wakii/ui-kit';
import { colorsV2 } from '@wakii/fe-shared/dol-theme';
import { useAppDispatch, useAppSelector } from '../../auth/store';
import { logoutSession } from '../../auth/session-slice';
import type { LmsUserProfile } from '../../api/lms';
import {
  IconBell,
  IconChevronRight,
  IconExit,
  IconInfoUser,
  IconMenuBars,
} from './lms-icons';
import { dolTextStyle, flexGap, verticalSpace } from './lms-tokens';
import { StudentSider } from './StudentSider';

/** Logo DOL English (parity DolLogoIeltsSatJunior — wordmark + cap màu primary). */
function DolWordmark() {
  return (
    <span className="flex items-center" style={{ ...flexGap(8) }} aria-label="DOL English">
      <svg viewBox="0 0 24 24" width={22} height={22} aria-hidden="true" fill={colorsV2.primary100}>
        <path d="M3 9.2 12 5.5l9 3.7-9 3.7-9-3.7Z" />
        <path d="M7 11.6v4.2c0 1.4 2.2 2.7 5 2.7s5-1.3 5-2.7v-4.2l-5 2-5-2Z" />
        <path d="M20.4 9.6v5.1" stroke={colorsV2.primary100} strokeWidth={1.6} strokeLinecap="round" />
      </svg>
      <span style={{ ...dolTextStyle('semi-bold/16-24', 'black100'), letterSpacing: '-0.01em' }}>
        DOL <span style={{ color: colorsV2.primary100 }}>English</span>
      </span>
    </span>
  );
}

/** ModalConfirmLmsStudentLogout parity — confirm trước khi logout. */
function ConfirmLogoutModal({
  open,
  user,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  user: { name?: string; email?: string };
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      title="Xác nhận đăng xuất"
      okText="Đăng xuất"
      cancelText="Huỷ"
      danger
      onOk={onConfirm}
      onCancel={onCancel}
    >
      <div style={{ ...verticalSpace(8), alignItems: 'center' }}>
        <Avatar size={40}>{user.name?.charAt(0)?.toUpperCase() ?? '?'}</Avatar>
        <p style={dolTextStyle('semi-bold/16-24', 'gray180')}>
          {user.name ?? user.email ?? 'Bạn'}
        </p>
        {user.email && <p style={dolTextStyle('regular/14-20', 'gray120')}>{user.email}</p>}
        <p style={dolTextStyle('regular/14-20', 'gray120')}>Bạn có chắc muốn đăng xuất khỏi LMS?</p>
      </div>
    </Modal>
  );
}

/** UserCardNotification parity (shared/ui doltech): user card (avatar + tên +
 * email + chevron) + item Notification — render trước body Drawer mobile. */
export function UserCardNotification({
  name,
  email,
  avatarUrl,
  onViewUserInfo,
}: {
  name?: string;
  email?: string;
  avatarUrl?: string;
  onViewUserInfo?: () => void;
}) {
  return (
    <div
      className="user-card-notification"
      style={{ ...verticalSpace(12), padding: '12px 16px', borderBottom: `1px solid ${colorsV2.gray20}` }}
    >
      <button
        type="button"
        className="user-card flex w-full cursor-pointer items-center rounded-2 border-none bg-transparent p-0 text-left"
        style={{ ...flexGap(8), padding: '0 8px 0 12px' }}
        onClick={onViewUserInfo}
        aria-label="Xem thông tin cá nhân"
      >
        <Avatar size={32} src={avatarUrl || undefined} alt={name ?? ''}>
          {name?.charAt(0)?.toUpperCase() ?? '?'}
        </Avatar>
        <span className="flex-1 overflow-hidden">
          <span className="block truncate" style={dolTextStyle('medium/14-20', 'black100')}>
            {name ?? '—'}
          </span>
          <span className="block truncate" style={dolTextStyle('regular/12-20', 'gray120')}>
            {email ?? '—'}
          </span>
        </span>
        <IconChevronRight size={16} color={colorsV2.gray80} />
      </button>
      <div
        className="flex items-center rounded-2"
        style={{ ...flexGap(12), padding: '12px 14px', color: colorsV2.black100 }}
      >
        <span style={{ color: colorsV2.gray120, display: 'flex' }}>
          <IconBell size={20} />
        </span>
        <span style={dolTextStyle('regular/14-20', 'black100')}>Notification</span>
      </div>
    </div>
  );
}

export interface DashboardHeaderProps {
  /** Profile từ LMS dashboard (fallback session redux). */
  userProfile?: LmsUserProfile;
  /** Click "Thông tin cá nhân" — mặc định trỏ /profile/personal-info (doltech). */
  onViewUserInfo?: () => void;
}

export function DashboardHeader({ userProfile, onViewUserInfo }: DashboardHeaderProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const sessionUser = useAppSelector((s) => s.session.user);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // doltech: LMS profile ưu tiên, fallback session auth (wakii SessionUser)
  const user = {
    name: userProfile?.contact.fullName || sessionUser?.displayName || sessionUser?.email,
    email: userProfile?.contact.email || sessionUser?.email,
    avatarUrl: userProfile?.studentAvatarInfo?.path || userProfile?.contact.avatarUrl || undefined,
  };

  const goUserInfo = () => {
    setDrawerOpen(false);
    if (onViewUserInfo) {
      onViewUserInfo();
    } else {
      navigate('/profile/personal-info');
    }
  };

  async function doLogout() {
    setConfirmOpen(false);
    setDrawerOpen(false);
    await dispatch(logoutSession());
    navigate('/login');
  }

  return (
    <div
      className="lms-student-dashboard-header flex h-full items-center justify-between"
      style={{ padding: '12px 16px', ...flexGap(16) }}
    >
      {/* Hamburger — chỉ mobile/tablet (<1280), mở drawer menu (ButtonMenu parity) */}
      <button
        type="button"
        className="cursor-pointer rounded-2 border-none bg-transparent p-1.5 xl:hidden"
        style={{ color: colorsV2.gray120, display: 'flex' }}
        onClick={() => setDrawerOpen(true)}
        aria-label="Mở menu"
        data-testid="lms-header-menu-btn"
      >
        <IconMenuBars size={22} />
      </button>

      {/* Logo */}
      <div className="flex flex-1 items-center">
        <button
          type="button"
          className="cursor-pointer border-none bg-transparent p-0"
          onClick={() => navigate('/my-classes')}
          aria-label="DOL English — trang chủ LMS"
        >
          <DolWordmark />
        </button>
      </div>

      {/* Actions: bell + avatar dropdown (ProfileButtonAvatar parity) */}
      <div className="flex items-center" style={{ ...flexGap(16) }}>
        <button
          type="button"
          className="cursor-pointer rounded-full border-none bg-transparent p-1.5"
          style={{ color: colorsV2.gray120, display: 'flex' }}
          aria-label="Thông báo"
        >
          <IconBell size={22} />
        </button>
        <Dropdown
          trigger={
            <button
              type="button"
              className="cursor-pointer rounded-full border-none bg-transparent p-0"
              aria-label="Tài khoản"
              data-testid="lms-header-avatar-btn"
            >
              <Avatar size={40} src={user.avatarUrl} alt={user.name ?? ''}>
                {user.name?.charAt(0)?.toUpperCase() ?? '?'}
              </Avatar>
            </button>
          }
          items={[
            {
              key: 'profile',
              label: (
                <span className="flex items-center" style={{ ...flexGap(8) }}>
                  <IconInfoUser size={18} color={colorsV2.gray180} /> Thông tin cá nhân
                </span>
              ),
            },
            {
              key: 'logout',
              label: (
                <span className="flex items-center" style={{ ...flexGap(8) }}>
                  <IconExit size={18} color={colorsV2.gray180} /> Đăng xuất
                </span>
              ),
            },
          ]}
          onItemClick={(key) => {
            if (key === 'profile') goUserInfo();
            if (key === 'logout') setConfirmOpen(true);
          }}
        />
      </div>

      {/* Drawer mobile — DrawerLeftSidebarMenu parity: UserCardNotification trước,
       * menu sider, footer đăng xuất. */}
      <Drawer
        open={drawerOpen}
        title="Menu"
        width={320}
        onClose={() => setDrawerOpen(false)}
        footer={
          <button
            type="button"
            className="flex w-full cursor-pointer items-center rounded-2 border-none bg-transparent p-[12px_14px]"
            style={{ ...flexGap(12), color: colorsV2.red100 }}
            onClick={() => setConfirmOpen(true)}
          >
            <IconExit size={20} />
            <span style={dolTextStyle('regular/14-20', 'red100')}>Đăng xuất</span>
          </button>
        }
      >
        <div style={{ marginBottom: 12 }}>
          <UserCardNotification
            name={user.name}
            email={user.email}
            avatarUrl={user.avatarUrl}
            onViewUserInfo={goUserInfo}
          />
        </div>
        <StudentSider
          onNavigate={(path) => {
            setDrawerOpen(false);
            navigate(path);
          }}
        />
      </Drawer>

      <ConfirmLogoutModal
        open={confirmOpen}
        user={user}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void doLogout()}
      />
    </div>
  );
}
