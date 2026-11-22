// tests/blog.test.tsx — contract tests HOI-13 (mandate):
//   1. Listing render 3 posts từ MOCKED fetch (title/excerpt/category theo
//      content-svc seed shapes — services/content-svc/src/seed.data.ts);
//   2. Detail render body sections;
//   3. Header/footer khớp cấu trúc doltech (nav items, footer columns);
//   4. SEO meta từ urlInfo (title/canonical/description) + fixture fallback.
// Payload inline copy seed content-svc (KHÔNG import lib/fixtures — test phải
// độc lập với fallback nó đang kiểm chứng).
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LandingHeader } from '../components/LandingHeader';
import { SharedFooter } from '../components/SharedFooter';
import { fetchBlogDetail, fetchBlogs, fetchPage } from '../lib/contentClient';
import type { BlogDetail, BlogPage, ContentPage } from '../lib/models';
import { parsePagedPath, resolveRoute } from '../lib/routing';
import { buildSeoMeta } from '../lib/seo';
import { PageTemplate, SlugPage } from '../pages/[[...slug]]';

// ─── Seed-shape payloads (copy content-svc seed.data.ts) ─────────────────────

const SEED_BLOG_PAGE: BlogPage = {
  content: [
    {
      slug: '/blog/ielts-writing-task-2-structure',
      title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
      category: 'WRITING_IELTS_BLOG',
      summary: 'Outline 3 bước theo Linear Thinking: quan điểm → trục ý → mở rộng.',
      cover: { url: 'https://cdn.wakii.local/blog/wt2-structure.jpg', type: 'image', alt: 'IELTS Writing Task 2' },
      author: 'Wakii Editor',
      views: 1520,
      publishedAt: '2026-10-10T00:00:00.000Z',
    },
    {
      slug: '/blog/toeic-part-7-linear-reading',
      title: 'Đọc Part 7 TOEIC theo trục ý tưởng',
      category: 'IELTS_INFO_BLOG',
      summary: 'Part 7 dài — đọc theo trục giúp bỏ qua bẫy chi tiết.',
      cover: { url: 'https://cdn.wakii.local/blog/toeic-p7.jpg', type: 'image', alt: 'TOEIC Part 7' },
      author: 'Wakii Editor',
      views: 980,
      publishedAt: '2026-10-14T00:00:00.000Z',
    },
    {
      slug: '/blog/linear-thinking-la-gi',
      title: 'Linear Thinking là gì?',
      category: 'IELTS_INFO_BLOG',
      summary: 'Giới thiệu phương pháp xử lý thông tin theo một trục ý tưởng.',
      cover: { url: 'https://cdn.wakii.local/blog/linear-thinking.jpg', type: 'image', alt: 'Linear Thinking' },
      author: 'Wakii Founder',
      views: 3210,
      publishedAt: '2026-10-18T00:00:00.000Z',
    },
  ],
  totalElements: 3,
  totalPages: 1,
  number: 0,
  size: 10,
};

