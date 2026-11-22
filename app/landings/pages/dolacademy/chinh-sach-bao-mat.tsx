// pages/dolacademy/chinh-sach-bao-mat.tsx — port apps/landing-dolacademy/pages/
// chinh-sach-bao-mat.tsx (SeoHead "Chính sách bảo mật | dolacademy.vn",
// getStaticProps).
import type { GetStaticProps } from 'next';
import { DolacademyLayout } from '../../components/dolacademy-Layout';
import { SeoTags } from '../../components/SeoTags';
import {
  DOLACADEMY_CHINH_SACH_BAO_MAT_BLOCKS,
  dolacademyStaticPageUrlInfo,
  normalizeDolacademyStaticSeo,
} from '../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DolacademyStaticPage } from '../../templates/dolacademy-StaticPage';

export interface DolacademyPrivacyProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getStaticProps: GetStaticProps<DolacademyPrivacyProps> = async () => {
  const urlInfo = dolacademyStaticPageUrlInfo(
    '/dolacademy/chinh-sach-bao-mat',
    'Chính sách bảo mật | dolacademy.vn',
  );
  return {
    props: {
      seo: normalizeDolacademyStaticSeo(
        buildSeoMeta(
          urlInfo,
          'Chính sách bảo mật | dolacademy.vn',
          '/dolacademy/chinh-sach-bao-mat',
        ),
      ),
      ogImageAlt: 'Chính sách bảo mật | dolacademy.vn',
    },
  };
};

export default function DolacademyPrivacyPage(props: DolacademyPrivacyProps) {
  return (
    <DolacademyLayout pageType="LANDING_PRIVACY">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DolacademyStaticPage
        blocks={DOLACADEMY_CHINH_SACH_BAO_MAT_BLOCKS}
        testId="dolacademy-privacy"
      />
    </DolacademyLayout>
  );
}
