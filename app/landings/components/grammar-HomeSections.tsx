// components/grammar-HomeSections.tsx — port home-page components doltech:
//   SectionHomeHero (title HTML từ CMS + description + GrammarSignUpButton +
//   GrammarAnimatedTopicGroups 3 dòng chip marquee), SectionHomeReasons (4 lý do
//   + CardHomeReason), SectionHomeTheory (header + Xem tất cả + 2-col body),
//   GrammarCardBlog (title link + date/dot/view + description 3 dòng + chip topic
//   + reading status), TheoryCardBlogGrammar/ExerciseCardBlogGrammar,
//   GrammarSectionDivider. Text 1:1 doltech.
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  GrammarTopicTypeContent,
  lessonListUrl,
  type GrammarLesson,
  type GrammarTopic,
  type ReadDoStatus,
} from '../lib/grammar-lib';

/** formatDate DAY_MONTH_NAME_FORMAT doltech — "12 thg 10, 2026" (pattern BlogCard). */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')} thg ${d.getMonth() + 1}, ${d.getFullYear()}`;
}

/** totalViews >= 1000 → "1.5K" (doltech TheoryCardBlogGrammar). */
export function formatViews(totalViews = 0): string {
  return totalViews >= 1000 ? `${(totalViews / 1000).toFixed(1)}K` : String(totalViews);
}

/** ── ChipTopicHero (hero marquee) ───────────────────────────────────────── */
export const ChipTopicHero = ({ topic }: { topic: GrammarTopic }) => (
  <div className="chip-topic-hero">
    <span className="media" aria-hidden="true">
      {topic.imageTopicUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={topic.imageTopicUrl} alt={GrammarTopicTypeContent[topic.topicId]} />
      ) : (
        <span className="empty-state" />
      )}
    </span>
    <span className="text">{GrammarTopicTypeContent[topic.topicId]}</span>
  </div>
);

