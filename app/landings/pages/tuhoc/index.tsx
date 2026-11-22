// pages/tuhoc/index.tsx — port apps/landing-tuhoc/pages/index.tsx (home
// LAND_IELTS/LANDING_HOME): Cache-Control parity (2 ngày) + SEO từ
// tuhocHomeUrlInfo (fixture urlInfo — CMS home khi nối service) + JSON-LD
// verbatim → TuhocHomePage.
import type { GetServerSideProps } from 'next';
import { TuhocLayout } from '../../components/tuhoc-Layout';
import { SeoTags } from '../../components/SeoTags';
import { tuhocHomeUrlInfo } from '../../lib/tuhoc-lib';
import { buildSeoMeta } from '../../lib/seo';
import { TuhocHomePage } from '../../templates/tuhoc-HomePage';

export interface TuhocIndexPageProps {
  seoTitle: string;
  seoDescription: string;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getServerSideProps: GetServerSideProps<TuhocIndexPageProps> = async (context) => {
  // parity doltech pages/index.tsx (landing-tuhoc) — cache 2 ngày.
  context.res.setHeader(
    'Cache-Control',
    'public, s-maxage=172800, stale-while-revalidate=172800, max-age=172800',
  );
  const urlInfo = tuhocHomeUrlInfo();
  return {
    props: {
      seoTitle: urlInfo.seo?.dol?.title ?? '',
      seoDescription: urlInfo.seo?.dol?.description ?? '',
      seo: buildSeoMeta(urlInfo, 'DOL IELTS Đình Lực', '/tuhoc'),
      ogImageAlt: urlInfo.seo?.social?.title ?? '',
    },
  };
};

export default function TuhocIndexPage(props: TuhocIndexPageProps) {
  return (
    <TuhocLayout pageType="LANDING_HOME">
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      {props.seo.schemaHtml && <div hidden dangerouslySetInnerHTML={{ __html: props.seo.schemaHtml }} />}
      <TuhocHomePage seoTitle={props.seoTitle} seoDescription={props.seoDescription} />
    </TuhocLayout>
  );
}
