// pages/tuhoc/dieu-khoan-su-dung.tsx — port apps/landing-tuhoc/pages/
// dieu-khoan-su-dung.tsx (SeoHead "Điều khoản sử dụng | tuhoc.dolenglish.vn" +
// OneColumnStaticPage, getStaticProps).
import type { GetStaticProps } from 'next';
import { TuhocLayout } from '../../components/tuhoc-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  TUHOC_DIEU_KHOAN_BLOCKS,
  normalizeTuhocStaticSeo,
  tuhocStaticPageUrlInfo,
} from '../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../lib/seo';
import { TuhocStaticPage } from '../../templates/tuhoc-StaticPage';

export interface TuhocTermsProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<TuhocTermsProps> = async () => {
  const urlInfo = tuhocStaticPageUrlInfo(
    '/tuhoc/dieu-khoan-su-dung',
    'Điều khoản sử dụng | tuhoc.dolenglish.vn',
  );
  return {
    props: {
      seo: normalizeTuhocStaticSeo(
        buildSeoMeta(
          urlInfo,
          'Điều khoản sử dụng | tuhoc.dolenglish.vn',
          '/tuhoc/dieu-khoan-su-dung',
        ),
      ),
      ogImageAlt: 'Điều khoản sử dụng | tuhoc.dolenglish.vn',
    },
  };
};

export default function TuhocTermsPage(props: TuhocTermsProps) {
  return (
    <TuhocLayout pageType="LANDING_TERMS">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <TuhocStaticPage blocks={TUHOC_DIEU_KHOAN_BLOCKS} testId="tuhoc-terms" />
    </TuhocLayout>
  );
}
