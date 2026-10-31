// SectionResources — widget "Các nguồn tài nguyên khác" (port SectionResources +
// ResourceCard doltech): 3 thẻ link ngoài (DOL Dictionary, IELTS Online Test,
// IELTS Writing sample) — grid 1 cột, 2 cột từ 481px, hover nâng shadow.
import type { ReactNode } from 'react';
import { colorsV2, shadows } from '@wakii/fe-shared/dol-theme';
import { IconDictionary, IconNotebook, IconOnlineTest } from './lms-icons';
import { dolTextStyle, SECTION_TITLE_STYLE, verticalSpace } from './lms-tokens';

const SEO_PREFIX = 'https://www.dolenglish.vn/';

interface ResourceItem {
  title: string;
  description: string;
  href: string;
  icon: ReactNode;
}

const RESOURCES: ResourceItem[] = [
  {
    title: 'DOL Dictionary',
    description: 'Từ điển Việt - Anh chính xác nhất, và kèm theo  lưu ý riêng cho từng từ.',
    href: 'https://dictionary.dolenglish.vn/',
    icon: <IconDictionary color={colorsV2.primary100} />,
  },
  {
    title: 'IELTS Online Test',
    description: 'Kho đề Reading, Listening với giải thích chi tiết theo Linearthinking.',
    href: `${SEO_PREFIX}luyen-thi-ielts/free-ielts-online-test`,
    icon: <IconOnlineTest color={colorsV2.primary100} />,
  },
  {
    title: 'IELTS Writing sample',
    description: 'Bài mẫu 8.0+ cập nhật mỗi tuần.',
    href: `${SEO_PREFIX}category/tong-hop-sample-ielts-writing`,
    icon: <IconNotebook color={colorsV2.primary100} />,
  },
];

/** ResourceCard parity — trắng viền gray20, icon ô primary10, hover shadow. */
function ResourceCard({ item }: { item: ResourceItem }) {
  return (
    <div
      className="resource-card grid items-start hover:shadow-[var(--lms-hover-shadow)]"
      style={{
        borderRadius: 16,
        padding: 16,
        border: `1px solid ${colorsV2.gray20}`,
        backgroundColor: colorsV2.white100,
        boxShadow: shadows.neutralBlueToBot1,
        gridTemplateColumns: 'max-content minmax(0, 1fr)',
        gap: 12,
        cursor: 'pointer',
        // hover shadow parity neutralBlueToBot4 (CSS var — Tailwind arbitrary ở class)
        ['--lms-hover-shadow' as string]: shadows.neutralBlueToBot4,
      }}
    >
      <div
        className="icon-wrapper flex items-center justify-center"
        style={{ borderRadius: 8, backgroundColor: colorsV2.primary10, padding: 8, fontSize: 24 }}
      >
        {item.icon}
      </div>
      <div>
        <p style={{ ...dolTextStyle('semi-bold/16-24', 'black100'), marginBottom: 4 }}>{item.title}</p>
        <p style={dolTextStyle('regular/14-20', 'gray120')}>{item.description}</p>
      </div>
    </div>
  );
}

export function SectionResources() {
  return (
    <section
      className="section-resources"
      style={{ ...verticalSpace(20) }}
      aria-label="Các nguồn tài nguyên khác"
    >
      <p style={SECTION_TITLE_STYLE}>Các nguồn tài nguyên khác</p>
      <div className="grid gap-3 min-[461px]:grid-cols-2 min-[461px]:gap-4">
        {RESOURCES.map((item) => (
          <a key={item.title} href={item.href} target="_blank" rel="noreferrer" className="no-underline">
            <ResourceCard item={item} />
          </a>
        ))}
      </div>
    </section>
  );
}
