// templates/grammar-LessonDetailPage.tsx — port BLOG_GRAMMAR_THEORY/EXERCISE
// detail essentials (GrammarLandingTheoryDetailPage NotAuth): BreadcrumbGroup
// (Home page / Lý thuyết Ngữ pháp / topic) + ElementAuthorTop (avatar + name +
// date + topic) + title + body + ElementAuthorBottom + SectionGrammarRelated
// ("BÀI TẬP ĐI KÈM" exercise cards / "LÝ THUYẾT CÙNG CHỦ ĐỀ" theory cards +
// "Xem thêm" button). Gaps so doltech: blog-editor TOC + reading-info drawer +
// auth progress — xem report.
import Link from 'next/link';
import { GrammarLayout } from '../components/grammar-Layout';
import {
  ExerciseCardBlogGrammar,
  TheoryCardBlogGrammar,
} from '../components/grammar-HomeSections';
import {
  GrammarTemplateTypeEnum,
  GrammarTopicTypeContent,
  getGrammarLessonByUrl,
  getGrammarRelated,
  lessonListUrl,
} from '../lib/grammar-lib';
import { formatDate } from '../components/grammar-HomeSections';

export interface GrammarLessonDetailPageProps {
  /** Path bài (/grammar/bai/<slug>) — resolve qua getGrammarLessonByUrl. */
  lessonPath: string;
}

export const GrammarLessonDetailPage = ({ lessonPath }: GrammarLessonDetailPageProps) => {
  const found = getGrammarLessonByUrl(lessonPath);
  if (!found) return null;
  const { lesson, type } = found;
  const { relatedBlogs, relateTopics } = getGrammarRelated(lesson, type);
  const topicName = GrammarTopicTypeContent[lesson.grammarTopic.topicId];

  const body = [
    { id: 'p1', heading: undefined, text: `${lesson.dol.description} Bài viết này thuộc chủ đề ${topicName} — phần mở đầu hệ thống hoá kiến thức theo từng bước.` },
    { id: 'p2', heading: 'Cấu trúc chính', text: 'Mỗi cấu trúc được trình bày theo 3 lớp: công thức — ngữ cảnh dùng — lỗi thường gặp. Đọc theo thứ tự này giúp ghi nhớ chủ động thay vì học vẹt.' },
    { id: 'p3', heading: 'Lỗi thường gặp', text: 'Người Việt hay dịch word-by-word từ câu tiếng Việt, dẫn tới sai word order. Hãy đặt câu theo khung mẫu trong bài rồi thay thành phần.' },
    { id: 'p4', heading: undefined, text: 'Sau khi đọc xong, làm bài tập đi kèm để kiểm tra mức độ hiểu bài. Tiến độ làm bài sẽ được lưu lại khi bạn đăng nhập.' },
  ];

  return (
    <GrammarLayout pageType={type === 'theory' ? GrammarTemplateTypeEnum.BLOG_GRAMMAR_THEORY : GrammarTemplateTypeEnum.BLOG_GRAMMAR_EXERCISE}>
      <div className="grammar-detail">
        {/* BreadcrumbGroupGrammar */}
        <nav className="breadcrumb" aria-label="Breadcrumb">
          <Link href="/grammar">Home page</Link>
          <span aria-hidden="true">/</span>
          <Link href={lessonListUrl(type)}>{type === 'theory' ? 'Lý thuyết Ngữ pháp' : 'Bài tập Ngữ pháp'}</Link>
          <span aria-hidden="true">/</span>
          <span>{topicName}</span>
        </nav>

        {/* ElementAuthorTop */}
        <div className="element-author-top">
          <span className="author-avatar" aria-hidden="true">
            {(lesson.grammarAuthor?.name ?? 'D').charAt(0)}
          </span>
          <span className="author-name">{lesson.grammarAuthor?.name ?? 'DOL Grammar Team'}</span>
          <span className="author-meta">{formatDate(lesson.lastModifiedAt)}</span>
          <span className="author-meta">{topicName}</span>
        </div>

        <div>
          <h1 className="grammar-detail-title">{lesson.dol.title}</h1>
        </div>

        {/* GrammarDetailLesson body (dạng sections rich-text) */}
        <div className="grammar-detail-body">
          {body.map((block) => (
            <div key={block.id}>
              {block.heading && <h2>{block.heading}</h2>}
              <p>{block.text}</p>
            </div>
          ))}
        </div>

        {/* ElementAuthorBottom */}
        <div className="author-bottom">
          <span className="author-avatar" aria-hidden="true">
            {(lesson.grammarAuthor?.name ?? 'D').charAt(0)}
          </span>
          <div>
            <p className="name">{lesson.grammarAuthor?.name ?? 'DOL Grammar Team'}</p>
            <p className="short-description">
              {lesson.grammarAuthor?.shortDescription ?? 'Đội ngũ biên soạn nội dung DOL Grammar.'}
            </p>
          </div>
        </div>

        {/* SectionGrammarRelated — BÀI TẬP ĐI KÈM */}
        <section className="grammar-related-section" aria-label="Bài tập đi kèm">
          <p className="related-title">BÀI TẬP ĐI KÈM</p>
          <div className="related-list">
            {relatedBlogs.map((item) => (
              <ExerciseCardBlogGrammar key={item.id} lesson={item} isShowImage />
            ))}
          </div>
        </section>

        {/* SectionGrammarRelated — LÝ THUYẾT CÙNG CHỦ ĐỀ + Xem thêm */}
        <section className="grammar-related-section" aria-label="Lý thuyết cùng chủ đề">
          <p className="related-title">LÝ THUYẾT CÙNG CHỦ ĐỀ</p>
          <div className="related-list">
            {relateTopics.map((item) => (
              <TheoryCardBlogGrammar key={item.id} lesson={item} isShowImage />
            ))}
          </div>
          <Link href={lessonListUrl('theory')} className="view-more">
            Xem thêm Lý thuyết
          </Link>
        </section>
      </div>
    </GrammarLayout>
  );
};
