// pages/grammar/bai/[slug].tsx — port BLOG_GRAMMAR_THEORY/EXERCISE detail route
// (catch-all slug của doltech [...slug] → template theo templateTypeId).
import type { GetServerSideProps } from 'next';
import { SeoTags } from '../../../components/SeoTags';
import { getGrammarLessonByUrl, grammarLessonUrlInfo } from '../../../lib/grammar-lib';
import { buildSeoMeta } from '../../../lib/seo';
import { GrammarLessonDetailPage } from '../../../templates/grammar-LessonDetailPage';

export interface GrammarLessonDetailProps {
  lessonPath: string;
  seo: ReturnType<typeof buildSeoMeta>;
  ogImageAlt: string;
  notFound?: boolean;
}

export const getServerSideProps: GetServerSideProps<GrammarLessonDetailProps> = async (context) => {
  const slug = Array.isArray(context.params?.slug) ? context.params.slug.join('/') : context.params?.slug;
  const lessonPath = `/grammar/bai/${slug ?? ''}`;
  const found = getGrammarLessonByUrl(lessonPath);
  if (!found) {
    context.res.statusCode = 404;
    return { notFound: true };
  }
  const urlInfo = grammarLessonUrlInfo(found.lesson);
  return {
    props: {
      lessonPath,
      seo: buildSeoMeta(urlInfo, found.lesson.dol.title, lessonPath),
      ogImageAlt: found.lesson.dol.title,
    },
  };
};

export default function GrammarLessonDetail(props: GrammarLessonDetailProps) {
  return (
    <>
      <SeoTags seo={props.seo} ogImageAlt={props.ogImageAlt} />
      <GrammarLessonDetailPage lessonPath={props.lessonPath} />
    </>
  );
}
