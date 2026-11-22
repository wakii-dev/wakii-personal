// pages/dolacademy/gioi-thieu.tsx — port apps/landing-dolacademy/pages/
// gioi-thieu.tsx (SeoHead "About | dolacademy.vn" + OneColumnStaticPage,
// getStaticProps).
import type { GetStaticProps } from 'next';
import { DolacademyLayout } from '../../components/dolacademy-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  DOLACADEMY_GIOI_THIEU_BLOCKS,
  dolacademyStaticPageUrlInfo,
  normalizeDolacademyStaticSeo,
} from '../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DolacademyStaticPage } from '../../templates/dolacademy-StaticPage';

export interface DolacademyGioiThieuProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<DolacademyGioiThieuProps> = async () => {
  const urlInfo = dolacademyStaticPageUrlInfo('/dolacademy/gioi-thieu', 'About | dolacademy.vn');
  return {
    props: {
      seo: normalizeDolacademyStaticSeo(
        buildSeoMeta(urlInfo, 'About | dolacademy.vn', '/dolacademy/gioi-thieu'),
      ),
      ogImageAlt: 'About | dolacademy.vn',
    },
  };
};

export default function DolacademyGioiThieuPage(props: DolacademyGioiThieuProps) {
  return (
    <DolacademyLayout pageType="LANDING_ABOUT">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DolacademyStaticPage blocks={DOLACADEMY_GIOI_THIEU_BLOCKS} testId="dolacademy-gioi-thieu" />
    </DolacademyLayout>
  );
}