const SEED_BLOG_DETAIL: BlogDetail = {
  slug: '/blog/ielts-writing-task-2-structure',
  title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
  category: 'WRITING_IELTS_BLOG',
  summary: 'Outline 3 bước theo Linear Thinking: quan điểm → trục ý → mở rộng.',
  cover: { url: 'https://cdn.wakii.local/blog/wt2-structure.jpg', type: 'image', alt: 'IELTS Writing Task 2' },
  author: 'Wakii Editor',
  views: 1520,
  publishedAt: '2026-10-10T00:00:00.000Z',
  urlInfo: {
    canonical: '/blog/ielts-writing-task-2-structure',
    seo: {
      dol: {
        title: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
        description: 'Outline Linear Thinking cho Task 2.',
        timeToRead: '7 phút',
      },
      google: { noIndex: false, schemas: [{ '@type': 'BlogPosting', headline: 'Cấu trúc 4 đoạn cho IELTS Writing Task 2' }] },
    },
  },
  body: [
    { id: 'b1-intro', type: 'rich-text', ordering: 1, description: 'Task 2 không khó vì ý, mà vì ý RỜI. Bài này chốt 1 trục.' },
    { id: 'b1-h2-outline', type: 'rich-text', ordering: 2, description: 'Bước 1 — chốt quan điểm. Bước 2 — chọn trục. Bước 3 — mở rộng từng đoạn theo trục.' },
    { id: 'b1-sample', type: 'sample-answer', ordering: 3, description: 'Bài mẫu band 7.5 theo đúng 4 đoạn.', link: '/blog/ielts-writing-task-2-sample' },
    { id: 'b1-cta', type: 'cta', ordering: 4, link: '/dang-ky/hoc-thu', cta: { label: 'Luyện Writing cùng Wakii', href: '/dang-ky/hoc-thu' } },
  ],
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Mock fetch theo path content-svc; page/blog 404 → 404 envelope như service thật. */
function stubContentFetch(handlers: Record<string, () => Response>) {
  const fetchMock = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    for (const [path, respond] of Object.entries(handlers)) {
      if (url.pathname === path) return respond();
    }
    return jsonResponse(404, { error: { code: 'NOT_FOUND', message: `no route for ${url.pathname}`, requestId: 'test', details: null } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// ─── 1. Listing — 3 posts từ mocked fetch ────────────────────────────────────

describe('listing — 3 posts từ content-svc (mocked fetch)', () => {
  it('fetchBlogs gọi GET /v1/blogs đúng query và trả envelope live', async () => {
    const fetchMock = stubContentFetch({ '/api/content/v1/blogs': () => jsonResponse(200, SEED_BLOG_PAGE) });

    const result = await fetchBlogs({ page: 0, size: 10 });

    expect(result.source).toBe('live');
    expect(result.data.content).toHaveLength(3);
    expect(fetchMock).toHaveBeenCalledWith(
      'http://localhost:8084/api/content/v1/blogs?page=0&size=10',
      expect.objectContaining({ headers: expect.objectContaining({ Accept: 'application/json' }) }),
    );
  });

  it('resolveRoute(/kien-thuc-ielts) → listing page type + render 3 cards (title/excerpt/category)', async () => {
    stubContentFetch({ '/api/content/v1/blogs': () => jsonResponse(200, SEED_BLOG_PAGE) });

    const resolved = await resolveRoute('/kien-thuc-ielts');
    expect(resolved.kind).toBe('page');
    expect(resolved.pageType).toBe('LANDING_IELTS_KNOWLEDGE');
    expect(resolved.blogPage?.content).toHaveLength(3);

    render(
      <PageTemplate
        pageProps={{
          ...resolved,
          seo: buildSeoMeta(resolved.urlInfo, 'Kiến thức IELTS', '/kien-thuc-ielts'),
          slugPath: '/kien-thuc-ielts',
          breadcrumb: 'Kiến thức IELTS',
        }}
      />,
    );

    // 3 post titles, link đến slug detail
    for (const post of SEED_BLOG_PAGE.content) {
      const titleLink = screen.getByRole('link', { name: post.title });
      expect(titleLink).toHaveAttribute('href', post.slug);
    }
    // excerpt + category theo seed shape
    expect(screen.getByText('Outline 3 bước theo Linear Thinking: quan điểm → trục ý → mở rộng.')).toBeInTheDocument();
    expect(screen.getAllByText('IELTS_INFO_BLOG').length).toBeGreaterThan(0);
    expect(screen.getAllByText('WRITING_IELTS_BLOG').length).toBeGreaterThan(0);
    // listing shell doltech: search header + hero title
    expect(screen.getByPlaceholderText('Nhập chủ đề hoặc từ khóa cần tìm')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Kiến thức IELTS' })).toBeInTheDocument();
  });

  it('parsePagedPath strip /page/N như doltech pageUrlRegex', () => {
    expect(parsePagedPath('/kien-thuc-ielts/page/2')).toEqual({ path: '/kien-thuc-ielts', pageIndex: 1 });
    expect(parsePagedPath('/kien-thuc-ielts')).toEqual({ path: '/kien-thuc-ielts', pageIndex: 0 });
  });
});

// ─── 2. Detail — body sections ───────────────────────────────────────────────

describe('detail — blog body sections từ GET /v1/blogs/{slug}', () => {
  it('fetchBlogDetail decode slug lead-slash đúng URL', async () => {
    const fetchMock = stubContentFetch({
      [`/api/content/v1/blogs/${encodeURIComponent('/blog/ielts-writing-task-2-structure')}`]: () =>
        jsonResponse(200, SEED_BLOG_DETAIL),
    });

    const result = await fetchBlogDetail('/blog/ielts-writing-task-2-structure');

    expect(result.source).toBe('live');
    expect(result.data?.slug).toBe('/blog/ielts-writing-task-2-structure');
    expect(fetchMock).toHaveBeenCalledWith(
      `http://localhost:8084/api/content/v1/blogs/${encodeURIComponent('/blog/ielts-writing-task-2-structure')}`,
      expect.anything(),
    );
  });

  it('BlogDetailPage render title/category/author/timeToRead + mọi body sections', async () => {
    stubContentFetch({
      [`/api/content/v1/blogs/${encodeURIComponent('/blog/ielts-writing-task-2-structure')}`]: () =>
        jsonResponse(200, SEED_BLOG_DETAIL),
    });

    const resolved = await resolveRoute('/blog/ielts-writing-task-2-structure');
    expect(resolved.kind).toBe('blog');
    expect(resolved.blog).toBeDefined();

    render(
      <PageTemplate
        pageProps={{
          ...resolved,
          seo: buildSeoMeta(resolved.urlInfo, SEED_BLOG_DETAIL.title, SEED_BLOG_DETAIL.slug),
          slugPath: SEED_BLOG_DETAIL.slug,
        }}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: SEED_BLOG_DETAIL.title })).toBeInTheDocument();
    expect(screen.getByText('WRITING_IELTS_BLOG')).toBeInTheDocument();
    expect(screen.getByText('Wakii Editor')).toBeInTheDocument();
    expect(screen.getByText('7 phút')).toBeInTheDocument();
    // mọi section trong body render (rich-text + sample-answer + cta)
    for (const section of SEED_BLOG_DETAIL.body) {
      if (section.description) expect(screen.getByText(section.description)).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Luyện Writing cùng Wakii' })).toHaveAttribute('href', '/dang-ky/hoc-thu');
  });
});

// ─── 3. Header/footer — cấu trúc doltech ─────────────────────────────────────

describe('header/footer — cấu trúc doltech', () => {
  it('LandingHeader: top nav (TopbarNavList) + danh mục SubHeaderLandingIelts + actions', () => {
    render(<LandingHeader activePageType="LANDING_WRITING_IELTS_BLOG" />);

    // topNavs doltech (menus.ts): studyEnglish/graduationCourse/allCourse
    for (const title of ['Học tiếng Anh', 'Luyện thi chuyển cấp', 'Khoá học']) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    // danh mục IELTS (menu-item.ts) + active state theo pageType
    const writing = screen.getByRole('link', { name: 'IELTS Writing' });
    expect(writing).toHaveAttribute('href', '/ielts-writing');
    expect(writing.className).toContain('actived');
    expect(screen.getByRole('link', { name: 'Kiến thức IELTS' })).toHaveAttribute('href', '/kien-thuc-ielts');
    // actions phải + signup (HeaderActionSearch + FreeUserSignUp)
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng ký học thử' })).toBeInTheDocument();
  });

  it('SharedFooter: cột doltech (columnMain + 3 column group + copyright)', () => {
    render(<SharedFooter />);

    // columnMain metadata (SharedFooter.tsx doltech 1:1)
    expect(screen.getByText('Trụ sở:')).toBeInTheDocument();
    expect(screen.getByText('1800 96 96 39')).toBeInTheDocument();
    expect(screen.getByText('Theo dõi DOL tại')).toBeInTheDocument();
    // các cột link-list
    expect(screen.getByText('LUYỆN THI IELTS')).toBeInTheDocument();
    expect(screen.getByText('TIẾNG ANH TỔNG QUÁT')).toBeInTheDocument();
    expect(screen.getByText('VỀ DOL IELTS ĐÌNH LỰC')).toBeInTheDocument();
    expect(screen.getByText('DOL ECOSYSTEM')).toBeInTheDocument();
    // social 3 icon (facebook/youtube/tiktok)
    expect(screen.getByRole('link', { name: 'Facebook' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Youtube' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tiktok' })).toBeInTheDocument();
    // FooterCopyRight
    expect(screen.getByText(/DOL English\. All rights reserved\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Giới thiệu' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Chính sách bảo mật' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Điều khoản Sử dụng' })).toBeInTheDocument();
  });
});

// ─── 4. SEO từ urlInfo + fixture fallback ────────────────────────────────────

describe('SEO meta từ urlInfo (buildSeoMeta + SlugPage head)', () => {
  it('title/description/canonical/og + schemaHtml JSON-LD vào head', () => {
    const seo = buildSeoMeta(SEED_BLOG_DETAIL.urlInfo, SEED_BLOG_DETAIL.title, SEED_BLOG_DETAIL.slug);
    render(
      <SlugPage
        kind="blog"
        pageType="VIEW_BLOG"
        urlInfo={SEED_BLOG_DETAIL.urlInfo}
        source="live"
        pageIndex={0}
        seo={seo}
        slugPath={SEED_BLOG_DETAIL.slug}
      >
        <p>detail body</p>
      </SlugPage>,
    );

    expect(document.title).toBe('Cấu trúc 4 đoạn cho IELTS Writing Task 2');
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute(
      'content',
      'Outline Linear Thinking cho Task 2.',
    );
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'http://localhost:3000/blog/ielts-writing-task-2-structure',
    );
    expect(document.querySelector('meta[property="og:title"]')).toHaveAttribute(
      'content',
      'Cấu trúc 4 đoạn cho IELTS Writing Task 2',
    );
    expect(document.querySelector('meta[property="og:locale"]')).toHaveAttribute('content', 'vi_VN');
  });

  it('google.schemaHtml (seed LANDING_HOME) inject verbatim JSON-LD', () => {
    // schemaHtml string copy từ SEED_PAGES home (content-svc seed.data.ts)
    const urlInfo = {
      canonical: '/',
      seo: {
        dol: { title: 'Wakii — Học tiếng Anh tuyến tính' },
        google: {
          noIndex: false,
          schemaHtml:
            '<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Wakii"}</script>',
        },
      },
    };
    const seo = buildSeoMeta(urlInfo, 'Wakii', '/');
    render(
      <SlugPage kind="page" pageType="LANDING_HOME" urlInfo={urlInfo} source="live" pageIndex={0} seo={seo} slugPath="/">
        <p>home</p>
      </SlugPage>,
    );
    const ldJson = document.querySelector('script[type="application/ld+json"]');
    expect(ldJson?.textContent).toContain('"@type":"Organization"');
    expect(ldJson?.textContent).toContain('"name":"Wakii"');
  });

  it('noIndex → meta robots', () => {
    const urlInfo = {
      canonical: '/blog/x',
      seo: { google: { noIndex: true, noFollow: true }, dol: { title: 'No index page' } },
    };
    const seo = buildSeoMeta(urlInfo, 'fallback', '/blog/x');
    render(
      <SlugPage kind="blog" pageType="VIEW_BLOG" urlInfo={urlInfo} source="live" pageIndex={0} seo={seo} slugPath="/blog/x">
        <p>x</p>
      </SlugPage>,
    );
    expect(document.querySelector('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
  });
});

describe('fixture fallback (fetch fail — pattern lms.ts)', () => {
  it('fetchBlogs lỗi mạng → fixture 3 posts giống seed, source=fixture', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED: content-svc down');
      }),
    );

    const result = await fetchBlogs({ page: 0, size: 10 });

    expect(result.source).toBe('fixture');
    expect(result.data.content.map((b) => b.slug)).toEqual([
      '/blog/ielts-writing-task-2-structure',
      '/blog/toeic-part-7-linear-reading',
      '/blog/linear-thinking-la-gi',
    ]);
  });

  it('service sống + 404 thật → không fallback mờ ám (page null)', async () => {
    stubContentFetch({});
    const page = await fetchPage('/khong-ton-tai');
    expect(page.data).toBeNull();
  });

  it('service chết + slug có trong corpus seed → fixture page (vi/global)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('ECONNREFUSED');
      }),
    );
    const home = await fetchPage('/');
    expect(home.source).toBe('fixture');
    expect(home.data?.type).toBe('LANDING_HOME');

    const blog = await fetchBlogDetail('/blog/linear-thinking-la-gi');
    expect(blog.source).toBe('fixture');
    expect(blog.data?.title).toBe('Linear Thinking là gì?');
  });
});

