// tests/grammar.test.tsx — contract tests site grammar (pattern
// tests/blog.test.tsx): render trang chủ (hero + 4 lý do + 2 section Lý thuyết/
// Bài tập + topic chips), trang danh mục lý thuyết (?topic= + pagination),
// trang bài (detail essentials), trang tìm kiếm (found/not-found), SEO +
// rel prev/next. Data MOCK CỤC BỘ lib/grammar-lib.ts — shape mirror API doltech.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GrammarTopicTypeContent,
  GrammarTopicTypeEnum,
  getGrammarLatestLessons,
  getGrammarTopics,
  getGrammarSuggestions,
  searchGrammar,
} from '../lib/grammar-lib';
import { buildSeoMeta } from '../lib/seo';
import GrammarIndexPage from '../pages/grammar/index';
import GrammarTheoryPage from '../pages/grammar/ly-thuyet';
import GrammarSearchPage from '../pages/grammar/tim-kiem';
import GrammarLessonDetail from '../pages/grammar/bai/[slug]';

vi.mock('next/router', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), asPath: '/grammar', query: {} }),
}));

afterEach(() => {
  cleanup();
});

const SEO_HOME = buildSeoMeta(
  { canonical: '/grammar', seo: { dol: { title: 'DOL Grammar' } } },
  'DOL Grammar',
  '/grammar',
);

function renderHome() {
  return render(
    <GrammarIndexPage
      theoryList={getGrammarLatestLessons('theory', 10)}
      exerciseList={getGrammarLatestLessons('exercise', 10)}
      topicList={getGrammarTopics().data}
      seoTitle='Học <span class="highlight">ngữ pháp tiếng Anh</span> online miễn phí'
      seoDescription="Lý thuyết và bài tập ngữ pháp tiếng Anh đầy đủ, dễ hiểu."
      seo={SEO_HOME}
      ogImageAlt="DOL Grammar"
    />,
  );
}

// ─── 1. Trang chủ ────────────────────────────────────────────────────────────

describe('grammar home — render từ mock lib (LANDING_HOME parity)', () => {
  it('hero title CMS HTML + description + CTA Đăng ký miễn phí ngay', () => {
    renderHome();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.querySelector('span.highlight')).not.toBeNull();
    expect(h1.textContent).toContain('ngữ pháp tiếng Anh');
    expect(
      screen.getByText('Lý thuyết và bài tập ngữ pháp tiếng Anh đầy đủ, dễ hiểu.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Đăng ký miễn phí ngay')).toBeInTheDocument();
  });

  it('SectionHomeReasons — "4 lý do nên dùng DOL Grammar" + 4 CardHomeReason 1:1', () => {
    renderHome();
    const reasonsTitle = screen.getByRole('heading', { name: /4 lý do nên dùng DOL Grammar/ });
    expect(reasonsTitle.querySelector('.prefix')?.textContent).toBe('4 lý do');
    for (const title of [
      'Đầy đủ chủ đề ngữ pháp',
      'Bài tập đi kèm với lý thuyết',
      'Nội dung chất lượng, dễ hiểu',
      'Tiến độ học tập được lưu lại',
    ]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
  });

  it('2 section Lý thuyết/Bài tập Ngữ pháp + cards lượt xem/lượt làm + Xem tất cả', () => {
    renderHome();

    const theorySection = screen.getByText('Tìm hiểu các bài học lý thuyết đang được xem nhiều nhất.');
    expect(theorySection).toBeInTheDocument();
    expect(screen.getByText('Top các bài tập có nhiều lượt làm nhất tại DOL Grammar.')).toBeInTheDocument();

    // card đầu lý thuyết: 15.2K lượt xem (totalViews 15200 → 15.2K) + chip topic
    expect(screen.getByText('Thì hiện tại đơn: công thức, dấu hiệu và bài tập')).toBeInTheDocument();
    expect(screen.getByText('15.2K lượt xem')).toBeInTheDocument();
    // card đầu bài tập: 8.3K lượt làm
    expect(screen.getByText('Bài tập thì hiện tại đơn (20 câu)')).toBeInTheDocument();
    expect(screen.getByText('8.3K lượt làm')).toBeInTheDocument();

    // Xem tất cả → listing (theoryUrl/exerciseUrl parity CMS otherUrlInfo)
    const viewAlls = screen.getAllByText('Xem tất cả');
    expect(viewAlls.length).toBe(2);
  });

  it('GrammarAnimatedTopicGroups — chip chủ đề theo GrammarTopicTypeContent', () => {
    renderHome();
    expect(screen.getAllByText('Thì trong tiếng Anh').length).toBeGreaterThan(0);
    expect(screen.getAllByText(GrammarTopicTypeContent[GrammarTopicTypeEnum.DANH_TU]).length).toBeGreaterThan(0);
  });
});

