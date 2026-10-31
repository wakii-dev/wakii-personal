// pages/tuhoc/lien-he.tsx — port apps/landing-tuhoc/pages/lien-he.tsx
// (SeoHead "Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn" +
// OneColumnStaticPage + ContactInfo otherContacts, getStaticProps).
import type { GetStaticProps } from 'next';
import { TuhocLayout } from '../../components/tuhoc-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  TUHOC_LIEN_HE,
  normalizeTuhocStaticSeo,
  tuhocStaticPageUrlInfo,
} from '../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../lib/seo';
import { TuhocStaticPage } from '../../templates/tuhoc-StaticPage';

export interface TuhocLienHeProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<TuhocLienHeProps> = async () => {
  const urlInfo = tuhocStaticPageUrlInfo(
    '/tuhoc/lien-he',
    'Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn',
  );
  return {
    props: {
      seo: normalizeTuhocStaticSeo(
        buildSeoMeta(
          urlInfo,
          'Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn',
          '/tuhoc/lien-he',
        ),
      ),
      ogImageAlt: 'Liên hệ - DOL IELTS Đình Lực | tuhoc.dolenglish.vn',
    },
  };
};

export default function TuhocLienHePage(props: TuhocLienHeProps) {
  return (
    <TuhocLayout pageType="LANDING_CONTACT">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <TuhocStaticPage
        blocks={[{ type: 'h1', html: TUHOC_LIEN_HE.title }]}
        contacts={TUHOC_LIEN_HE.contacts.map((contact) => ({ ...contact }))}
        contactIntro={TUHOC_LIEN_HE.intro}
        testId="tuhoc-lien-he"
      />
    </TuhocLayout>
  );
}
