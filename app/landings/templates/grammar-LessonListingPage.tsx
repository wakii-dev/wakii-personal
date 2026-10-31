// templates/grammar-LessonListingPage.tsx — port GrammarLandingTheoryPage /
// GrammarLandingExercisePage (SectionLessonHero + sidebar topics + listing body
// NotAuthor variant) bọc trong GrammarLayout. query ?topic=&page= parse tại
// getServerSideProps (doltech getDataPreRendering cùng query).
import { GrammarLayout } from '../components/grammar-Layout';
import {
  GrammarSectionDivider,
} from '../components/grammar-HomeSections';
import {
  SectionLessonHero,
  SectionLessonListing,
  SectionLessonSideBar,
} from '../components/grammar-LessonListing';
import {
  GrammarTopicTypeByUrl,
  GrammarTopicTypeEnum,
  GrammarTopicTypeContent,
  GrammarTemplateTypeEnum,
  getGrammarExerciseListing,
  getGrammarTheoryListing,
  getGrammarTopics,
  type GrammarTopicId,
} from '../lib/grammar-lib';

export interface GrammarLessonListingPageProps {
  type: 'theory' | 'exercise';
  /** ?topic= segment (doltech GrammarTopicTypeByUrl) — mặc định thì trong tiếng Anh. */
  topicSegment?: string;
  /** ?page= 1-based (doltech query?.page - 1 || 0). */
  page?: number;
}

export const GrammarLessonListingPage = ({
  type,
  topicSegment,
  page = 1,
}: GrammarLessonListingPageProps) => {
  const pageType =
    type === 'theory'
      ? GrammarTemplateTypeEnum.LANDING_GRAMMAR_THEORY
      : GrammarTemplateTypeEnum.LANDING_GRAMMAR_EXERCISE;
  const heroUrlInfo =
    type === 'theory' ? GRAMMAR_HERO_THEORY : GRAMMAR_HERO_EXERCISE;

  // doltech: query?.topic ? GrammarTopicTypeByUrl[topic] : CAC_THI_TRONG_TIENG_ANH
  const topicId: GrammarTopicId =
    (topicSegment && GrammarTopicTypeByUrl[topicSegment]) ||
    GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH;
  const currentPageIndex = page - 1 || 0;
  const listing =
    type === 'theory'
      ? getGrammarTheoryListing({ page: currentPageIndex, size: 5, topicId })
      : getGrammarExerciseListing({ page: currentPageIndex, size: 5, topicId });

  return (
    <GrammarLayout pageType={pageType}>
      <SectionLessonHero
        title={heroUrlInfo.tocTitle}
        description={heroUrlInfo.description}
      />
      <div className="grammar-lesson-body">
        <div className="grammar-lesson-content">
          <SectionLessonSideBar
            topicData={getGrammarTopics().data}
            defaultTopicId={topicId}
            type={type}
          />
          <SectionLessonListing
            title={GrammarTopicTypeContent[topicId]}
            lessons={listing.data.content}
            totalPages={listing.data.totalPages}
            currentPageIndex={currentPageIndex}
            type={type}
            topicId={topicId}
          />
        </div>
      </div>
      <GrammarSectionDivider />
    </GrammarLayout>
  );
};

/** Hero text từ grammarLessonListUrlInfo (tocTitle ưu tiên như doltech). */
const GRAMMAR_HERO_THEORY = {
  tocTitle: 'Lý thuyết Ngữ pháp',
  description:
    'Toàn bộ bài học lý thuyết ngữ pháp tiếng Anh được phân loại theo chủ đề, kèm bài tập đi liền sau mỗi bài.',
};
const GRAMMAR_HERO_EXERCISE = {
  tocTitle: 'Bài tập Ngữ pháp',
  description:
    'Bài tập ngữ pháp tiếng Anh theo từng chủ đề, có đáp án và tiến độ làm bài được lưu lại.',
};