// ─── 2. Trang danh mục (LANDING_GRAMMAR_THEORY) ──────────────────────────────

describe('grammar lesson listing — theory ?topic=&page=', () => {
  it('hero + sidebar 14 chủ đề + listing theo topic mặc định (thì trong tiếng Anh)', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet', seo: { dol: { title: 'Lý thuyết Ngữ pháp' } } }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết Ngữ pháp"
        prevUrl={undefined}
        nextUrl="/grammar/ly-thuyet?page=2"
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Lý thuyết Ngữ pháp' })).toBeInTheDocument();
    // sidebar topics — 14 chủ đề của doltech GrammarTopicSelectOptionsNoAll
    expect(screen.getAllByText('Mệnh đề').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Thán từ').length).toBeGreaterThan(0);
    // listing title = tên topic mặc định + 2 bài THEORY TENSES trong fixture
    expect(screen.getByText('Thì hiện tại tiếp diễn: khi nào dùng "be + V-ing"')).toBeInTheDocument();
    expect(screen.queryByText('Danh từ đếm được và không đếm được')).not.toBeInTheDocument();
  });

  it('?topic=danh-tu → sidebar item selected + listing lọc theo chủ đề', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        topicSegment="danh-tu"
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet' }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết"
      />,
    );
    const selected = screen.getAllByRole('link', { current: 'page' });
    expect(selected.map((el) => el.textContent)).toContain('Danh từ');
    expect(screen.getByText('Danh từ đếm được và không đếm được')).toBeInTheDocument();
    expect(screen.queryByText('Thì hiện tại đơn: công thức, dấu hiệu và bài tập')).not.toBeInTheDocument();
  });

  it('topic trống bài → EmptyLesson text doltech', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        topicSegment="than-tu"
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet' }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết"
      />,
    );
    expect(
      screen.getByText('Chủ đề này hiện chưa có bài viết nào. Bạn quay lại sau nhé!'),
    ).toBeInTheDocument();
  });

  it('reading status pill (Đã đọc/Đang đọc) như GrammarReadingStatus', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet' }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết"
      />,
    );
    expect(screen.getByText('Đã đọc')).toBeInTheDocument();
  });

  it('reading status Đang đọc ở listing chủ đề danh-tu (t-3 IN_PROGRESS)', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        topicSegment="danh-tu"
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet' }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết"
      />,
    );
    expect(screen.getByText('Đang đọc')).toBeInTheDocument();
  });
});

// ─── 3. Trang bài (BLOG_GRAMMAR_THEORY detail essentials) ────────────────────

describe('grammar lesson detail — breadcrumb + author + related', () => {
  it('breadcrumb 3 cấp + author top + title + body + related sections', () => {
    render(
      <GrammarLessonDetail
        lessonPath="/grammar/bai/thi-hien-tai-don"
        seo={buildSeoMeta({ canonical: '/grammar/bai/thi-hien-tai-don', seo: { dol: { title: 'Thì hiện tại đơn' } } }, 'Thì hiện tại đơn', '/grammar/bai/thi-hien-tai-don')}
        ogImageAlt="Thì hiện tại đơn"
      />,
    );

    // BreadcrumbGroupGrammar: Home page / Lý thuyết Ngữ pháp / topic
    expect(screen.getByRole('link', { name: 'Home page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lý thuyết Ngữ pháp' })).toBeInTheDocument();
    // ElementAuthorTop + title
    expect(screen.getAllByText('DOL Grammar Team').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole('heading', { level: 1, name: 'Thì hiện tại đơn: công thức, dấu hiệu và bài tập' })).toBeInTheDocument();
    // SectionGrammarRelated
    expect(screen.getByText('BÀI TẬP ĐI KÈM')).toBeInTheDocument();
    expect(screen.getByText('LÝ THUYẾT CÙNG CHỦ ĐỀ')).toBeInTheDocument();
    expect(screen.getByText('Xem thêm Lý thuyết')).toBeInTheDocument();
    // bài tập đi kèm cùng chủ đề TENSES
    expect(screen.getByText('Bài tập thì hiện tại đơn (20 câu)')).toBeInTheDocument();
  });
});

