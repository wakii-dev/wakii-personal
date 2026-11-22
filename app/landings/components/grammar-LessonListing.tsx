// components/grammar-LessonListing.tsx — port theory-and-exercise-page components:
//   SectionLessonHero (purple hero), SectionLessonSideBar (topic pills scroll ngang
//   mobile / cột desktop), GrammarSideBarItem (selected purple10), GrammarLessonList
//   (line divider + card isShowImage), EmptyLesson, PaginationPaging (Link SEO).
import Link from 'next/link';
import {
  GrammarTopicTypeContent,
  lessonListUrl,
  type GrammarLesson,
  type GrammarTopic,
  type GrammarTopicId,
} from '../lib/grammar-lib';
import { ExerciseCardBlogGrammar, GrammarCardBlog } from './grammar-HomeSections';

/** ── SectionLessonHero ──────────────────────────────────────────────────── */
export const SectionLessonHero = ({ title, description }: { title?: string; description?: string }) => (
  <div className="grammar-lesson-hero">
    <div className="text-wrapper">
      {/* doltech render title CMS dạng HTML */}
      <h1 className="grammar-lesson-hero-title" dangerouslySetInnerHTML={{ __html: title ?? '' }} />
      <p className="grammar-lesson-hero-description">{description}</p>
    </div>
  </div>
);

/** ── SectionLessonSideBar (GrammarSideBarItem) ──────────────────────────── */
export const SectionLessonSideBar = ({
  topicData = [],
  defaultTopicId,
  type,
}: {
  topicData?: GrammarTopic[];
  defaultTopicId?: GrammarTopicId;
  type: 'theory' | 'exercise';
}) => {
  return (
    <nav className="grammar-sidebar" aria-label="Chủ đề ngữ pháp">
      {topicData.map((topic) => (
        <Link
          key={topic.id}
          href={lessonListUrl(type, topic.topicId)}
          className={`grammar-side-bar-item${defaultTopicId === topic.topicId ? ' selected' : ''}`}
          aria-current={defaultTopicId === topic.topicId ? 'page' : undefined}
        >
          <span className="media" aria-hidden="true">
            {topic.imageTopicUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={topic.imageTopicUrl} alt={GrammarTopicTypeContent[topic.topicId]} />
            ) : (
              <span className="empty-state" />
            )}
          </span>
          <span className="text">{GrammarTopicTypeContent[topic.topicId]}</span>
        </Link>
      ))}
    </nav>
  );
};

/** ── GrammarLessonList ──────────────────────────────────────────────────── */
export const GrammarLessonList = ({
  type,
  data = [],
}: {
  type: 'theory' | 'exercise';
  data?: GrammarLesson[];
}) => (
  <div className="grammar-lesson-list">
    {data.map((lesson, index) => (
      <div key={lesson.id ?? index} className="line-wrapper">
        {index !== 0 && <div className="line-divider" aria-hidden="true" />}
        <GrammarCardBlog lesson={lesson} type={type} isShowImage />
      </div>
    ))}
  </div>
);

/** ── EmptyLesson ────────────────────────────────────────────────────────── */
export const EmptyLesson = () => (
  <div className="empty-lesson">
    <div className="image-wrapper" aria-hidden="true">
      📖
    </div>
    <p className="text">Chủ đề này hiện chưa có bài viết nào. Bạn quay lại sau nhé!</p>
  </div>
);

/** ── PaginationPaging (Link SEO-friendly ?topic=&page=N) ────────────────── */
export const GrammarPagination = ({
  totalPages,
  currentPageIndex,
  type,
  topicId,
}: {
  totalPages: number;
  currentPageIndex: number;
  type: 'theory' | 'exercise';
  topicId?: GrammarTopicId;
}) => {
  if (totalPages < 2) return null;
  const base = lessonListUrl(type, topicId);
  const hrefFor = (pageIndex: number) => {
    const [basePath, query = ''] = base.split('?');
    const params = new URLSearchParams(query);
    if (topicId) params.set('topic', params.get('topic') ?? '');
    if (pageIndex > 0) params.set('page', String(pageIndex + 1));
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const pages = Array.from({ length: totalPages }, (_, index) => index);
  return (
    <nav className="pagination" aria-label="Pagination">
      {pages.map((pageIndex) => (
        <Link
          key={pageIndex}
          href={hrefFor(pageIndex)}
          className={`pagination-item${pageIndex === currentPageIndex ? ' active' : ''}`}
          aria-current={pageIndex === currentPageIndex ? 'page' : undefined}
        >
          {pageIndex + 1}
        </Link>
      ))}
    </nav>
  );
};

/** ── SectionLessonListingNotAuthor (body phải của trang danh mục) ───────── */
export const SectionLessonListing = ({
  title,
  lessons,
  totalPages,
  currentPageIndex,
  type,
  topicId,
}: {
  title?: string;
  lessons: GrammarLesson[];
  totalPages: number;
  currentPageIndex: number;
  type: 'theory' | 'exercise';
  topicId?: GrammarTopicId;
}) => (
  <div className="session-lesson-listing-content">
    <p className="listing-title">{title}</p>
    {lessons.length === 0 ? (
      <EmptyLesson />
    ) : (
      <GrammarLessonList type={type} data={lessons} />
    )}
    {totalPages > 0 && (
      <GrammarPagination
        totalPages={totalPages}
        currentPageIndex={currentPageIndex}
        type={type}
        topicId={topicId}
      />
    )}
  </div>
);

export { ExerciseCardBlogGrammar };
