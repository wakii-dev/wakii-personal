// components/LandingHeader.tsx — port cấu trúc doltech:
//   libs/ui/src/lib/figma/Layout/Landing/LandingHeader.tsx          (Main + shell)
//   .../PremadeHeader/LandingHeaderFullWidth.tsx (variant IELTS)    (container 64px
//     + section-header-left/middle/right + sub-header)
//   .../Header/TopbarNavList/TopbarNavList.tsx                      (nav items)
//   .../Header/SubHeaderLandingIelts.tsx + SubMenuContent           (danh mục IELTS)
// Nav titles giữ nguyên text doltech (menus.ts: studyEnglish/graduationCourse/
// allCourse). URLs doltech resolve động từ page-management; wakii dùng bảng
// LISTING_ROUTES tĩnh (TODO content-svc all-url endpoint — README content-svc).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LISTING_ROUTES } from '../lib/routing';

/** topNavs doltech (model/menus/menus.ts) — title 1:1. */
export const TOP_NAVS: Array<{ id: string; title: string; url?: string }> = [
  { id: 'STUDY_ENGLISH', title: 'Học tiếng Anh' },
  { id: 'LANDING_GRADUATION_COURSE', title: 'Luyện thi chuyển cấp' },
  { id: 'ALL_COURSE', title: 'Khoá học' },
];

export interface LandingHeaderProps {
  /** templateType hiện tại — active state của sub-header (SubMenuContent `actived`). */
  activePageType?: string;
  /** Hidden khi trang detail muốn hero riêng (doltech LandingPageDefinedHeader). */
  children?: ReactNode;
}

/**
 * Port PremadeHeader LandingHeaderFullWidth: fake-header spacer + fixed
 * section-header-wrapper (landing-header-container: left logo + sidebar btn,
 * middle TopbarNavList, right search + signup) + sub-header danh mục IELTS.
 */
export const LandingHeader = ({ activePageType, children }: LandingHeaderProps) => {
  return (
    <header id="landing-header" className="landing-header">
      <div className="fake-header" />
      <div id="fixed" className="section-header-wrapper hide">
        <div className="landing-header-container">
          <div className="section-header section-header-left">
            <button type="button" aria-label="Hamburger Button" className="btn-sidebar">
              ☰
            </button>
            <div className="logo-wrapper">
              <Link href="/" className="logo-container" aria-label="DOL English — Trang chủ">
                {/* DolLogo doltech = wordmark đỏ; wakii text parity */}
                <span className="dol-logo">DOL English</span>
              </Link>
            </div>
          </div>

          <nav id="topbar-nav-list" className="section-header section-header-middle" aria-label="Top navigation">
            {TOP_NAVS.map((nav) => (
              <div key={nav.id} className="nav-item" role="button" tabIndex={0}>
                <span className="title">
                  <span className="nav-title">{nav.title}</span>
                  <span className="expand-icon" aria-hidden="true">
                    ▾
                  </span>
                </span>
                <span className="indicator" />
              </div>
            ))}
          </nav>

          <div className="section-header section-header-right">
            <button type="button" aria-label="Tìm kiếm" className="header-action-search">
              🔍
            </button>
            <a className="free-user-sign-up" href="/dang-ky/hoc-thu">
              Đăng ký học thử
            </a>
          </div>
        </div>

        <div className="sub-header-landing">
          <div className="sub-menu-content">
            {LISTING_ROUTES.map((route) => (
              <Link
                key={route.path}
                href={route.path}
                className={`sub-menu-item${route.pageType === activePageType ? ' actived' : ''}`}
              >
                {route.title}
              </Link>
            ))}
          </div>
        </div>
      </div>
      {children}
    </header>
  );
};
