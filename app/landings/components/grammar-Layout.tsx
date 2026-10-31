// components/grammar-Layout.tsx — port GrammarLandingPageLayout +
// GrammarLandingPageHeaderLayout (topbar logo DOL Grammar + GrammarNavigation
// "Lý thuyết Ngữ pháp"/"Bài tập Ngữ pháp" + search icon + GrammarFreeUserSignUp)
// + GrammarLandingPageFooterLayout. Inject tokens v2 + stylesheet site.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { dolThemeV2CssVariables } from '../lib/theme-v2';
import { grammarCss } from '../lib/grammar-styles';
import { GrammarTemplateTypeEnum, GRAMMAR_THEORY_PATH, GRAMMAR_EXERCISE_PATH } from '../lib/grammar-lib';

/** useGrammarMenu topBarMenu — 1:1 title doltech. */
export const GRAMMAR_TOP_MENU = [
  { id: 'LANDING_GRAMMAR_THEORY', title: 'Lý thuyết Ngữ pháp', path: GRAMMAR_THEORY_PATH },
  { id: 'LANDING_GRAMMAR_EXERCISE', title: 'Bài tập Ngữ pháp', path: GRAMMAR_EXERCISE_PATH },
] as const;

/** SharedFooter columnMain — 1:1 doltech (giống dictionary). */
const COLUMN_MAIN = {
  metadata: [
    {
      value:
        'Một sản phẩm thuộc Học viện Tiếng Anh Tư Duy DOL English (IELTS Đình Lực) - www.dolenglish.vn',
      link: 'https://www.dolenglish.vn/',
    },
    {
      meta: 'Trụ sở',
      value: 'Hẻm 458/14, đường 3/2, P12, Q10, TP.HCM',
      link: 'https://g.page/dolenglish?share',
    },
    { meta: 'Hotline', value: '1800 96 96 39', link: 'tel:+1800969639' },
    { meta: 'Inbox', value: 'm.me/dolenglish.ieltsdinhluc', link: 'https://m.me/dolenglish.ieltsdinhluc' },
  ],
  socials: [
    { icon: 'facebook', label: 'Facebook', link: 'https://www.facebook.com/tuhoc.dolenglish.vn' },
    { icon: 'youtube', label: 'Youtube', link: 'https://www.youtube.com/channel/UCEhPLLt928jxgOGDtyzgV9g' },
    { icon: 'tiktok', label: 'Tiktok', link: 'https://www.tiktok.com/@dolenglish' },
  ],
};

const COLUMN_MIDDLE = {
  title: 'VỀ DOL ENGLISH - IELTS ĐÌNH LỰC',
  content: [
    { text: 'Linearthinking', link: 'https://www.dolenglish.vn/gioi-thieu-linearthinking', external: true },
    { text: 'Nền tảng công nghệ', link: 'https://www.dolenglish.vn/nen-tang-cong-nghe', external: true },
    { text: 'Đội ngũ giáo viên', link: 'https://www.dolenglish.vn/linearteachers', external: true },
    { text: 'Thành tích học viên', link: 'https://www.dolenglish.vn/hall-of-fame', external: true },
    { text: 'Khóa học tại DOL ', link: 'https://www.dolenglish.vn/khoa-hoc-ielts', external: true },
    { text: 'Tạo CV và tìm việc miễn phí', link: 'https://www.topcv.vn/', external: true },
  ],
};

const COLUMN_RIGHT = {
  title: 'DOL ECOSYSTEM',
  content: [
    { text: 'DOL Grammar', link: '/grammar', external: false },
    { text: 'DOL Dictionary', link: '/dictionary', external: false },
    { text: 'Kiến thức IELTS tổng hợp', link: '/kien-thuc-ielts', external: false },
    { text: 'DOL superLMS', link: 'https://superlms.dolenglish.vn/', external: true },
  ],
};

const COPYRIGHT_LINKS = [
  { text: 'Giới thiệu', link: 'https://www.dolenglish.vn/gioi-thieu' },
  { text: 'Chính sách bảo mật', link: 'https://www.dolenglish.vn/chinh-sach-bao-mat' },
  { text: 'Điều khoản Sử dụng', link: 'https://www.dolenglish.vn/dieu-khoan-su-dung' },
];

