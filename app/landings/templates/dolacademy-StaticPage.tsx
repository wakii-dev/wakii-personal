// templates/dolacademy-StaticPage.tsx — port OneColumnStaticPage doltech cho
// dolacademy (giới thiệu / chính sách / điều khoản / liên hệ). Data đến từ
// DOLACADEMY_*_BLOCKS (lib/dolacademy-lib.ts) — block h1/h2/h3/paragraph, text
// có marker [text](href) tách thành <a> như Link doltech.
import type { OneColumnBlock } from '../lib/dolacademy-lib';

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

export interface DolacademyStaticPageProps {
  blocks: OneColumnBlock[];
  /** Variant lien-he: danh bạ liên hệ (ContactInfo doltech). */
  contacts?: Array<{ label: string; value: string; href: string }>;
  contactIntro?: string;
  testId?: string;
}

export const DolacademyStaticPage = ({
  blocks,
  contacts,
  contactIntro,
  testId,
}: DolacademyStaticPageProps) => {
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
        <div className="dolacademy-contact-list" data-testid="dolacademy-contact-list">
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
