// pages/dolacademy/dieu-khoan-su-dung.tsx — port apps/landing-dolacademy/pages/
// dieu-khoan-su-dung.tsx (SeoHead "Điều khoản sử dụng | dolacademy.vn",
// getStaticProps).
import type { GetStaticProps } from 'next';
import { DolacademyLayout } from '../../components/dolacademy-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  DOLACADEMY_DIEU_KHOAN_BLOCKS,
  dolacademyStaticPageUrlInfo,
  normalizeDolacademyStaticSeo,
} from '../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DolacademyStaticPage } from '../../templates/dolacademy-StaticPage';

export interface DolacademyTermsProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<DolacademyTermsProps> = async () => {
  const urlInfo = dolacademyStaticPageUrlInfo(
    '/dolacademy/dieu-khoan-su-dung',
    'Điều khoản sử dụng | dolacademy.vn',
  );
  return {
    props: {
      seo: normalizeDolacademyStaticSeo(
        buildSeoMeta(
          urlInfo,
          'Điều khoản sử dụng | dolacademy.vn',
          '/dolacademy/dieu-khoan-su-dung',
        ),
      ),
      ogImageAlt: 'Điều khoản sử dụng | dolacademy.vn',
    },
  };
};

export default function DolacademyTermsPage(props: DolacademyTermsProps) {
  return (
    <DolacademyLayout pageType="LANDING_TERMS">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DolacademyStaticPage blocks={DOLACADEMY_DIEU_KHOAN_BLOCKS} testId="dolacademy-terms" />
    </DolacademyLayout>
  );
}
