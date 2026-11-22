// templates/tuhoc-StaticPage.tsx — port OneColumnStaticPage doltech (variant
// default): nội dung trang tĩnh giới thiệu / chính sách / điều khoản / liên hệ.
// Data đến từ TUHOC_*_BLOCKS (lib/tuhoc-lib.ts) — block h1/h2/h3/paragraph, text
// có marker [text](href) tách thành <a> như Link doltech.
import type { OneColumnBlock } from '../lib/tuhoc-lib';

/** Render 1 block paragraph — tách marker [text](href) thành anchor rel nofollow. */
function Paragraph({ html }: { html: string }) {
  const parts = html.split(/(\[[^\]]+\]\([^)]+\))/g);
  return (
    <p>
      {parts.map((part, index) => {
        const match = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
        if (!match) return <span key={index}>{part}</span>;
        const [, text, href] = match;
        return (
          <a key={index} href={href} target="_blank" rel="nofollow noreferrer">
            {text}
          </a>
        );
      })}
    </p>
  );
}

export interface TuhocStaticPageProps {
  blocks: OneColumnBlock[];
  /** Variant lien-he: danh bạ liên hệ (ContactInfo doltech). */
  contacts?: Array<{ label: string; value: string; href: string }>;
  contactIntro?: string;
  testId?: string;
}

export const TuhocStaticPage = ({ blocks, contacts, contactIntro, testId }: TuhocStaticPageProps) => {
  return (
    <div className="one-column-content" data-testid={testId}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'h1':
            return <h1 key={index}>{block.html}</h1>;
          case 'h2':
            return <h2 key={index}>{block.html}</h2>;
          case 'h3':
            return <h3 key={index}>{block.html}</h3>;
          default:
            return <Paragraph key={index} html={block.html} />;
        }
      })}
      {contacts && (
        <div className="tuhoc-contact-list" data-testid="tuhoc-contact-list">
          {contactIntro && <p>{contactIntro}</p>}
          {contacts.map((contact) => (
            <div key={contact.label} className="contact-row">
              <span className="contact-label">{contact.label}</span>
              <a href={contact.href} rel="nofollow">
                {contact.value}
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
