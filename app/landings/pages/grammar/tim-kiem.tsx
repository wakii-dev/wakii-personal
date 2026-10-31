// pages/grammar/tim-kiem.tsx — port apps/landing-grammar/pages/static/
// search-result.tsx (NextSeo noindex nofollow + GrammarLandingSearchPage).
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../components/SeoTags';
import { grammarSearchUrlInfo } from '../../lib/grammar-lib';
import { buildSeoMeta } from '../../lib/seo';
import { GrammarSearchResultPage } from '../../templates/grammar-SearchResultPage';

export interface GrammarSearchPageProps {
  query: { q?: string; page?: number };
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getServerSideProps: GetServerSideProps<GrammarSearchPageProps> = async (context) => {
  const q = Array.isArray(context.query.q) ? context.query.q[0] : context.query.q;
  const rawPage = Array.isArray(context.query.page) ? context.query.page[0] : context.query.page;
  const page = Math.max(1, Number(rawPage ?? '1') || 1);
  const query = { q, page };
  const urlInfo = grammarSearchUrlInfo(q);
  return {
    props: {
      query,
      seo: buildSeoMeta(urlInfo, 'Tìm kiếm - DOL Grammar', '/grammar/tim-kiem'),
      ogImageAlt: urlInfo.seo?.dol?.title ?? '',
    },
  };
};

export default function GrammarSearchPage(props: GrammarSearchPageProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <GrammarSearchResultPage query={props.query} />
    </>
  );
}
