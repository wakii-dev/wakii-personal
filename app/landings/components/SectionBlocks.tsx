// components/SectionBlocks.tsx — renderer composed page-builder blocks
// (doltech PageSectionDTO). Detail blog body (BlogDetail.body) và sections
// trang generic đều qua đây — block payload tự do theo type (content.yaml
// PageSection additionalProperties), mỗi type một case, default Render description.
import Link from 'next/link';
import type { PageSection } from '../lib/models';

interface SectionBlocksProps {
  sections: PageSection[];
}

interface CtaPayload {
  label?: string;
  href?: string;
}

interface FeatureItem {
  title?: string;
  description?: string;
  name?: string;
  quote?: string;
  q?: string;
  a?: string;
}

const renderSection = (section: PageSection) => {
  switch (section.type) {
    case 'hero':
      return (
        <section className="section-block section-hero-block">
          {section.mediaInfo?.[0]?.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="hero-image" src={section.mediaInfo[0].url} alt={section.mediaInfo[0].alt ?? ''} />
          )}
          <h1 className="hero-headline">{String(section.headline ?? section.description ?? '')}</h1>
          {section.subHeadline ? <p className="hero-sub-headline">{String(section.subHeadline)}</p> : null}
          {section.cta ? (
            <Link className="cta-button" href={String((section.cta as CtaPayload).href ?? section.link ?? '#')}>
              {String((section.cta as CtaPayload).label ?? 'Tìm hiểu thêm')}
            </Link>
          ) : null}
        </section>
      );
    case 'features':
      return (
        <section className="section-block section-features">
          <h2 className="section-title">{String(section.description ?? '')}</h2>
          <div className="feature-grid">
            {(section.items as FeatureItem[] | undefined)?.map((item, i) => (
              <div key={i} className="feature-item">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      );
    case 'testimonials':
      return (
        <section className="section-block section-testimonials">
          <h2 className="section-title">{String(section.description ?? '')}</h2>
          <div className="testimonial-grid">
            {(section.items as FeatureItem[] | undefined)?.map((item, i) => (
              <blockquote key={i} className="testimonial-item">
                <p>{item.quote}</p>
                <footer>{item.name}</footer>
              </blockquote>
            ))}
          </div>
        </section>
      );
    case 'faq':
      return (
        <section className="section-block section-faq">
          <h2 className="section-title">{String(section.description ?? '')}</h2>
          {(section.items as FeatureItem[] | undefined)?.map((item, i) => (
            <details key={i} className="faq-item">
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </section>
      );
    case 'cta':
      return (
        <section className="section-block section-cta">
          <p className="cta-label">{String(section.description ?? '')}</p>
          <Link className="cta-button" href={String((section.cta as CtaPayload)?.href ?? section.link ?? '#')}>
            {String((section.cta as CtaPayload)?.label ?? 'Đăng ký')}
          </Link>
        </section>
      );
    case 'rich-text':
      return (
        <section className="section-block section-rich-text">
          <p>{String(section.description ?? '')}</p>
        </section>
      );
    case 'sample-answer':
      return (
        <section className="section-block section-sample-answer">
          <p>{String(section.description ?? '')}</p>
          {section.link ? (
            <Link className="sample-link" href={section.link}>
              Xem bài mẫu
            </Link>
          ) : null}
        </section>
      );
    default:
      return (
        <section className="section-block section-generic" data-section-type={section.type}>
          {section.description ? <p>{String(section.description)}</p> : null}
          {section.link ? <Link href={section.link}>Xem thêm</Link> : null}
        </section>
      );
  }
};

/** Render danh sách section theo `ordering` (composer content-svc đã sort). */
export const SectionBlocks = ({ sections }: SectionBlocksProps) => {
  return <div className="section-blocks">{sections.map((s) => renderSection(s))}</div>;
};