// ─── Generic page (LANDING_HOME) — sections composed render ─────────────────

describe('generic page — sections theo type (LANDING_HOME fixture shape)', () => {
  it('render hero/features/testimonials/faq/cta từ sections', async () => {
    stubContentFetch({
      [`/api/content/v1/pages/${encodeURIComponent('/')}`]: () =>
        jsonResponse(200, {
          id: 'c0a00000-0000-4000-8000-000000000001',
          slug: '/',
          type: 'LANDING_HOME',
          locale: 'vi',
          region: 'global',
          status: 'published',
          title: 'Wakii — Học tiếng Anh tuyến tính',
          urlInfo: SEED_BLOG_DETAIL.urlInfo,
          sections: [
            {
              id: 'sec-hero',
              type: 'hero',
              ordering: 1,
              headline: 'Học tiếng Anh tuyến tính',
              subHeadline: 'Một trục ý tưởng cho đọc — viết — nói',
              cta: { label: 'Học thử miễn phí', href: '/dang-ky/hoc-thu' },
            },
            {
              id: 'sec-features',
              type: 'features',
              ordering: 2,
              description: '6 trụ cột Linear Thinking',
              items: [{ title: 'Đọc theo trục', description: 'Nắm ý chính trong 1 lượt đọc' }],
            },
            { id: 'sec-cta', type: 'cta', ordering: 5, description: 'Bắt đầu ngay', link: '/dang-ky/hoc-thu', cta: { label: 'Đăng ký học thử', href: '/dang-ky/hoc-thu' } },
          ],
          data: {},
          publishedAt: '2026-10-01T00:00:00.000Z',
          updatedAt: null,
        } satisfies ContentPage),
    });

    const resolved = await resolveRoute('/');
    expect(resolved.kind).toBe('page');
    expect(resolved.pageType).toBe('LANDING_HOME');

    render(
      <PageTemplate
        pageProps={{
          ...resolved,
          seo: buildSeoMeta(resolved.urlInfo, 'Wakii', '/'),
          slugPath: '/',
        }}
      />,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Học tiếng Anh tuyến tính' })).toBeInTheDocument();
    expect(screen.getByText('6 trụ cột Linear Thinking')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Đăng ký học thử' }).length).toBeGreaterThan(0);
  });

  it('route lạ (không page, không listing, không blog) → not-found', async () => {
    stubContentFetch({});
    const resolved = await resolveRoute('/khong-ton-tai-ca-ba');
    expect(resolved.kind).toBe('not-found');
  });

  it('waitFor router vẫn sống khi cả 3 nguồn fetch fail → fixture route', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('down');
      }),
    );
    const resolved = await resolveRoute('/kien-thuc-ielts');
    expect(resolved.kind).toBe('page');
    expect(resolved.source).toBe('fixture');
    expect(resolved.blogPage?.totalElements).toBeGreaterThan(0);
    await waitFor(() => expect(resolved.blogPage?.content?.[0]?.title).toBeTruthy());
  });
});
