// templates/grammar-HomePage.tsx — port GrammarLandingHomePageNotAuth/Auth
// (SectionHomeHero + SectionHomeReasons + divider + SectionHomeTheory Lý thuyết
// + divider + SectionHomeTheory Bài tập) bọc trong GrammarLayout. Auth variant
// doltech thêm SectionHomeRecentBlogs (feed cá nhân hoá) — wakii chưa có service
// user-grammar → giữ khung NotAuth cho cả 2, chỉ đổi CTA hero như doltech.
import { GrammarLayout } from '../components/grammar-Layout';
import {
  GrammarSectionDivider,
  SectionHomeHero,
  SectionHomeReasons,
  SectionHomeTheory,
} from '../components/grammar-HomeSections';
import {
  GrammarTemplateTypeEnum,
  lessonListUrl,
  type GrammarLesson,
  type GrammarTopic,
} from '../lib/grammar-lib';

export interface GrammarHomePageProps {
  theoryList: GrammarLesson[];
  exerciseList: GrammarLesson[];
  topicList: GrammarTopic[];
  /** dol.title CMS (HTML highlight) — SectionHomeHero. */
  seoTitle?: string;
  seoDescription?: string;
  isLoggedIn?: boolean;
}

export const GrammarHomePage = ({
  theoryList,
  exerciseList,
  topicList,
  seoTitle,
  seoDescription,
  isLoggedIn = false,
}: GrammarHomePageProps) => {
  return (
    <GrammarLayout pageType={GrammarTemplateTypeEnum.LANDING_HOME}>
      <SectionHomeHero
        title={seoTitle}
        description={seoDescription}
        topics={topicList}
        isLoggedIn={isLoggedIn}
      />
      <SectionHomeReasons />
      <GrammarSectionDivider />
      <SectionHomeTheory
        title="Lý thuyết"
        description="Tìm hiểu các bài học lý thuyết đang được xem nhiều nhất."
        data={theoryList}
        viewAllUrl={lessonListUrl('theory')}
        type="theory"
      />
      <GrammarSectionDivider />
      <SectionHomeTheory
        title="Bài tập"
        description="Top các bài tập có nhiều lượt làm nhất tại DOL Grammar."
        data={exerciseList}
        viewAllUrl={lessonListUrl('exercise')}
        type="exercise"
      />
    </GrammarLayout>
  );
};
