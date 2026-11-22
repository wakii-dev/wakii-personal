// components/dictionary-Layout.tsx — port DictionaryLayout + DictionaryLayoutHeader
// + SharedFooterDictionary (doltech libs/modules/lib/dictionary/landing):
// topbar 64px fixed (logo DOL Dictionary + hamburger mobile + nav desktop),
// body (.dictionary-body > .responsive-section), promotion banner placeholder,
// footer 3 cột (columnMain + columnMiddle "VỀ DOL ENGLISH - IELTS ĐÌNH LỰC" +
// columnRight "DOL ECOSYSTEM" + FooterCopyRight). Inject tokens v2 + stylesheet
// site (lib/theme-v2.ts + lib/dictionary-styles.ts) — mỗi trang bọc layout này.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { dolThemeV2CssVariables } from '../lib/theme-v2';
import { dictionaryCss } from '../lib/dictionary-styles';

/** DictionaryNavigation topNavs — doltech menus-dictionary chỉ có ieltsCourse. */
const NAV_ITEMS = [{ id: 'LANDING_IELTS_COURSE', title: 'Khoá học IELTS' }];

/** SharedFooterDictionary doltech — columnMain 1:1 (same text blog footer). */
const COLUMN_MAIN = {
  metadata: [
    {
      value:
        'Một sản phẩm thuộc Học viện Tiếng Anh Tư Duy DOL English (IELTS Đình Lực) - www.dolenglish.vn',
      link: 'https://www.dolenglish.vn/',
      linkText: 'www.dolenglish.vn',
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
    { text: 'Linearthinking', link: 'https://www.dolenglish.vn/gioi-thieu-linearthinking' },
    { text: 'Nền tảng công nghệ', link: 'https://www.dolenglish.vn/nen-tang-cong-nghe' },
    { text: 'Đội ngũ giáo viên', link: 'https://www.dolenglish.vn/linearteachers' },
    { text: 'Thành tích học viên', link: 'https://www.dolenglish.vn/hall-of-fame' },
    { text: 'Khóa học tại DOL ', link: 'https://www.dolenglish.vn/khoa-hoc-ielts' },
    { text: 'Tạo CV và tìm việc miễn phí', link: 'https://www.topcv.vn/' },
  ],
};

const COLUMN_RIGHT = {
  title: 'DOL ECOSYSTEM',
  content: [
    { text: 'DOL Grammar', link: '/grammar', external: false },
    { text: 'DOL Academy', link: 'https://www.dolenglish.vn/', external: true },
    { text: 'Kiến thức IELTS tổng hợp', link: '/kien-thuc-ielts', external: false },
    { text: 'DOL superLMS', link: 'https://superlms.dolenglish.vn/', external: true },
  ],
};

const COPYRIGHT_LINKS = [
  { text: 'Giới thiệu', link: 'https://www.dolenglish.vn/gioi-thieu' },
  { text: 'Chính sách bảo mật', link: 'https://www.dolenglish.vn/chinh-sach-bao-mat' },
  { text: 'Điều khoản Sử dụng', link: 'https://www.dolenglish.vn/dieu-khoan-su-dung' },
];

const ExternalLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} target="_blank" rel="nofollow noreferrer">
    {children}
  </a>
);

const FooterColumn = ({ title, content }: { title: string; content: Array<{ text: string; link: string; external?: boolean }> }) => (
  <div className="column">
    <div className="title">{title}</div>
    <div className="link-list">
      {content.map((item) =>
        item.external ? (
          <ExternalLink key={item.text} href={item.link}>
            {item.text}
          </ExternalLink>
        ) : (
          <Link key={item.text} href={item.link} rel="nofollow">
            {item.text}
          </Link>
        ),
      )}
    </div>
  </div>
);

/** Port SharedFooterDictionary — không columnLeft, copyright links rỗng theo
 * doltech (FooterCopyRight data=[]) → chỉ © line. */
const DictionaryFooter = () => (
  <footer id="shared-footer" className="dictionary-footer">
    <div className="responsive-section">
      <div className="brand-logo-footer">
        <Link href="/dictionary" aria-label="DOL Dictionary — Trang chủ">
          <span className="dictionary-logo">
            <span className="logo-highlight">DOL</span> Dictionary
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
          <FooterColumn title={COLUMN_MIDDLE.title} content={COLUMN_MIDDLE.content} />
          <FooterColumn title={COLUMN_RIGHT.title} content={COLUMN_RIGHT.content} />
        </div>
      </div>
      <div className="footer-copy-right">
        <div className="title">
          <span>© {new Date().getFullYear()} DOL English. All rights reserved.</span>
        </div>
        <div className="links">
          {COPYRIGHT_LINKS.map((item, index) => (
            <span key={item.link} className="footer-nested-links">
              <ExternalLink href={item.link}>{item.text}</ExternalLink>
              {index < COPYRIGHT_LINKS.length - 1 && <span className="separator">|</span>}
            </span>
          ))}
        </div>
      </div>
    </div>
  </footer>
);

export interface DictionaryLayoutProps {
  children: ReactNode;
  /** Content trong .responsive-section (trang chủ) — search page tự lo width. */
  constrain?: boolean;
}

/** Port DictionaryLayout: JuniorPromotionBanner + header + body + promotion + footer. */
export const DictionaryLayout = ({ children, constrain = false }: DictionaryLayoutProps) => {
  return (
    <div className="dictionary-root">
      <style dangerouslySetInnerHTML={{ __html: `${dolThemeV2CssVariables}${dictionaryCss}` }} />
      <header id="dictionary-header">
        <div className="dictionary-topbar">
          <div className="dictionary-topbar-wrapper">
            <span className="mobile-icon">
              <button type="button" aria-label="Mở menu" className="btn-sidebar">
                ☰
              </button>
            </span>
            <Link href="/dictionary" aria-label="DOL Dictionary — Trang chủ">
              <span className="dictionary-logo">
                <span className="logo-highlight">DOL</span> Dictionary
              </span>
            </Link>
          </div>
          <nav className="nav-list" aria-label="Điều hướng từ điển">
            {NAV_ITEMS.map((nav) => (
              <Link key={nav.id} href="/dictionary" className="nav-item">
                {nav.title}
                <span className="indicator" />
              </Link>
            ))}
          </nav>
        </div>
        <div className="dictionary-topbar-fake" />
      </header>
      <main id="dictionary-layout" className="dictionary-body">
        {constrain ? <div className="responsive-section">{children}</div> : children}
      </main>
      {/* LandingPromotionFreeTestBanner — banner khuyến học (assets doltech bỏ qua) */}
      <DictionaryFooter />
    </div>
  );
};
