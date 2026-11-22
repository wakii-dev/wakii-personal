// pages/grammar/ly-thuyet.tsx — port LANDING_GRAMMAR_THEORY listing
// (hardCodeHeadTags: canonical + rel prev/next ?topic=&page=).
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../components/SeoTags';
import { grammarLessonListUrlInfo } from '../../lib/grammar-lib';
import { buildSeoMeta } from '../../lib/seo';
import {
  GrammarLessonListingPage,
  type GrammarLessonListingPageProps,
} from '../../templates/grammar-LessonListingPage';

export interface GrammarTheoryPageProps extends GrammarLessonListingPageProps {
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
  prevUrl?: string;
  nextUrl?: string;
}

function buildPagedLinks(topicSegment?: string, page = 1): { prevUrl?: string; nextUrl?: string } {
  const query = (p: number) => {
    const params = new URLSearchParams();
    if (topicSegment) params.set('topic', topicSegment);
    if (p > 1) params.set('page', String(p));
    const qs = params.toString();
    return qs ? `/grammar/ly-thuyet?${qs}` : '/grammar/ly-thuyet';
  };
  return { prevUrl: page > 1 ? query(page - 1) : undefined, nextUrl: query(page + 1) };
}

export const getServerSideProps: GetServerSideProps<GrammarTheoryPageProps> = async (context) => {
  const topicSegment = Array.isArray(context.query.topic) ? context.query.topic[0] : context.query.topic;
  const rawPage = Array.isArray(context.query.page) ? context.query.page[0] : context.query.page;
  const page = Math.max(1, Number(rawPage ?? '1') || 1);
  const urlInfo = grammarLessonListUrlInfo('theory');
  const { prevUrl, nextUrl } = buildPagedLinks(topicSegment, page);
  return {
    props: {
      type: 'theory',
      topicSegment,
      page,
      seo: buildSeoMeta(urlInfo, 'Lý thuyết Ngữ pháp - DOL Grammar', '/grammar/ly-thuyet'),
      ogImageAlt: urlInfo.seo?.dol?.title ?? '',
      prevUrl,
      nextUrl,
    },
  };
};

export default function GrammarTheoryPage(props: GrammarTheoryPageProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      {/* hardCodeHeadTags doltech — rel prev/next pagination listing */}
      {props.prevUrl && <link rel="prev" href={props.prevUrl} />}
      {props.nextUrl && <link rel="next" href={props.nextUrl} />}
      <GrammarLessonListingPage type={props.type} topicSegment={props.topicSegment} page={props.page} />
    </>
  );
}
