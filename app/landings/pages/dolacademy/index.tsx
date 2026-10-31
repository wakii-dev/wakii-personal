// pages/dolacademy/index.tsx — port apps/landing-dolacademy/pages/index.tsx
// (home LAND_TONG_K12): Cache-Control parity (2 ngày) + SEO từ
// dolacademyHomeUrlInfo (fixture urlInfo — CMS home khi nối service) + JSON-LD
// verbatim → DolacademyHomePage.
import type { GetServerSideProps } from 'next';
import { DolacademyLayout } from '../../components/dolacademy-Layout';
import { SeoTags } from '../../components/SeoTags';
import { dolacademyHomeUrlInfo } from '../../lib/dolacademy-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DolacademyHomePage } from '../../templates/dolacademy-HomePage';

export interface DolacademyIndexPageProps {
  seoTitle: string;
  seoDescription: string;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getServerSideProps: GetServerSideProps<DolacademyIndexPageProps> = async (context) => {
  // parity doltech pages/index.tsx (landing-dolacademy) — cache 2 ngày.
  context.res.setHeader(
    'Cache-Control',
    'public, s-maxage=172800, stale-while-revalidate=172800, max-age=172800',
  );
  const urlInfo = dolacademyHomeUrlInfo();
  return {
    props: {
      seoTitle: urlInfo.seo?.dol?.title ?? '',
      seoDescription: urlInfo.seo?.dol?.description ?? '',
      seo: buildSeoMeta(urlInfo, 'DOL Academy', '/dolacademy'),
      ogImageAlt: urlInfo.seo?.social?.title ?? '',
    },
  };
};

export default function DolacademyIndexPage(props: DolacademyIndexPageProps) {
  return (
    <DolacademyLayout pageType="LAND_TONG_K12">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      {props.seo.schemaHtml && <div hidden dangerouslySetInnerHTML={{ __html: props.seo.schemaHtml }} />}
      <DolacademyHomePage seoTitle={props.seoTitle} seoDescription={props.seoDescription} />
    </DolacademyLayout>
  );
}
