// components/SharedFooter.tsx — port cấu trúc doltech:
//   libs/ui/src/lib/figma/Layout/Landing/Footer/SharedFooter.tsx
//     (ColumnMain + columnLeft/columnMiddle/columnRight + FooterCopyRight)
//   .../Footer/components/ColumnList.tsx + SingleColumn (.column > .title + .link-list)
//   .../Footer/FooterCopyRight/FooterCopyRight.tsx (© + DMCA + 3 link pháp lý)
// Nội dung cột giữ 1:1 text doltech (SharedFooterDictionary/columnMain).
// doltech resolve link động từ page-management staticPageLink — wakii dùng path
// nội bộ tương ứng (TODO content-svc endpoint all-url).
import Link from 'next/link';

/** ColumnMain.metadata — thông tin tổ chức (doltech columnMain 1:1). */
const COLUMN_MAIN = {
  title: 'Tự học IELTS',
  metadata: [
    {
      meta: undefined,
      value:
        'Một sản phẩm thuộc Học viện Tiếng Anh Tư Duy DOL English (IELTS Đình Lực) - www.dolenglish.vn',
      link: 'https://www.dolenglish.vn/',
      linkText: 'www.dolenglish.vn',
    },
    {
      meta: 'Trụ sở',
      value: 'Hẻm 458/14, đường 3/2, P12, Q10, TP.HCM',
      link: 'https://g.page/dolenglish?share',
      linkText: 'Hẻm 458/14, đường 3/2, P12, Q10, TP.HCM',
    },
    { meta: 'Hotline', value: '1800 96 96 39', link: 'tel:+1800969639', linkText: '1800 96 96 39' },
    {
      meta: 'Inbox',
      value: 'm.me/dolenglish.ieltsdinhluc',
      link: 'https://m.me/dolenglish.ieltsdinhluc',
      linkText: 'm.me/dolenglish.ieltsdinhluc',
    },
  ],
  socials: [
    { icon: 'facebook', label: 'Facebook', link: 'https://www.facebook.com/tuhoc.dolenglish.vn/' },
    { icon: 'youtube', label: 'Youtube', link: 'https://www.youtube.com/channel/UCEhPLLt928jxgOGDtyzgV9g' },
    { icon: 'tiktok', label: 'Tiktok', link: 'https://www.tiktok.com/@dolenglish' },
  ],
};

interface FooterLink {
  text: string;
  link: string;
  external?: boolean;
  noFollow?: boolean;
}

interface FooterColumn {
  title: string;
  content: FooterLink[];
}

/** columnLeft/columnMiddle/columnRight — 1:1 cột doltech (paths nội bộ wakii). */
const FOOTER_COLUMNS: { columnLeft: FooterColumn[]; columnMiddle: FooterColumn[]; columnRight: FooterColumn[] } = {
  columnLeft: [
    {
      title: 'LUYỆN THI IELTS',
      content: [
        { text: 'IELTS Online Test', link: '/' },
        { text: 'IELTS Reading Practice', link: '/ielts-reading' },
        { text: 'IELTS Listening Practice', link: '/ielts-listening' },
      ],
    },
    {
      title: 'TIẾNG ANH TỔNG QUÁT',
      content: [{ text: 'Chép chính tả', link: '/chep-chinh-ta' }, { text: 'K12', link: '/k12' }],
    },
  ],
  columnMiddle: [
    {
      title: 'VỀ DOL IELTS ĐÌNH LỰC',
      content: [
        { text: 'Linearthinking', link: 'https://www.dolenglish.vn/gioi-thieu-linearthinking', external: true, noFollow: true },
        { text: 'Nền tảng công nghệ', link: 'https://www.dolenglish.vn/nen-tang-cong-nghe', external: true, noFollow: true },
        { text: 'Đội ngũ giáo viên', link: 'https://www.dolenglish.vn/linearteachers', external: true, noFollow: true },
        { text: 'Thành tích học viên', link: 'https://www.dolenglish.vn/hall-of-fame', external: true, noFollow: true },
        { text: 'Khóa học tại DOL', link: 'https://www.dolenglish.vn/khoa-hoc-ielts', external: true, noFollow: true },
        { text: 'Tạo CV và tìm việc miễn phí', link: 'https://www.topcv.vn/', external: true, noFollow: true },
      ],
    },
  ],
  columnRight: [
    {
      title: 'DOL ECOSYSTEM',
      content: [
        { text: 'DOL Grammar', link: 'https://grammar.dolenglish.vn/', external: true, noFollow: true },
        { text: 'DOL Dictionary', link: '/tra-tu-dien-anh-viet' },
        { text: 'Kiến thức IELTS tổng hợp', link: '/kien-thuc-ielts' },
        { text: 'DOL superLMS', link: 'https://superlms.dolenglish.vn/', external: true, noFollow: true },
      ],
    },
  ],
};

