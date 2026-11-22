// pages/dolacademy/lien-he.tsx — port apps/landing-dolacademy/pages/lien-he.tsx
// (SeoHead "Liên hệ | dolacademy.vn" + OneColumnStaticPage + ContactInfo,
// getStaticProps).
import type { GetStaticProps } from 'next';
import { DolacademyLayout } from '../../components/dolacademy-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  DOLACADEMY_LIEN_HE,
  dolacademyStaticPageUrlInfo,
  normalizeDolacademyStaticSeo,
} from '../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DolacademyStaticPage } from '../../templates/dolacademy-StaticPage';

export interface DolacademyLienHeProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<DolacademyLienHeProps> = async () => {
  const urlInfo = dolacademyStaticPageUrlInfo('/dolacademy/lien-he', 'Liên hệ | dolacademy.vn');
  return {
    props: {
      seo: normalizeDolacademyStaticSeo(
        buildSeoMeta(urlInfo, 'Liên hệ | dolacademy.vn', '/dolacademy/lien-he'),
      ),
      ogImageAlt: 'Liên hệ | dolacademy.vn',
    },
  };
};

export default function DolacademyLienHePage(props: DolacademyLienHeProps) {
  return (
    <DolacademyLayout pageType="LANDING_CONTACT">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DolacademyStaticPage
        blocks={[{ type: 'h1', html: DOLACADEMY_LIEN_HE.title }]}
        contacts={DOLACADEMY_LIEN_HE.contacts.map((contact) => ({ ...contact }))}
        contactIntro={DOLACADEMY_LIEN_HE.intro}
        testId="dolacademy-lien-he"
      />
    </DolacademyLayout>
  );
}
