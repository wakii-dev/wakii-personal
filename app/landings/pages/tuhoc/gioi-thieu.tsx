// pages/tuhoc/gioi-thieu.tsx — port apps/landing-tuhoc/pages/gioi-thieu.tsx
// (SeoHead "About | tuhoc.dolenglish.vn" + OneColumnStaticPage, getStaticProps).
import type { GetStaticProps } from 'next';
import { TuhocLayout } from '../../components/tuhoc-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  TUHOC_GIOI_THIEU_BLOCKS,
  normalizeTuhocStaticSeo,
  tuhocStaticPageUrlInfo,
} from '../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../lib/seo';
import { TuhocStaticPage } from '../../templates/tuhoc-StaticPage';

export interface TuhocGioiThieuProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<TuhocGioiThieuProps> = async () => {
  const urlInfo = tuhocStaticPageUrlInfo('/tuhoc/gioi-thieu', 'About | tuhoc.dolenglish.vn');
  return {
    props: {
      seo: normalizeTuhocStaticSeo(
        buildSeoMeta(urlInfo, 'About | tuhoc.dolenglish.vn', '/tuhoc/gioi-thieu'),
      ),
      ogImageAlt: 'About | tuhoc.dolenglish.vn',
    },
  };
};

export default function TuhocGioiThieuPage(props: TuhocGioiThieuProps) {
  return (
    <TuhocLayout pageType="LANDING_ABOUT">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <TuhocStaticPage blocks={TUHOC_GIOI_THIEU_BLOCKS} testId="tuhoc-gioi-thieu" />
    </TuhocLayout>
  );
}
