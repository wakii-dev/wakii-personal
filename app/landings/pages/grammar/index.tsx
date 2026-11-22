// pages/grammar/index.tsx — port apps/landing-grammar/pages/index.tsx:
// Cache-Control parity + SEO từ grammarHomeUrlInfo (title CMS HTML như
// SectionHomeHero) + JSON-LD verbatim → GrammarHomePage (NotAuth variant).
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../components/SeoTags';
import {
  getGrammarLatestLessons,
  getGrammarTopics,
  grammarHomeUrlInfo,
} from '../../lib/grammar-lib';
import { buildSeoMeta } from '../../lib/seo';
import { GrammarHomePage } from '../../templates/grammar-HomePage';

export interface GrammarIndexPageProps {
  theoryList: ReturnType<typeof getGrammarLatestLessons>;
  exerciseList: ReturnType<typeof getGrammarLatestLessons>;
  topicList: ReturnType<typeof getGrammarTopics>['data'];
  seoTitle: string;
  seoDescription: string;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
}

export const getServerSideProps: GetServerSideProps<GrammarIndexPageProps> = async (context) => {
  // parity doltech pages/index.tsx (grammar) — cache 2 ngày.
  context.res.setHeader(
    'Cache-Control',
    'public, s-maxage=172800, stale-while-revalidate=172800, max-age=172800',
  );
  const urlInfo = grammarHomeUrlInfo();
  return {
    props: {
      theoryList: getGrammarLatestLessons('theory', 10),
      exerciseList: getGrammarLatestLessons('exercise', 10),
      topicList: getGrammarTopics().data,
      seoTitle: urlInfo.seo?.dol?.title ?? '',
      seoDescription: urlInfo.seo?.dol?.description ?? '',
      seo: buildSeoMeta(urlInfo, 'DOL Grammar', '/grammar'),
      ogImageAlt: urlInfo.seo?.social?.title ?? '',
    },
  };
};

export default function GrammarIndexPage(props: GrammarIndexPageProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      {props.seo.schemaHtml && <div hidden dangerouslySetInnerHTML={{ __html: props.seo.schemaHtml }} />}
      <GrammarHomePage
        theoryList={props.theoryList}
        exerciseList={props.exerciseList}
        topicList={props.topicList}
        seoTitle={props.seoTitle}
        seoDescription={props.seoDescription}
      />
    </>
  );
}