/** footerCopyRightLinks doltech 1:1. */
const FOOTER_COPYRIGHT_LINKS: FooterLink[] = [
  { text: 'Giới thiệu', link: 'https://www.dolenglish.vn/gioi-thieu', noFollow: true, external: true },
  { text: 'Chính sách bảo mật', link: 'https://www.dolenglish.vn/chinh-sach-bao-mat', noFollow: true, external: true },
  { text: 'Điều khoản Sử dụng', link: 'https://www.dolenglish.vn/dieu-khoan-su-dung', noFollow: true, external: true },
];

const renderFooterLink = (item: FooterLink) =>
  item.external ? (
    <a
      key={item.link}
      href={item.link}
      rel={item.noFollow ? 'nofollow' : undefined}
      target={item.external ? '_blank' : undefined}
    >
      {item.text}
    </a>
  ) : (
    <Link key={item.link} href={item.link} rel={item.noFollow ? 'nofollow' : undefined}>
      {item.text}
    </Link>
  );

const ColumnList = ({ columns, className }: { columns: FooterColumn[]; className?: string }) => (
  <div className={`column-list-wrapper${className ? ` ${className}` : ''}`}>
    <div className="column-list">
      {columns.map((col) => (
        <div key={col.title} className="column">
          <div className="title">{col.title}</div>
          <div className="link-list">{col.content.map(renderFooterLink)}</div>
        </div>
      ))}
    </div>
  </div>
);

/** Port SharedFooter (OldSharedFooterStyles layout): logo + 3-khối cột + copyright. */
export const SharedFooter = () => {
  return (
    <footer id="shared-footer" className="responsive-container">
      <div className="responsive-section">
        <div className="brand-logo-footer">
          <span className="dol-logo dol-logo-footer">DOL English</span>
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
                        {item.linkText}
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
                <a
                  key={social.icon}
                  href={social.link}
                  target="_blank"
                  rel="nofollow"
                  className="btn btn-icon"
                  aria-label={social.label}
                >
                  <span className={`social-icon social-icon-${social.icon}`} aria-hidden="true">
                    {social.icon.charAt(0).toUpperCase()}
                  </span>
                </a>
              ))}
            </div>
          </div>
          <div className="column-left-n-middle_right">
            <ColumnList columns={FOOTER_COLUMNS.columnLeft} className="column-left" />
            <div className="column-middle-n-right">
              <ColumnList columns={FOOTER_COLUMNS.columnMiddle} className="column-middle" />
              <ColumnList columns={FOOTER_COLUMNS.columnRight} className="column-right" />
            </div>
          </div>
        </div>

        <div id="footer-copyright" className="footer-copy-right">
          <div className="title">
            <span>© {new Date().getFullYear()} DOL English. All rights reserved.</span>
          </div>
          <div className="links">
            {FOOTER_COPYRIGHT_LINKS.map((item, index) => (
              <span key={item.link} className="footer-nested-links">
                {renderFooterLink(item)}
                {index < FOOTER_COPYRIGHT_LINKS.length - 1 && <span className="separator">|</span>}
              </span>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};