/** ── GrammarAnimatedTopicGroups (3 dòng marquee 2 chiều) ────────────────── */
export const GrammarAnimatedTopicGroups = ({ topics = [] }: { topics?: GrammarTopic[] }) => {
  const reorderTopics = [...topics.slice(6, 13), ...topics.slice(0, 6)];
  const Line = ({ items, direction }: { items: GrammarTopic[]; direction: 'left' | 'right' }) => (
    <div className="topic-line-base" style={{ display: 'contents' }}>
      {[0, 1].map((copy) => (
        <div key={copy} className={`topic-line animate-${direction}`} aria-hidden={copy === 1}>
          {items.map((topic, index) => (
            <ChipTopicHero key={`${copy}-${index}`} topic={topic} />
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <div className="topic-groups">
      <Line items={topics} direction="right" />
      <Line items={[...topics].reverse()} direction="left" />
      <Line items={reorderTopics} direction="right" />
      <span className="gradient-layer" />
      <span className="gradient-layer right" />
    </div>
  );
};

/** ── SectionHomeHero ────────────────────────────────────────────────────── */
export interface SectionHomeHeroProps {
  /** CMS HTML (doltech dangerouslySetInnerHTML) — highlight .highlight/.underline. */
  title?: string;
  description?: string;
  topics?: GrammarTopic[];
  isLoggedIn?: boolean;
}

export const SectionHomeHero = ({ title, description, topics, isLoggedIn }: SectionHomeHeroProps) => {
  return (
    <section className="grammar-hero">
      <div className="content">
        <div className="text-wrapper-outer">
          <div className="text-wrapper">
            {/* doltech render title CMS dạng HTML */}
            <h1 className="grammar-hero-title" dangerouslySetInnerHTML={{ __html: title ?? '' }} />
            <p className="grammar-hero-description">{description}</p>
          </div>
          {isLoggedIn ? (
            <a className="grammar-signup-button" href="https://www.dolenglish.vn/">
              Tìm hiểu khóa học
            </a>
          ) : (
            <a className="grammar-signup-button" href="/dang-ky/hoc-thu">
              Đăng ký miễn phí ngay
            </a>
          )}
        </div>
        <GrammarAnimatedTopicGroups topics={topics} />
      </div>
    </section>
  );
};

/** ── CardHomeReason + SectionHomeReasons ────────────────────────────────── */
export const CardHomeReason = ({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) => (
  <div className="card-home-reason">
    <span className="icon-wrapper" aria-hidden="true">
      {icon}
    </span>
    <p className="title">{title}</p>
    <p className="description">{description}</p>
  </div>
);

const REASONS = [
  {
    id: 1,
    icon: '✓',
    title: 'Đầy đủ chủ đề ngữ pháp',
    description:
      'Hệ thống lý thuyết ngữ pháp tiếng Anh của DOL Grammar được biên soạn đầy đủ và được phân loại tối ưu nhất giúp người dùng tra cứu và học tập một cách dễ dàng.',
  },
  {
    id: 2,
    icon: '≡',
    title: 'Bài tập đi kèm với lý thuyết',
    description:
      'Sau mỗi bài viết, DOL Grammar sẽ cung cấp các bài tập thực hành từ cơ bản đến nâng cao, giúp các bạn dễ dàng củng cố lại kiến thức đã đọc một cách hiệu quả hơn.',
  },
  {
    id: 3,
    icon: '★',
    title: 'Nội dung chất lượng, dễ hiểu',
    description:
      'Các bài viết sẽ được DOL Grammar trình bày một cách trực quan và dễ hiểu, giúp cho việc học ngữ pháp tiếng Anh vốn khô khan trở nên dễ dàng và tối ưu hơn.',
  },
  {
    id: 4,
    icon: '◷',
    title: 'Tiến độ học tập được lưu lại',
    description:
      'DOL Grammar có thể giúp bạn theo dõi tiến trình học tập của mình với tính năng lưu lại tiến độ học tập tiện lợi. Mọi bài tập và kết quả đều sẽ được lưu lại, giúp bạn tự tin hơn trên hành trình chinh phục ngữ pháp.',
  },
];

export const SectionHomeReasons = () => {
  return (
    <section className="grammar-reasons">
      <div className="content">
        <div className="title-wrapper">
          <h2 className="grammar-section-title">
            <span className="prefix">4 lý do</span> nên dùng DOL Grammar
          </h2>
        </div>
        <div className="body-wrapper">
          {REASONS.map((reason) => (
            <CardHomeReason key={reason.id} icon={reason.icon} title={reason.title} description={reason.description} />
          ))}
        </div>
      </div>
    </section>
  );
};

/** ── GrammarSectionDivider ──────────────────────────────────────────────── */
export const GrammarSectionDivider = () => <div className="grammar-divider" role="separator" />;

/** ── ChipTopicInBlog + GrammarReadingStatus ─────────────────────────────── */
const ChipTopicInBlog = ({ topic }: { topic: GrammarLesson['grammarTopic'] }) => (
  <span className="chip-topic-in-blog">
    <span className="media" aria-hidden="true">
      <span className="empty-state" />
    </span>
    <span className="text">{GrammarTopicTypeContent[topic.topicId]}</span>
  </span>
);

const GrammarReadingStatus = ({
  type,
  status,
}: {
  type: 'theory' | 'exercise';
  status?: ReadDoStatus;
}) => {
  switch (status) {
    case 'IN_PROGRESS':
      return (
        <span className="grammar-reading-status blue">
          <span className="icon" aria-hidden="true">◔</span>
          <span>{type === 'theory' ? 'Đang đọc' : 'Đang làm'}</span>
        </span>
      );
    case 'COMPLETED':
      return (
        <span className="grammar-reading-status green">
          <span className="icon" aria-hidden="true">✓</span>
          <span>{type === 'theory' ? 'Đã đọc' : 'Đã làm'}</span>
        </span>
      );
    default:
      return null;
  }
};

/** ── GrammarCardBlog (isShowImage/isLanding variants doltech) ───────────── */
export interface GrammarCardBlogProps {
  lesson: GrammarLesson;
  type: 'theory' | 'exercise';
  /** layout-image (listing) hay compact (home). */
  isShowImage?: boolean;
}

export const GrammarCardBlog = ({ lesson, type, isShowImage = false }: GrammarCardBlogProps) => {
  const { lastModifiedAt, totalViews = 0, grammarTopic, url, unListed = false, dol } = lesson;
  const href = url ?? '';
  return (
    <div className={`grammar-card-blog${isShowImage ? ' layout-image' : ''}`}>
      {isShowImage && (
        <div className={`image-wrapper${url ? '' : ' disabled'}`} aria-hidden="true">
          <span />
        </div>
      )}
      <div className="main-content">
        {!unListed && href ? (
          <Link href={href} className="card-title-link">
            <h3 className="title">{dol.title}</h3>
          </Link>
        ) : (
          <h3 className="title-static">{dol.title}</h3>
        )}
        <div className="element-date-view">
          <span>{formatDate(lastModifiedAt)}</span>
          <span className="dot-divider" aria-hidden="true" />
          <span>
            {formatViews(totalViews)} {type === 'theory' ? 'lượt xem' : 'lượt làm'}
          </span>
        </div>
        <div className="body-wrapper">
          <p className="description">{dol.description}</p>
          <div className="status-line">
            <ChipTopicInBlog topic={grammarTopic} />
            <GrammarReadingStatus type={type} status={lesson.status} />
          </div>
        </div>
      </div>
    </div>
  );
};

export const TheoryCardBlogGrammar = (props: Omit<GrammarCardBlogProps, 'type'>) => (
  <GrammarCardBlog {...props} type="theory" />
);

export const ExerciseCardBlogGrammar = (props: Omit<GrammarCardBlogProps, 'type'>) => (
  <GrammarCardBlog {...props} type="exercise" />
);

/** ── SectionHomeTheory (dùng cho cả Lý thuyết + Bài tập) ────────────────── */
export interface SectionHomeTheoryProps {
  data?: GrammarLesson[];
  title?: string;
  description?: string;
  viewAllUrl?: string;
  type: 'theory' | 'exercise';
  isShowImage?: boolean;
}

export const SectionHomeTheory = ({
  data = [],
  title,
  description,
  viewAllUrl,
  type,
  isShowImage = false,
}: SectionHomeTheoryProps) => {
  return (
    <section className="section-home-theory">
      <div className="header-wrapper">
        <div className="content-wrapper">
          <h2 className="grammar-section-title">
            <span className="prefix">{title}</span> Ngữ pháp
          </h2>
          <p className="description">{description}</p>
        </div>
        <div className="action-wrapper">
          {viewAllUrl ? (
            <>
              <Link href={viewAllUrl} className="view-all">
                Xem tất cả
                <span aria-hidden="true">›</span>
              </Link>
              <Link href={viewAllUrl} className="view-all-mobile" aria-label="Xem tất cả">
                <span aria-hidden="true">→</span>
              </Link>
            </>
          ) : null}
        </div>
      </div>
      <div className="body-wrapper">
        {data.map((lesson, index) => (
          <GrammarCardBlog key={lesson.id ?? index} lesson={lesson} type={type} isShowImage={isShowImage} />
        ))}
      </div>
    </section>
  );
};

/** Convenience: link "Xem tất cả" target cho home (theoryUrl/exerciseUrl CMS). */
export function homeSectionViewAllUrl(type: 'theory' | 'exercise'): string {
  return lessonListUrl(type);
}