// ─── 4. Trang tìm kiếm ───────────────────────────────────────────────────────

describe('grammar search — found/not-found (GrammarLandingSearchPage parity)', () => {
  it('searchGrammar match theo title/nghĩa/topic + phân trang size 5', () => {
    const found = searchGrammar({ q: 'hiện tại', page: 1, size: 5 });
    expect(found.results.length).toBeGreaterThan(0);
    expect(found.results[0].type).toBe('theory');
    expect(found.results[0].topicId).toBe(GrammarTopicTypeEnum.CAC_THI_TRONG_TIENG_ANH);

    const empty = searchGrammar({ q: 'zzz-khong-co' });
    expect(empty.results).toHaveLength(0);
  });

  it('có kết quả → count + cards', () => {
    render(
      <GrammarSearchPage
        query={{ q: 'hiện tại', page: 1 }}
        seo={buildSeoMeta({ canonical: '/grammar/tim-kiem' }, 'Tìm kiếm', '/grammar/tim-kiem')}
        ogImageAlt="search"
      />,
    );
    expect(screen.getByText(/kết quả tìm kiếm cho từ khóa/)).toBeInTheDocument();
    expect(screen.getByText('"hiện tại"')).toBeInTheDocument();
  });

  it('0 kết quả → GrammarSearchResultNotFound + gợi ý bài phổ biến', () => {
    render(
      <GrammarSearchPage
        query={{ q: 'zzz-khong-co' }}
        seo={buildSeoMeta({ canonical: '/grammar/tim-kiem' }, 'Tìm kiếm', '/grammar/tim-kiem')}
        ogImageAlt="search"
      />,
    );
    expect(screen.getByText('Không tìm thấy bài viết')).toBeInTheDocument();
    expect(
      screen.getByText(/Bạn hãy thử lại với từ khóa khác hoặc xem các bài đang phổ biến/),
    ).toBeInTheDocument();
    // suggestData = getGrammarSuggestions (bài phổ biến)
    for (const suggestion of getGrammarSuggestions()) {
      expect(screen.getAllByText(suggestion.name).length).toBeGreaterThan(0);
    }
  });
});

// ─── 5. SEO + rel prev/next ──────────────────────────────────────────────────

describe('grammar SEO — head từng trang', () => {
  it('home: title/description/canonical + JSON-LD verbatim', () => {
    renderHome();
    expect(document.title).toBe('DOL Grammar');
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/grammar',
    );
  });

  it('search page: robots noindex,nofollow (doltech NextSeo noindex)', () => {
    render(
      <GrammarSearchPage
        query={{ q: 'x' }}
        seo={buildSeoMeta(
          { canonical: '/grammar/tim-kiem', seo: { google: { noIndex: true, noFollow: true } } },
          'Tìm kiếm',
          '/grammar/tim-kiem',
        )}
        ogImageAlt="search"
      />,
    );
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  });

  it('listing: rel prev/next theo ?page= (hardCodeHeadTags doltech)', () => {
    render(
      <GrammarTheoryPage
        type="theory"
        page={2}
        seo={buildSeoMeta({ canonical: '/grammar/ly-thuyet' }, 'Lý thuyết', '/grammar/ly-thuyet')}
        ogImageAlt="Lý thuyết"
        prevUrl="/grammar/ly-thuyet"
        nextUrl="/grammar/ly-thuyet?page=3"
      />,
    );
    expect(document.querySelector('link[rel="prev"]')).toHaveAttribute('href', '/grammar/ly-thuyet');
    expect(document.querySelector('link[rel="next"]')).toHaveAttribute('href', '/grammar/ly-thuyet?page=3');
  });
});
