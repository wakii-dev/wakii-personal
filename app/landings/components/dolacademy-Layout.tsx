// components/dolacademy-Layout.tsx — port LandingLayoutDefaultK12 +
// LandingHeaderFullWidth (topbar logo DOL Academy + nav Chuyển cấp) +
// SharedFooterV2BeforeLogin (K12 variant: ĐỀ THI THEO MÔN + THI CHUYỂN CẤP +
// VỀ DOL ACADEMY + DOL ECOSYSTEM + copyright). Inject tokens v2 + stylesheet
// site (lib/dolacademy-theme.ts + lib/dolacademy-styles.ts).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { dolacademyThemeCssVariables } from '../lib/dolacademy-theme';
import { dolacademyCss } from '../lib/dolacademy-styles';

/** TOP_NAVS_ID LandingSidebar (STUDY_ENGLISH / LANDING_GRADUATION_COURSE /
 *  ALL_COURSE) — 1:1 title doltech, URL là route wakii tương ứng. */
export const DOLACADEMY_TOP_MENU = [
  { id: 'LAND_TONG_K12', title: 'Đề thi K12 - G12', path: '/dolacademy#k12-g12' },
  { id: 'LAND_TONG_HSA', title: 'Thi đánh giá năng lực HSA', path: '/dolacademy#hsa' },
  { id: 'LAND_K10_ENGLISH', title: 'Thi lớp 10', path: '/dolacademy#k10' },
] as const;

const FOOTER_GROUPS: Array<{
  title: string;
  links: Array<{ text: string; link: string; external?: boolean }>;
}> = [
  {
    title: 'ĐỀ THI THEO MÔN',
    links: [
      { text: 'Đề thi Toán', link: '/dolacademy/static/k12/math/do-test/demo' },
      { text: 'Đề thi Tiếng Anh', link: '/dolacademy/static/k12/english/do-test/demo' },
      { text: 'Đề thi Vật Lý', link: '/dolacademy/static/k12/physics/do-test/demo' },
      { text: 'Đề thi Hoá', link: '/dolacademy/static/k12/chemistry/do-test/demo' },
    ],
  },
  {
    title: 'THI CHUYỂN CẤP',
    links: [
      { text: 'Thi đánh giá năng lực HSA', link: '/dolacademy/static/hsa/full/do-test/demo' },
      { text: 'Thi lớp 10', link: '/dolacademy/static/k10/do-test/demo' },
      { text: 'Đề thi G12 - Tốt nghiệp THPT', link: '/dolacademy/static/g12/math/do-test/demo' },
    ],
  },
  {
    title: 'VỀ DOL ACADEMY',
    links: [
      { text: 'Giới thiệu', link: '/dolacademy/gioi-thieu' },
      { text: 'Liên hệ', link: '/dolacademy/lien-he' },
      { text: 'Linearthinking', link: 'https://www.dolenglish.vn/gioi-thieu-linearthinking', external: true },
      { text: 'Nền tảng công nghệ', link: 'https://www.dolenglish.vn/nen-tang-cong-nghe', external: true },
    ],
  },
];

const ECOSYSTEM_LINKS = [
  { text: 'DOL Grammar', link: '/grammar' },
  { text: 'DOL Dictionary', link: '/dictionary' },
  { text: 'DOL IELTS Đình Lực - tuhoc', link: '/tuhoc' },
  { text: 'Kiến thức IELTS tổng hợp', link: '/kien-thuc-ielts' },
  { text: 'DOL superLMS', link: 'https://superlms.dolenglish.vn/', external: true },
];

const COPYRIGHT_LINKS = [
  { text: 'Chính sách bảo mật', link: '/dolacademy/chinh-sach-bao-mat' },
  { text: 'Điều khoản sử dụng', link: '/dolacademy/dieu-khoan-su-dung' },
];

const DolacademyFooter = () => (
  <footer id="dolacademy-footer" className="dolacademy-footer">
    <div className="footer-columns">
      {FOOTER_GROUPS.map((group) => (
        <div key={group.title} className="footer-group">
          <div className="title">{group.title}</div>
          <div className="link-list">
            {group.links.map((item) =>
              item.external ? (
                <a key={item.text} href={item.link} target="_blank" rel="nofollow noreferrer">
                  {item.text}
                </a>
              ) : (
                <Link key={item.text} href={item.link} rel="nofollow">
                  {item.text}
                </Link>
              ),
            )}
          </div>
        </div>
      ))}
      <div className="footer-group">
        <div className="title">DOL ECOSYSTEM</div>
        <div className="link-list">
          {ECOSYSTEM_LINKS.map((item) =>
            'external' in item && item.external ? (
              <a key={item.text} href={item.link} target="_blank" rel="nofollow noreferrer">
                {item.text}
              </a>
            ) : (
              <Link key={item.text} href={item.link} rel="nofollow">
                {item.text}
              </Link>
            ),
          )}
        </div>
      </div>
    </div>
    <div className="footer-copy-right">
      <span>© {new Date().getFullYear()} DOL Academy - dolacademy.vn. </span>
      {COPYRIGHT_LINKS.map((item, index) => (
        <span key={item.link}>
          <Link href={item.link} rel="nofollow">
            {item.text}
          </Link>
          {index < COPYRIGHT_LINKS.length - 1 && <span> · </span>}
        </span>
      ))}
    </div>
  </footer>
);

export interface DolacademyLayoutProps {
  children: ReactNode;
  /** pageType hiện tại — active state nav. */
  pageType?: string;
}

/** Port LandingLayoutDefaultContent (withHeader + SharedFooterV2). */
export const DolacademyLayout = ({ children, pageType }: DolacademyLayoutProps) => {
  return (
    <div className="dolacademy-root">
      <style dangerouslySetInnerHTML={{ __html: `${dolacademyThemeCssVariables}${dolacademyCss}` }} />
      <header id="dolacademy-header">
        <div className="dolacademy-topbar">
          <Link href="/dolacademy" aria-label="DOL Academy — dolacademy.vn">
            <span className="dolacademy-logo">
              <span className="logo-highlight">DOL</span> Academy
            </span>
          </Link>
          <nav className="dolacademy-nav" id="dolacademy-nav-list" aria-label="Điều hướng DOL Academy">
            {DOLACADEMY_TOP_MENU.map((nav) => (
              <Link
                key={nav.id}
                href={nav.path}
                className={`nav-item${pageType === nav.id ? ' selected' : ''}`}
              >
                {nav.title}
              </Link>
            ))}
          </nav>
          <div className="dolacademy-header-right">
            <a className="dolacademy-signup-button" href="/dang-ky/hoc-thu">
              Đăng ký miễn phí
            </a>
          </div>
        </div>
        <div className="dolacademy-topbar-fake" />
      </header>
      <main id="dolacademy-layout" className="dolacademy-body">
        <div className="dolacademy-limit-container">{children}</div>
      </main>
      <DolacademyFooter />
    </div>
  );
};
