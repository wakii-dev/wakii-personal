// pages/dictionary/tim-kiem.tsx — port apps/landing-dictionary/pages/static/
// search-result.tsx: query.q → useFetchDictionaryDetail (mock lib search);
// NextSeo noindex nofollow parity.
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../components/SeoTags';
import {
  SEARCH_QUERY_MAX_LENGTH,
  dictionarySearchUrlInfo,
  searchDictionary,
} from '../../lib/dictionary-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DictionarySearchResultPage } from '../../templates/dictionary-SearchResultPage';

export interface DictionarySearchPageProps {
  query: { q?: string };
  results: ReturnType<typeof searchDictionary>['results'];
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getServerSideProps: GetServerSideProps<DictionarySearchPageProps> = async (context) => {
  const rawQ = context.query.q;
  const q = (Array.isArray(rawQ) ? rawQ[0] : rawQ)?.slice(0, SEARCH_QUERY_MAX_LENGTH);
  const query = { q };
  const urlInfo = dictionarySearchUrlInfo(q);
  return {
    props: {
      query,
      results: searchDictionary({ query: q, page: 1, size: 10 }).results,
      seo: buildSeoMeta(urlInfo, 'Tìm kiếm - DOL Dictionary', '/dictionary/tim-kiem'),
      ogImageAlt: urlInfo.seo?.dol?.title ?? '',
    },
  };
};

export default function DictionarySearchPage(props: DictionarySearchPageProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DictionarySearchResultPage query={props.query} results={props.results} />
    </>
  );
}
