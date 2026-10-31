// components/tuhoc-Layout.tsx — port LandingLayoutDefault +
// LandingHeaderFullWidthIELTS (topbar logo DOL IELTS Đình Lực + nav) +
// SharedFooterV2BeforeLogin (columnLeft LUYỆN THI IELTS / TIẾNG ANH TỔNG QUÁT +
// columnMiddle VỀ DOL IELTS ĐÌNH LỰC + columnRight DOL ECOSYSTEM + copyright).
// Inject tokens v2 + stylesheet site (lib/tuhoc-theme.ts + lib/tuhoc-styles.ts).
import Link from 'next/link';
import type { ReactNode } from 'react';
import { tuhocThemeCssVariables } from '../lib/tuhoc-theme';
import { tuhocCss } from '../lib/tuhoc-styles';

/** useStudyEnglishMenu essentials — 1:1 title doltech LandingSidebar/
 *  SharedFooterV2BeforeLogin (URL là route wakii tương ứng /tuhoc/**). */
export const TUHOC_TOP_MENU = [
  { id: 'LANDING_FULL_TEST', title: 'IELTS Online Test', path: '/tuhoc/static/full-test' },
  { id: 'LANDING_PRACTICE_TEST', title: 'Luyện tập theo kỹ năng', path: '/tuhoc/static/practice-test' },
  { id: 'LANDING_DICTATION', title: 'Chép chính tả', path: '/tuhoc/static/dictation' },
] as const;

const FOOTER_GROUPS: Array<{
  title: string;
  links: Array<{ text: string; link: string; external?: boolean }>;
}> = [
  {
    title: 'LUYỆN THI IELTS',
    links: [
      { text: 'IELTS Online Test', link: '/tuhoc/static/full-test' },
      { text: 'IELTS Reading Practice', link: '/tuhoc/static/practice-test' },
      { text: 'IELTS Listening Practice', link: '/tuhoc/static/practice-test' },
    ],
  },
  {
    title: 'TIẾNG ANH TỔNG QUÁT',
    links: [
      { text: 'Chép chính tả', link: '/tuhoc/static/dictation' },
      { text: 'K12', link: '/dolacademy' },
    ],
  },
  {
    title: 'VỀ DOL IELTS ĐÌNH LỰC',
    links: [
      { text: 'Giới thiệu', link: '/tuhoc/gioi-thieu' },
      { text: 'Liên hệ', link: '/tuhoc/lien-he' },
      { text: 'Linearthinking', link: 'https://www.dolenglish.vn/gioi-thieu-linearthinking', external: true },
      { text: 'Thành tích học viên', link: 'https://www.dolenglish.vn/hall-of-fame', external: true },
    ],
  },
];

const ECOSYSTEM_LINKS = [
  { text: 'DOL Grammar', link: '/grammar' },
  { text: 'DOL Dictionary', link: '/dictionary' },
  { text: 'DOL Academy', link: '/dolacademy' },
  { text: 'Kiến thức IELTS tổng hợp', link: '/kien-thuc-ielts' },
  { text: 'DOL superLMS', link: 'https://superlms.dolenglish.vn/', external: true },
];

const COPYRIGHT_LINKS = [
  { text: 'Chính sách bảo mật', link: '/tuhoc/chinh-sach-bao-mat' },
  { text: 'Điều khoản sử dụng', link: '/tuhoc/dieu-khoan-su-dung' },
];

const TuhocFooter = () => (
  <footer id="tuhoc-footer" className="tuhoc-footer">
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
      <span>© {new Date().getFullYear()} DOL IELTS Đình Lực - tuhoc.dolenglish.vn. </span>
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

export interface TuhocLayoutProps {
  children: ReactNode;
  /** pageType hiện tại — active state nav. */
  pageType?: string;
}

/** Port LandingLayoutDefaultContent (withHeader + SharedFooterV2). */
export const TuhocLayout = ({ children, pageType }: TuhocLayoutProps) => {
  return (
    <div className="tuhoc-root">
      <style dangerouslySetInnerHTML={{ __html: `${tuhocThemeCssVariables}${tuhocCss}` }} />
      <header id="tuhoc-header">
        <div className="tuhoc-topbar">
          <Link href="/tuhoc" aria-label="DOL IELTS Đình Lực — tuhoc.dolenglish.vn">
            <span className="tuhoc-logo">
              <span className="logo-highlight">DOL</span> IELTS Đình Lực
            </span>
          </Link>
          <nav className="tuhoc-nav" id="tuhoc-nav-list" aria-label="Điều hướng tuhoc">
            {TUHOC_TOP_MENU.map((nav) => (
              <Link
                key={nav.id}
                href={nav.path}
                className={`nav-item${pageType === nav.id ? ' selected' : ''}`}
              >
                {nav.title}
              </Link>
            ))}
          </nav>
          <div className="tuhoc-header-right">
            <a className="tuhoc-signup-button" href="/dang-ky/hoc-thu">
              Đăng ký miễn phí
            </a>
          </div>
        </div>
        <div className="tuhoc-topbar-fake" />
      </header>
      <main id="tuhoc-layout" className="tuhoc-body">
        <div className="tuhoc-limit-container">{children}</div>
      </main>
      <TuhocFooter />
    </div>
  );
};