const GrammarFooter = () => (
  <footer id="shared-footer" className="grammar-footer">
    <div className="responsive-section">
      <div className="brand-logo-footer">
        <Link href="/grammar" aria-label="DOL Grammar — Trang chủ">
          <span className="grammar-logo">
            <span className="logo-highlight">DOL</span> Grammar
          </span>
        </Link>
      </div>
      <div id="footer-three-column">
        <div className="column column-main">
          <div className="header">
            <div className="header-content">
              {COLUMN_MAIN.metadata.map((item) => (
                <p key={item.meta ?? 'org'}>
                  {item.meta && <strong>{item.meta}:&nbsp;</strong>}
                  {item.meta ? (
                    <a rel="nofollow" className="my-link" href={item.link}>
                      {item.value}
                    </a>
                  ) : (
                    <>
                      {item.value.split('www.dolenglish.vn')[0]}
                      <a rel="nofollow" className="my-link" href={item.link}>
                        www.dolenglish.vn
                      </a>
                    </>
                  )}
                </p>
              ))}
            </div>
          </div>
          <p className="follow-label">Theo dõi DOL tại</p>
          <div className="footer">
            {COLUMN_MAIN.socials.map((social) => (
              <a key={social.icon} href={social.link} target="_blank" rel="nofollow noreferrer" className="btn btn-icon" aria-label={social.label}>
                <span aria-hidden="true">{social.icon.charAt(0).toUpperCase()}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="column-middle-n-right">
          {[COLUMN_MIDDLE, COLUMN_RIGHT].map((column) => (
            <div key={column.title} className="column">
              <div className="title">{column.title}</div>
              <div className="link-list">
                {column.content.map((item) =>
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
        </div>
      </div>
      <div className="footer-copy-right">
        <div className="title">
          <span>© {new Date().getFullYear()} DOL English. All rights reserved.</span>
        </div>
        <div className="links">
          {COPYRIGHT_LINKS.map((item, index) => (
            <span key={item.link} className="footer-nested-links">
              <a href={item.link} target="_blank" rel="nofollow noreferrer">
                {item.text}
              </a>
              {index < COPYRIGHT_LINKS.length - 1 && <span className="separator">|</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  </footer>
);

export interface GrammarLayoutProps {
  children: ReactNode;
  /** pageType hiện tại — active state GrammarNavigation. */
  pageType?: string;
}

/** Port GrammarLandingPageLayout (hasPromotion: banner khuyến học sau body). */
export const GrammarLayout = ({ children, pageType }: GrammarLayoutProps) => {
  return (
    <div className="grammar-root">
      <style dangerouslySetInnerHTML={{ __html: `${dolThemeV2CssVariables}${grammarCss}` }} />
      <header id="grammar-header">
        <div className="grammar-topbar">
          <div className="grammar-header-left">
            <span className="mobile-icon">
              <button type="button" aria-label="Mở menu" className="grammar-search-button">
                ☰
              </button>
            </span>
            <Link href="/grammar" aria-label="DOL Grammar — Trang chủ">
              <span className="grammar-logo">
                <span className="logo-highlight">DOL</span> Grammar
              </span>
            </Link>
          </div>
          <div className="grammar-header-middle">
            <nav className="grammar-nav" id="topbar-nav-list" aria-label="Điều hướng ngữ pháp">
              {GRAMMAR_TOP_MENU.map((nav) => {
                const selected =
                  (nav.id === 'LANDING_GRAMMAR_THEORY' && pageType === GrammarTemplateTypeEnum.LANDING_GRAMMAR_THEORY) ||
                  (nav.id === 'LANDING_GRAMMAR_EXERCISE' && pageType === GrammarTemplateTypeEnum.LANDING_GRAMMAR_EXERCISE);
                return (
                  <Link key={nav.id} href={nav.path} className={`nav-item${selected ? ' selected' : ''}`}>
                    {nav.title}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="grammar-header-right">
            <button type="button" aria-label="Tìm kiếm bài học" className="grammar-search-button">
              🔍
            </button>
            <div className="sign-up-wrapper">
              <a className="grammar-signup-button" href="/dang-ky/hoc-thu">
                Đăng ký
              </a>
            </div>
          </div>
        </div>
        <div className="grammar-topbar-fake" />
      </header>
      <main id="grammar-layout" className="grammar-body">
        {children}
      </main>
      <GrammarFooter />
    </div>
  );
};
