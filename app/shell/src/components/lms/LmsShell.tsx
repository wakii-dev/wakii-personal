// LmsShell — khung trang LMS Student Dashboard (port LayoutPageLmsStudentDashboard
// + LayoutPageHamburger doltech): topbar trắng FIXED 64px (shellGeometry.topbarHeight)
// + sidebar trái FIXED 264px (shellGeometry.sidebarWidth, chỉ ≥1280px như doltech
// fromScreen(1280)) + body nền gray10. Geometry + màu 100% từ @wakii/fe-shared/dol-theme.
//
// Responsive: sidebar ẩn dưới 1280px (Tailwind xl = 1280) — mobile vào menu qua
// hamburger trong DashboardHeader (Drawer). Body padding-left ăn theo CSS var
// --lms-sider-w để geometry chỉ định nghĩa MỘT chỗ.
import type { ReactNode } from 'react';
import { shellGeometry, colorsV2 } from '@wakii/fe-shared/dol-theme';

interface LmsShellProps {
  /** Nội dung topbar (DashboardHeader). */
  header?: ReactNode;
  /** Nội dung sidebar trái (StudentSider). */
  sidebar?: ReactNode;
  children?: ReactNode;
}

export function LmsShell({ header, sidebar, children }: LmsShellProps) {
  return (
    <div
      className="lms-shell relative min-h-screen"
      style={
        {
          backgroundColor: colorsV2.gray10,
          '--lms-topbar-h': `${shellGeometry.topbarHeight}px`,
          '--lms-sider-w': `${shellGeometry.sidebarWidth}px`,
        } as React.CSSProperties
      }
    >
      <a href="#lms-main-content" className="skip-link">
        Tới nội dung chính
      </a>

      {/* Topbar — fixed trắng 64px, border-bottom gray20 (NavbarOfflineCourseStudentViewLayout) */}
      <header
        className="fixed inset-x-0 top-0 z-30"
        style={{
          height: 'var(--lms-topbar-h)',
          backgroundColor: colorsV2.white100,
          borderBottom: `1px solid ${colorsV2.gray20}`,
        }}
      >
        {header}
      </header>

      {/* Sidebar — fixed trái 264px, chỉ ≥1280px (doltech StickySidebar display:none mặc định) */}
      <aside
        className="fixed bottom-0 left-0 z-20 hidden overflow-y-auto xl:block"
        style={{
          top: 'var(--lms-topbar-h)',
          width: 'var(--lms-sider-w)',
          backgroundColor: colorsV2.white100,
          borderRight: `1px solid ${colorsV2.gray20}`,
        }}
        aria-label="Menu học viên"
      >
        {sidebar}
      </aside>

      {/* Body — đẩy xuống/top theo topbar, sang phải theo sider từ 1280px */}
      <div
        className="lms-body pt-[var(--lms-topbar-h)] xl:pl-[var(--lms-sider-w)]"
        id="lms-main-content"
      >
        {children}
      </div>
    </div>
  );
}
