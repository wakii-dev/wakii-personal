// pages/dictionary/index.tsx — port apps/landing-dictionary/pages/index.tsx:
// getServerSideProps (Cache-Control parity doltech s-maxage=172800) + SEO
// (buildSeoMeta từ dictionaryHomeUrlInfo + og:site_name hardcode doltech +
// JSON-LD schemaHtml verbatim) → DictionaryHomePage.
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../components/SeoTags';
import {
  getDictionaryNewWords,
  getDictionaryStatistics,
  dictionaryHomeUrlInfo,
} from '../../lib/dictionary-lib';
import { buildSeoMeta } from '../../lib/seo';
import { DictionaryHomePage } from '../../templates/dictionary-HomePage';

export interface DictionaryIndexPageProps {
  dictionaryNewWords: ReturnType<typeof getDictionaryNewWords>;
  dictionaryStatictics: ReturnType<typeof getDictionaryStatistics>;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

/** hardCodeHeadTags doltech — og:site_name (SeoTags không render field này). */
function DictionaryHeadExtras({ siteName }: { siteName: string }) {
  return (
    <>
      <meta property="og:site_name" content={siteName} />
      <meta property="og:locale" content="vi_VN" />
    </>
  );
}

export const getServerSideProps: GetServerSideProps<DictionaryIndexPageProps> = async (context) => {
  // parity doltech pages/index.tsx (dictionary) — cache 2 ngày.
  context.res.setHeader(
    'Cache-Control',
    'public, s-maxage=172800, stale-while-revalidate=172800, max-age=172800',
  );
  const urlInfo = dictionaryHomeUrlInfo();
  return {
    props: {
      dictionaryNewWords: getDictionaryNewWords(6),
      dictionaryStatictics: getDictionaryStatistics(),
      seo: buildSeoMeta(urlInfo, 'DOL Dictionary', '/dictionary'),
      ogImageAlt: urlInfo.seo?.dol?.title ?? '',
    },
  };
};

export default function DictionaryIndexPage(props: DictionaryIndexPageProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <DictionaryHeadExtras siteName="Từ điển Việt - Anh chính xác nhất, chi tiết nhất." />
      {/* google.schemaHtml — JSON-LD inject verbatim (doltech schemaScript) */}
      {props.seo.schemaHtml && <div hidden dangerouslySetInnerHTML={{ __html: props.seo.schemaHtml }} />}
      <DictionaryHomePage
        dictionaryNewWords={props.dictionaryNewWords}
        dictionaryStatictics={props.dictionaryStatictics}
      />
    </>
  );
}
