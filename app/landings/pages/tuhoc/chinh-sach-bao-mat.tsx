// pages/tuhoc/chinh-sach-bao-mat.tsx — port apps/landing-tuhoc/pages/
// chinh-sach-bao-mat.tsx (SeoHead "Chính sách bảo mật | tuhoc.dolenglish.vn" +
// OneColumnStaticPage, getStaticProps).
import type { GetStaticProps } from 'next';
import { TuhocLayout } from '../../components/tuhoc-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  TUHOC_CHINH_SACH_BAO_MAT_BLOCKS,
  normalizeTuhocStaticSeo,
  tuhocStaticPageUrlInfo,
} from '../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../lib/seo';
import { TuhocStaticPage } from '../../templates/tuhoc-StaticPage';

export interface TuhocPrivacyProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<TuhocPrivacyProps> = async () => {
  const urlInfo = tuhocStaticPageUrlInfo(
    '/tuhoc/chinh-sach-bao-mat',
    'Chính sách bảo mật | tuhoc.dolenglish.vn',
  );
  return {
    props: {
      seo: normalizeTuhocStaticSeo(
        buildSeoMeta(
          urlInfo,
          'Chính sách bảo mật | tuhoc.dolenglish.vn',
          '/tuhoc/chinh-sach-bao-mat',
        ),
      ),
      ogImageAlt: 'Chính sách bảo mật | tuhoc.dolenglish.vn',
    },
  };
};

export default function TuhocPrivacyPage(props: TuhocPrivacyProps) {
  return (
    <TuhocLayout pageType="LANDING_PRIVACY">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <TuhocStaticPage blocks={TUHOC_CHINH_SACH_BAO_MAT_BLOCKS} testId="tuhoc-privacy" />
    </TuhocLayout>
  );
}
